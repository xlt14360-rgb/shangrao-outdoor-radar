"""多通道免费推送模块：支持微信(PushPlus/Server酱)、飞书、钉钉、企业微信、Email。"""

from __future__ import annotations

import datetime as dt
import json
import os
import smtplib
import ssl
import urllib.parse
import urllib.request
from email.mime.text import MIMEText
from typing import Any, Dict, List


def format_markdown_report(deals: List[Dict[str, Any]], dashboard_url: str = "") -> str:
    today = dt.date.today().strftime("%Y-%m-%d")
    lines = [f"## 🏔️ 上饶出发·户外优惠雷达 ({today})", ""]
    lines.append(f"本次新发现 **{len(deals)}** 条高性价比自然风光/门票优惠：")
    lines.append("")

    for idx, d in enumerate(deals, start=1):
        hsr = d.get("hsr_label") or "高铁待查"
        until = d.get("valid_until") or "见原文"
        lines.append(f"### {idx}. [{d.get('province')}] {d.get('spot_name')} · `{d.get('deal_type')}`")
        lines.append(f"- **标题**：{d.get('title')}")
        lines.append(f"- **上饶出发**：{hsr} ｜ **截止**：{until}")
        lines.append(f"- **适用人群**：{d.get('audience')}")
        lines.append(f"- **户外避坑**：{d.get('hiking_tip')}")
        lines.append(f"- **原文链接**：[查看详情]({d.get('url')})")
        lines.append("")

    if dashboard_url:
        lines.append(f"👉 [打开完整网页看板（支持筛选与收藏）]({dashboard_url})")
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


def notify_all(deals: List[Dict[str, Any]], config: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """根据环境变量中已配置的渠道自动推送，未配置的静默跳过。"""
    push_cfg = config.get("push", {})
    min_score = int(push_cfg.get("min_score_to_push", 50))
    max_items = int(push_cfg.get("max_items_per_push", 12))

    selected = [d for d in deals if d.get("status") != "expired" and int(d.get("score", 0)) >= min_score]
    selected = selected[:max_items]

    if not selected:
        return {"sent": False, "reason": "no_qualified_deals", "channels": {}}

    dashboard_url = os.getenv("DASHBOARD_URL", "").strip()
    title = f"上饶户外优惠雷达：新发现 {len(selected)} 条景区免票/优惠"
    body = format_markdown_report(selected, dashboard_url=dashboard_url)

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

    return {"sent": bool(results), "count": len(selected), "channels": results}
