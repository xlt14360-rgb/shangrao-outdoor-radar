#!/usr/bin/env python3
"""一键运行：采集上饶周边户外景点优惠 -> 更新看板数据 -> 推送新发现。"""

from __future__ import annotations

import argparse
import json
import sys

from radar.pipeline import run_pipeline


def main() -> int:
    parser = argparse.ArgumentParser(description="上饶出发 · 户外景点优惠雷达")
    parser.add_argument("--no-push", action="store_true", help="仅采集更新数据，不触发推送")
    parser.add_argument("--dry-run", action="store_true", help="预览推送内容但不实际发送")
    parser.add_argument("--seed-only", action="store_true", help="仅生成/刷新内置常驻政策底库（离线测试用）")
    parser.add_argument("--force-push", action="store_true", help="忽略增量限制，强制推送当前高分优惠（用于测试推送渠道）")
    args = parser.parse_args()

    result = run_pipeline(
        send_push=not args.no_push,
        dry_run_push=args.dry_run,
        seed_only=args.seed_only,
        force_push=args.force_push,
    )

    stats = result["stats"]
    print(f"[完成] 更新时间: {result['updated_at']}")
    print(
        f"[统计] 总计 {stats['total']} 条 | 有效 {stats['active']} 条 | "
        f"免票 {stats['free_deals']} 条 | 2小时高铁圈 {stats['within_2h']} 条 | "
        f"本次新增 {result['new_deals_count']} 条"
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
