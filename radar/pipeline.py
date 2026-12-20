"""主调度流水线：采集全国优惠 + 拉取全国景点 14 天实时天气 -> 合并保存 -> 推送。"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict

from .collector import fetch_all_sources
from .geo_db import SCENIC_SPOTS_DB
from .notifier import notify_all
from .parser import parse_articles
from .storage import merge_and_save_deals
from .trails_db import TRAILS_DB
from .weather import fetch_batch_weather


ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG_PATH = ROOT_DIR / "config.json"
DEFAULT_DATA_PATH = ROOT_DIR / "docs" / "data" / "deals.json"


def load_dotenv(env_path: Path | None = None) -> None:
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
    """执行一次完整的全国优惠采集 + 气象拉取 + 入库与推送流程。"""
    load_dotenv()
    config = load_config(config_path)
    out_path = data_path or DEFAULT_DATA_PATH
    origin_city = str(config.get("home_city", "上饶"))

    if seed_only:
        fetch_stats = {"mode": "seed_only", "raw_count": 0, "errors": []}
        parsed_deals = []
        weather_by_id = {}
        weather_stats = {"mode": "seed_only", "spots_ok": 0}
    else:
        raw_articles, fetch_stats = fetch_all_sources(config)
        parsed_deals = parse_articles(raw_articles, config)
        weather_by_id, weather_stats = fetch_batch_weather(SCENIC_SPOTS_DB + TRAILS_DB, forecast_days=14)

    store, newly_added = merge_and_save_deals(
        data_path=out_path,
        incoming_deals=parsed_deals,
        fetch_stats=fetch_stats,
        weather_by_id=weather_by_id,
        weather_stats=weather_stats,
        origin_city=origin_city,
    )

    push_cfg = config.get("push", {})
    only_new = bool(push_cfg.get("only_push_new", True)) and not force_push
    to_push = newly_added if only_new else [d for d in store["deals"] if d.get("status") != "expired"]

    push_result: Dict[str, Any] = {"sent": False, "reason": "push_disabled"}
    if send_push:
        push_result = notify_all(to_push, config, spots=store.get("spots"), dry_run=dry_run_push)

    return {
        "updated_at": store["updated_at"],
        "stats": store["stats"],
        "new_deals_count": len(newly_added),
        "push": push_result,
        "data_path": str(out_path),
    }
