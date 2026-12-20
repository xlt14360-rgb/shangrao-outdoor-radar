"""免费开源气象引擎（Open-Meteo）：批量拉取全国景点未来 14 天逐日预报并计算风光颜值评分。"""

from __future__ import annotations

import datetime as dt
import json
import ssl
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple


# WMO 天气代码映射（图标 + 中文简述）
WMO_CODE_MAP: Dict[int, Tuple[str, str]] = {
    0: ("☀️", "晴朗"),
    1: ("🌤️", "大部晴"),
    2: ("⛅", "多云"),
    3: ("☁️", "阴天"),
    45: ("🌫️", "大雾"),
    48: ("🌫️", "冻雾/雾凇"),
    51: ("🌦️", "毛毛雨"),
    53: ("🌦️", "小雨"),
    55: ("🌧️", "细雨"),
    56: ("🌨️", "冻毛雨"),
    57: ("🌨️", "冻雨"),
    61: ("🌦️", "小雨"),
    63: ("🌧️", "中雨"),
    65: ("⛈️", "大雨"),
    66: ("🌨️", "轻冻雨"),
    67: ("🌨️", "强冻雨"),
    71: ("❄️", "小雪"),
    73: ("❄️", "中雪"),
    75: ("❄️", "大雪"),
    77: ("❄️", "雪粒"),
    80: ("🌦️", "阵雨"),
    81: ("🌧️", "中阵雨"),
    82: ("⛈️", "强阵雨"),
    85: ("🌨️", "阵雪"),
    86: ("❄️", "强阵雪"),
    95: ("⛈️", "雷阵雨"),
    96: ("⛈️", "雷暴冰雹"),
    99: ("⛈️", "强雷暴"),
}


def decode_wmo(code: Optional[int]) -> Tuple[str, str]:
    if code is None:
        return ("🌤️", "未知")
    return WMO_CODE_MAP.get(int(code), ("🌤️", f"代码{code}"))


def fetch_batch_weather(
    spots: List[Dict[str, Any]],
    forecast_days: int = 14,
    timeout: int = 15,
) -> Tuple[Dict[str, List[Dict[str, Any]]], Dict[str, Any]]:
    """通过 Open-Meteo 批量接口拉取全国景区未来 14 天逐日天气（零 Key、零费用）。"""
    weather_by_id: Dict[str, List[Dict[str, Any]]] = {}
    stats: Dict[str, Any] = {
        "provider": "open-meteo",
        "spots_total": len(spots),
        "spots_ok": 0,
        "errors": [],
    }

    chunk_size = 20
    ctx = ssl.create_default_context()

    for i in range(0, len(spots), chunk_size):
        chunk = spots[i : i + chunk_size]
        lats = ",".join(f"{float(s['lat']):.4f}" for s in chunk)
        lons = ",".join(f"{float(s['lon']):.4f}" for s in chunk)
        params = urllib.parse.urlencode(
            {
                "latitude": lats,
                "longitude": lons,
                "daily": (
                    "weather_code,temperature_2m_max,temperature_2m_min,"
                    "precipitation_sum,precipitation_probability_max,"
                    "cloud_cover_mean,wind_speed_10m_max"
                ),
                "timezone": "Asia/Shanghai",
                "forecast_days": str(forecast_days),
            }
        )
        url = f"https://api.open-meteo.com/v1/forecast?{params}"

        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ScenicWeatherRadar/2.0"})
            with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
                payload = json.loads(resp.read().decode("utf-8"))

            # Open-Meteo 单个坐标返回 dict，多个坐标返回 list[dict]
            records = payload if isinstance(payload, list) else [payload]
            for spot, rec in zip(chunk, records):
                daily = rec.get("daily") or {}
                dates = daily.get("time") or []
                wcodes = daily.get("weather_code") or []
                tmaxs = daily.get("temperature_2m_max") or []
                tmins = daily.get("temperature_2m_min") or []
                precips = daily.get("precipitation_sum") or []
                probs = daily.get("precipitation_probability_max") or []
                clouds = daily.get("cloud_cover_mean") or []
                winds = daily.get("wind_speed_10m_max") or []

                days_list: List[Dict[str, Any]] = []
                for idx, d_str in enumerate(dates):
                    wc = wcodes[idx] if idx < len(wcodes) else None
                    icon, label = decode_wmo(wc)
                    days_list.append(
                        {
                            "date": d_str,
                            "wcode": wc,
                            "icon": icon,
                            "label": label,
                            "tmax": round(tmaxs[idx], 1) if idx < len(tmaxs) and tmaxs[idx] is not None else None,
                            "tmin": round(tmins[idx], 1) if idx < len(tmins) and tmins[idx] is not None else None,
                            "precip_mm": round(precips[idx], 1) if idx < len(precips) and precips[idx] is not None else 0.0,
                            "precip_prob": int(probs[idx]) if idx < len(probs) and probs[idx] is not None else 0,
                            "cloud": int(clouds[idx]) if idx < len(clouds) and clouds[idx] is not None else 50,
                            "wind_max": round(winds[idx], 1) if idx < len(winds) and winds[idx] is not None else 0.0,
                        }
                    )
                if days_list:
                    weather_by_id[spot["id"]] = days_list
                    stats["spots_ok"] += 1
        except Exception as exc:
            stats["errors"].append(f"batch {i // chunk_size + 1}: {type(exc).__name__}: {exc}")

    return weather_by_id, stats


