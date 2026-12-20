#!/usr/bin/env python3
"""本地网页看板服务：托管 docs/ 静态页面并提供一键刷新 API。"""

from __future__ import annotations

import argparse
import json
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

from radar.pipeline import DEFAULT_DATA_PATH, ROOT_DIR, run_pipeline

DOCS_DIR = ROOT_DIR / "docs"
REFRESH_LOCK = threading.Lock()
REFRESH_STATE: Dict[str, Any] = {"running": False, "last_result": None}


class RadarRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(DOCS_DIR), **kwargs)

    def _send_json(self, status: int, payload: Dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        if self.path == "/api/status":
            self._send_json(
                HTTPStatus.OK,
                {
                    "mode": "local",
                    "running": REFRESH_STATE["running"],
                    "data_exists": DEFAULT_DATA_PATH.exists(),
                },
            )
            return

        if self.path.startswith("/api/deals"):
            if not DEFAULT_DATA_PATH.exists():
                run_pipeline(send_push=False, seed_only=True)
            data = json.loads(DEFAULT_DATA_PATH.read_text(encoding="utf-8"))
            self._send_json(HTTPStatus.OK, data)
            return

        super().do_GET()

    def do_POST(self) -> None:
        if self.path == "/api/refresh":
            if not REFRESH_LOCK.acquire(blocking=False):
                self._send_json(HTTPStatus.CONFLICT, {"ok": False, "message": "正在抓取中，请稍候..."})
                return
            try:
                REFRESH_STATE["running"] = True
                result = run_pipeline(send_push=False)
                REFRESH_STATE["last_result"] = result
                self._send_json(HTTPStatus.OK, {"ok": True, "result": result})
            except Exception as exc:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "message": str(exc)})
            finally:
                REFRESH_STATE["running"] = False
                REFRESH_LOCK.release()
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "message": "Not found"})

    def log_message(self, format: str, *args: Any) -> None:
        # 保持终端输出清爽
        print(f"[Web] {self.address_string()} - {format % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="启动上饶户外优惠雷达本地看板")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址（默认 127.0.0.1）")
    parser.add_argument("--port", type=int, default=8787, help="监听端口（默认 8787）")
    args = parser.parse_args()

    if not DEFAULT_DATA_PATH.exists():
        run_pipeline(send_push=False, seed_only=True)

    server = ThreadingHTTPServer((args.host, args.port), RadarRequestHandler)
    url = f"http://{args.host}:{args.port}"
    print(f"🏔️ 上饶户外优惠雷达已启动: {url}")
    print("按 Ctrl+C 停止服务")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止服务。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
