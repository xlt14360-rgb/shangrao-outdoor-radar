"""双引擎解析器：优先调用 OpenAI 兼容大模型做精准结构化提取，无 Key 时自动降级为本地规则引擎。"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import ssl
import urllib.request
from typing import Any, Dict, List, Optional

from .collector import RawArticle
from .geo_db import infer_geo_and_tips, is_far_destination


def make_deal_id(title: str, url: str) -> str:
    norm = re.sub(r"[\W_]+", "", title.lower())[:40]
    raw = f"{norm}|{url.split('?')[0]}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]


def _detect_deal_type(text: str) -> str:
    if any(k in text for k in ("高铁票", "票根", "动车票", "凭火车票", "凭机票")):
        return "高铁票根"
    if any(k in text for k in ("免大门票", "免门票", "免首道门票", "免费游", "免费开放", "0元门票", "免票")):
        if any(k in text for k in ("生肖", "属", "姓", "生日", "学生", "教师", "市民", "户籍", "居民")):
            return "特定人群免票"
        return "首道免票"
    if any(k in text for k in ("消费券", "补贴", "满减", "惠民券")):
        return "文旅消费券"
    if any(k in text for k in ("半价", "5折", "五折", "打折", "特惠", "淡季")):
        return "淡季/折扣"
    return "门票优惠"


def _detect_audience(text: str) -> str:
    tags = []
    if any(k in text for k in ("全国游客", "全球游客", "所有游客", "面向全国", "全民")):
        tags.append("全国游客")
    if "江西" in text and any(k in text for k in ("江西人", "江西居民", "江西户籍", "江西游客", "本省")):
        tags.append("江西居民")
    if "上饶" in text and any(k in text for k in ("上饶市民", "上饶居民", "上饶人", "本地市民")):
        tags.append("上饶市民")
    for other_loc in ("安徽人", "深圳居民", "深圳人", "上海市民", "浙江人", "福建人", "江苏人"):
        if other_loc in text:
            tags.append(f"仅限{other_loc}（注意核对）")
    if any(k in text for k in ("高铁票", "动车票", "票根")):
        tags.append("凭高铁/交通票根")
    if any(k in text for k in ("学生", "大学生", "青少年", "18周岁", "高考", "中考", "秋假")):
        tags.append("学生/青少年")
    if any(k in text for k in ("属", "生肖", "姓", "生日")):
        tags.append("特定生肖/姓氏/生日")
    if any(k in text for k in ("背诵", "诗词")):
        tags.append("背诵诗词免票")
    if not tags:
        return "详见原文公告（多为全国或指定省市游客）"
    return " / ".join(tags)


def _extract_valid_until(text: str, published_at: str) -> Optional[str]:
    """尝试从中文政策文案中提取优惠截止日期（YYYY-MM-DD）。"""
    try:
        pub_year = int(published_at[:4])
    except Exception:
        pub_year = dt.date.today().year

    # 匹配 "至2026年12月31日" / "到2027年3月31日" / "2026.12.31"
    m = re.search(r"(?:至|到|截止(?:到|至)?|—|-|~)\s*(202\d)[年./-](\d{1,2})[月./-](\d{1,2})", text)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"

    # 匹配 "至12月31日" / "到3月底"
    m2 = re.search(r"(?:至|到|截止(?:到|至)?|—|-|~)\s*(\d{1,2})月(\d{1,2})日", text)
    if m2:
        mo, d = int(m2.group(1)), int(m2.group(2))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            year = pub_year
            try:
                pub_month = int(published_at[5:7])
                if mo < pub_month - 1:
                    year += 1
            except Exception:
                pass
            return f"{year:04d}-{mo:02d}-{d:02d}"

    # 匹配 "2026年全年" / "全年免门票"
    m3 = re.search(r"(202\d)年?全年", text)
    if m3:
        return f"{int(m3.group(1)):04d}-12-31"
    if "全年" in text:
        return f"{pub_year:04d}-12-31"

    return None


def _score_deal(
    text: str,
    deal_type: str,
    geo: Dict[str, Any],
    config: Dict[str, Any],
    published_at: str,
) -> int:
    score = 35
    if deal_type in ("首道免票", "高铁票根"):
        score += 30
    elif deal_type in ("特定人群免票", "文旅消费券"):
        score += 20
    else:
        score += 12

    if geo.get("matched_spots"):
        score += 18

    hsr = geo.get("hsr_hours")
    if isinstance(hsr, (int, float)):
        if hsr <= 1.5:
            score += 18
        elif hsr <= 3.0:
            score += 12
        elif hsr <= 4.5:
            score += 6
        else:
            score -= 8

    outdoor_hits = sum(1 for kw in config.get("outdoor_bonus_keywords", []) if kw in text)
    score += min(outdoor_hits * 5, 15)

    # 仅限外省户籍或仅限青少年秋假的活动对普通江西成年户外人实用性略低，适当降权
    if any(k in text for k in ("安徽人", "深圳居民", "深圳人", "上海市民", "18周岁以下")):
        score -= 18

    try:
        pub_date = dt.date.fromisoformat(published_at)
        age = (dt.date.today() - pub_date).days
        if age <= 7:
            score += 8
        elif age <= 21:
            score += 4
    except Exception:
        pass

    return max(0, min(100, score))


def parse_with_rules(articles: List[RawArticle], config: Dict[str, Any]) -> List[Dict[str, Any]]:
    """零依赖规则解析引擎。"""
    include_kws = config.get("include_keywords", [])
    exclude_kws = config.get("exclude_keywords", [])
    target_provs = set(config.get("target_provinces", []))
    max_hsr = float(config.get("max_hsr_hours", 4.5))

    deals: List[Dict[str, Any]] = []
    for art in articles:
        combined = f"{art.title} {art.summary}"

        # 排除明显不相关或负面新闻
        if any(bad in combined for bad in exclude_kws):
            continue

        # 排除目的地远离上饶高铁圈的省份（如“江西人游新疆免票”）
        if is_far_destination(art.title):
            continue

        # 必须命中至少一个优惠词
        if not any(kw in combined for kw in include_kws):
            continue

        geo = infer_geo_and_tips(combined)
        province = str(geo["province"])
        hsr_hours = geo["hsr_hours"]

        # 过滤太远的非目标省份
        if target_provs and province not in target_provs and province != "周边/跨省":
            continue
        if isinstance(hsr_hours, (int, float)) and hsr_hours > max_hsr + 1.0:
            continue

        deal_type = _detect_deal_type(combined)
        audience = _detect_audience(combined)
        valid_until = _extract_valid_until(combined, art.published_at)
        score = _score_deal(combined, deal_type, geo, config, art.published_at)

        spots = geo["matched_spots"]
        spot_name = " / ".join(spots[:3]) if spots else f"{geo['city']}自然景区/文旅优惠"
        outdoor_match = bool(spots) or any(kw in combined for kw in config.get("outdoor_bonus_keywords", []))

        deals.append(
            {
                "id": make_deal_id(art.title, art.url),
                "spot_name": spot_name,
                "title": art.title,
                "summary": art.summary or art.title,
                "province": province,
                "city": geo["city"],
                "hsr_hours": hsr_hours,
                "hsr_label": geo["hsr_label"],
                "category": geo["category"],
                "deal_type": deal_type,
                "audience": audience,
                "valid_until": valid_until,
                "hiking_tip": geo["hiking_tip"],
                "outdoor_friendly": outdoor_match,
                "score": score,
                "source": art.source,
                "url": art.url,
                "published_at": art.published_at,
                "source_type": "live",
                "parser": "rules",
            }
        )

    return deals


def _call_openai_compatible_llm(
    batch: List[Dict[str, Any]],
    api_key: str,
    base_url: str,
    model: str,
) -> Optional[List[Dict[str, Any]]]:
    endpoint = base_url.rstrip("/") + "/chat/completions"
    system_prompt = (
        "你是一位居住在江西上饶的资深户外省钱旅游助手。"
        "用户预算有限，喜欢自然风光（山岳、峡谷、森林、古道徒步），常从上饶坐高铁出发。"
        "请审核以下候选新闻，剔除：游乐园/商业演出/辟谣/事故/与门票优惠无关的内容/明显过期的旧闻。"
        "对保留的条目，返回严格 JSON 数组，每条包含字段：\n"
        "- id (原样返回)\n"
        "- keep (true/false)\n"
        "- spot_name (景区简称，如'江郎山'、'武夷山'、'江西多地景区')\n"
        "- deal_type (枚举之一: '首道免票', '高铁票根', '特定人群免票', '文旅消费券', '淡季/折扣', '门票优惠')\n"
        "- audience (简明适用人群，如'全国游客'、'江西居民'、'凭高铁票')\n"
        "- summary (50字以内精炼优惠要点)\n"
        "- valid_until (YYYY-MM-DD 格式，文中未提及则填 null)\n"
        "- hiking_tip (户外省钱避坑提醒，重点指出景交车/索道/预约要求，45字以内)\n"
        "- outdoor_friendly (true/false，是否属于自然风光/户外徒步类)\n"
        "- score (0-100整数，综合性价比、自然风光程度与上饶出发便利度)\n"
        "只输出纯 JSON 数组，不要输出 markdown 代码块或其他解释。"
    )
    user_payload = json.dumps(batch, ensure_ascii=False)
    body = json.dumps(
        {
            "model": model,
            "temperature": 0.1,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_payload},
            ],
        },
        ensure_ascii=False,
    ).encode("utf-8")

    req = urllib.request.Request(
        endpoint,
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=45, context=ctx) as resp:
        raw = json.loads(resp.read().decode("utf-8"))

    content = raw["choices"][0]["message"]["content"].strip()
    # 兼容模型偶尔带 ```json 包裹的情况
    content = re.sub(r"^```(?:json)?\s*", "", content)
    content = re.sub(r"\s*```$", "", content)
    parsed = json.loads(content)
    return parsed if isinstance(parsed, list) else None


def refine_with_llm(deals: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """如果环境变量配置了 LLM_API_KEY，则用大模型做精炼和二次过滤；否则原样返回。"""
    api_key = os.getenv("LLM_API_KEY", "").strip()
    if not api_key or not deals:
        return deals

    base_url = os.getenv("LLM_BASE_URL", "https://api.deepseek.com/v1").strip()
    model = os.getenv("LLM_MODEL", "deepseek-chat").strip()

    refined: List[Dict[str, Any]] = []
    batch_size = 15
    for i in range(0, len(deals), batch_size):
        chunk = deals[i : i + batch_size]
        mini_input = [
            {
                "id": d["id"],
                "title": d["title"],
                "summary": d["summary"],
                "province": d["province"],
                "city": d["city"],
                "published_at": d["published_at"],
            }
            for d in chunk
        ]
        try:
            llm_results = _call_openai_compatible_llm(mini_input, api_key, base_url, model)
            if not llm_results:
                refined.extend(chunk)
                continue
            by_id = {str(item.get("id")): item for item in llm_results if isinstance(item, dict)}
            for d in chunk:
                res = by_id.get(d["id"])
                if not res:
                    refined.append(d)
                    continue
                if res.get("keep") is False:
                    continue
                updated = dict(d)
                for field in ("spot_name", "deal_type", "audience", "summary", "valid_until", "hiking_tip"):
                    if res.get(field) is not None:
                        updated[field] = res[field]
                if isinstance(res.get("outdoor_friendly"), bool):
                    updated["outdoor_friendly"] = res["outdoor_friendly"]
                if isinstance(res.get("score"), (int, float)):
                    updated["score"] = max(0, min(100, int(res["score"])))
                updated["parser"] = f"llm:{model}"
                refined.append(updated)
        except Exception as exc:
            print(f"[LLM Warning] Batch {i // batch_size + 1} fallback to rules: {exc}")
            refined.extend(chunk)

    return refined


def parse_articles(articles: List[RawArticle], config: Dict[str, Any]) -> List[Dict[str, Any]]:
    """先用规则快速初筛并补齐上饶地理信息，如有 LLM Key 再做智能精炼。"""
    rule_deals = parse_with_rules(articles, config)
    return refine_with_llm(rule_deals)
