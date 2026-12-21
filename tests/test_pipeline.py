"""离线自动化测试：验证全国地理坐标、气象颜值评分（云海/雾凇/恶劣天气）、全国优惠解析、存储合并与本地服务。"""

from __future__ import annotations

import datetime as dt
import io
import json
import tempfile
import unittest
from pathlib import Path

from radar.collector import RawArticle, parse_rss_xml
from radar.geo_db import haversine_km, infer_geo_and_tips
from radar.notifier import format_markdown_report, notify_all
from radar.parser import parse_with_rules
from radar.pipeline import load_config
from radar.storage import compute_status, merge_and_save_deals
from radar.weather import evaluate_scenic_window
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
  </channel>
</rss>
"""


class RadarPipelineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.config = load_config()

    def test_rss_parsing_and_bing_url_extraction(self) -> None:
        now = dt.datetime(2026, 12, 20, 12, 0, 0)
        articles = parse_rss_xml(SAMPLE_RSS, query="黄山 免门票", provider="bing_news", lookback_days=30, now=now)
        self.assertEqual(len(articles), 1)
        self.assertEqual(articles[0].url, "https://example.com/huangshan-free")
        self.assertEqual(articles[0].source, "安徽文旅")

    def test_nationwide_rules_and_geo_distance(self) -> None:
        dist = haversine_km(28.4549, 117.9434, 30.1302, 118.1749)  # 上饶 -> 黄山
        self.assertTrue(150 <= dist <= 220)

        geo_sichuan = infer_geo_and_tips("九寨沟冬季淡季门票半价优惠", origin_city="成都")
        self.assertEqual(geo_sichuan["province"], "四川")
        self.assertEqual(geo_sichuan["region"], "西南")
        self.assertIn("spot-jiuzhaigou", geo_sichuan["matched_spot_ids"])

        articles = [
            RawArticle(
                title="2026年新疆喀纳斯冬季免门票活动至2026年12月31日",
                summary="冬季旅游免首道门票，看雪景蓝冰。",
                url="https://example.com/kanas-free",
                source="新疆文旅",
                published_at="2026-12-19",
                query="新疆 免门票",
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
        ]
        deals = parse_with_rules(articles, self.config)
        self.assertEqual(len(deals), 1)
        self.assertEqual(deals[0]["province"], "新疆")
        self.assertEqual(deals[0]["region"], "西北")
        self.assertIn("spot-kanas", deals[0]["matched_spot_ids"])

    def test_weather_scenic_evaluation(self) -> None:
        spot = {"beauty_base": 90, "elevation": 1864, "best_months": [12, 1, 2]}
        # 前一天下雨，第二天转晴 -> 触发云海 + 晴朗加成
        days = [
            {"date": "2026-12-20", "wcode": 61, "icon": "🌦️", "label": "小雨", "tmin": 1, "tmax": 6, "precip_mm": 5.0, "precip_prob": 80, "cloud": 85, "wind_max": 15},
            {"date": "2026-12-21", "wcode": 1, "icon": "🌤️", "label": "大部晴", "tmin": -1, "tmax": 8, "precip_mm": 0.0, "precip_prob": 10, "cloud": 35, "wind_max": 12},
        ]
        res = evaluate_scenic_window(spot, days, start_date="2026-12-20", end_date="2026-12-21")
        self.assertGreaterEqual(res["beauty_score"], 95)
        self.assertIn("云海", res["phenomenon"])
        self.assertEqual(res["best_day"], "2026-12-21")

        # 大暴雨强风（最佳日仍恶劣）应降分并标记 best_day_severe=True
        bad_days = [
            {"date": "2026-12-20", "wcode": 95, "icon": "⛈️", "label": "雷阵雨", "tmin": 4, "tmax": 9, "precip_mm": 30.0, "precip_prob": 90, "cloud": 95, "wind_max": 55},
        ]
        res_bad = evaluate_scenic_window(spot, bad_days, start_date="2026-12-20", end_date="2026-12-20")
        self.assertLess(res_bad["beauty_score"], 70)
        self.assertTrue(res_bad["best_day_severe"])
        self.assertIsNotNone(res_bad["warning"])

        # 只有部分日期恶劣、存在晴朗最佳日时，best_day_severe 应为 False
        mixed_days = [
            {"date": "2026-12-20", "wcode": 95, "icon": "⛈️", "label": "雷阵雨", "tmin": 4, "tmax": 9, "precip_mm": 25.0, "precip_prob": 85, "cloud": 95, "wind_max": 20},
            {"date": "2026-12-21", "wcode": 0, "icon": "☀️", "label": "晴朗", "tmin": 2, "tmax": 12, "precip_mm": 0.0, "precip_prob": 5, "cloud": 10, "wind_max": 10},
        ]
        res_mixed = evaluate_scenic_window(spot, mixed_days, start_date="2026-12-20", end_date="2026-12-21")
        self.assertFalse(res_mixed["best_day_severe"])
        self.assertIn("12-20", res_mixed["warning"])

    def test_storage_spots_and_deals_merge(self) -> None:
        status_soon, days = compute_status("2026-12-25", today=dt.date(2026, 12, 20))
        self.assertEqual(status_soon, "expiring_soon")
        self.assertEqual(days, 5)

        deal = {
            "id": "live-test-001",
            "spot_name": "黄山",
            "matched_spot_ids": ["spot-huangshan"],
            "title": "黄山冬季免门票公告",
            "summary": "免费开放",
            "province": "安徽",
            "region": "华东",
            "city": "黄山",
            "lat": 30.13,
            "lon": 118.17,
            "distance_km": 188.0,
            "travel_label": "约 188km",
            "category": "花岗岩名山",
            "deal_type": "首道免票",
            "audience": "全国游客",
            "valid_until": "2026-12-31",
            "hiking_tip": "可徒步省索道",
            "outdoor_friendly": True,
            "score": 92,
            "source": "测试",
            "url": "https://example.com/hs",
            "published_at": "2026-12-19",
            "source_type": "live",
            "parser": "rules",
        }
        weather_by_id = {
            "spot-huangshan": [
                {"date": "2026-12-20", "wcode": 0, "icon": "☀️", "label": "晴朗", "tmin": -1, "tmax": 9, "precip_mm": 0.0, "precip_prob": 5, "cloud": 10, "wind_max": 14}
            ]
        }
        with tempfile.TemporaryDirectory() as tmp:
            out_path = Path(tmp) / "deals.json"
            store1, new1 = merge_and_save_deals(
                out_path, [deal], {"raw_count": 1}, weather_by_id=weather_by_id, today=dt.date(2026, 12, 20)
            )
            self.assertEqual(len(new1), 1)
            self.assertGreaterEqual(len(store1["spots"]), 60)
            self.assertGreaterEqual(len(store1["cities"]), 50)
            hs = next(s for s in store1["spots"] if s["id"] == "spot-huangshan")
            self.assertEqual(hs["style_group"], "nature")
            self.assertTrue(hs["has_free_deal"])
            self.assertEqual(len(hs["weather_days"]), 1)
            xihu = next(s for s in store1["spots"] if s["id"] == "spot-xihu")
            self.assertEqual(xihu["style_group"], "culture")

    def test_notifier_with_spots_and_deals(self) -> None:
        deals = [
            {
                "province": "福建",
                "spot_name": "武夷山",
                "deal_type": "首道免票",
                "title": "武夷山免门票",
                "valid_until": "2026-12-31",
                "audience": "全国游客",
                "hiking_tip": "观光车需另买",
                "url": "https://example.com/wys",
                "score": 95,
                "status": "active",
            }
        ]
        spots = [
            {
                "province": "安徽",
                "name": "黄山",
                "beauty_score": 98,
                "has_deal": True,
                "weather_badge": "☀️ 晴朗 -1~9°C",
                "phenomenon": "☁️ 易出云海",
                "travel_label": "约 188km",
                "ticket_normal": "¥150(淡)",
                "distance_km": 188,
            }
        ]
        md = format_markdown_report(deals, top_spots=spots, dashboard_url="https://example.github.io/radar/")
        self.assertIn("黄山", md)
        self.assertIn("易出云海", md)
        self.assertIn("武夷山", md)
        res = notify_all(deals, self.config, spots=spots, dry_run=True)
        self.assertEqual(res["reason"], "dry_run")

    def test_local_web_server_endpoints(self) -> None:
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
        self.assertEqual(json.loads(h_status.wfile.getvalue().decode("utf-8"))["mode"], "local")

        index_html = (web_server.DOCS_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn("晴川志", index_html)
        self.assertIn("migrationBanner", index_html)
        self.assertIn("importFavBtn", index_html)
        self.assertIn("importFavInput", index_html)
        self.assertIn("amapContainer", index_html)
        self.assertIn("amapStyleToggle", index_html)
        self.assertIn("mapFilterBtn", index_html)
        self.assertIn("mapLocateBtn", index_html)
        self.assertIn("mapFilterDrawer", index_html)
        self.assertIn("dealCategoryBar", index_html)
        self.assertIn("https://qingchuanzhi.pages.dev", index_html)
        repo_root = web_server.DOCS_DIR.parent
        self.assertTrue((repo_root / "functions" / "api" / "map-config.js").exists())
        self.assertTrue((repo_root / "functions" / "_AMapService" / "[[path]].js").exists())
        self.assertIn("favicon.svg", index_html)
        self.assertIn("originProvinceSelect", index_html)
        self.assertIn("originCitySelect", index_html)
        self.assertIn("radiusLabelTitle", index_html)
        self.assertIn("detailModal", index_html)
        app_js = (web_server.DOCS_DIR / "app.js").read_text(encoding="utf-8")
        self.assertIn("function clearAmapLayers(", app_js)
        self.assertIn("function renderAmapLayers(", app_js)
        self.assertIn("function ensureMapAndRender(", app_js)

    def test_closure_alert_annual_card_and_museum_parsing(self) -> None:
        cfg = json.loads((Path(__file__).resolve().parent.parent / "config.json").read_text(encoding="utf-8"))
        articles = [
            RawArticle(
                title="紧急通告：三清山因护林防火与强降雪临时封山暂停开放",
                url="https://example.com/alert-sqs",
                source="文旅通告",
                published_at="2026-12-21",
                summary="三清山景区今日起封山暂停接待游客。",
                query="test",
                provider="test",
            ),
            RawArticle(
                title="2026江西文旅一卡通惠民年卡优惠发行，含多处名山",
                url="https://example.com/jx-card",
                source="江西文旅",
                published_at="2026-12-21",
                summary="实名办理文旅年卡全年畅游。",
                query="test",
                provider="test",
            ),
            RawArticle(
                title="大足石刻与三星堆博物馆推出淡季半价与免费开放日特展",
                url="https://example.com/museum-dz",
                source="文博发布",
                published_at="2026-12-21",
                summary="提前实名预约享受免票或特展优惠。",
                query="test",
                provider="test",
            ),
        ]
        deals = parse_with_rules(articles, cfg)
        by_url = {d["url"]: d for d in deals}
        self.assertEqual(by_url["https://example.com/alert-sqs"]["deal_type"], "封山/管控")
        self.assertTrue(by_url["https://example.com/alert-sqs"]["is_alert"])
        self.assertEqual(by_url["https://example.com/jx-card"]["deal_type"], "文旅年卡")
        self.assertEqual(by_url["https://example.com/museum-dz"]["deal_type"], "博物馆·人文")

        with tempfile.TemporaryDirectory() as tmpdir:
            store, _ = merge_and_save_deals(
                data_path=Path(tmpdir) / "deals.json",
                incoming_deals=deals,
                fetch_stats={"raw": 3},
                today=dt.date(2026, 12, 21),
            )
            sqs = next(s for s in store["spots"] if s["id"] == "spot-sanqingshan")
            self.assertTrue(sqs["has_alert"])
            self.assertEqual(len(sqs["matched_alerts"]), 1)
            self.assertFalse(any(m["deal_type"] == "封山/管控" for m in sqs["matched_deals"]))


if __name__ == "__main__":
    unittest.main()
