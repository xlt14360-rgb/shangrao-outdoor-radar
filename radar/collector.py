"""多源采集器：基于免费公开的 News RSS（Bing News / Google News）及自定义 RSS 源。"""

from __future__ import annotations

import datetime as dt
import email.utils
import html
import re
import ssl
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple


USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)


@dataclass
class RawArticle:
    title: str
    summary: str
    url: str
    source: str
    published_at: str  # YYYY-MM-DD
    query: str
    provider: str


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = html.unescape(raw)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def parse_pub_date(raw_date: str) -> Optional[dt.datetime]:
    if not raw_date:
        return None
    raw_date = raw_date.strip()
    # RFC 2822 (RSS pubDate)
    try:
        parsed = email.utils.parsedate_to_datetime(raw_date)
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone(dt.timezone.utc).replace(tzinfo=None)
        return parsed
    except Exception:
        pass
    # ISO 8601 (Atom updated/published)
    for fmt in ("%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            parsed = dt.datetime.strptime(raw_date[:19], fmt[: len(raw_date[:19])])
            return parsed
        except Exception:
            continue
    return None


def _http_get(url: str, timeout: int = 12) -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9",
        },
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        return resp.read()


def _extract_bing_real_url(url: str) -> str:
    """Bing News RSS 链接常带 url= 跳转参数，尝试还原真实链接。"""
    try:
        parsed = urllib.parse.urlparse(url)
        qs = urllib.parse.parse_qs(parsed.query)
        if "url" in qs and qs["url"]:
            return qs["url"][0]
    except Exception:
        pass
    return url


def parse_rss_xml(
    xml_bytes: bytes,
    query: str,
    provider: str,
    lookback_days: int = 45,
    now: Optional[dt.datetime] = None,
) -> List[RawArticle]:
    """解析标准 RSS 2.0 或 Atom XML。"""
    now = now or dt.datetime.utcnow()
    cutoff = now - dt.timedelta(days=lookback_days)
    articles: List[RawArticle] = []

    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError:
        return []

    # RSS 2.0 <item>
    items = root.findall(".//item")
    if items:
        for item in items:
            title = strip_html(item.findtext("title") or "")
            link = (item.findtext("link") or "").strip()
            if provider == "bing_news":
                link = _extract_bing_real_url(link)
            desc = strip_html(item.findtext("description") or "")
            pub_raw = item.findtext("pubDate") or ""
            pub_dt = parse_pub_date(pub_raw)
            if pub_dt and pub_dt < cutoff:
                continue
            source_el = item.find("source")
            if source_el is None:
                # Bing News uses namespace {http://www.bing.com/news}Source
                for child in item:
                    if child.tag.lower().endswith("source") and child.text:
                        source_el = child
                        break
            source = strip_html(source_el.text) if (source_el is not None and source_el.text) else provider

            # 清理 Google News 标题末尾的 " - 媒体名"
            if provider == "google_news" and " - " in title:
                parts = title.rsplit(" - ", 1)
                if len(parts[1]) <= 20:
                    title = parts[0].strip()
                    if source == provider:
                        source = parts[1].strip()

            if title and link:
                articles.append(
                    RawArticle(
                        title=title,
                        summary=desc[:400],
                        url=link,
                        source=source,
                        published_at=(pub_dt or now).strftime("%Y-%m-%d"),
                        query=query,
                        provider=provider,
                    )
                )
        return articles

    # Atom <entry>
    ns_entries = root.findall(".//{http://www.w3.org/2005/Atom}entry")
    for entry in ns_entries:
        title = strip_html(entry.findtext("{http://www.w3.org/2005/Atom}title") or "")
        link_el = entry.find("{http://www.w3.org/2005/Atom}link")
        link = link_el.attrib.get("href", "").strip() if link_el is not None else ""
        summary = strip_html(
            entry.findtext("{http://www.w3.org/2005/Atom}summary")
            or entry.findtext("{http://www.w3.org/2005/Atom}content")
            or ""
        )
        pub_raw = (
            entry.findtext("{http://www.w3.org/2005/Atom}published")
            or entry.findtext("{http://www.w3.org/2005/Atom}updated")
            or ""
        )
        pub_dt = parse_pub_date(pub_raw)
        if pub_dt and pub_dt < cutoff:
            continue
        if title and link:
            articles.append(
                RawArticle(
                    title=title,
                    summary=summary[:400],
                    url=link,
                    source=provider,
                    published_at=(pub_dt or now).strftime("%Y-%m-%d"),
                    query=query,
                    provider=provider,
                )
            )
    return articles


def fetch_all_sources(config: Dict[str, Any], timeout: int = 12) -> Tuple[List[RawArticle], Dict[str, Any]]:
    """遍历配置中的所有搜索词和自定义 RSS 源进行采集。"""
    queries: List[str] = config.get("search_queries", [])
    custom_feeds: List[str] = config.get("custom_rss_feeds", [])
    lookback_days: int = int(config.get("lookback_days", 45))

    all_articles: List[RawArticle] = []
    seen_urls = set()
    stats = {
        "queries_total": len(queries),
        "custom_feeds_total": len(custom_feeds),
        "bing_ok": 0,
        "bing_fail": 0,
        "google_ok": 0,
        "google_fail": 0,
        "custom_ok": 0,
        "custom_fail": 0,
        "raw_count": 0,
        "errors": [],
    }

    def _collect(url: str, query: str, provider: str, ok_key: str, fail_key: str) -> None:
        try:
            payload = _http_get(url, timeout=timeout)
            items = parse_rss_xml(payload, query=query, provider=provider, lookback_days=lookback_days)
            stats[ok_key] += 1
            for art in items:
                if art.url not in seen_urls:
                    seen_urls.add(art.url)
                    all_articles.append(art)
        except Exception as exc:
            stats[fail_key] += 1
            if len(stats["errors"]) < 10:
                stats["errors"].append(f"[{provider}] {query[:20]}: {type(exc).__name__}: {exc}")

    for q in queries:
        encoded_q = urllib.parse.quote(q)
        bing_url = f"https://www.bing.com/news/search?q={encoded_q}&format=rss&mkt=zh-CN"
        _collect(bing_url, q, "bing_news", "bing_ok", "bing_fail")

        google_url = f"https://news.google.com/rss/search?q={encoded_q}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans"
        _collect(google_url, q, "google_news", "google_ok", "google_fail")

    for feed_url in custom_feeds:
        _collect(feed_url, feed_url, "custom_rss", "custom_ok", "custom_fail")

    stats["raw_count"] = len(all_articles)
    return all_articles, stats
