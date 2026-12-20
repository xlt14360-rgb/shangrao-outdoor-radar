"""多通道免费推送模块：融合高颜值天气推荐 + 全国最新免票情报。"""

from __future__ import annotations

import datetime as dt
import json
import os
import smtplib
import ssl
import urllib.parse
import urllib.request
from email.mime.text import MIMEText
from typing import Any, Dict, List, Optional


def format_markdown_report(
    deals: List[Dict[str, Any]],
    top_spots: Optional[List[Dict[str, Any]]] = None,
    dashboard_url: str = "",
    origin_city: str = "上饶",
) -> str:
    today = dt.date.today().strftime("%Y-%m-%d")
    lines = [f"## 🏔️ 全国户外风光 & 优惠雷达 ({today})", ""]

    if top_spots:
        lines.append(f"### ✨ 近期高颜值+好天气推荐（从 {origin_city} 出发参考）")
        for idx, s in enumerate(top_spots, start=1):
            deal_tag = " · 🎫有免票/优惠" if s.get("has_deal") else ""
            lines.append(
                f"{idx}. **[{s.get('province')}] {s.get('name')}**（颜值 `{s.get('beauty_score')}分`{deal_tag}）"
            )
            lines.append(f"   - 天气：{s.get('weather_badge')} ｜ {s.get('phenomenon')}")
            lines.append(f"   - 距离：{s.get('travel_label')} ｜ 门票参考：{s.get('ticket_normal')}")
        lines.append("")

    if deals:
        lines.append(f"### 🎫 本次新发现 **{len(deals)}** 条景区优惠情报：")
        lines.append("")
        for idx, d in enumerate(deals, start=1):
            until = d.get("valid_until") or "见原文"
            lines.append(f"#### {idx}. [{d.get('province')}] {d.get('spot_name')} · `{d.get('deal_type')}`")
            lines.append(f"- **标题**：{d.get('title')}")
            lines.append(f"- **适用**：{d.get('audience')} ｜ **截止**：{until}")
            lines.append(f"- **避坑**：{d.get('hiking_tip')}")
            lines.append(f"- **原文**：[查看详情]({d.get('url')})")
            lines.append("")

    if dashboard_url:
        lines.append(f"👉 [打开交互看板（可自定义位置/半径/出行日期查全国天气）]({dashboard_url})")
    return "\n".join(lines)


def _post_json(url: str, payload: Dict[str, Any], timeout: int = 12) -> str:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def send_pushplus(token: str, title: str, markdown_body: str) -> str:
    return _post_json(
        "https://www.pushplus.plus/send",
        {
            "token": token,
            "title": title,
            "content": markdown_body,
            "template": "markdown",
        },
    )


def send_serverchan(sendkey: str, title: str, markdown_body: str) -> str:
    url = f"https://sctapi.ftqq.com/{sendkey}.send"
    data = urllib.parse.urlencode({"title": title, "desp": markdown_body}).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST")
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=12, context=ctx) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def send_feishu(webhook: str, title: str, markdown_body: str) -> str:
    return _post_json(
        webhook,
        {
            "msg_type": "interactive",
            "card": {
                "header": {"title": {"tag": "plain_text", "content": title}, "template": "green"},
                "elements": [{"tag": "markdown", "content": markdown_body}],
            },
        },
    )


def send_dingtalk(webhook: str, title: str, markdown_body: str) -> str:
    return _post_json(
        webhook,
        {
            "msg_type": "markdown",
            "msgtype": "markdown",
            "markdown": {"title": title, "text": markdown_body},
        },
    )


def send_wecom(webhook: str, markdown_body: str) -> str:
    return _post_json(
        webhook,
        {
            "msgtype": "markdown",
            "markdown": {"content": markdown_body[:4000]},
        },
    )


