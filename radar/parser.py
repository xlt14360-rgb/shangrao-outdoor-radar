"""全国优惠解析器：优先调用 OpenAI 兼容大模型精炼，无 Key 时自动使用本地规则引擎。"""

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
from .geo_db import infer_geo_and_tips


def make_deal_id(title: str, url: str) -> str:
    norm = re.sub(r"[\W_]+", "", title.lower())[:40]
    raw = f"{norm}|{url.split('?')[0]}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]


CLOSURE_ALERT_KEYWORDS = (
    "封山", "闭园", "暂停开放", "临时关闭", "暂停接待", "暂不开放",
    "暂停对外开放", "护林防火", "封山育林", "禁止进入", "索道停运", "暂停营业",
)

ANNUAL_CARD_KEYWORDS = (
    "文旅年卡", "旅游年卡", "一卡通", "惠民卡", "惠民年卡", "公园年卡", "畅游卡", "文旅卡", "年卡",
)

MUSEUM_CULTURE_KEYWORDS = (
    "博物馆", "博物院", "美术馆", "纪念馆", "遗址", "石窟", "大足石刻", "三星堆",
    "故宫", "上博", "陕历博", "南博", "省博", "应县木塔", "晋祠", "小西天",
    "佛光寺", "三孔", "圆明园", "明十三陵", "特展", "文化遗产日", "博物馆日", "古建", "文博",
)


def _detect_deal_type(text: str) -> str:
    if any(k in text for k in CLOSURE_ALERT_KEYWORDS):
        return "封山/管控"
    if any(k in text for k in ANNUAL_CARD_KEYWORDS):
        return "文旅年卡"
    if any(k in text for k in MUSEUM_CULTURE_KEYWORDS):
        return "博物馆·人文"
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
    for other_loc in ("安徽人", "深圳居民", "深圳人", "上海市民", "浙江人", "福建人", "江苏人", "山东人"):
        if other_loc in text:
            tags.append(f"限{other_loc}（注意核对）")
    if any(k in text for k in ("高铁票", "动车票", "票根")):
        tags.append("凭高铁/交通票根")
    if any(k in text for k in ("学生", "大学生", "青少年", "18周岁", "高考", "中考", "秋假")):
        tags.append("学生/青少年")
    if any(k in text for k in ("属", "生肖", "姓", "生日")):
        tags.append("特定生肖/姓氏/生日")
    if any(k in text for k in ("背诵", "诗词")):
        tags.append("背诵诗词免票")
    if not tags:
        return "详见原文公告（多为全国或指定人群）"
    return " / ".join(tags)


def _extract_valid_until(text: str, published_at: str) -> Optional[str]:
    try:
        pub_year = int(published_at[:4])
    except Exception:
        pub_year = dt.date.today().year

    m = re.search(r"(?:至|到|截止(?:到|至)?|—|-|~)\s*(202\d)[年./-](\d{1,2})[月./-](\d{1,2})", text)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"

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
    score = 40
    if deal_type == "封山/管控":
        score += 32
    elif deal_type in ("首道免票", "高铁票根"):
        score += 30
    elif deal_type == "文旅年卡":
        score += 26
    elif deal_type in ("特定人群免票", "文旅消费券", "博物馆·人文"):
        score += 22
    else:
        score += 12

    if geo.get("matched_spots"):
        score += 18

    outdoor_hits = sum(1 for kw in config.get("outdoor_bonus_keywords", []) if kw in text)
    score += min(outdoor_hits * 5, 15)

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
    """零依赖规则解析引擎（支持全国景区与跨省定位）。"""
    include_kws = config.get("include_keywords", [])
    alert_kws = config.get("alert_keywords", list(CLOSURE_ALERT_KEYWORDS))
    exclude_kws = config.get("exclude_keywords", [])
    target_provs = set(config.get("target_provinces", []))
    origin_city = str(config.get("home_city", "上饶"))

    deals: List[Dict[str, Any]] = []
    for art in articles:
        combined = f"{art.title} {art.summary}"

        if any(bad in combined for bad in exclude_kws):
            continue
        is_alert_hit = any(kw in combined for kw in alert_kws)
        if not is_alert_hit and not any(kw in combined for kw in include_kws):
            continue

        geo = infer_geo_and_tips(combined, origin_city=origin_city)
        province = str(geo["province"])

        if target_provs and province not in target_provs and province != "全国/跨省":
            continue

        deal_type = _detect_deal_type(combined)
        audience = "出行前务必核实开放状态" if deal_type == "封山/管控" else _detect_audience(combined)
        valid_until = _extract_valid_until(combined, art.published_at)
        score = _score_deal(combined, deal_type, geo, config, art.published_at)

        spots = geo["matched_spots"]
        if spots:
            spot_name = " / ".join(spots[:3])
        elif deal_type == "封山/管控":
            spot_name = f"{geo['city']}景区/山林管控通告"
        elif deal_type == "文旅年卡":
            spot_name = f"{province}文旅年卡/一卡通"
        elif deal_type == "博物馆·人文":
            spot_name = f"{geo['city']}博物馆/人文遗产"
        else:
            spot_name = f"{geo['city']}自然景区/文旅优惠"
        outdoor_match = bool(spots) or any(kw in combined for kw in config.get("outdoor_bonus_keywords", []))

        deals.append(
            {
                "id": make_deal_id(art.title, art.url),
                "spot_name": spot_name,
                "matched_spot_ids": geo["matched_spot_ids"],
                "title": art.title,
                "summary": art.summary or art.title,
                "province": province,
                "region": geo["region"],
                "city": geo["city"],
                "lat": geo["lat"],
                "lon": geo["lon"],
                "distance_km": geo["distance_km"],
                "travel_label": geo["travel_label"],
                "category": geo["category"],
                "deal_type": deal_type,
                "is_alert": deal_type == "封山/管控",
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
        "你是一位资深户外自然风光与旅行助手。"
        "请审核以下全国景区优惠候选新闻，剔除：游乐园/商业演出/辟谣/事故/与门票优惠无关的内容/明显过期的旧闻。"
        "对保留的条目，返回严格 JSON 数组，每条包含字段：\n"
        "- id (原样返回)\n"
        "- keep (true/false)\n"
        "- spot_name (景区简称)\n"
        "- deal_type (枚举之一: '首道免票', '高铁票根', '特定人群免票', '文旅消费券', '淡季/折扣', '门票优惠')\n"
        "- audience (简明适用人群)\n"
        "- summary (50字以内精炼优惠要点)\n"
        "- valid_until (YYYY-MM-DD 格式，文中未提及则填 null)\n"
        "- hiking_tip (户外省钱避坑提醒，45字以内)\n"
        "- outdoor_friendly (true/false，是否属于自然风光/户外徒步类)\n"
        "- score (0-100整数，综合自然风光颜值与优惠力度)\n"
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
    content = re.sub(r"^```(?:json)?\s*", "", content)
    content = re.sub(r"\s*```$", "", content)
    parsed = json.loads(content)
    return parsed if isinstance(parsed, list) else None


def refine_with_llm(deals: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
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
    rule_deals = parse_with_rules(articles, config)
    return refine_with_llm(rule_deals)
