"""主调度流水线：加载配置 -> 采集 -> 解析 -> 合并保存 -> 推送。"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict

from .collector import fetch_all_sources
from .notifier import notify_all
from .parser import parse_articles
from .storage import merge_and_save_deals


ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG_PATH = ROOT_DIR / "config.json"
DEFAULT_DATA_PATH = ROOT_DIR / "docs" / "data" / "deals.json"


def load_dotenv(env_path: Path | None = None) -> None:
    """零依赖加载项目根目录的 .env 文件（不覆盖已有环境变量）。"""
    path = env_path or (ROOT_DIR / ".env")
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def load_config(config_path: Path | None = None) -> Dict[str, Any]:
    path = config_path or DEFAULT_CONFIG_PATH
    return json.loads(path.read_text(encoding="utf-8"))


def run_pipeline(
    config_path: Path | None = None,
    data_path: Path | None = None,
    send_push: bool = True,
    dry_run_push: bool = False,
    seed_only: bool = False,
    force_push: bool = False,
) -> Dict[str, Any]:
    """执行一次完整的采集、解析、入库与推送流程。"""
    load_dotenv()
    config = load_config(config_path)
    out_path = data_path or DEFAULT_DATA_PATH

    if seed_only:
        raw_articles = []
        fetch_stats = {"mode": "seed_only", "raw_count": 0, "errors": []}
        parsed_deals = []
    else:
        raw_articles, fetch_stats = fetch_all_sources(config)
        parsed_deals = parse_articles(raw_articles, config)

    store, newly_added = merge_and_save_deals(
        data_path=out_path,
        incoming_deals=parsed_deals,
        fetch_stats=fetch_stats,
    )

    push_cfg = config.get("push", {})
    only_new = bool(push_cfg.get("only_push_new", True)) and not force_push
    to_push = newly_added if only_new else [d for d in store["deals"] if d.get("status") != "expired"]

    push_result: Dict[str, Any] = {"sent": False, "reason": "push_disabled"}
    if send_push:
        push_result = notify_all(to_push, config, dry_run=dry_run_push)

    return {
        "updated_at": store["updated_at"],
        "stats": store["stats"],
        "new_deals_count": len(newly_added),
        "push": push_result,
        "data_path": str(out_path),
    }
