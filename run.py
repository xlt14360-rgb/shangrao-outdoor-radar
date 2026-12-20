#!/usr/bin/env python3
"""一键运行：拉取全国风光 14 天实时天气 + 采集最新免票优惠 -> 更新看板 -> 推送。"""

from __future__ import annotations

import argparse
import json
import sys

from radar.pipeline import run_pipeline


def main() -> int:
    parser = argparse.ArgumentParser(description="全国户外风光 & 优惠雷达")
    parser.add_argument("--no-push", action="store_true", help="仅采集更新数据，不触发推送")
    parser.add_argument("--dry-run", action="store_true", help="预览推送内容但不实际发送")
    parser.add_argument("--seed-only", action="store_true", help="仅生成/刷新内置全国景区底库（离线测试用）")
    parser.add_argument("--force-push", action="store_true", help="忽略增量限制，强制推送高颜值+优惠报告")
    args = parser.parse_args()

    result = run_pipeline(
        send_push=not args.no_push,
        dry_run_push=args.dry_run,
        seed_only=args.seed_only,
        force_push=args.force_push,
    )

    stats = result["stats"]
    w_ok = stats.get("weather", {}).get("spots_ok", 0)
    print(f"[完成] 更新时间: {result['updated_at']}")
    print(
        f"[风光] 全国收录 {stats.get('spots_total', 0)} 处自然风光 | "
        f"气象已更新 {w_ok} 处 | 90分+绝佳窗口 {stats.get('high_beauty', 0)} 处 | "
        f"云海高概率 {stats.get('cloud_sea', 0)} 处"
    )
    print(
        f"[优惠] 总计 {stats['total']} 条 | 有效 {stats['active']} 条 | "
        f"免票 {stats['free_deals']} 条 | 本次新增 {result['new_deals_count']} 条"
    )
    fetch_info = stats.get("fetch", {})
    if fetch_info.get("errors"):
        print(f"[提示] 部分抓取源异常 ({len(fetch_info['errors'])} 条)，示例: {fetch_info['errors'][0]}")

    push = result["push"]
    if args.dry_run and push.get("preview"):
        print("\n--- 推送内容预览 ---")
        print(push["preview"])
        print("--------------------")
    else:
        print(f"[推送] {json.dumps(push, ensure_ascii=False)}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
