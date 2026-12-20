(() => {
  const STORAGE_KEY = "china_outdoor_radar_v2";

  const state = {
    spots: [],
    deals: [],
    cities: [],
    updatedAt: "",
    isLocal: false,
    activeTab: "spots", // 'spots' | 'deals'
    region: "all",
    userPrefs: loadUserPrefs(),
  };

  const els = {
    originBadge: document.getElementById("originBadge"),
    refreshBtn: document.getElementById("refreshBtn"),
    exportFavBtn: document.getElementById("exportFavBtn"),
    updatedAt: document.getElementById("updatedAt"),
    modeBadge: document.getElementById("modeBadge"),
    statSpots: document.getElementById("statSpots"),
    statSpotsSub: document.getElementById("statSpotsSub"),
    statGreatWeather: document.getElementById("statGreatWeather"),
    statDeals: document.getElementById("statDeals"),
    statSaved: document.getElementById("statSaved"),
    originCitySelect: document.getElementById("originCitySelect"),
    gpsBtn: document.getElementById("gpsBtn"),
    originHint: document.getElementById("originHint"),
    radiusSlider: document.getElementById("radiusSlider"),
    radiusLabel: document.getElementById("radiusLabel"),
    radiusPresets: document.getElementById("radiusPresets"),
    startDateInput: document.getElementById("startDateInput"),
    endDateInput: document.getElementById("endDateInput"),
    dateRangeLabel: document.getElementById("dateRangeLabel"),
    datePresets: document.getElementById("datePresets"),
    tabBtns: document.querySelectorAll(".tab-btn"),
    tabSpotsCount: document.getElementById("tabSpotsCount"),
    tabDealsCount: document.getElementById("tabDealsCount"),
    searchInput: document.getElementById("searchInput"),
    provinceFilter: document.getElementById("provinceFilter"),
    styleGroupFilter: document.getElementById("styleGroupFilter"),
    landscapeFilter: document.getElementById("landscapeFilter"),
    dealTypeFilter: document.getElementById("dealTypeFilter"),
    sortFilter: document.getElementById("sortFilter"),
    regionPills: document.getElementById("regionPills"),
    onlyGoodWeather: document.getElementById("onlyGoodWeather"),
    onlyHasDeal: document.getElementById("onlyHasDeal"),
    hideExpired: document.getElementById("hideExpired"),
    onlySaved: document.getElementById("onlySaved"),
    resultCount: document.getElementById("resultCount"),
    cardsGrid: document.getElementById("cardsGrid"),
    toast: document.getElementById("toast"),
  };

  function loadUserPrefs() {
    const defaults = {
      origin: { mode: "none", name: "", province: "", lat: null, lon: null },
      maxRadiusKm: 4000,
      saved: {},
      visited: {},
      notes: {},
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        origin: parsed.origin || defaults.origin,
      };
    } catch {
      return defaults;
    }
  }

  function saveUserPrefs() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.userPrefs));
    updateSavedStat();
  }

  function showToast(msg, duration = 3500) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      els.toast.hidden = true;
    }, duration);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    if (typeof lat2 !== "number" || typeof lon2 !== "number") return null;
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function formatTravelLabel(km) {
    if (km === null || km === undefined) return "距离待定";
    if (km <= 60) return `约 ${km}km · 同城/自驾1h内`;
    if (km <= 300) {
      const h = Math.max(0.3, Math.round((km / 180) * 10) / 10);
      return `约 ${km}km · 高铁/自驾约${h}h`;
    }
    if (km <= 950) {
      const h = Math.round((km / 210) * 10) / 10;
      return `约 ${km}km · 高铁约${h}h`;
    }
    const h = Math.round((km / 750 + 1.5) * 10) / 10;
    return `约 ${km}km · 跨省长线(飞约${h}h)`;
  }

  // 与后端 radar/weather.py 一致的实时天气+风光评分算法（在浏览器内按用户所选日期实时计算）
  function evaluateSpotWindow(spot, startDate, endDate) {
    const days = Array.isArray(spot.weather_days) ? spot.weather_days : [];
    const base = Number(spot.beauty_base || 85);
    const elev = Number(spot.elevation || 500);
    const bestMonths = new Set(spot.best_months || []);

    if (!days.length) {
      return {
        beautyScore: spot.beauty_score || base,
        phenomenon: spot.phenomenon || "天气预报待更新",
        warning: spot.warning || null,
        bestDay: null,
        windowDays: [],
      };
    }

    let windowPairs = [];
    days.forEach((d, idx) => {
      if (startDate && d.date < startDate) return;
      if (endDate && d.date > endDate) return;
      windowPairs.push({ idx, day: d });
    });

    if (!windowPairs.length) {
      windowPairs = days.slice(0, 3).map((d, idx) => ({ idx, day: d }));
    }

    let bestDayMod = -999;
    let bestDayObj = windowPairs[0].day;
    let cloudSea = false;
    let snowRime = false;
    let clearSky = false;
    let warning = null;

    for (const { idx, day } of windowPairs) {
      const wc = day.wcode ?? 2;
      const prob = Number(day.precip_prob || 0);
      const precip = Number(day.precip_mm || 0);
      const cloud = Number(day.cloud ?? 50);
      const wind = Number(day.wind_max || 0);
      const tmin = day.tmin;

      let mod = 0;
      if ((wc === 0 || wc === 1) && prob < 25) {
        mod += 5;
        clearSky = true;
      } else if (wc === 2 && prob < 35) {
        mod += 2;
        clearSky = true;
      } else if (wc === 3) {
        mod -= 6;
      } else if (wc === 45 || wc === 48) {
        mod -= 4;
      }

      const prev = idx > 0 ? days[idx - 1] : null;
      if (prev && (Number(prev.precip_mm || 0) >= 1.0 || Number(prev.precip_prob || 0) >= 50)) {
        if ([0, 1, 2, 3].includes(wc) && prob < 40 && elev >= 800) {
          cloudSea = true;
          mod += 6;
        }
      } else if (elev >= 1200 && [1, 2].includes(wc) && cloud >= 25 && cloud <= 70 && wind < 30) {
        cloudSea = true;
        mod += 4;
      }

      if (
        [48, 71, 73, 75, 77, 85, 86].includes(wc) ||
        (elev >= 1200 && tmin !== null && Number(tmin) <= 0 && (cloud >= 45 || prob >= 35))
      ) {
        snowRime = true;
        if ([71, 73, 85].includes(wc)) {
          mod += spot.style_group === "culture" ? 6 : 4;
        }
      }

      if ([65, 82, 95, 96, 99].includes(wc) || precip >= 15 || prob >= 75) {
        mod -= 28;
        warning = "⚠️ 窗口期有较强降水或雷暴，谨防滑坠与封山";
      } else if ([51, 53, 55, 61, 63, 80, 81].includes(wc) || prob >= 55) {
        mod -= 14;
      }

      if (wind >= 45) {
        mod -= 16;
        warning = "⚠️ 阵风强劲（≥45km/h），高海拔或索道可能停运";
      }

      if (mod > bestDayMod) {
        bestDayMod = mod;
        bestDayObj = day;
      }
    }

    const refMonth = parseInt(String(bestDayObj.date).slice(5, 7), 10);
    const seasonBonus = bestMonths.has(refMonth) ? 2 : -5;
    const beautyScore = Math.max(35, Math.min(100, base + bestDayMod + seasonBonus));

    const phenomena = [];
    if (cloudSea) phenomena.push("☁️ 易出云海");
    if (snowRime) phenomena.push("❄️ 雾凇/雪景概率高");
    if (clearSky && !warning) phenomena.push("☀️ 晴朗通透宜出片");
    if (!phenomena.length) phenomena.push(`${bestDayObj.icon} ${bestDayObj.label}`);

    return {
      beautyScore,
      phenomenon: phenomena.join(" · "),
      warning,
      bestDay: bestDayObj.date,
      windowDays: windowPairs.map((p) => p.day),
    };
  }

  function populateSelectors() {
    // 城市下拉（默认不定位）
    const cities = state.cities.length
      ? state.cities
      : [{ name: "上饶", province: "江西", region: "华东", lat: 28.4549, lon: 117.9434 }];
    els.originCitySelect.innerHTML =
      `<option value="">-- 不定位（全国视角）--</option>` +
      cities
        .map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.province)} · ${escapeHtml(c.name)}</option>`)
        .join("");
    if (state.userPrefs.origin.mode === "city" && state.userPrefs.origin.name) {
      els.originCitySelect.value = state.userPrefs.origin.name;
    } else {
      els.originCitySelect.value = "";
    }

    // 景观类型下拉
    const landscapes = Array.from(new Set(state.spots.map((s) => s.landscape_type).filter(Boolean))).sort();
    els.landscapeFilter.innerHTML =
      `<option value="all">全部细分类型</option>` +
      landscapes.map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join("");

    // 省份下拉
    const provs = Array.from(
      new Set([...state.spots.map((s) => s.province), ...state.deals.map((d) => d.province)].filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "zh-CN"));
    els.provinceFilter.innerHTML =
      `<option value="all">全部省份</option>` +
      provs.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");

    // 距离滑块初始化
    els.radiusSlider.value = String(state.userPrefs.maxRadiusKm || 4000);
    updateRadiusUI(Number(els.radiusSlider.value));
    updateOriginBadge();

    // 初始化可用天气日期边界
    const sampleDays = (state.spots.find((s) => s.weather_days && s.weather_days.length) || {}).weather_days || [];
    if (sampleDays.length) {
      const minD = sampleDays[0].date;
      const maxD = sampleDays[sampleDays.length - 1].date;
      els.startDateInput.min = minD;
      els.startDateInput.max = maxD;
      els.endDateInput.min = minD;
      els.endDateInput.max = maxD;
      applyDatePreset("3days");
    } else {
      const todayStr = formatLocalDate(new Date());
      els.startDateInput.value = todayStr;
      els.endDateInput.value = todayStr;
    }
  }

  function formatLocalDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function applyDatePreset(preset) {
    const sampleDays = (state.spots.find((s) => s.weather_days && s.weather_days.length) || {}).weather_days || [];
    const baseStr = sampleDays.length ? sampleDays[0].date : formatLocalDate(new Date());
    const maxStr = sampleDays.length ? sampleDays[sampleDays.length - 1].date : baseStr;

    const addDays = (dateStr, n) => {
      const d = new Date(dateStr + "T00:00:00");
      d.setDate(d.getDate() + n);
      const res = formatLocalDate(d);
      return res > maxStr ? maxStr : res;
    };

    let start = baseStr;
    let end = baseStr;
    let label = "今天";

    if (preset === "today") {
      start = baseStr;
      end = baseStr;
      label = `今天 (${start.slice(5)})`;
    } else if (preset === "tomorrow") {
      start = addDays(baseStr, 1);
      end = start;
      label = `明天 (${start.slice(5)})`;
    } else if (preset === "weekend") {
      const d = new Date(baseStr + "T00:00:00");
      const dayOfWeek = d.getDay(); // 0=Sun, 6=Sat
      if (dayOfWeek === 6) {
        start = baseStr;
        end = addDays(baseStr, 1);
      } else if (dayOfWeek === 0) {
        start = baseStr;
        end = baseStr;
      } else {
        const diffSat = 6 - dayOfWeek;
        start = addDays(baseStr, diffSat);
        end = addDays(baseStr, diffSat + 1);
      }
      label = `本周末 (${start.slice(5)}~${end.slice(5)})`;
    } else if (preset === "3days") {
      start = baseStr;
      end = addDays(baseStr, 2);
      label = "未来 3 天";
    } else if (preset === "7days") {
      start = baseStr;
      end = addDays(baseStr, 6);
      label = "未来 7 天";
    }

    els.startDateInput.value = start;
    els.endDateInput.value = end;
    els.dateRangeLabel.textContent = label;

    els.datePresets.querySelectorAll(".mini-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === preset);
    });
  }

  function updateOriginBadge() {
    const o = state.userPrefs.origin;
    if (o.mode === "gps") {
      els.originBadge.textContent = `🎯 出发地：当前 GPS 定位`;
      els.originHint.textContent = `已使用当前定位 (${o.lat.toFixed(2)}, ${o.lon.toFixed(2)})，可按距离筛选`;
    } else if (o.mode === "city" && o.name) {
      els.originBadge.textContent = `📍 出发地：${o.province} · ${o.name}`;
      els.originHint.textContent = "已按所选城市计算全国距离（选回“不定位”可恢复全国视角）";
    } else {
      els.originBadge.textContent = `🌏 全国视角 · 未设置出发地`;
      els.originHint.textContent = "默认不定位；如需按距离筛选，可选择城市或点击一键定位";
    }
  }

  function updateRadiusUI(km) {
    els.radiusLabel.textContent = km >= 4000 ? "全国不限" : `≤ ${km} km`;
    els.radiusPresets.querySelectorAll(".mini-pill").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.radius) === km);
    });
  }

  function updateSavedStat() {
    const count = Object.values(state.userPrefs.saved || {}).filter(Boolean).length;
    els.statSaved.textContent = count;
  }

  async function detectLocalMode() {
    try {
      const resp = await fetch("/api/status", { cache: "no-store" });
      if (resp.ok) {
        const info = await resp.json();
        if (info.mode === "local") {
          state.isLocal = true;
          els.refreshBtn.hidden = false;
          els.modeBadge.textContent = "本地可刷新模式";
          return;
        }
      }
    } catch {
      // GitHub Pages 静态托管模式
    }
    els.modeBadge.textContent = "在线只读看板";
  }

  async function loadData() {
    const endpoint = state.isLocal ? "/api/deals" : `data/deals.json?t=${Date.now()}`;
    try {
      const resp = await fetch(endpoint, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      state.spots = Array.isArray(data.spots) ? data.spots : [];
      state.deals = Array.isArray(data.deals) ? data.deals : [];
      state.cities = Array.isArray(data.cities) ? data.cities : [];
      state.updatedAt = data.updated_at || "未知";
      els.updatedAt.textContent = `更新于：${state.updatedAt}`;
      populateSelectors();
      render();
    } catch (err) {
      els.cardsGrid.innerHTML = `<div class="empty-state">加载数据失败：${escapeHtml(err.message)}。<br/>请先运行 <code>python3 run.py</code> 生成数据。</div>`;
    }
  }

  function computeFilteredSpots() {
    const orig = state.userPrefs.origin;
    const maxKm = Number(state.userPrefs.maxRadiusKm || 4000);
    const startD = els.startDateInput.value;
    const endD = els.endDateInput.value;
    const kw = els.searchInput.value.trim().toLowerCase();
    const prov = els.provinceFilter.value;
    const styleGroup = els.styleGroupFilter.value;
    const landscape = els.landscapeFilter.value;
    const onlyGoodWeather = els.onlyGoodWeather.checked;
    const onlyHasDeal = els.onlyHasDeal.checked;
    const onlySaved = els.onlySaved.checked;
    const sortBy = els.sortFilter.value;

    const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
    const list = [];
    for (const s of state.spots) {
      const km = hasOrigin ? haversineKm(orig.lat, orig.lon, s.lat, s.lon) : null;
      if (hasOrigin && maxKm < 4000 && km !== null && km > maxKm) continue;
      if (state.region !== "all" && s.region !== state.region) continue;
      if (prov !== "all" && s.province !== prov) continue;
      if (styleGroup !== "all" && (s.style_group || "nature") !== styleGroup) continue;
      if (landscape !== "all" && s.landscape_type !== landscape) continue;
      if (onlyHasDeal && !s.has_deal) continue;
      if (onlySaved && !state.userPrefs.saved[s.id]) continue;

      const evalRes = evaluateSpotWindow(s, startD, endD);
      if (onlyGoodWeather && evalRes.beautyScore < 85) continue;

      if (kw) {
        const dealTexts = (s.matched_deals || []).map((m) => m.title).join(" ");
        const hay = `${s.name} ${s.province} ${s.city} ${s.landscape_type} ${s.season_notes} ${evalRes.phenomenon} ${dealTexts}`.toLowerCase();
        if (!hay.includes(kw)) continue;
      }

      const dealBonus = s.has_free_deal ? 12 : s.has_deal ? 7 : 0;
      list.push({
        ...s,
        km,
        travelLabel: hasOrigin ? formatTravelLabel(km) : `${s.province} · ${s.city}`,
        eval: evalRes,
        combinedScore: evalRes.beautyScore + dealBonus,
      });
    }

    list.sort((a, b) => {
      if (sortBy === "distance") {
        return (a.km ?? 99999) - (b.km ?? 99999);
      }
      if (sortBy === "combined") {
        return b.combinedScore - a.combinedScore;
      }
      if (sortBy === "value") {
        const va = a.has_free_deal ? 2 : a.has_deal ? 1 : 0;
        const vb = b.has_free_deal ? 2 : b.has_deal ? 1 : 0;
        if (vb !== va) return vb - va;
        return b.eval.beautyScore - a.eval.beautyScore;
      }
      return b.eval.beautyScore - a.eval.beautyScore;
    });

    return list;
  }

  function computeFilteredDeals() {
    const orig = state.userPrefs.origin;
    const maxKm = Number(state.userPrefs.maxRadiusKm || 4000);
    const kw = els.searchInput.value.trim().toLowerCase();
    const prov = els.provinceFilter.value;
    const dealType = els.dealTypeFilter.value;
    const hideExpired = els.hideExpired.checked;
    const onlySaved = els.onlySaved.checked;
    const sortBy = els.sortFilter.value;

    const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
    const list = [];
    for (const d of state.deals) {
      if (hideExpired && d.status === "expired") continue;
      if (state.region !== "all" && d.region !== state.region && d.region !== "全国") continue;
      if (prov !== "all" && d.province !== prov) continue;
      if (dealType !== "all" && d.deal_type !== dealType) continue;
      if (onlySaved && !state.userPrefs.saved[d.id]) continue;

      const km = hasOrigin ? haversineKm(orig.lat, orig.lon, d.lat, d.lon) : null;
      if (hasOrigin && maxKm < 4000 && km !== null && km > maxKm) continue;

      if (kw) {
        const hay = `${d.spot_name} ${d.title} ${d.summary} ${d.province} ${d.city} ${d.audience} ${d.hiking_tip}`.toLowerCase();
        if (!hay.includes(kw)) continue;
      }

      list.push({
        ...d,
        km,
        travelLabel: hasOrigin && km !== null ? formatTravelLabel(km) : `${d.province} · ${d.city}`,
      });
    }

    list.sort((a, b) => {
      if (sortBy === "distance") {
        return (a.km ?? 99999) - (b.km ?? 99999);
      }
      return (b.score || 0) - (a.score || 0);
    });

    return list;
  }

  function renderSpotCard(s) {
    const isSaved = !!state.userPrefs.saved[s.id];
    const isVisited = !!state.userPrefs.visited[s.id];
    const note = state.userPrefs.notes[s.id] || "";
    const scoreClass = s.eval.warning ? "score-pill score-warn" : "score-pill";
    const shortName = String(s.name).split("（")[0].split("&")[0].trim();
    const coverFallbackCls = `${s.style_group === "culture" ? "culture-fallback" : ""} ${s.image_url ? "" : "no-img"}`;

    const weatherChips = (s.eval.windowDays || [])
      .map((d) => {
        const isBest = d.date === s.eval.bestDay;
        return `
        <div class="day-chip ${isBest ? "best-day" : ""}">
          <div class="d-date">${escapeHtml(d.date.slice(5))}</div>
          <div class="d-icon">${escapeHtml(d.icon)}</div>
          <div class="d-temp">${escapeHtml(d.tmin)}~${escapeHtml(d.tmax)}°</div>
          <div class="d-meta">雨${escapeHtml(d.precip_prob)}%</div>
        </div>`;
      })
      .join("");

    const dealsHtml =
      s.matched_deals && s.matched_deals.length
        ? `<div class="matched-deals-box">
            <strong>🎫 匹配优惠：</strong>
            ${s.matched_deals
              .map(
                (m) =>
                  `<div>• [${escapeHtml(m.deal_type)}] <a href="${escapeHtml(m.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.title)}</a></div>`
              )
              .join("")}
          </div>`
        : "";

    return `
      <article class="card" data-id="${escapeHtml(s.id)}">
        <div class="card-cover ${coverFallbackCls}">
          ${s.image_url ? `<img src="${escapeHtml(s.image_url)}" loading="lazy" alt="${escapeHtml(s.name)}" onerror="this.parentElement.classList.add('no-img'); this.remove();" />` : ""}
          <div class="cover-overlay-top">
            <span class="tag ${s.style_group === "culture" ? "tag-amber" : "tag-purple"}">${s.style_group === "culture" ? "🏯" : "⛰️"} ${escapeHtml(s.landscape_type)}</span>
            <span class="${scoreClass}">✨ ${escapeHtml(s.eval.beautyScore)}分</span>
          </div>
          <div class="cover-overlay-bottom">
            <h2 class="spot-name">
              ${escapeHtml(s.name)}
              <span class="spot-sub">海拔${escapeHtml(s.elevation)}m</span>
            </h2>
          </div>
        </div>

        <div class="card-body">
          <div class="badges">
            <span class="tag tag-blue">📍 ${escapeHtml(s.travelLabel)}</span>
            ${s.has_free_deal ? `<span class="tag tag-green">🎫 可免票/有优惠</span>` : ""}
          </div>

          <p class="card-summary">${escapeHtml(s.season_notes)}</p>

          <div class="phenomenon-bar">
            气象看点：${escapeHtml(s.eval.phenomenon)}
          </div>

          ${s.eval.warning ? `<div class="warning-bar">${escapeHtml(s.eval.warning)}</div>` : ""}

          ${weatherChips ? `<div class="weather-strip">${weatherChips}</div>` : ""}

          ${dealsHtml}

          <div class="info-list">
            <div><strong>门票参考：</strong>${escapeHtml(s.ticket_normal)}</div>
            <div><strong>颜值底分：</strong>${escapeHtml(s.beauty_base)}分</div>
          </div>

          <div class="pitfall-box">
            <strong>🥾 贴士：</strong>${escapeHtml(s.hiking_tip)}
          </div>

          <input
            class="note-input"
            type="text"
            data-note-id="${escapeHtml(s.id)}"
            value="${escapeHtml(note)}"
            placeholder="写点出行备忘（如：带冰爪、蹲日照金山）..."
          />

          <div class="card-footer">
            <div class="action-group">
              <button class="mini-btn ${isSaved ? "active-star" : ""}" data-action="save" data-id="${escapeHtml(s.id)}">
                ${isSaved ? "⭐ 已加想去" : "☆ 想去"}
              </button>
              <button class="mini-btn ${isVisited ? "active-done" : ""}" data-action="visit" data-id="${escapeHtml(s.id)}">
                ${isVisited ? "✅ 已打卡" : "打卡"}
              </button>
            </div>
            <div class="action-group">
              <a class="link-btn" href="https://search.bilibili.com/all?keyword=${encodeURIComponent(shortName + " 风景 航拍")}" target="_blank" rel="noopener noreferrer">🎬 实景视频</a>
              <a class="link-btn" href="https://www.bing.com/search?q=${encodeURIComponent(shortName + " 最新门票 预约")}" target="_blank" rel="noopener noreferrer">公告 ↗</a>
            </div>
          </div>
        </div>
      </article>`;
  }

  function renderDealCard(d) {
    const isSaved = !!state.userPrefs.saved[d.id];
    const isVisited = !!state.userPrefs.visited[d.id];
    const note = state.userPrefs.notes[d.id] || "";
    const srcBadge =
      d.source_type === "curated"
        ? `<span class="tag tag-purple">常驻精选</span>`
        : `<span class="tag tag-green">实时采集</span>`;

    return `
      <article class="card deal-card ${d.status === "expired" ? "expired" : ""}" data-id="${escapeHtml(d.id)}">
        <div class="card-top">
          <div class="badges">
            <span class="tag tag-green">${escapeHtml(d.deal_type || "优惠")}</span>
            <span class="tag tag-blue">📍 ${escapeHtml(d.travelLabel)}</span>
            ${srcBadge}
            ${d.status === "expired" ? `<span class="tag tag-gray">已过期</span>` : ""}
          </div>
          <span class="score-pill">${escapeHtml(d.score || 0)}分</span>
        </div>

        <h2 class="spot-name">${escapeHtml(d.spot_name)}</h2>
        <p class="card-title">${escapeHtml(d.title)}</p>
        <p class="card-summary">${escapeHtml(d.summary)}</p>

        <div class="info-list">
          <div><strong>地区：</strong>${escapeHtml(d.province)} · ${escapeHtml(d.city)}</div>
          <div><strong>截止：</strong>${escapeHtml(d.valid_until || "详见原文")}</div>
          <div><strong>人群：</strong>${escapeHtml(d.audience || "见公告")}</div>
          <div><strong>发布：</strong>${escapeHtml(d.published_at || "-")}</div>
        </div>

        <div class="pitfall-box">
          <strong>🥾 户外避坑：</strong>${escapeHtml(d.hiking_tip || "注意核对景交车/索道与预约要求。")}
        </div>

        <input
          class="note-input"
          type="text"
          data-note-id="${escapeHtml(d.id)}"
          value="${escapeHtml(note)}"
          placeholder="写点出行备忘..."
        />

        <div class="card-footer">
          <div class="action-group">
            <button class="mini-btn ${isSaved ? "active-star" : ""}" data-action="save" data-id="${escapeHtml(d.id)}">
              ${isSaved ? "⭐ 已加想去" : "☆ 想去"}
            </button>
            <button class="mini-btn ${isVisited ? "active-done" : ""}" data-action="visit" data-id="${escapeHtml(d.id)}">
              ${isVisited ? "✅ 已打卡" : "打卡"}
            </button>
          </div>
          <a class="link-btn" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">查看原文 / 核实 ↗</a>
        </div>
      </article>`;
  }

  function render() {
    const spots = computeFilteredSpots();
    const deals = computeFilteredDeals();

    // 同步统计与角标
    const greatCount = spots.filter((s) => s.eval.beautyScore >= 90).length;
    els.statSpots.textContent = spots.length;
    els.statSpotsSub.textContent =
      state.userPrefs.maxRadiusKm >= 4000 ? "全国精选自然风光" : `距你 ${state.userPrefs.maxRadiusKm}km 内`;
    els.statGreatWeather.textContent = greatCount;
    els.statDeals.textContent = deals.length;
    els.tabSpotsCount.textContent = spots.length;
    els.tabDealsCount.textContent = deals.length;
    updateSavedStat();

    // 切换控件显示
    const isSpotTab = state.activeTab === "spots";
    document.querySelectorAll(".spot-only-control").forEach((el) => (el.hidden = !isSpotTab));
    document.querySelectorAll(".deal-only-control").forEach((el) => (el.hidden = isSpotTab));

    if (isSpotTab) {
      els.resultCount.textContent = `当前筛选出 ${spots.length} 处高颜值户外目的地（共收录 ${state.spots.length} 处）`;
      els.cardsGrid.innerHTML = spots.length
        ? spots.map(renderSpotCard).join("")
        : `<div class="empty-state">当前范围和条件下暂无匹配风光。<br/>试试把「目的地距离滑块」拉大，或放宽天气筛选。</div>`;
    } else {
      els.resultCount.textContent = `当前筛选出 ${deals.length} 条景区免票/优惠情报（共 ${state.deals.length} 条）`;
      els.cardsGrid.innerHTML = deals.length
        ? deals.map(renderDealCard).join("")
        : `<div class="empty-state">当前范围和条件下暂无优惠情报。<br/>试试切回「高颜值风光 & 实时天气」或拉大距离范围。</div>`;
    }
  }

  function bindEvents() {
    // 切换出发城市（支持切回“不定位”）
    els.originCitySelect.addEventListener("change", () => {
      if (!els.originCitySelect.value) {
        state.userPrefs.origin = { mode: "none", name: "", province: "", lat: null, lon: null };
        saveUserPrefs();
        updateOriginBadge();
        render();
        return;
      }
      const chosen = state.cities.find((c) => c.name === els.originCitySelect.value);
      if (!chosen) return;
      state.userPrefs.origin = {
        mode: "city",
        name: chosen.name,
        province: chosen.province,
        lat: chosen.lat,
        lon: chosen.lon,
      };
      saveUserPrefs();
      updateOriginBadge();
      render();
    });

    // GPS 一键定位
    els.gpsBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        showToast("当前浏览器不支持 GPS 定位，请直接下拉选择城市。");
        return;
      }
      els.gpsBtn.disabled = true;
      els.gpsBtn.textContent = "定位中...";
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          state.userPrefs.origin = {
            mode: "gps",
            name: "当前位置",
            province: "",
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          };
          saveUserPrefs();
          updateOriginBadge();
          render();
          showToast("已按你的当前位置重算全国距离！");
          els.gpsBtn.disabled = false;
          els.gpsBtn.textContent = "🎯 一键定位";
        },
        (err) => {
          showToast(`定位失败（${err.message}），请直接选择出发城市。`, 4000);
          els.gpsBtn.disabled = false;
          els.gpsBtn.textContent = "🎯 一键定位";
        },
        { timeout: 8000 }
      );
    });

    // 距离滑块与快捷档位
    els.radiusSlider.addEventListener("input", () => {
      const km = Number(els.radiusSlider.value);
      state.userPrefs.maxRadiusKm = km;
      updateRadiusUI(km);
      saveUserPrefs();
      render();
    });

    els.radiusPresets.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-radius]");
      if (!btn) return;
      const km = Number(btn.dataset.radius);
      state.userPrefs.maxRadiusKm = km;
      els.radiusSlider.value = String(km);
      updateRadiusUI(km);
      saveUserPrefs();
      render();
    });

    // 日期范围控制
    els.datePresets.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-preset]");
      if (!btn) return;
      applyDatePreset(btn.dataset.preset);
      render();
    });

    [els.startDateInput, els.endDateInput].forEach((input) =>
      input.addEventListener("change", () => {
        if (els.startDateInput.value && els.endDateInput.value && els.endDateInput.value < els.startDateInput.value) {
          els.endDateInput.value = els.startDateInput.value;
        }
        els.dateRangeLabel.textContent = `${els.startDateInput.value.slice(5)} ~ ${els.endDateInput.value.slice(5)}`;
        els.datePresets.querySelectorAll(".mini-pill").forEach((b) => b.classList.remove("active"));
        render();
      })
    );

    // 视图 Tabs
    els.tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.dataset.tab;
        els.tabBtns.forEach((b) => {
          const active = b.dataset.tab === state.activeTab;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", active ? "true" : "false");
        });
        render();
      });
    });

    // 大区 Pills
    els.regionPills.addEventListener("click", (e) => {
      const btn = e.target.closest(".pill");
      if (!btn) return;
      state.region = btn.dataset.region;
      els.regionPills.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      render();
    });

    // 其他筛选输入
    [
      els.searchInput,
      els.provinceFilter,
      els.styleGroupFilter,
      els.landscapeFilter,
      els.dealTypeFilter,
      els.sortFilter,
      els.onlyGoodWeather,
      els.onlyHasDeal,
      els.hideExpired,
      els.onlySaved,
    ].forEach((el) => el.addEventListener("input", render));

    // 卡片收藏/打卡/笔记
    els.cardsGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if (action === "save") {
        state.userPrefs.saved[id] = !state.userPrefs.saved[id];
      } else if (action === "visit") {
        state.userPrefs.visited[id] = !state.userPrefs.visited[id];
      }
      saveUserPrefs();
      render();
    });

    els.cardsGrid.addEventListener("change", (e) => {
      const input = e.target.closest("[data-note-id]");
      if (!input) return;
      state.userPrefs.notes[input.dataset.noteId] = input.value.trim();
      saveUserPrefs();
    });

    // 本地刷新
    els.refreshBtn.addEventListener("click", async () => {
      els.refreshBtn.disabled = true;
      els.refreshBtn.textContent = "⏳ 正在拉取最新天气与优惠...";
      try {
        const resp = await fetch("/api/refresh", { method: "POST" });
        const payload = await resp.json();
        if (!resp.ok || !payload.ok) throw new Error(payload.message || "刷新失败");
        const wOk = payload.result?.stats?.weather?.spots_ok ?? 0;
        const added = payload.result?.new_deals_count ?? 0;
        showToast(`刷新完成！已更新 ${wOk} 处全国景点14天天气，新增 ${added} 条优惠。`);
        await loadData();
      } catch (err) {
        showToast(`刷新失败：${err.message}`, 5000);
      } finally {
        els.refreshBtn.disabled = false;
        els.refreshBtn.textContent = "🔄 立即拉取最新天气与优惠";
      }
    });

    // 备份收藏
    els.exportFavBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.userPrefs, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `outdoor-radar-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("已导出你的位置偏好、收藏与出行备忘！");
    });
  }

  async function init() {
    bindEvents();
    await detectLocalMode();
    await loadData();
  }

  init();
})();
