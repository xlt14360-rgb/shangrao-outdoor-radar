"""数据合并、去重、有效期状态计算与看板数据输出。"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple


# 上饶出发 2~3 小时高铁圈常驻/经典高性价比户外政策底库（供首屏参考与常驻追踪，与实时抓取区分）
CURATED_BASE_DEALS: List[Dict[str, Any]] = [
    {
        "id": "curated-quzhou-free",
        "spot_name": "衢州14大核心景区（江郎山 / 浮盖山 / 仙霞关 / 烂柯山等）",
        "title": "【常驻神级羊毛】全球免费游衢州：每年11-12月、1-3月（不含春节）免首道大门票",
        "summary": "面向全球游客免14个核心景区首道大门票！江郎山（5A丹霞）、浮盖山（钻洞攀岩）、仙霞关古道全在江山，上饶坐高铁25分钟直达，周末1日往返神选。",
        "province": "浙江",
        "city": "江山",
        "hsr_hours": 0.42,
        "hsr_label": "高铁至江山约25分钟",
        "category": "丹霞名山/古道徒步",
        "deal_type": "首道免票",
        "audience": "全球游客（需提前实名预约）",
        "valid_until": "2027-03-31",
        "hiking_tip": "江郎山可徒步省景交车(约15元)；浮盖山和仙霞关几乎无强制二次消费。通过「衢州文旅/游浙里」小程序提前预约。",
        "outdoor_friendly": True,
        "score": 98,
        "source": "衢州文旅常驻政策（核实于2026-12）",
        "url": "https://www.bing.com/search?q=%E5%85%A8%E7%90%83%E5%85%8D%E8%B4%B9%E6%B8%B8%E8%A1%A2%E5%B7%9E+%E9%A2%84%E7%BA%A6",
        "published_at": "2026-12-01",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-wuyishan-free",
        "spot_name": "武夷山主景区（天游峰 / 大红袍 / 一线天 / 水帘洞）",
        "title": "【上饶23分钟直达】武夷山主景区2026年全年对全国游客免大门票",
        "summary": "合福高铁从上饶到武夷山北/南平市仅约23分钟！2026全年免主景区大门票，徒步大红袍-水帘洞岩骨花香漫游道风景绝美。",
        "province": "福建",
        "city": "武夷山",
        "hsr_hours": 0.4,
        "hsr_label": "高铁至武夷山北/南平市约23分钟",
        "category": "丹霞山岳/徒步",
        "deal_type": "首道免票",
        "audience": "全国游客（官方小程序实名预约）",
        "valid_until": "2026-12-31",
        "hiking_tip": "大门票0元，但景区观光车(1日70/2日85元)和九曲溪竹筏(130元)需另买；只走岩骨花香道+天游峰可不坐竹筏省130元。务必在「中国武夷山」小程序提前预约。",
        "outdoor_friendly": True,
        "score": 96,
        "source": "武夷山景区政策（核实于2026-12）",
        "url": "https://www.bing.com/search?q=%E6%AD%A6%E5%A4%B7%E5%B1%B1+2026+%E5%85%8D%E9%97%A8%E7%A5%A8+%E9%A2%84%E7%BA%A6",
        "published_at": "2026-12-01",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-jiangxi-voucher",
        "spot_name": "江西省内核心自然景区（三清山 / 龟峰 / 武功山 / 庐山 / 明月山等）",
        "title": "【本省补贴】江西秋冬季文旅消费券：门票折扣与满减补贴",
        "summary": "关注「游江西」、云闪付及美团/携程的江西文旅消费券发放节点，叠加淡季低价票可省30~50元；上饶灵山12-2月执行淡季票价约60元。",
        "province": "江西",
        "city": "上饶",
        "hsr_hours": 0.3,
        "hsr_label": "省内本地 / 高铁0.3~2.5小时",
        "category": "省内名山/综合户外",
        "deal_type": "文旅消费券",
        "audience": "全国游客 / 江西本地居民",
        "valid_until": None,
        "hiking_tip": "龟峰/武功山/明月山均可全程徒步省掉索道费；三清山和灵山索道较贵，出行前先在「游江西」核对最新套票与免票通告。",
        "outdoor_friendly": True,
        "score": 86,
        "source": "江西文旅惠民信息（核实于2026-12）",
        "url": "https://www.bing.com/search?q=%E6%B1%9F%E8%A5%BF+%E6%96%87%E6%97%85%E6%B6%88%E8%B4%B9%E5%88%B8+%E6%B8%B8%E6%B1%9F%E8%A5%BF",
        "published_at": "2026-12-10",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-huangshan-xuancheng",
        "spot_name": "黄山风景区 & 皖南宣城联动景区（敬亭山 / 桃花潭 / 太极洞等）",
        "title": "【48分钟到皖南】黄山淡季/青少年优免及凭黄山门票联动免宣城多景区",
        "summary": "上饶合福高铁48分钟直达黄山北！平时重点盯黄山特定免票日、淡季价格，以及凭黄山门票核销记录在期限内免游宣城多家自然景区的联动活动。",
        "province": "安徽",
        "city": "黄山",
        "hsr_hours": 0.8,
        "hsr_label": "高铁至黄山北约48分钟",
        "category": "花岗岩名山/徒步",
        "deal_type": "淡季/折扣",
        "audience": "全国游客（联动活动需留存核销凭证）",
        "valid_until": None,
        "hiking_tip": "黄山换乘大巴往返38元必买，体能好可从慈光阁/云谷寺徒步上下山省160~180元索道费；宣城敬亭山全程徒步无索道消费。",
        "outdoor_friendly": True,
        "score": 88,
        "source": "皖南文旅常态参考（核实于2026-12）",
        "url": "https://www.bing.com/search?q=%E9%BB%84%E5%B1%B1+%E5%85%8D%E9%97%A8%E7%A5%A8+%E5%AE%A3%E5%9F%8E+%E8%81%94%E5%8A%A8",
        "published_at": "2026-12-05",
        "source_type": "curated",
        "parser": "curated",
    },
    {
        "id": "curated-free-hiking-trails",
        "spot_name": "上饶周边免费宝藏徒步线（徽杭古道野线 / 浙西天池外围 / 莫干山步道 / 岳麓山）",
        "title": "【0元户外备选】不花一分门票钱的周边经典山水与古道",
        "summary": "除了盯景区限时免票，浙皖赣交界有大量天然免费古道与森林步道（如上饶本地铜钹山外围、江山古道段、杭州西湖群山标毅线、长沙岳麓山常年免费）。",
        "province": "浙江",
        "city": "杭州",
        "hsr_hours": 1.9,
        "hsr_label": "高铁0.5~2.7小时",
        "category": "免费古道/山野徒步",
        "deal_type": "首道免票",
        "audience": "所有户外爱好者",
        "valid_until": None,
        "hiking_tip": "野生古道无景区安保和补给，务必下载两步路/六只脚离线轨迹，结伴出行并带够头灯、保暖层与饮用水。",
        "outdoor_friendly": True,
        "score": 85,
        "source": "户外常驻宝藏清单",
        "url": "https://www.bing.com/search?q=%E4%B8%8A%E9%A5%B6+%E5%91%A8%E8%BE%B9+%E5%85%8D%E8%B4%B9+%E5%BE%92%E6%AD%A5+%E5%8F%A4%E9%81%93",
        "published_at": "2026-12-01",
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
    """返回 (status, days_left)。status 取值: active / expiring_soon / expired。"""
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
        return {"updated_at": None, "stats": {}, "deals": []}
    try:
        return json.loads(data_path.read_text(encoding="utf-8"))
    except Exception:
        return {"updated_at": None, "stats": {}, "deals": []}


def merge_and_save_deals(
    data_path: Path,
    incoming_deals: List[Dict[str, Any]],
    fetch_stats: Dict[str, Any],
    max_live_keep: int = 120,
    today: dt.date | None = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """合并新旧数据、去重、刷新有效期状态并写盘，返回 (完整存储对象, 本次新增列表)。"""
    today = today or dt.date.today()
    now_iso = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    existing_store = load_store(data_path)
    existing_deals: List[Dict[str, Any]] = existing_store.get("deals", [])

    by_id: Dict[str, Dict[str, Any]] = {}
    seen_titles: List[str] = []

    # 1. 先载入已有实时条目（保留首次发现时间）
    for d in existing_deals:
        if d.get("source_type") == "curated":
            continue
        did = d.get("id")
        if did:
            by_id[did] = d
            seen_titles.append(d.get("title", ""))

    # 2. 合并新采集条目（带模糊相似度去重，避免多家媒体转载同一政策刷屏）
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

    # 3. 合并精选常驻底库
    live_list = list(by_id.values())
    live_list.sort(key=lambda x: (x.get("published_at", ""), x.get("score", 0)), reverse=True)
    live_list = live_list[:max_live_keep]

    curated_list = [dict(c) for c in CURATED_BASE_DEALS]
    for c in curated_list:
        c.setdefault("first_seen_at", "2026-12-01 00:00:00")
        c["last_seen_at"] = now_iso

    all_deals = curated_list + live_list

    # 4. 刷新每条的过期状态与剩余天数
    for d in all_deals:
        status, days_left = compute_status(d.get("valid_until"), today=today)
        d["status"] = status
        d["days_left"] = days_left

    # 排序：未过期优先 -> 常驻与高分优先 -> 发布时间新优先
    status_rank = {"expiring_soon": 0, "active": 1, "expired": 2}
    all_deals.sort(
        key=lambda x: (
            status_rank.get(x.get("status", "active"), 1),
            -int(x.get("score", 0)),
            -(1 if x.get("source_type") == "live" else 0),
        )
    )

    # 给 newly_added 也补齐 status/days_left
    for d in newly_added:
        status, days_left = compute_status(d.get("valid_until"), today=today)
        d["status"] = status
        d["days_left"] = days_left
    newly_added.sort(key=lambda x: int(x.get("score", 0)), reverse=True)

    active_count = sum(1 for d in all_deals if d["status"] != "expired")
    free_count = sum(1 for d in all_deals if d["status"] != "expired" and "免" in d.get("deal_type", ""))
    near_count = sum(
        1
        for d in all_deals
        if d["status"] != "expired" and isinstance(d.get("hsr_hours"), (int, float)) and d["hsr_hours"] <= 2.0
    )

    store = {
        "updated_at": now_iso,
        "home_city": "江西上饶",
        "stats": {
            "total": len(all_deals),
            "active": active_count,
            "free_deals": free_count,
            "within_2h": near_count,
            "live_count": len(live_list),
            "curated_count": len(curated_list),
            "new_this_run": len(newly_added),
            "fetch": fetch_stats,
        },
        "deals": all_deals,
    }

    data_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = data_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_path, data_path)
    return store, newly_added