def send_email(subject: str, body: str) -> str:
    host = os.getenv("SMTP_HOST", "").strip()
    port = int(os.getenv("SMTP_PORT", "465"))
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASS", "").strip()
    to_addr = os.getenv("SMTP_TO", "").strip() or user

    msg = MIMEText(body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = user
    msg["To"] = to_addr

    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=15) as server:
            server.login(user, password)
            server.sendmail(user, [to_addr], msg.as_string())
    else:
        with smtplib.SMTP(host, port, timeout=15) as server:
            server.starttls()
            server.login(user, password)
            server.sendmail(user, [to_addr], msg.as_string())
    return "ok"


def notify_all(
    deals: List[Dict[str, Any]],
    config: Dict[str, Any],
    spots: Optional[List[Dict[str, Any]]] = None,
    dry_run: bool = False,
) -> Dict[str, Any]:
    push_cfg = config.get("push", {})
    min_score = int(push_cfg.get("min_score_to_push", 50))
    max_items = int(push_cfg.get("max_items_per_push", 10))
    top_n = int(push_cfg.get("include_top_beauty_spots", 5))
    radius_km = float(push_cfg.get("push_radius_km", 600))
    origin_city = str(config.get("home_city", "上饶"))

    selected_deals = [d for d in deals if d.get("status") != "expired" and int(d.get("score", 0)) >= min_score]
    selected_deals = selected_deals[:max_items]

    # 从距离出发地合适范围内选出颜值+天气最高的景点
    top_spots: List[Dict[str, Any]] = []
    if spots:
        near_spots = [s for s in spots if (s.get("distance_km") or 9999) <= radius_km]
        pool = near_spots if len(near_spots) >= top_n else spots
        top_spots = sorted(pool, key=lambda x: x.get("beauty_score", 0), reverse=True)[:top_n]

    if not selected_deals and not top_spots:
        return {"sent": False, "reason": "no_qualified_deals", "channels": {}}

    # 若 only_push_new 模式下没有新优惠且未强制推送，且只有常驻天气时也避免空转：
    # 如果有新优惠，或传入了 top_spots（比如 force_push / 周末提醒），则发送
    if not selected_deals:
        return {"sent": False, "reason": "no_new_deals", "channels": {}}

    dashboard_url = os.getenv("DASHBOARD_URL", "").strip()
    title = f"户外风光雷达：推荐 {len(top_spots)} 处绝美天气目的地 + {len(selected_deals)} 条新优惠"
    body = format_markdown_report(selected_deals, top_spots=top_spots, dashboard_url=dashboard_url, origin_city=origin_city)

    if dry_run:
        return {"sent": False, "reason": "dry_run", "preview": body, "channels": {}}

    results: Dict[str, str] = {}

    if token := os.getenv("PUSHPLUS_TOKEN", "").strip():
        try:
            results["pushplus"] = send_pushplus(token, title, body)[:120]
        except Exception as exc:
            results["pushplus"] = f"error: {exc}"

    if sc_key := os.getenv("SERVERCHAN_KEY", "").strip():
        try:
            results["serverchan"] = send_serverchan(sc_key, title, body)[:120]
        except Exception as exc:
            results["serverchan"] = f"error: {exc}"

    if feishu_url := os.getenv("FEISHU_WEBHOOK", "").strip():
        try:
            results["feishu"] = send_feishu(feishu_url, title, body)[:120]
        except Exception as exc:
            results["feishu"] = f"error: {exc}"

    if ding_url := os.getenv("DINGTALK_WEBHOOK", "").strip():
        try:
            results["dingtalk"] = send_dingtalk(ding_url, title, body)[:120]
        except Exception as exc:
            results["dingtalk"] = f"error: {exc}"

    if wecom_url := os.getenv("WECOM_WEBHOOK", "").strip():
        try:
            results["wecom"] = send_wecom(wecom_url, body)[:120]
        except Exception as exc:
            results["wecom"] = f"error: {exc}"

    if os.getenv("SMTP_HOST", "").strip() and os.getenv("SMTP_USER", "").strip() and os.getenv("SMTP_PASS", "").strip():
        try:
            results["email"] = send_email(title, body)
        except Exception as exc:
            results["email"] = f"error: {exc}"

    return {"sent": bool(results), "count": len(selected_deals), "channels": results}
