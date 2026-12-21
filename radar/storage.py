"""数据合并、全国高颜值景点天气装配、去重与输出。"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .geo_db import (
    ORIGIN_CITIES,
    PROVINCE_TO_REGION,
    SCENIC_SPOTS_DB,
    estimate_travel_label,
    export_frontend_cities,
    haversine_km,
)
from .trails_db import TRAILS_DB
from .weather import evaluate_scenic_window


CURATED_BASE_DEALS: List[Dict[str, Any]] = [
    {
        "id": "curated-quzhou-free",
        "spot_name": "江郎山 / 浮盖山 / 仙霞关（衢州14大核心景区）",
        "matched_spot_ids": ["spot-jianglangshan", "spot-fugaishan"],
        "title": "全球免费游衢州：每年11-12月、1-3月（不含春节）免首道大门票",
        "summary": "面向全球游客免14个核心景区首道大门票！江郎山（5A丹霞）、浮盖山（钻洞攀岩）、仙霞关古道免票。",
        "province": "浙江",
        "region": "华东",
        "city": "衢州",
        "lat": 28.5260,
        "lon": 118.5562,
        "category": "丹霞名山/古道徒步",
        "deal_type": "首道免票",
        "audience": "全球游客（需提前实名预约）",
        "valid_until": "2027-03-31",
        "hiking_tip": "江郎山可徒步省景交车(约15元)；浮盖山几乎无强制二次消费。通过「衢州文旅/游浙里」预约。",
        "outdoor_friendly": True,
        "score": 98,
        "source": "衢州文旅常驻政策",
        "url": "https://www.bing.com/search?q=%E5%85%A8%E7%90%83%E5%85%8D%E8%B4%B9%E6%B8%B8%E8%A1%A2%E5%B7%9E+%E9%A2%84%E7%BA%A6",
        "published_at": "2026-12-01",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-wuyishan-free",
        "spot_name": "武夷山",
        "matched_spot_ids": ["spot-wuyishan"],
        "title": "武夷山主景区2026年全年对全国游客免大门票",
        "summary": "2026全年免主景区大门票，徒步大红袍-水帘洞岩骨花香漫游道风景绝美。",
        "province": "福建",
        "region": "华东",
        "city": "武夷山",
        "lat": 27.6525,
        "lon": 117.9562,
        "category": "丹霞山岳/徒步",
        "deal_type": "首道免票",
        "audience": "全国游客（官方小程序实名预约）",
        "valid_until": "2026-12-31",
        "hiking_tip": "观光车(70~95元)和九曲溪竹筏(130元)需另买；只走岩骨花香道+天游峰可不坐竹筏省130元。",
        "outdoor_friendly": True,
        "score": 96,
        "source": "武夷山景区政策",
        "url": "https://www.bing.com/search?q=%E6%AD%A6%E5%A4%B7%E5%B1%B1+2026+%E5%85%8D%E9%97%A8%E7%A5%A8+%E9%A2%84%E7%BA%A6",
        "published_at": "2026-12-01",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-tibet-winter",
        "spot_name": "林芝南迦巴瓦（索松村）等西藏A级景区",
        "matched_spot_ids": ["spot-linzhi"],
        "title": "冬游西藏：每年秋冬季至次年3月多家A级自然景区免门票",
        "summary": "冬游西藏期间，巴松措、雅鲁藏布大峡谷等多数国有A级景区免门票，且冬季看南迦巴瓦日照金山晴天率全年最高。",
        "province": "西藏",
        "region": "西南",
        "city": "林芝",
        "lat": 29.5550,
        "lon": 94.9150,
        "category": "雪山冰川",
        "deal_type": "首道免票",
        "audience": "全国游客",
        "valid_until": "2027-03-15",
        "hiking_tip": "关注当年冬游西藏具体通告；林芝海拔较低不易高反，适合冬季蹲守雪山。",
        "outdoor_friendly": True,
        "score": 95,
        "source": "西藏文旅常驻惠民",
        "url": "https://www.bing.com/search?q=%E5%86%AC%E6%B8%B8%E8%A5%BF%E8%97%8F+%E5%85%8D%E9%97%A8%E7%A5%A8",
        "published_at": "2026-12-01",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-jiuzhaigou-offseason",
        "spot_name": "九寨沟",
        "matched_spot_ids": ["spot-jiuzhaigou"],
        "title": "九寨沟冬季淡季门票半价（80元）+ 蓝冰海子奇观",
        "summary": "每年11月中旬至次年3月底执行淡季门票80元（旺季190元），人少清静，晴天海子依然湛蓝配雪景。",
        "province": "四川",
        "region": "西南",
        "city": "成都",
        "lat": 33.2600,
        "lon": 103.9180,
        "category": "湖泊森林",
        "deal_type": "淡季/折扣",
        "audience": "全国游客",
        "valid_until": "2027-03-31",
        "hiking_tip": "观光车淡季80元，木栈道平缓可大量徒步，冬季注意防滑保暖。",
        "outdoor_friendly": True,
        "score": 92,
        "source": "九寨沟淡季政策",
        "url": "https://www.bing.com/search?q=%E4%B9%9D%E5%AF%A8%E6%B2%9F+%E6%B7%A1%E5%AD%A3%E9%97%A8%E7%A5%A8",
        "published_at": "2026-12-01",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-jiangxi-voucher",
        "spot_name": "江西核心景区（三清山 / 龟峰 / 武功山 / 庐山 / 明月山）",
        "matched_spot_ids": ["spot-sanqingshan", "spot-guifeng", "spot-wugongshan", "spot-lushan", "spot-mingyueshan"],
        "title": "江西文旅消费券与冬季淡季票价联动补贴",
        "summary": "关注「游江西」、云闪付及美团/携程的江西文旅消费券，叠加淡季低价票可省30~50元；3月庐山常有免票季。",
        "province": "江西",
        "region": "华东",
        "city": "上饶",
        "lat": 28.4549,
        "lon": 117.9434,
        "category": "名山综合户外",
        "deal_type": "文旅消费券",
        "audience": "全国游客 / 江西本地居民",
        "valid_until": None,
        "hiking_tip": "龟峰/武功山/明月山均可徒步省索道费；出发前先在「游江西」查最新通告。",
        "outdoor_friendly": True,
        "score": 86,
        "source": "江西文旅惠民参考",
        "url": "https://www.bing.com/search?q=%E6%B1%9F%E8%A5%BF+%E6%96%87%E6%97%85%E6%B6%88%E8%B4%B9%E5%88%B8",
        "published_at": "2026-12-10",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-jiangxi-annual-card",
        "spot_name": "江西文旅一卡通（覆三清山/武功山/庐山等部分景区）",
        "matched_spot_ids": ["spot-sanqingshan", "spot-wugongshan", "spot-guifeng", "spot-mingyueshan"],
        "title": "江西文旅一卡通 / 上饶旅游年卡：一年内畅游省内数十家热门景区",
        "summary": "约 199 元左右即可一年内多次免首道大门票游玩省内数十家合作景区（部分 5A 景区节假日或限次，以当期「江西文旅一卡通」小程序权益清单为准），去 2~3 次即回本。",
        "province": "江西",
        "region": "华东",
        "city": "上饶",
        "lat": 28.4549,
        "lon": 117.9434,
        "category": "文旅年卡",
        "deal_type": "文旅年卡",
        "is_alert": False,
        "audience": "全国游客（实名制激活）",
        "valid_until": None,
        "hiking_tip": "购卡前核对当期是否包含目标 5A 景区及预约规则；索道与景交车通常不含。",
        "outdoor_friendly": True,
        "score": 90,
        "source": "文旅年卡常驻参考",
        "url": "https://www.bing.com/search?q=%E6%B1%9F%E8%A5%BF%E6%96%87%E6%97%85%E4%B8%80%E5%8D%A1%E9%80%9A+%E6%99%AF%E5%8C%BA%E5%90%8D%E5%8D%95",
        "published_at": "2026-12-20",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-yangtze-annual-card",
        "spot_name": "长三角 / 浙江诗画文旅惠民卡",
        "matched_spot_ids": [],
        "title": "长三角 / 浙江诗画文旅惠民卡：跨省高频出游高性价比年卡参考",
        "summary": "面向江浙沪皖高频短途游玩家，覆盖多地古镇、森林公园与人文场馆，常有官方补贴或平台满减活动，购买前核对当年合作景区名录。",
        "province": "浙江",
        "region": "华东",
        "city": "杭州",
        "lat": 30.2741,
        "lon": 120.1551,
        "category": "文旅年卡",
        "deal_type": "文旅年卡",
        "is_alert": False,
        "audience": "全国游客 / 长三角高频玩家",
        "valid_until": None,
        "hiking_tip": "对比「锦绣江山全国年卡」与本地惠民卡覆盖重叠度再入手，避免重复买。",
        "outdoor_friendly": True,
        "score": 86,
        "source": "文旅年卡常驻参考",
        "url": "https://www.bing.com/search?q=%E6%B5%99%E6%B1%9F%E8%AF%97%E7%94%BB%E6%96%87%E6%97%85%E6%83%A0%E6%B0%91%E5%8D%A1",
        "published_at": "2026-12-20",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-museum-guide",
        "spot_name": "全国重点博物馆与世界遗产（国博/上博/陕历博/三星堆/大足石刻等）",
        "matched_spot_ids": [],
        "title": "全国重点博物馆免费开放与特展预约提示（含 5·18 博物馆日与淡季政策）",
        "summary": "国博、上博、南博、陕历博、省博等常设展全年免费需提前 3~7 天实名预约；大足石刻、山西古建（应县木塔/晋祠/小西天）等淡季及文化遗产日常有免票或半价政策。",
        "province": "全国/跨省",
        "region": "全国",
        "city": "全国",
        "lat": 35.8617,
        "lon": 104.1954,
        "category": "博物馆·人文",
        "deal_type": "博物馆·人文",
        "is_alert": False,
        "audience": "全国游客（提前实名预约）",
        "valid_until": None,
        "hiking_tip": "多数博物馆周一闭馆（法定节假日除外）；雨雪天不适合爬山时最适合转场看展。",
        "outdoor_friendly": False,
        "score": 84,
        "source": "文博惠民常驻参考",
        "url": "https://www.bing.com/search?q=%E5%85%A8%E5%9B%BD%E9%87%8D%E7%82%B9%E5%8D%9A%E7%89%A9%E9%A6%86+%E5%85%8D%E8%B4%B9%E5%BC%80%E6%94%BE+%E7%89%B9%E5%B1%95",
        "published_at": "2026-12-20",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-east-china-fire-ban",
        "spot_name": "华东热门野山（太子尖 / 龙王山 / 浙西天池周边等）",
        "matched_spot_ids": [],
        "title": "⚠️ 冬春季森林防火封山高发提醒：太子尖等热门野山出发前务必核实是否封闭",
        "summary": "每年 11 月至次年 4 月为华东森林防火期及雨雪冰冻管控高发期，临安太子尖、安吉龙王山等热门野山常由当地乡镇/林业部门临时发布封山通告，请出发前先查最新实拍与村口通知，切勿强闯。",
        "province": "浙江",
        "region": "华东",
        "city": "杭州",
        "lat": 30.1810,
        "lon": 119.0400,
        "category": "封山/管控",
        "deal_type": "封山/管控",
        "is_alert": True,
        "audience": "徒步/户外玩家（出行前务必二次核实）",
        "valid_until": "2027-04-30",
        "hiking_tip": "野山临时封控往往只发在乡镇公众号或小红书当天路况，点原文或搜索「山名 + 封山 最新」核实最准。",
        "outdoor_friendly": True,
        "score": 94,
        "source": "户外安全常驻提醒",
        "url": "https://www.bing.com/search?q=%E5%A4%AA%E5%AD%90%E5%B0%96+%E5%B0%81%E5%B1%B1+%E5%BC%80%E6%94%BE+%E6%9C%80%E6%96%B0",
        "published_at": "2026-12-21",
        "source_type": "curated",
        "parser": "curated",
    },
]


def _normalize_title_key(title: str) -> str:
    return re.sub(r"[\W_]+", "", title.lower())[:28]


def _bigrams(text: str) -> set[str]:
    clean = re.sub(r"[\W_]+", "", text.lower())
    if len(clean) < 2:
        return {clean} if clean else set()
    return {clean[i : i + 2] for i in range(len(clean) - 1)}


def _is_similar_title(title_a: str, title_b: str, threshold: float = 0.48) -> bool:
    ga, gb = _bigrams(title_a), _bigrams(title_b)
    if not ga or not gb:
        return False
    inter = len(ga & gb)
    union = len(ga | gb)
    return (inter / union) >= threshold


def compute_status(valid_until: str | None, today: dt.date | None = None) -> Tuple[str, int | None]:
    today = today or dt.date.today()
    if not valid_until:
        return "active", None
    try:
        end_date = dt.date.fromisoformat(valid_until)
        delta = (end_date - today).days
        if delta < 0:
            return "expired", delta
        if delta <= 7:
            return "expiring_soon", delta
        return "active", delta
    except Exception:
        return "active", None


def load_store(data_path: Path) -> Dict[str, Any]:
    if not data_path.exists():
        return {"updated_at": None, "stats": {}, "deals": [], "spots": []}
    try:
        return json.loads(data_path.read_text(encoding="utf-8"))
    except Exception:
        return {"updated_at": None, "stats": {}, "deals": [], "spots": []}


def build_scenic_spots_payload(
    weather_by_id: Dict[str, List[Dict[str, Any]]],
    existing_spots: List[Dict[str, Any]],
    all_deals: List[Dict[str, Any]],
    origin_city: str = "上饶",
    today: Optional[dt.date] = None,
) -> List[Dict[str, Any]]:
    """装配全国高颜值景点数据：注入实时 14 天天气、颜值评分及关联优惠。"""
    today = today or dt.date.today()
    end_3d = (today + dt.timedelta(days=2)).strftime("%Y-%m-%d")
    start_str = today.strftime("%Y-%m-%d")

    prev_weather_map = {
        s.get("id"): s.get("weather_days", [])
        for s in existing_spots
        if isinstance(s, dict) and s.get("id")
    }
    images_path = Path(__file__).resolve().parent / "spot_images.json"
    spot_images: Dict[str, str] = {}
    if images_path.exists():
        try:
            spot_images = json.loads(images_path.read_text(encoding="utf-8"))
        except Exception:
            spot_images = {}
    orig = ORIGIN_CITIES.get(origin_city, ORIGIN_CITIES["上饶"])

    # 将未过期优惠与封山/管控预警分开归组（避免封山公告被误判为「有免票/优惠」）
    deals_by_spot: Dict[str, List[Dict[str, Any]]] = {}
    alerts_by_spot: Dict[str, List[Dict[str, Any]]] = {}
    for d in all_deals:
        if d.get("status") == "expired":
            continue
        is_alert = bool(d.get("is_alert")) or d.get("deal_type") == "封山/管控"
        entry = {
            "id": d["id"],
            "title": d["title"],
            "deal_type": d["deal_type"],
            "audience": d["audience"],
            "valid_until": d.get("valid_until"),
            "published_at": d.get("published_at"),
            "url": d["url"],
            "source_type": d.get("source_type", "live"),
        }
        target_map = alerts_by_spot if is_alert else deals_by_spot
        for sid in d.get("matched_spot_ids") or []:
            target_map.setdefault(sid, []).append(entry)

    spots_out: List[Dict[str, Any]] = []
    for base_spot in SCENIC_SPOTS_DB:
        sid = base_spot["id"]
        days = weather_by_id.get(sid) or prev_weather_map.get(sid) or []
        eval_res = evaluate_scenic_window(base_spot, days, start_date=start_str, end_date=end_3d)
        km = haversine_km(orig[2], orig[3], base_spot["lat"], base_spot["lon"])
        matched = deals_by_spot.get(sid, [])[:3]
        matched_alerts = alerts_by_spot.get(sid, [])[:2]
        has_free_deal = any("免" in (m.get("deal_type") or "") for m in matched) or ("免" in base_spot["ticket_normal"])

        spots_out.append(
            {
                **base_spot,
                "image_url": spot_images.get(sid),
                "style_group": base_spot.get("style_group", "nature"),
                "region": PROVINCE_TO_REGION.get(base_spot["province"], "全国"),
                "distance_km": km,
                "travel_label": estimate_travel_label(km),
                "weather_days": days,
                "beauty_score": eval_res["beauty_score"],
                "weather_badge": eval_res["weather_badge"],
                "phenomenon": eval_res["phenomenon"],
                "best_day": eval_res["best_day"],
                "warning": eval_res["warning"],
                "matched_deals": matched,
                "matched_alerts": matched_alerts,
                "has_alert": bool(matched_alerts),
                "has_deal": bool(matched) or has_free_deal,
                "has_free_deal": has_free_deal,
            }
        )

    spots_out.sort(key=lambda x: (x["beauty_score"], x["beauty_base"]), reverse=True)
    return spots_out


def build_trails_payload(
    weather_by_id: Dict[str, List[Dict[str, Any]]],
    existing_trails: List[Dict[str, Any]],
    all_deals: Optional[List[Dict[str, Any]]] = None,
    origin_city: str = "上饶",
    today: Optional[dt.date] = None,
) -> List[Dict[str, Any]]:
    """装配全国精选合法徒步路线数据：注入 14 天天气、风险评估与参考实景封面图。"""
    today = today or dt.date.today()
    end_3d = (today + dt.timedelta(days=2)).strftime("%Y-%m-%d")
    start_str = today.strftime("%Y-%m-%d")

    prev_weather_map = {
        t.get("id"): t.get("weather_days", [])
        for t in existing_trails
        if isinstance(t, dict) and t.get("id")
    }
    images_path = Path(__file__).resolve().parent / "spot_images.json"
    spot_images: Dict[str, str] = {}
    if images_path.exists():
        try:
            spot_images = json.loads(images_path.read_text(encoding="utf-8"))
        except Exception:
            spot_images = {}
    orig = ORIGIN_CITIES.get(origin_city, ORIGIN_CITIES["上饶"])

    active_alerts = [
        d for d in (all_deals or [])
        if d.get("status") != "expired" and (bool(d.get("is_alert")) or d.get("deal_type") == "封山/管控")
    ]

    out: List[Dict[str, Any]] = []
    for base_t in TRAILS_DB:
        tid = base_t["id"]
        days = weather_by_id.get(tid) or prev_weather_map.get(tid) or []
        pseudo_spot = {
            "beauty_base": 92 if base_t["difficulty"] == "硬核" else 89,
            "elevation": base_t["elevation_max"],
            "best_months": base_t["best_months"],
            "style_group": "nature",
        }
        eval_res = evaluate_scenic_window(pseudo_spot, days, start_date=start_str, end_date=end_3d)
        km = haversine_km(orig[2], orig[3], base_t["lat"], base_t["lon"])
        ref_spot_id = base_t.get("image_ref_spot")
        t_name_head = re.split(r"[→+·\s（(]", base_t["name"])[0][:4]
        matched_alerts = []
        for a in active_alerts:
            a_text = f"{a.get('title', '')} {a.get('spot_name', '')}"
            if (ref_spot_id and ref_spot_id in (a.get("matched_spot_ids") or [])) or (
                len(t_name_head) >= 2 and t_name_head in a_text
            ):
                matched_alerts.append(
                    {
                        "id": a["id"],
                        "title": a["title"],
                        "published_at": a.get("published_at"),
                        "url": a["url"],
                    }
                )
        matched_alerts = matched_alerts[:2]
        out.append(
            {
                **base_t,
                "elevation": base_t["elevation_max"],
                "beauty_base": pseudo_spot["beauty_base"],
                "region": PROVINCE_TO_REGION.get(base_t["province"], "全国"),
                "image_url": spot_images.get(ref_spot_id) if ref_spot_id else None,
                "distance_km": km,
                "travel_label": estimate_travel_label(km),
                "weather_days": days,
                "beauty_score": eval_res["beauty_score"],
                "weather_badge": eval_res["weather_badge"],
                "phenomenon": eval_res["phenomenon"],
                "best_day": eval_res["best_day"],
                "warning": eval_res["warning"],
                "matched_alerts": matched_alerts,
                "has_alert": bool(matched_alerts),
            }
        )

    out.sort(key=lambda x: x["beauty_score"], reverse=True)
    return out


def merge_and_save_deals(
    data_path: Path,
    incoming_deals: List[Dict[str, Any]],
    fetch_stats: Dict[str, Any],
    weather_by_id: Optional[Dict[str, List[Dict[str, Any]]]] = None,
    weather_stats: Optional[Dict[str, Any]] = None,
    origin_city: str = "上饶",
    max_live_keep: int = 160,
    today: dt.date | None = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    today = today or dt.date.today()
    now_iso = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    existing_store = load_store(data_path)
    existing_deals: List[Dict[str, Any]] = existing_store.get("deals", [])
    existing_spots: List[Dict[str, Any]] = existing_store.get("spots", [])
    existing_trails: List[Dict[str, Any]] = existing_store.get("trails", [])

    orig = ORIGIN_CITIES.get(origin_city, ORIGIN_CITIES["上饶"])
    by_id: Dict[str, Dict[str, Any]] = {}
    seen_titles: List[str] = []

    for d in existing_deals:
        if d.get("source_type") == "curated":
            continue
        did = d.get("id")
        if did:
            by_id[did] = d
            seen_titles.append(d.get("title", ""))

    newly_added: List[Dict[str, Any]] = []
    for d in incoming_deals:
        did = d["id"]
        title = d.get("title", "")
        if did in by_id:
            prev = by_id[did]
            d["first_seen_at"] = prev.get("first_seen_at", now_iso)
            d["last_seen_at"] = now_iso
            by_id[did] = d
        elif any(_is_similar_title(title, prev_t) for prev_t in seen_titles):
            continue
        else:
            d["first_seen_at"] = now_iso
            d["last_seen_at"] = now_iso
            by_id[did] = d
            seen_titles.append(title)
            newly_added.append(d)

    live_list = list(by_id.values())
    live_list.sort(key=lambda x: (x.get("published_at", ""), x.get("score", 0)), reverse=True)
    live_list = live_list[:max_live_keep]

    curated_list = []
    for c in CURATED_BASE_DEALS:
        item = dict(c)
        item.setdefault("first_seen_at", "2026-12-01 00:00:00")
        item["last_seen_at"] = now_iso
        km = haversine_km(orig[2], orig[3], item["lat"], item["lon"])
        item["distance_km"] = km
        item["travel_label"] = estimate_travel_label(km)
        curated_list.append(item)

    all_deals = curated_list + live_list

    for d in all_deals:
        status, days_left = compute_status(d.get("valid_until"), today=today)
        d["status"] = status
        d["days_left"] = days_left

    status_rank = {"expiring_soon": 0, "active": 1, "expired": 2}
    all_deals.sort(
        key=lambda x: (
            status_rank.get(x.get("status", "active"), 1),
            -int(x.get("score", 0)),
            -(1 if x.get("source_type") == "live" else 0),
        )
    )

    for d in newly_added:
        status, days_left = compute_status(d.get("valid_until"), today=today)
        d["status"] = status
        d["days_left"] = days_left
    newly_added.sort(key=lambda x: int(x.get("score", 0)), reverse=True)

    spots_payload = build_scenic_spots_payload(
        weather_by_id=weather_by_id or {},
        existing_spots=existing_spots,
        all_deals=all_deals,
        origin_city=origin_city,
        today=today,
    )
    trails_payload = build_trails_payload(
        weather_by_id=weather_by_id or {},
        existing_trails=existing_trails,
        all_deals=all_deals,
        origin_city=origin_city,
        today=today,
    )

    active_deals_count = sum(1 for d in all_deals if d["status"] != "expired")
    free_deals_count = sum(1 for d in all_deals if d["status"] != "expired" and "免" in d.get("deal_type", ""))
    alerts_count = sum(1 for d in all_deals if d["status"] != "expired" and d.get("deal_type") == "封山/管控")
    annual_cards_count = sum(1 for d in all_deals if d["status"] != "expired" and d.get("deal_type") == "文旅年卡")
    museum_deals_count = sum(1 for d in all_deals if d["status"] != "expired" and d.get("deal_type") == "博物馆·人文")
    high_beauty_count = sum(1 for s in spots_payload if s.get("beauty_score", 0) >= 90)
    cloud_sea_count = sum(1 for s in spots_payload if "云海" in (s.get("phenomenon") or ""))

    store = {
        "updated_at": now_iso,
        "home_city": origin_city,
        "cities": export_frontend_cities(),
        "spots": spots_payload,
        "trails": trails_payload,
        "deals": all_deals,
        "stats": {
            "spots_total": len(spots_payload),
            "trails_total": len(trails_payload),
            "high_beauty": high_beauty_count,
            "cloud_sea": cloud_sea_count,
            "total": len(all_deals),
            "active": active_deals_count,
            "free_deals": free_deals_count,
            "alerts_count": alerts_count,
            "annual_cards_count": annual_cards_count,
            "museum_deals_count": museum_deals_count,
            "live_count": len(live_list),
            "curated_count": len(curated_list),
            "new_this_run": len(newly_added),
            "fetch": fetch_stats,
            "weather": weather_stats or {},
        },
    }

    data_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = data_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_path, data_path)
    return store, newly_added
