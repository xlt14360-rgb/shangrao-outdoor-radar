"""离线自动化测试：验证 RSS 解析、规则过滤与地理推断、去重与过期标记、推送格式化及本地服务 API。"""

from __future__ import annotations

import datetime as dt
import io
import json
import tempfile
import unittest
from pathlib import Path

from radar.collector import RawArticle, parse_rss_xml
from radar.notifier import format_markdown_report, notify_all
from radar.parser import parse_with_rules
from radar.pipeline import load_config
from radar.storage import compute_status, merge_and_save_deals
import server as web_server


SAMPLE_RSS = b"""<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <title>Test News</title>
    <item>
      <title>2026\xe5\xb9\xb4\xe9\xbb\x84\xe5\xb1\xb1\xe9\xa3\x8e\xe6\x99\xaf\xe5\x8c\xba\xe5\x87\xad\xe9\xab\x98\xe9\x93\x81\xe7\xa5\xa8\xe5\x85\x8d\xe9\xa6\x96\xe9\x81\x93\xe9\x97\xa8\xe7\xa5\xa8\xef\xbc\x8c\xe6\xb4\xbb\xe5\x8a\xa8\xe8\x87\xb32026\xe5\xb9\xb412\xe6\x9c\x8831\xe6\x97\xa5</title>
      <link>https://www.bing.com/news/apiclick.aspx?url=https%3A%2F%2Fexample.com%2Fhuangshan-free</link>
      <description><![CDATA[<p>\xe9\x9d\xa2\xe5\x90\x91\xe5\x85\xa8\xe5\x9b\xbd\xe6\xb8\xb8\xe5\xae\xa2\xef\xbc\x8c\xe5\x87\xad\xe5\x88\xb0\xe8\xbe\xbe\xe9\xbb\x84\xe5\xb1\xb1\xe5\x8c\x97\xe7\xab\x99\xe9\xab\x98\xe9\x93\x81\xe7\xa5\xa8\xe5\x85\x8d\xe5\xa4\xa7\xe9\x97\xa8\xe7\xa5\xa8\xe3\x80\x82</p>]]></description>
      <pubDate>Sat, 19 Dec 2026 08:00:00 GMT</pubDate>
      <source>\xe5\xae\x89\xe5\xbe\xbd\xe6\x96\x87\xe6\x97\x85</source>
    </item>
    <item>
      <title>\xe6\x9f\x90\xe6\xb8\xb8\xe4\xb9\x90\xe5\x9b\xad\xe6\x96\xb9\xe7\x89\xb9\xe9\x97\xa8\xe7\xa5\xa8\xe7\x89\xb9\xe6\x83\xa0\xe4\xbf\x83\xe9\x94\x80</title>
      <link>https://example.com/fangte</link>
      <description>\xe6\xb8\xb8\xe4\xb9\x90\xe5\x9b\xad\xe5\xa4\x9c\xe5\x9c\xba\xe5\x8d\x8a\xe4\xbb\xb7</description>
      <pubDate>Sat, 19 Dec 2026 08:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>
"""


class RadarPipelineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.config = load_config()

    def test_rss_parsing_and_bing_url_extraction(self) -> None:
        now = dt.datetime(2026, 12, 20, 12, 0, 0)
        articles = parse_rss_xml(SAMPLE_RSS, query="黄山 免门票", provider="bing_news", lookback_days=30, now=now)
        self.assertEqual(len(articles), 2)
        self.assertEqual(articles[0].url, "https://example.com/huangshan-free")
        self.assertEqual(articles[0].source, "安徽文旅")
        self.assertNotIn("<p>", articles[0].summary)

    def test_rules_filter_and_geo_enrichment(self) -> None:
        articles = [
            RawArticle(
                title="2026年黄山风景区凭高铁票免首道门票，活动至2026年12月31日",
                summary="面向全国游客，凭到达黄山北站高铁票免大门票。",
                url="https://example.com/huangshan-free",
                source="安徽文旅",
                published_at="2026-12-19",
                query="黄山 免门票",
                provider="bing_news",
            ),
            RawArticle(
                title="某游乐园方特门票特惠促销",
                summary="游乐园夜场半价",
                url="https://example.com/fangte",
                source="测试源",
                published_at="2026-12-19",
                query="江西 景区",
                provider="bing_news",
            ),
            RawArticle(
                title="三清山暑假需要预约吗？2026最新规则+免票政策3个维度说清+FAQ",
                summary="攻略",
                url="https://example.com/seo-spam",
                source="手机新浪网",
                published_at="2026-12-19",
                query="三清山",
                provider="google_news",
            ),
            RawArticle(
                title="江西人专属福利！游新疆阿克陶四大核心景区免门票",
                summary="新疆免门票",
                url="https://example.com/xinjiang",
                source="凤凰网",
                published_at="2026-12-19",
                query="江西 景区",
                provider="google_news",
            ),
        ]
        deals = parse_with_rules(articles, self.config)
        self.assertEqual(len(deals), 1)
        d = deals[0]
        self.assertEqual(d["province"], "安徽")
        self.assertEqual(d["city"], "黄山")
        self.assertEqual(d["hsr_hours"], 0.8)
        self.assertEqual(d["deal_type"], "高铁票根")
        self.assertEqual(d["valid_until"], "2026-12-31")
        self.assertTrue(d["outdoor_friendly"])
        self.assertGreaterEqual(d["score"], 80)

    def test_storage_dedup_and_status(self) -> None:
        status_soon, days = compute_status("2026-12-25", today=dt.date(2026, 12, 20))
        self.assertEqual(status_soon, "expiring_soon")
        self.assertEqual(days, 5)

        status_exp, _ = compute_status("2026-12-01", today=dt.date(2026, 12, 20))
        self.assertEqual(status_exp, "expired")

        deal = {
            "id": "live-test-001",
            "spot_name": "江郎山",
            "title": "江郎山冬季免门票公告",
            "summary": "免费开放",
            "province": "浙江",
            "city": "江山",
            "hsr_hours": 0.42,
            "hsr_label": "高铁约25分钟",
            "category": "丹霞名山",
            "deal_type": "首道免票",
            "audience": "全国游客",
            "valid_until": "2026-12-31",
            "hiking_tip": "可徒步省景交车",
            "outdoor_friendly": True,
            "score": 92,
            "source": "测试",
            "url": "https://example.com/jls",
            "published_at": "2026-12-19",
            "source_type": "live",
            "parser": "rules",
        }
        with tempfile.TemporaryDirectory() as tmp:
            out_path = Path(tmp) / "deals.json"
            store1, new1 = merge_and_save_deals(out_path, [deal], {"raw_count": 1}, today=dt.date(2026, 12, 20))
            self.assertEqual(len(new1), 1)
            self.assertGreater(store1["stats"]["total"], 1)

            # 第二次合并相同条目不应再次计入 newly_added
            _, new2 = merge_and_save_deals(out_path, [deal], {"raw_count": 1}, today=dt.date(2026, 12, 20))
            self.assertEqual(len(new2), 0)

    def test_notifier_dry_run_formatting(self) -> None:
        deals = [
            {
                "province": "福建",
                "spot_name": "武夷山",
                "deal_type": "首道免票",
                "title": "武夷山免门票",
                "hsr_label": "高铁约23分钟",
                "valid_until": "2026-12-31",
                "audience": "全国游客",
                "hiking_tip": "观光车需另买",
                "url": "https://example.com/wys",
                "score": 95,
                "status": "active",
            }
        ]
        md = format_markdown_report(deals, dashboard_url="https://example.github.io/radar/")
        self.assertIn("武夷山", md)
        self.assertIn("高铁约23分钟", md)
        self.assertIn("https://example.github.io/radar/", md)

        res = notify_all(deals, self.config, dry_run=True)
        self.assertEqual(res["reason"], "dry_run")
        self.assertIn("武夷山", res["preview"])

    def test_local_web_server_endpoints(self) -> None:
        # 无需真实端口，直接验证 RadarRequestHandler 的 API 路由与静态首页存在性
        captured = {}

        class DummyHandler(web_server.RadarRequestHandler):
            def __init__(self, path: str) -> None:
                self.path = path
                self.wfile = io.BytesIO()

            def send_response(self, code: int, message=None) -> None:
                captured["status"] = code

            def send_header(self, keyword: str, value: str) -> None:
                captured.setdefault("headers", {})[keyword] = value

            def end_headers(self) -> None:
                pass

        h_status = DummyHandler("/api/status")
        h_status.do_GET()
        self.assertEqual(captured["status"], 200)
        status_payload = json.loads(h_status.wfile.getvalue().decode("utf-8"))
        self.assertEqual(status_payload["mode"], "local")

        h_deals = DummyHandler("/api/deals")
        h_deals.do_GET()
        deals_payload = json.loads(h_deals.wfile.getvalue().decode("utf-8"))
        self.assertIn("deals", deals_payload)
        self.assertGreaterEqual(len(deals_payload["deals"]), 5)

        index_html = (web_server.DOCS_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn("上饶出发", index_html)


if __name__ == "__main__":
    unittest.main()
