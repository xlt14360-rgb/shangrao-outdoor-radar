"""为全国 75 处风光/人文景点自动匹配免费高清实景图（基于 Wikipedia / Wikimedia Commons 公开图库）。"""

from __future__ import annotations

import json
import ssl
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional


USER_AGENT = "ChinaOutdoorRadar/2.0 (https://github.com/xlt14360-rgb/shangrao-outdoor-radar)"


def _fetch_json(url: str, timeout: int = 10) -> Optional[Dict[str, Any]]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def _clean_search_name(name: str) -> str:
    # 去掉括号补充，如 "杭州西湖（断桥残雪 / 灵隐飞来峰）" -> "杭州西湖"
    base = name.split("（")[0].split("&")[0].split("/")[0].split("·")[0].strip()
    return base


def fetch_wikipedia_image(title: str, lang: str = "zh") -> Optional[str]:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "prop": "pageimages",
            "piprop": "thumbnail",
            "pithumbsize": "800",
            "redirects": "1",
            "format": "json",
            "titles": title,
        }
    )
    data = _fetch_json(f"https://{lang}.wikipedia.org/w/api.php?{params}")
    if not data:
        return None
    pages = (data.get("query") or {}).get("pages") or {}
    for page in pages.values():
        thumb = (page.get("thumbnail") or {}).get("source")
        if thumb and not thumb.lower().endswith(".svg"):
            return thumb
    return None


def fetch_commons_image(query: str) -> Optional[str]:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "generator": "search",
            "gsrnamespace": "6",
            "gsrsearch": query,
            "gsrlimit": "5",
            "prop": "imageinfo",
            "iiprop": "url|mime",
            "iiurlwidth": "800",
            "format": "json",
        }
    )
    data = _fetch_json(f"https://commons.wikimedia.org/w/api.php?{params}")
    if not data:
        return None
    pages = (data.get("query") or {}).get("pages") or {}
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        mime = str(info.get("mime") or "").lower()
        if mime in ("image/jpeg", "image/png", "image/webp"):
            return info.get("thumburl") or info.get("url")
    return None


def resolve_spot_image(spot: Dict[str, Any]) -> Optional[str]:
    """按景点名从 Wikipedia / Wikimedia Commons 查找高清实景缩略图。"""
    if spot.get("image_url"):
        return spot["image_url"]
    clean = _clean_search_name(spot["name"])
    # 1. 中文维基百科主图
    url = fetch_wikipedia_image(clean, lang="zh")
    if url:
        return url
    # 2. 尝试去掉省份前缀（如 "杭州西湖" -> "西湖"）
    city = str(spot.get("city") or "")
    if city and clean.startswith(city) and len(clean) > len(city) + 1:
        url = fetch_wikipedia_image(clean[len(city) :], lang="zh")
        if url:
            return url
    # 3. Wikimedia Commons 搜索
    url = fetch_commons_image(clean)
    if url:
        return url
    return None


def populate_spot_images(spots: List[Dict[str, Any]], max_fetch: int = 80) -> int:
    """为尚未有封面图的景点批量补充封面图，返回本次新增图数量。"""
    added = 0
    for spot in spots:
        if spot.get("image_url"):
            continue
        if added >= max_fetch:
            break
        img = resolve_spot_image(spot)
        if img:
            spot["image_url"] = img
            added += 1
    return added