def evaluate_scenic_window(
    spot: Dict[str, Any],
    weather_days: List[Dict[str, Any]],
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    """根据指定日期窗口（默认未来3天）评估景色美观度与户外气象现象（云海/雾凇/晴朗/劝退）。"""
    base = int(spot.get("beauty_base", 85))
    elev = int(spot.get("elevation", 500))
    best_months = set(spot.get("best_months", []))

    if not weather_days:
        return {
            "beauty_score": base,
            "weather_badge": "🌤️ 暂无预报",
            "phenomenon": "天气数据待更新",
            "best_day": None,
            "warning": None,
        }

    # 筛选时间窗口
    window: List[Tuple[int, Dict[str, Any]]] = []
    for idx, day in enumerate(weather_days):
        d = day["date"]
        if start_date and d < start_date:
            continue
        if end_date and d > end_date:
            continue
        window.append((idx, day))

    if not window:
        window = [(idx, day) for idx, day in enumerate(weather_days[:3])]

    best_day_score = -999
    best_day_obj = window[0][1]
    cloud_sea_hit = False
    snow_rime_hit = False
    clear_sky_hit = False
    warning_days: List[str] = []
    severe_day_reasons: Dict[str, str] = {}

    for idx, day in window:
        wc = day.get("wcode")
        wc = int(wc) if wc is not None else 2
        prob = int(day.get("precip_prob") or 0)
        precip = float(day.get("precip_mm") or 0.0)
        cloud = int(day.get("cloud") or 50)
        wind = float(day.get("wind_max") or 0.0)
        tmin = day.get("tmin")

        day_mod = 0
        # 晴朗通透
        if wc in (0, 1) and prob < 25:
            day_mod += 5
            clear_sky_hit = True
        elif wc == 2 and prob < 35:
            day_mod += 2
            clear_sky_hit = True
        elif wc == 3:
            day_mod -= 6
        elif wc in (45, 48):
            day_mod -= 4

        # 雨后初晴 -> 云海概率
        prev_day = weather_days[idx - 1] if idx > 0 else None
        if prev_day and (float(prev_day.get("precip_mm") or 0) >= 1.0 or int(prev_day.get("precip_prob") or 0) >= 50):
            if wc in (0, 1, 2, 3) and prob < 40 and elev >= 800:
                cloud_sea_hit = True
                day_mod += 6
        elif elev >= 1200 and wc in (1, 2) and 25 <= cloud <= 70 and wind < 30:
            cloud_sea_hit = True
            day_mod += 4

        # 雾凇/雪景条件（高海拔低温雾凇，或低海拔直接下雪如西湖断桥残雪/故宫雪景）
        if wc in (48, 71, 73, 75, 77, 85, 86) or (
            elev >= 1200 and tmin is not None and float(tmin) <= 0.0 and (cloud >= 45 or prob >= 35)
        ):
            snow_rime_hit = True
            if wc in (71, 73, 85):
                day_mod += 6 if spot.get("style_group") == "culture" else 4

        # 恶劣天气逐日判定
        day_reason = None
        if wc in (65, 82, 95, 96, 99) or precip >= 15.0 or prob >= 75:
            day_mod -= 28
            day_reason = "较强降水或雷暴"
        elif wc in (51, 53, 55, 61, 63, 80, 81) or prob >= 55:
            day_mod -= 14

        if wind >= 45:
            day_mod -= 16
            day_reason = "阵风强劲（≥45km/h）" if not day_reason else f"{day_reason}及强阵风"

        if day_reason:
            warning_days.append(day["date"])
            severe_day_reasons[day["date"]] = day_reason

        if day_mod > best_day_score:
            best_day_score = day_mod
            best_day_obj = day

    best_day_severe = best_day_obj["date"] in severe_day_reasons
    severe_warning = None
    if best_day_severe:
        severe_warning = f"⚠️ 窗口期最佳日仍有{severe_day_reasons[best_day_obj['date']]}，谨防滑坠与封山"
    elif warning_days:
        short_days = "、".join(d[5:] for d in warning_days[:3])
        more = f"等{len(warning_days)}天" if len(warning_days) > 3 else ""
        severe_warning = f"提示：{short_days}{more}有较强雨风，建议优先选绿色高亮的最佳日出行"

    # 当季加成
    try:
        ref_month = int(best_day_obj["date"][5:7])
    except Exception:
        ref_month = dt.date.today().month
    season_bonus = 2 if ref_month in best_months else -5

    final_score = max(35, min(100, base + best_day_score + season_bonus))

    phenomena: List[str] = []
    if cloud_sea_hit:
        phenomena.append("☁️ 易出云海")
    if snow_rime_hit:
        phenomena.append("❄️ 雾凇/雪景概率高")
    if clear_sky_hit and not best_day_severe:
        phenomena.append("☀️ 晴朗通透宜出片")
    if not phenomena:
        phenomena.append(f"{best_day_obj['icon']} {best_day_obj['label']}")

    return {
        "beauty_score": final_score,
        "weather_badge": f"{best_day_obj['icon']} {best_day_obj['label']} {best_day_obj['tmin']}~{best_day_obj['tmax']}°C",
        "phenomenon": " · ".join(phenomena),
        "best_day": best_day_obj["date"],
        "warning": severe_warning,
        "best_day_severe": best_day_severe,
    }
