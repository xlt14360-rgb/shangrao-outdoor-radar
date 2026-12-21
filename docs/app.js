(() => {
  const STORAGE_KEY = "china_outdoor_radar_v2";

  const AI_PLATFORMS = [
    { name: "DeepSeek", url: "https://chat.deepseek.com/" },
    { name: "Gemini", url: "https://gemini.google.com/" },
    { name: "豆包", url: "https://www.doubao.com/" },
    { name: "Kimi", url: "https://kimi.moonshot.cn/" },
    { name: "通义千问", url: "https://tongyi.aliyun.com/qianwen/" },
  ];

  const TRAVEL_STYLES = ["省钱穷游", "轻松慢逛", "摄影出片", "硬核徒步"];

  const state = {
    spots: [],
    trails: [],
    deals: [],
    cities: [],
    updatedAt: "",
    isLocal: false,
    activeTab: "spots",
    region: "all",
    styleGroup: "all",
    dealCategory: "all", // 'all' | 'free' | 'museum' | 'card' | 'discount' | 'alert'
    activeDatePreset: "3days",
    renderedSpots: [],
    renderedTrails: [],
    renderedDeals: [],
    openModalItem: null, // { type: 'spot' | 'trail' | 'deal' | 'planner', id?: string }
    modalNearbySelected: new Set(),
    plannerOrder: [], // spot ids
    plannerChecked: new Set(),
    plannerStyle: "省钱穷游",
    lastGeneratedPrompt: "",
    showPromptBox: false,
    showPromptPreview: false,
    lookupQuery: "",
    lookupLoading: false,
    lookupCandidates: [],
    lookupError: "",
    chinaGeo: null,
    chinaGeoLoading: false,
    mapEngine: "auto", // 'auto' | 'amap' | 'svg'
    mapEngineInitializing: false,
    amap: null,
    amapStyle: "normal",
    amapSatelliteLayer: null,
    amapRoadNetLayer: null,
    amapMarkers: [],
    amapOverlays: [],
    amapLastModeKey: null,
    amapRenderedBounds: null,
    amapRenderTimer: null,
    amapNeedsResize: true,
    myLiveLocation: null, // { lat, lon, ts }
    mapLayer: "spots", // 'all' | 'spots' | 'trails'
    mapPhenom: "all", // 'all' | 'cloud' | 'snow' | 'sunny' | 'free'
    mapSelected: null, // { type, id }
    mapView: { scale: 1, tx: 0, ty: 0 },
    userPrefs: loadUserPrefs(),
  };

  const els = {
    headerMeta: document.getElementById("headerMeta"),
    migrationBanner: document.getElementById("migrationBanner"),
    copyNewUrlBtn: document.getElementById("copyNewUrlBtn"),
    closeMigrationBtn: document.getElementById("closeMigrationBtn"),
    tabBtns: document.querySelectorAll(".seg-btn"),
    tabSpotsCount: document.getElementById("tabSpotsCount"),
    tabTrailsCount: document.getElementById("tabTrailsCount"),
    tabDealsCount: document.getElementById("tabDealsCount"),
    refreshBtn: document.getElementById("refreshBtn"),
    importFavBtn: document.getElementById("importFavBtn"),
    importFavInput: document.getElementById("importFavInput"),
    exportFavBtn: document.getElementById("exportFavBtn"),
    modeBadge: document.getElementById("modeBadge"),
    searchInput: document.getElementById("searchInput"),
    toggleOriginPanel: document.getElementById("toggleOriginPanel"),
    originTriggerText: document.getElementById("originTriggerText"),
    toggleDatePanel: document.getElementById("toggleDatePanel"),
    dateTriggerText: document.getElementById("dateTriggerText"),
    styleSegment: document.getElementById("styleSegment"),
    toggleMorePanel: document.getElementById("toggleMorePanel"),
    filterDot: document.getElementById("filterDot"),
    sortFilter: document.getElementById("sortFilter"),
    originPanel: document.getElementById("originPanel"),
    datePanel: document.getElementById("datePanel"),
    morePanel: document.getElementById("morePanel"),
    originProvinceSelect: document.getElementById("originProvinceSelect"),
    originCitySelect: document.getElementById("originCitySelect"),
    gpsBtn: document.getElementById("gpsBtn"),
    originHint: document.getElementById("originHint"),
    radiusLabelTitle: document.getElementById("radiusLabelTitle"),
    radiusSlider: document.getElementById("radiusSlider"),
    radiusLabel: document.getElementById("radiusLabel"),
    radiusPresets: document.getElementById("radiusPresets"),
    datePresets: document.getElementById("datePresets"),
    startDateInput: document.getElementById("startDateInput"),
    endDateInput: document.getElementById("endDateInput"),
    regionPills: document.getElementById("regionPills"),
    provinceFilter: document.getElementById("provinceFilter"),
    landscapeFilter: document.getElementById("landscapeFilter"),
    difficultyFilter: document.getElementById("difficultyFilter"),
    dealTypeFilter: document.getElementById("dealTypeFilter"),
    onlyGoodWeather: document.getElementById("onlyGoodWeather"),
    onlyHasDeal: document.getElementById("onlyHasDeal"),
    onlyFreeTrail: document.getElementById("onlyFreeTrail"),
    hideExpired: document.getElementById("hideExpired"),
    onlySaved: document.getElementById("onlySaved"),
    statSaved: document.getElementById("statSaved"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    toast: document.getElementById("toast"),
    resultCount: document.getElementById("resultCount"),
    openPlannerBtn: document.getElementById("openPlannerBtn"),
    plannerCount: document.getElementById("plannerCount"),
    liveLookupBar: document.getElementById("liveLookupBar"),
    dealCategoryBar: document.getElementById("dealCategoryBar"),
    updatedAt: document.getElementById("updatedAt"),
    cardsGrid: document.getElementById("cardsGrid"),
    mapSection: document.getElementById("mapSection"),
    mapStage: document.getElementById("mapStage"),
    amapContainer: document.getElementById("amapContainer"),
    amapStyleToggle: document.getElementById("amapStyleToggle"),
    mapScsInset: document.querySelector(".map-scs-inset"),
    chinaMapSvg: document.getElementById("chinaMapSvg"),
    scsInsetSvg: document.getElementById("scsInsetSvg"),
    mapTooltip: document.getElementById("mapTooltip"),
    mapPreviewCard: document.getElementById("mapPreviewCard"),
    mapLayerToggle: document.getElementById("mapLayerToggle"),
    mapPhenomToggle: document.getElementById("mapPhenomToggle"),
    mapDatePresets: document.getElementById("mapDatePresets"),
    mapFilterBtn: document.getElementById("mapFilterBtn"),
    mapFilterDot: document.getElementById("mapFilterDot"),
    mapFilterDrawer: document.getElementById("mapFilterDrawer"),
    mapFilterClose: document.getElementById("mapFilterClose"),
    mapLocateBtn: document.getElementById("mapLocateBtn"),
    mapLocateText: document.getElementById("mapLocateText"),
    mapZoomIn: document.getElementById("mapZoomIn"),
    mapZoomOut: document.getElementById("mapZoomOut"),
    mapZoomReset: document.getElementById("mapZoomReset"),
    detailModal: document.getElementById("detailModal"),
    modalCloseBtn: document.getElementById("modalCloseBtn"),
    modalContent: document.getElementById("modalContent"),
  };

  const DEFAULT_RADIUS_BY_TAB = {
    spots: 4000,
    trails: 4000,
    deals: 4000,
    map: 4000,
  };

  const TAB_RADIUS_LABELS = {
    spots: "风光距离范围",
    trails: "徒步距离范围",
    deals: "情报距离范围",
    map: "地图距离范围",
  };

  function normalizeRadius(val, fallback = 4000) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(100, Math.min(4000, Math.round(n)));
  }

  function getTabRadiusKm(tab = state.activeTab) {
    const map = state.userPrefs.radiusByTab;
    if (map && typeof map === "object" && tab in map) {
      return normalizeRadius(map[tab], 4000);
    }
    return normalizeRadius(state.userPrefs.maxRadiusKm, 4000);
  }

  function setTabRadiusKm(km, tab = state.activeTab) {
    const clamped = normalizeRadius(km, 4000);
    if (!state.userPrefs.radiusByTab || typeof state.userPrefs.radiusByTab !== "object") {
      state.userPrefs.radiusByTab = { ...DEFAULT_RADIUS_BY_TAB };
    }
    state.userPrefs.radiusByTab[tab] = clamped;
    if (tab === "spots") {
      state.userPrefs.maxRadiusKm = clamped;
    }
  }

  function loadUserPrefs() {
    const defaults = {
      origin: { mode: "none", name: "", province: "", lat: null, lon: null },
      maxRadiusKm: 4000,
      radiusByTab: { ...DEFAULT_RADIUS_BY_TAB },
      saved: {},
      visited: {},
      notes: {},
      customSpots: [],
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const legacyKm = normalizeRadius(parsed.maxRadiusKm, 4000);
      const rawMap = parsed.radiusByTab && typeof parsed.radiusByTab === "object" ? parsed.radiusByTab : {};
      const radiusByTab = {
        spots: normalizeRadius(rawMap.spots, legacyKm),
        trails: normalizeRadius(rawMap.trails, legacyKm),
        deals: normalizeRadius(rawMap.deals, legacyKm),
        map: normalizeRadius(rawMap.map, legacyKm),
      };
      return {
        ...defaults,
        ...parsed,
        maxRadiusKm: legacyKm,
        radiusByTab,
        origin: parsed.origin || defaults.origin,
        customSpots: Array.isArray(parsed.customSpots) ? parsed.customSpots : [],
      };
    } catch {
      return defaults;
    }
  }

  function saveUserPrefs() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.userPrefs));
    updateSavedCount();
  }

  function showToast(msg, duration = 3200) {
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

  function formatLocalDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    if (typeof lat2 !== "number" || typeof lon2 !== "number") return null;
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function formatShortDistance(km) {
    if (km === null || km === undefined) return "";
    if (km < 60) return `约${km}km`;
    if (km <= 950) return `约${km}km`;
    return `${Math.round(km / 100) / 10}千km`;
  }

  function formatTravelLabel(km) {
    if (km === null || km === undefined) return "未定位";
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

  function shortSpotTitle(name) {
    return String(name || "").split("（")[0].split("&")[0].trim();
  }

  function evaluateSpotWindow(spot, startDate, endDate) {
    const days = Array.isArray(spot.weather_days) ? spot.weather_days : [];
    const base = Number(spot.beauty_base || 85);
    const elev = Number(spot.elevation || 500);
    const bestMonths = new Set(spot.best_months || []);

    if (!days.length) {
      return {
        beautyScore: spot.beauty_score || base,
        phenomenon: spot.phenomenon || "天气待更新",
        phenomenaList: [],
        warning: spot.warning || null,
        bestDay: null,
        bestDayObj: null,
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
    const warningDays = [];
    const severeReasons = {};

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

      let dayReason = null;
      if ([65, 82, 95, 96, 99].includes(wc) || precip >= 15 || prob >= 75) {
        mod -= 28;
        dayReason = "较强降水或雷暴";
      } else if ([51, 53, 55, 61, 63, 80, 81].includes(wc) || prob >= 55) {
        mod -= 14;
      }

      if (wind >= 45) {
        mod -= 16;
        dayReason = dayReason ? `${dayReason}及强阵风` : "阵风强劲（≥45km/h）";
      }

      if (dayReason) {
        warningDays.push(day.date);
        severeReasons[day.date] = dayReason;
      }

      if (mod > bestDayMod) {
        bestDayMod = mod;
        bestDayObj = day;
      }
    }

    const isBestDaySevere = !!severeReasons[bestDayObj.date];
    let warning = null;
    let partialTag = "";
    if (isBestDaySevere) {
      warning = `窗口期最佳日仍有${severeReasons[bestDayObj.date]}，注意防滑与封山`;
    } else if (warningDays.length) {
      const shown = warningDays.slice(0, 2).map((d) => d.slice(5)).join("、");
      const more = warningDays.length > 2 ? `等${warningDays.length}天` : "";
      warning = `${shown}${more}有较强雨风，建议优先选绿色高亮的最佳日出行`;
      partialTag = warningDays.length === 1 ? `${warningDays[0].slice(5)}有雨风` : `部分日雨风`;
    }

    const refMonth = parseInt(String(bestDayObj.date).slice(5, 7), 10);
    const seasonBonus = bestMonths.has(refMonth) ? 2 : -5;
    const beautyScore = Math.max(35, Math.min(100, base + bestDayMod + seasonBonus));

    const phenomenaList = [];
    if (cloudSea) phenomenaList.push("☁️ 云海");
    if (snowRime) phenomenaList.push("❄️ 雾凇雪景");
    if (clearSky && !isBestDaySevere && !cloudSea) phenomenaList.push("☀️ 晴空");

    const longPhenomena = [];
    if (cloudSea) longPhenomena.push("☁️ 易出云海");
    if (snowRime) longPhenomena.push("❄️ 雾凇/雪景概率高");
    if (clearSky && !isBestDaySevere) longPhenomena.push("☀️ 晴朗通透宜出片");
    if (!longPhenomena.length) longPhenomena.push(`${bestDayObj.icon} ${bestDayObj.label}`);

    return {
      beautyScore,
      phenomenon: longPhenomena.join(" · "),
      phenomenaList,
      warning,
      isBestDaySevere,
      partialTag,
      bestDay: bestDayObj.date,
      bestDayObj,
      windowDays: windowPairs.map((p) => p.day),
    };
  }

  function getOriginCitiesList() {
    return state.cities.length
      ? state.cities
      : [{ name: "上饶", province: "江西", region: "华东", lat: 28.4549, lon: 117.9434 }];
  }

  function fillOriginCityOptions(province, selectedCityName = "") {
    if (!els.originCitySelect) return;
    if (!province) {
      els.originCitySelect.innerHTML = `<option value="">先选省份</option>`;
      els.originCitySelect.value = "";
      els.originCitySelect.disabled = true;
      return;
    }
    const list = getOriginCitiesList().filter((c) => c.province === province);
    els.originCitySelect.innerHTML = list
      .map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`)
      .join("");
    els.originCitySelect.disabled = list.length === 0;
    if (list.length) {
      const match = list.find((c) => c.name === selectedCityName);
      els.originCitySelect.value = match ? match.name : list[0].name;
    }
  }

  function syncOriginSelectors() {
    const cities = getOriginCitiesList();
    const provs = Array.from(new Set(cities.map((c) => c.province).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "zh-CN")
    );
    if (els.originProvinceSelect) {
      els.originProvinceSelect.innerHTML =
        `<option value="">不定位（全国视角）</option>` +
        provs.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
    }
    const o = state.userPrefs.origin;
    if (o && o.mode === "city" && o.name) {
      const match = cities.find((c) => c.name === o.name);
      const prov = match ? match.province : o.province || "";
      if (els.originProvinceSelect) els.originProvinceSelect.value = prov;
      fillOriginCityOptions(prov, o.name);
    } else {
      if (els.originProvinceSelect) els.originProvinceSelect.value = "";
      fillOriginCityOptions("");
    }
  }

  function populateSelectors() {
    syncOriginSelectors();

    const landscapes = Array.from(new Set(state.spots.map((s) => s.landscape_type).filter(Boolean))).sort();
    els.landscapeFilter.innerHTML =
      `<option value="all">全部景观类型</option>` +
      landscapes.map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join("");

    const provs = Array.from(
      new Set([...state.spots.map((s) => s.province), ...state.deals.map((d) => d.province)].filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "zh-CN"));
    els.provinceFilter.innerHTML =
      `<option value="all">全部省份</option>` +
      provs.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");

    const curKm = getTabRadiusKm();
    els.radiusSlider.value = String(curKm);
    updateRadiusUI(curKm);
    updateOriginUI();

    const sampleDays = (state.spots.find((s) => s.weather_days && s.weather_days.length) || {}).weather_days || [];
    if (sampleDays.length) {
      els.startDateInput.min = sampleDays[0].date;
      els.startDateInput.max = sampleDays[sampleDays.length - 1].date;
      els.endDateInput.min = sampleDays[0].date;
      els.endDateInput.max = sampleDays[sampleDays.length - 1].date;
      applyDatePreset("3days");
    } else {
      const todayStr = formatLocalDate(new Date());
      els.startDateInput.value = todayStr;
      els.endDateInput.value = todayStr;
      els.dateTriggerText.textContent = "今天";
    }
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
      label = "今天";
    } else if (preset === "tomorrow") {
      start = addDays(baseStr, 1);
      end = start;
      label = "明天";
    } else if (preset === "weekend") {
      const d = new Date(baseStr + "T00:00:00");
      const dayOfWeek = d.getDay();
      if (dayOfWeek === 6) {
        end = addDays(baseStr, 1);
      } else if (dayOfWeek === 0) {
        end = baseStr;
      } else {
        const diffSat = 6 - dayOfWeek;
        start = addDays(baseStr, diffSat);
        end = addDays(baseStr, diffSat + 1);
      }
      label = `本周末`;
    } else if (preset === "3days") {
      end = addDays(baseStr, 2);
      label = "未来 3 天";
    } else if (preset === "7days") {
      end = addDays(baseStr, 6);
      label = "未来 7 天";
    } else if (preset === "14days") {
      end = maxStr;
      label = "未来 14 天";
    }

    state.activeDatePreset = preset;
    els.startDateInput.value = start;
    els.endDateInput.value = end;
    els.dateTriggerText.textContent = label;
    els.datePresets.querySelectorAll(".pill-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === preset);
    });
  }

  function renderModalDateBar() {
    const startD = els.startDateInput.value;
    const endD = els.endDateInput.value;
    const minD = els.startDateInput.min || "";
    const maxD = els.endDateInput.max || "";
    const presets = [
      ["today", "今天"],
      ["tomorrow", "明天"],
      ["weekend", "本周末"],
      ["3days", "3天"],
      ["7days", "7天"],
      ["14days", "14天"],
    ];
    const pills = presets
      .map(
        ([k, lbl]) =>
          `<button type="button" class="pill-sm ${state.activeDatePreset === k ? "active" : ""}" data-modal-preset="${k}">${lbl}</button>`
      )
      .join("");
    return `
      <div class="modal-date-bar">
        <div class="pill-row">${pills}</div>
        <div class="date-inputs">
          <input type="date" data-modal-date="start" value="${escapeHtml(startD)}" min="${escapeHtml(minD)}" max="${escapeHtml(maxD)}" aria-label="弹窗出发日期" />
          <span>—</span>
          <input type="date" data-modal-date="end" value="${escapeHtml(endD)}" min="${escapeHtml(minD)}" max="${escapeHtml(maxD)}" aria-label="弹窗返程日期" />
        </div>
      </div>`;
  }

  function updateOriginUI() {
    const o = state.userPrefs.origin;
    const km = getTabRadiusKm();
    const radiusSuffix = km < 4000 ? ` · ≤${km}km` : "";

    if (o.mode === "gps") {
      els.originTriggerText.textContent = `已定位${radiusSuffix}`;
      els.originHint.textContent = `已使用当前位置 (${o.lat.toFixed(2)}, ${o.lon.toFixed(2)}) · 各页距离独立记忆`;
    } else if (o.mode === "city" && o.name) {
      els.originTriggerText.textContent = `${o.name}${radiusSuffix}`;
      els.originHint.textContent = `已按 ${o.province}·${o.name} 计算距离 · 各页距离独立记忆`;
    } else {
      els.originTriggerText.textContent = "全国视角";
      els.originHint.textContent = "默认不定位；如需按距离筛选，先选省份再选城市，或点击定位";
    }
  }

  function updateRadiusUI(km) {
    if (els.radiusLabelTitle) {
      els.radiusLabelTitle.textContent = TAB_RADIUS_LABELS[state.activeTab] || "距离范围";
    }
    els.radiusLabel.textContent = km >= 4000 ? "全国不限" : `≤ ${km} km`;
    if (els.radiusSlider) els.radiusSlider.value = String(km);
    els.radiusPresets.querySelectorAll(".pill-sm").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.radius) === km);
    });
    updateOriginUI();
  }

  function updateSavedCount() {
    const count = Object.values(state.userPrefs.saved || {}).filter(Boolean).length;
    els.statSaved.textContent = count;
    const savedSpotsCount = state.spots.filter((s) => state.userPrefs.saved[s.id]).length;
    if (els.openPlannerBtn && els.plannerCount) {
      els.plannerCount.textContent = savedSpotsCount;
      els.openPlannerBtn.hidden = savedSpotsCount < 2;
    }
  }

  function getNearbySpots(baseSpot, maxKm = 150, limit = 5) {
    if (!baseSpot || typeof baseSpot.lat !== "number" || typeof baseSpot.lon !== "number") return [];
    const startD = els.startDateInput.value;
    const endD = els.endDateInput.value;
    return state.spots
      .filter((x) => x.id !== baseSpot.id && typeof x.lat === "number" && typeof x.lon === "number")
      .map((x) => {
        const dist = haversineKm(baseSpot.lat, baseSpot.lon, x.lat, x.lon);
        return { spot: x, dist, eval: evaluateSpotWindow(x, startD, endD) };
      })
      .filter((item) => item.dist !== null && item.dist <= maxKm)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, limit);
  }

  function buildTripPrompt(spotList, travelStyle = "省钱穷游") {
    const orig = state.userPrefs.origin;
    const originText =
      orig.mode === "city" && orig.name
        ? `${orig.province}·${orig.name}`
        : orig.mode === "gps" && typeof orig.lat === "number"
        ? `当前GPS位置(${orig.lat.toFixed(2)}, ${orig.lon.toFixed(2)})`
        : "[请在此填写你的出发城市]";

    const startD = els.startDateInput.value || formatLocalDate(new Date());
    const endD = els.endDateInput.value || startD;
    const dayCount = Math.max(
      1,
      Math.round((new Date(endD + "T00:00:00") - new Date(startD + "T00:00:00")) / 86400000) + 1
    );

    const names = spotList.map((s) => shortSpotTitle(s.name)).join(" + ");
    const lines = [
      `请帮我规划一次「${names}」${spotList.length > 1 ? "以点带面多日联游" : "深度"}出行方案。`,
      "",
      "### 基本信息",
      `- 出发地：${originText}`,
      `- 出行日期：${startD} 至 ${endD}（共 ${dayCount} 天）`,
      `- 旅行偏好：${travelStyle}`,
      `- 目的地顺序（可按交通最优调整）：${names}`,
      "",
      "### 各目的地实时数据（由晴川志整理）",
    ];

    spotList.forEach((s, idx) => {
      const ev = evaluateSpotWindow(s, startD, endD);
      const prev = idx > 0 ? spotList[idx - 1] : null;
      const legDist =
        prev && typeof prev.lat === "number" && typeof s.lat === "number"
          ? `距上一站「${shortSpotTitle(prev.name)}」直线约 ${haversineKm(prev.lat, prev.lon, s.lat, s.lon)}km`
          : "";
      const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
      const origDist =
        hasOrigin && typeof s.lat === "number"
          ? formatTravelLabel(haversineKm(orig.lat, orig.lon, s.lat, s.lon))
          : "";

      lines.push(`\n#### ${idx + 1}. ${s.name}（${s.province}·${s.city}｜${s.landscape_type}｜海拔${s.elevation}m）`);
      if (origDist || legDist) {
        lines.push(`- 距离参考：${[origDist, legDist].filter(Boolean).join("；")}`);
      }
      lines.push(`- 景观亮点：${s.season_notes}`);
      if (ev.windowDays.length) {
        const wStr = ev.windowDays
          .map((d) => `${d.date.slice(5)} ${d.label} ${d.tmin}~${d.tmax}°C(雨${d.precip_prob}%, 风${d.wind_max}km/h)`)
          .join("；");
        lines.push(`- 预报天气：${wStr}`);
      }
      lines.push(`- 气象看点：${ev.phenomenon}${ev.warning ? `（⚠️ ${ev.warning}）` : ""}`);
      lines.push(`- 门票参考：${s.ticket_normal}`);
      if (s.matched_deals && s.matched_deals.length) {
        const dStr = s.matched_deals
          .map((m) => `[${m.deal_type}] ${m.title}${m.valid_until ? `(至${m.valid_until})` : ""}`)
          .join("；");
        lines.push(`- 近期匹配优惠：${dStr}`);
      }
      lines.push(`- 已知避坑贴士：${s.hiking_tip}`);
      const note = state.userPrefs.notes[s.id];
      if (note) lines.push(`- 我的个人备忘：${note}`);
    });

    lines.push(
      "",
      "### 请按以下结构输出方案",
      "1. **最合理路线顺序 & 往返交通接驳**（推荐高铁/动车/自驾/中转方案，避免走回头路）",
      "2. **逐日时间轴行程**（结合上面天气预报，把晴天/云海/雪景留给最核心机位或登顶日）",
      "3. **省钱 & 免票避坑清单**（如何预约免票、能否徒步省索道、景交车哪些必买）",
      "4. **穿衣与装备建议**（根据实时最低温、降水、海拔和风速给出实用清单）",
      "5. **住宿片区与人均预算区间**（不含个人大交通或单独列出）",
      "6. **坏天气备选方案**（若遇降雨/大雾/封山，可平替去哪逛）"
    );

    return lines.join("\n");
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function renderAiLaunchBox() {
    if (!state.showPromptBox) return "";
    const linksHtml = AI_PLATFORMS.map(
      (p) => `<a class="ai-link-pill" href="${p.url}" target="_blank" rel="noopener noreferrer">${p.name} ↗</a>`
    ).join("");
    return `
      <div class="ai-launch-box">
        <div class="ai-launch-head">
          <span>✓ 指令已复制！打开任意 AI 粘贴发送即可：</span>
          <button type="button" class="ai-preview-toggle" data-modal-action="toggle-preview">
            ${state.showPromptPreview ? "收起指令" : "预览/微调"}
          </button>
        </div>
        <div class="ai-links">${linksHtml}</div>
        ${
          state.showPromptPreview
            ? `<textarea class="prompt-preview" readonly>${escapeHtml(state.lastGeneratedPrompt)}</textarea>`
            : ""
        }
      </div>`;
  }

  function updateFilterDot() {
    const hasExtra =
      state.region !== "all" ||
      els.provinceFilter.value !== "all" ||
      els.landscapeFilter.value !== "all" ||
      els.difficultyFilter.value !== "all" ||
      els.dealTypeFilter.value !== "all" ||
      els.onlyGoodWeather.checked ||
      els.onlyHasDeal.checked ||
      els.onlyFreeTrail.checked ||
      els.onlySaved.checked;
    els.filterDot.hidden = !hasExtra;
  }

  function toggleDrawer(targetPanel, triggerBtn) {
    const panels = [
      { panel: els.originPanel, btn: els.toggleOriginPanel },
      { panel: els.datePanel, btn: els.toggleDatePanel },
      { panel: els.morePanel, btn: els.toggleMorePanel },
    ];
    const shouldOpen = targetPanel.hidden;
    panels.forEach(({ panel, btn }) => {
      const open = shouldOpen && panel === targetPanel;
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  async function detectLocalMode() {
    try {
      const resp = await fetch("/api/status", { cache: "no-store" });
      if (resp.ok) {
        const info = await resp.json();
        if (info.mode === "local") {
          state.isLocal = true;
          els.refreshBtn.hidden = false;
          els.modeBadge.textContent = "本地";
          return;
        }
      }
    } catch {
      // GitHub Pages 静态模式
    }
  }

  const WMO_MAP = {
    0: ["☀️", "晴朗"], 1: ["🌤️", "大部晴"], 2: ["⛅", "多云"], 3: ["☁️", "阴天"],
    45: ["🌫️", "大雾"], 48: ["🌫️", "冻雾/雾凇"], 51: ["🌦️", "毛毛雨"], 53: ["🌦️", "小雨"],
    55: ["🌧️", "细雨"], 56: ["🌨️", "冻毛雨"], 57: ["🌨️", "冻雨"], 61: ["🌦️", "小雨"],
    63: ["🌧️", "中雨"], 65: ["⛈️", "大雨"], 66: ["🌨️", "轻冻雨"], 67: ["🌨️", "强冻雨"],
    71: ["❄️", "小雪"], 73: ["❄️", "中雪"], 75: ["❄️", "大雪"], 77: ["❄️", "雪粒"],
    80: ["🌦️", "阵雨"], 81: ["🌧️", "中阵雨"], 82: ["⛈️", "强阵雨"], 85: ["🌨️", "阵雪"],
    86: ["❄️", "强阵雪"], 95: ["⛈️", "雷阵雨"], 96: ["⛈️", "雷暴冰雹"], 99: ["⛈️", "强雷暴"],
  };

  const PROV_REGION_MAP = {
    江西: "华东", 浙江: "华东", 安徽: "华东", 福建: "华东", 江苏: "华东", 上海: "华东", 山东: "华东",
    湖南: "华中", 湖北: "华中", 河南: "华中",
    广东: "华南", 广西: "华南", 海南: "华南",
    四川: "西南", 云南: "西南", 贵州: "西南", 重庆: "西南", 西藏: "西南",
    陕西: "西北", 甘肃: "西北", 青海: "西北", 宁夏: "西北", 新疆: "西北",
    北京: "华北", 天津: "华北", 河北: "华北", 山西: "华北", 内蒙古: "华北",
    辽宁: "东北", 吉林: "东北", 黑龙江: "东北",
  };

  function normalizeProvName(raw) {
    return String(raw || "").replace(/(?:省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/g, "").trim();
  }

  async function geocodeCustomPlace(query) {
    // 1. 优先用 OpenStreetMap Nominatim（中文地名/县区/山名覆盖极全）
    try {
      const nomUrl =
        "https://nominatim.openstreetmap.org/search?" +
        new URLSearchParams({
          q: query,
          format: "json",
          limit: "5",
          "accept-language": "zh-CN",
          addressdetails: "1",
          countrycodes: "cn",
        }).toString();
      const resp = await fetch(nomUrl);
      if (resp.ok) {
        const list = await resp.json();
        if (Array.isArray(list) && list.length) {
          const seen = new Set();
          const candidates = [];
          for (const item of list) {
            const addr = item.address || {};
            const prov = normalizeProvName(addr.state || addr.province || addr.region || "");
            const city = normalizeProvName(addr.city || addr.county || addr.town || addr.state_district || item.name || query);
            const name = item.name || city || query;
            const lat = parseFloat(item.lat);
            const lon = parseFloat(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const key = `${name}-${prov}-${lat.toFixed(1)}-${lon.toFixed(1)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            candidates.push({ name, province: prov || "中国", city: city || name, lat, lon, elev: null });
          }
          if (candidates.length) return candidates;
        }
      }
    } catch {
      // 网络受限或失败时降级到 Open-Meteo
    }

    // 2. 兜底 Open-Meteo Geocoding API
    const omUrl =
      "https://geocoding-api.open-meteo.com/v1/search?" +
      new URLSearchParams({ name: query, count: "5", language: "zh", format: "json" }).toString();
    const resp2 = await fetch(omUrl);
    if (!resp2.ok) throw new Error(`地理查询失败 (HTTP ${resp2.status})`);
    const data2 = await resp2.json();
    const results = Array.isArray(data2.results) ? data2.results : [];
    return results.map((r) => ({
      name: r.name || query,
      province: normalizeProvName(r.admin1 || r.country || "中国"),
      city: normalizeProvName(r.admin2 || r.name || query),
      lat: Number(r.latitude),
      lon: Number(r.longitude),
      elev: typeof r.elevation === "number" ? Math.round(r.elevation) : null,
    }));
  }

  async function fetchAndAddCustomSpot(cand) {
    state.lookupLoading = true;
    state.lookupError = "";
    renderLookupBar();
    try {
      const url =
        "https://api.open-meteo.com/v1/forecast?" +
        new URLSearchParams({
          latitude: cand.lat.toFixed(4),
          longitude: cand.lon.toFixed(4),
          daily:
            "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,cloud_cover_mean,wind_speed_10m_max",
          timezone: "Asia/Shanghai",
          forecast_days: "14",
        }).toString();
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`天气接口失败 (HTTP ${resp.status})`);
      const data = await resp.json();
      const daily = data.daily || {};
      const times = daily.time || [];
      const weatherDays = times.map((t, i) => {
        const wc = daily.weather_code?.[i] ?? 2;
        const [icon, label] = WMO_MAP[wc] || ["🌤️", "多云"];
        return {
          date: t,
          wcode: wc,
          icon,
          label,
          tmax: daily.temperature_2m_max?.[i] != null ? Math.round(daily.temperature_2m_max[i] * 10) / 10 : null,
          tmin: daily.temperature_2m_min?.[i] != null ? Math.round(daily.temperature_2m_min[i] * 10) / 10 : null,
          precip_mm: daily.precipitation_sum?.[i] != null ? Math.round(daily.precipitation_sum[i] * 10) / 10 : 0,
          precip_prob: daily.precipitation_probability_max?.[i] != null ? Math.round(daily.precipitation_probability_max[i]) : 0,
          cloud: daily.cloud_cover_mean?.[i] != null ? Math.round(daily.cloud_cover_mean[i]) : 50,
          wind_max: daily.wind_speed_10m_max?.[i] != null ? Math.round(daily.wind_speed_10m_max[i] * 10) / 10 : 0,
        };
      });

      const elev = typeof data.elevation === "number" ? Math.round(data.elevation) : cand.elev || 100;
      const prov = normalizeProvName(cand.province || "其他");
      const spotId = `custom-${cand.lat.toFixed(2)}-${cand.lon.toFixed(2)}`;
      const customSpot = {
        id: spotId,
        name: cand.name,
        province: prov,
        region: PROV_REGION_MAP[prov] || "全国",
        city: cand.city || cand.name,
        lat: cand.lat,
        lon: cand.lon,
        elevation: elev,
        landscape_type: "自定义地点",
        style_group: "nature",
        beauty_base: 84,
        best_months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        season_notes: "实时自定义查询地点 · 已拉取未来 14 天 Open-Meteo 气象预报，并自动匹配附近顺路景点。",
        ticket_normal: "请以当地最新公告为准",
        hiking_tip: "自定义查询地点暂无专属避坑说明，建议点下方「公告 ↗」或直接「复制 AI 行程指令」让 AI 补全交通与避坑攻略。",
        weather_days: weatherDays,
        matched_deals: [],
        has_deal: false,
        has_free_deal: false,
        image_url: null,
        isCustom: true,
      };

      // 写入本地缓存（同 ID 覆盖更新天气）
      const others = (state.userPrefs.customSpots || []).filter((x) => x.id !== spotId);
      state.userPrefs.customSpots = [customSpot, ...others].slice(0, 20);
      saveUserPrefs();

      state.spots = [customSpot, ...state.spots.filter((x) => x.id !== spotId)];
      state.lookupCandidates = [];
      state.lookupError = "";
      render();
      openSpotModal(spotId);
      showToast(`已获取「${cand.name}」未来 14 天实时天气`);
    } catch (err) {
      state.lookupError = `查询失败：${err.message}`;
    } finally {
      state.lookupLoading = false;
      renderLookupBar();
    }
  }

  function renderLookupBar() {
    const kw = els.searchInput.value.trim();
    const shouldShow = state.activeTab === "spots" && kw.length >= 2;
    if (!shouldShow) {
      els.liveLookupBar.hidden = true;
      return;
    }

    els.liveLookupBar.hidden = false;
    if (state.lookupLoading) {
      els.liveLookupBar.innerHTML = `<span>正在在线定位并获取「${escapeHtml(kw)}」14 天实时天气...</span>`;
      return;
    }

    if (state.lookupCandidates.length) {
      const chips = state.lookupCandidates
        .map(
          (c, i) =>
            `<button type="button" class="pill-sm" data-pick-cand="${i}">${escapeHtml(c.name)} · ${escapeHtml(c.province)}</button>`
        )
        .join("");
      els.liveLookupBar.innerHTML = `
        <span>找到多个同名地点，请选择：</span>
        <div class="lookup-candidates">${chips}</div>`;
      return;
    }

    const errText = state.lookupError ? `<span style="color:var(--warn-ink);">${escapeHtml(state.lookupError)}</span>` : "";
    els.liveLookupBar.innerHTML = `
      <span>${errText || `库外也能查：想直接看「<strong>${escapeHtml(kw)}</strong>」的实时天气与周边联游？`}</span>
      <button type="button" class="btn-soft" data-run-lookup="1">在线查「${escapeHtml(kw)}」14天天气</button>`;
  }

  async function runCustomLookup(query) {
    const q = String(query || "").trim();
    if (q.length < 2) return;
    state.lookupQuery = q;
    state.lookupLoading = true;
    state.lookupError = "";
    state.lookupCandidates = [];
    renderLookupBar();
    try {
      const candidates = await geocodeCustomPlace(q);
      if (!candidates.length) {
        state.lookupError = `未找到「${q}」，试试加上省/市名（如“江西 铅山”或“浙江 安吉”）`;
        return;
      }
      if (candidates.length === 1) {
        await fetchAndAddCustomSpot(candidates[0]);
        return;
      }
      state.lookupCandidates = candidates;
    } catch (err) {
      state.lookupError = `查询失败：${err.message}`;
    } finally {
      state.lookupLoading = false;
      renderLookupBar();
    }
  }

  async function loadData() {
    const endpoint = state.isLocal ? "/api/deals" : `data/deals.json?t=${Date.now()}`;
    try {
      const resp = await fetch(endpoint, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const baseSpots = Array.isArray(data.spots) ? data.spots : [];
      const baseIds = new Set(baseSpots.map((s) => s.id));
      const savedCustom = (state.userPrefs.customSpots || []).filter((s) => s && s.id && !baseIds.has(s.id));
      state.spots = [...savedCustom, ...baseSpots];
      state.trails = Array.isArray(data.trails) ? data.trails : [];
      state.deals = Array.isArray(data.deals) ? data.deals : [];
      state.cities = Array.isArray(data.cities) ? data.cities : [];
      state.updatedAt = data.updated_at || "";
      els.updatedAt.textContent = state.updatedAt ? `更新于 ${state.updatedAt.slice(5, 16)}` : "";
      populateSelectors();
      render();
    } catch (err) {
      els.cardsGrid.innerHTML = `<div class="empty-state">加载数据失败：${escapeHtml(err.message)}</div>`;
    }
  }

  function computeFilteredSpots() {
    const orig = state.userPrefs.origin;
    const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
    const maxKm = getTabRadiusKm("spots");
    const startD = els.startDateInput.value;
    const endD = els.endDateInput.value;
    const kw = els.searchInput.value.trim().toLowerCase();
    const prov = els.provinceFilter.value;
    const landscape = els.landscapeFilter.value;
    const onlyGoodWeather = els.onlyGoodWeather.checked;
    const onlyHasDeal = els.onlyHasDeal.checked;
    const onlySaved = els.onlySaved.checked;
    const sortBy = els.sortFilter.value;

    const list = [];
    for (const s of state.spots) {
      const km = hasOrigin ? haversineKm(orig.lat, orig.lon, s.lat, s.lon) : null;
      if (hasOrigin && maxKm < 4000 && km !== null && km > maxKm) continue;
      if (state.region !== "all" && s.region !== state.region) continue;
      if (prov !== "all" && s.province !== prov) continue;
      if (state.styleGroup !== "all" && (s.style_group || "nature") !== state.styleGroup) continue;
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
        locCompact: hasOrigin && km !== null ? `${s.province} · ${formatShortDistance(km)}` : `${s.province} · ${s.city}`,
        travelLabel: hasOrigin ? formatTravelLabel(km) : `${s.province} · ${s.city}`,
        eval: evalRes,
        combinedScore: evalRes.beautyScore + dealBonus,
      });
    }

    list.sort((a, b) => {
      if (sortBy === "distance") return (a.km ?? 99999) - (b.km ?? 99999);
      if (sortBy === "combined") return b.combinedScore - a.combinedScore;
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
    const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
    const maxKm = getTabRadiusKm("deals");
    const kw = els.searchInput.value.trim().toLowerCase();
    const prov = els.provinceFilter.value;
    const dealType = els.dealTypeFilter.value;
    const hideExpired = els.hideExpired.checked;
    const onlySaved = els.onlySaved.checked;
    const sortBy = els.sortFilter.value;

    const list = [];
    for (const d of state.deals) {
      if (hideExpired && d.status === "expired") continue;
      if (state.region !== "all" && d.region !== state.region && d.region !== "全国") continue;
      if (prov !== "all" && d.province !== prov) continue;
      if (dealType !== "all" && d.deal_type !== dealType) continue;
      if (state.dealCategory !== "all") {
        const dt = String(d.deal_type || "");
        if (state.dealCategory === "alert" && dt !== "封山/管控") continue;
        if (state.dealCategory === "museum" && dt !== "博物馆·人文") continue;
        if (state.dealCategory === "card" && dt !== "文旅年卡") continue;
        if (state.dealCategory === "free" && !["首道免票", "特定人群免票", "高铁票根"].includes(dt)) continue;
        if (state.dealCategory === "discount" && !["文旅消费券", "淡季/折扣", "门票优惠"].includes(dt)) continue;
      }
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
        locCompact: hasOrigin && km !== null ? `${d.province} · ${formatShortDistance(km)}` : `${d.province} · ${d.city}`,
        travelLabel: hasOrigin && km !== null ? formatTravelLabel(km) : `${d.province} · ${d.city}`,
      });
    }

    list.sort((a, b) => {
      if (sortBy === "distance") return (a.km ?? 99999) - (b.km ?? 99999);
      return (b.score || 0) - (a.score || 0);
    });

    return list;
  }

  function renderSpotCard(s) {
    const isSaved = !!state.userPrefs.saved[s.id];
    const isVisited = !!state.userPrefs.visited[s.id];
    const fallbackCls = `${s.style_group === "culture" ? "culture-fallback" : ""} ${s.image_url ? "" : "no-img"}`;
    const best = s.eval.bestDayObj;
    const weatherLine = best
      ? `${best.icon} ${best.date.slice(5)} ${best.label} ${best.tmin}~${best.tmax}°C`
      : "🌤️ 天气待更新";
    const phenomenonShort = s.eval.phenomenaList.slice(0, 1).join("");

    const tags = [];
    if (s.has_alert) {
      tags.push(`<span class="subtle-tag warn">⚠️ 封山/管控</span>`);
    }
    if (s.eval.isBestDaySevere) {
      tags.push(`<span class="subtle-tag warn">天气预警</span>`);
    } else if (s.has_free_deal) {
      tags.push(`<span class="subtle-tag deal">🎫 可免票</span>`);
    }
    if (phenomenonShort && !s.eval.isBestDaySevere) {
      tags.push(`<span class="subtle-tag highlight">${escapeHtml(phenomenonShort)}</span>`);
    }
    if (s.eval.partialTag && !s.eval.isBestDaySevere && tags.length < 2) {
      tags.push(`<span class="subtle-tag">${escapeHtml(s.eval.partialTag)}</span>`);
    }
    if (isVisited) {
      tags.push(`<span class="subtle-tag">已打卡</span>`);
    }
    if (!tags.length) {
      tags.push(`<span class="subtle-tag">${escapeHtml(s.landscape_type)}</span>`);
    }

    return `
      <article class="spot-card" data-open-type="spot" data-open-id="${escapeHtml(s.id)}">
        <div class="cover-wrap ${fallbackCls}">
          ${
            s.image_url
              ? `<img src="${escapeHtml(s.image_url)}" loading="lazy" alt="${escapeHtml(s.name)}" onerror="this.parentElement.classList.add('no-img'); this.remove();" />`
              : ""
          }
          <button
            type="button"
            class="cover-fav-btn ${isSaved ? "is-saved" : ""}"
            data-action="save"
            data-id="${escapeHtml(s.id)}"
            title="${isSaved ? "取消想去" : "加入想去"}"
          >${isSaved ? "★" : "☆"}</button>
          <span class="cover-score ${s.eval.isBestDaySevere ? "is-warn" : ""}">${escapeHtml(s.eval.beautyScore)} 分</span>
        </div>

        <div class="spot-body">
          <div class="spot-title-row">
            <h2 class="spot-title">${escapeHtml(shortSpotTitle(s.name))}</h2>
            <span class="spot-loc">${escapeHtml(s.locCompact)}</span>
          </div>
          <p class="spot-weather-line">${escapeHtml(weatherLine)}</p>
          <div class="spot-meta-row">${tags.slice(0, 2).join("")}</div>
        </div>
      </article>`;
  }

  function renderDealCard(d) {
    const isSaved = !!state.userPrefs.saved[d.id];
    const dt = String(d.deal_type || "优惠");
    const isAlert = dt === "封山/管控" || !!d.is_alert;
    const badgeClass = isAlert
      ? "warn"
      : dt === "文旅年卡"
      ? "card-tag"
      : dt === "博物馆·人文"
      ? "museum-tag"
      : dt.includes("免") || dt.includes("票根")
      ? "deal"
      : "highlight";
    const badgeText = isAlert ? "⚠️ 封山/管控" : dt === "文旅年卡" ? "🪪 文旅年卡" : dt === "博物馆·人文" ? "🏛️ 博物馆·人文" : dt;

    return `
      <article class="deal-card ${d.status === "expired" ? "expired" : ""} ${isAlert ? "is-alert" : ""}" data-open-type="deal" data-open-id="${escapeHtml(d.id)}">
        <div class="deal-head">
          <span class="subtle-tag ${badgeClass}">${escapeHtml(badgeText)}</span>
          <button
            type="button"
            class="cover-fav-btn ${isSaved ? "is-saved" : ""}"
            style="position:static;width:30px;height:30px;background:var(--surface-subtle);color:${isSaved ? "#d98a00" : "var(--ink-3)"};"
            data-action="save"
            data-id="${escapeHtml(d.id)}"
            title="${isSaved ? "取消想去" : "加入想去"}"
          >${isSaved ? "★" : "☆"}</button>
        </div>

        <h2 class="deal-title">${escapeHtml(d.title)}</h2>
        <p class="deal-sub">${escapeHtml(d.locCompact)} · ${escapeHtml(d.audience || "详见公告")}</p>

        <div class="deal-foot">
          <span>${escapeHtml(d.valid_until ? "至 " + d.valid_until : d.published_at || "详见原文")}</span>
          <a class="deal-link" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer" data-stop-modal="1">原文 ↗</a>
        </div>
      </article>`;
  }

  function computeFilteredTrails() {
    const orig = state.userPrefs.origin;
    const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
    const maxKm = getTabRadiusKm("trails");
    const startD = els.startDateInput.value;
    const endD = els.endDateInput.value;
    const kw = els.searchInput.value.trim().toLowerCase();
    const prov = els.provinceFilter.value;
    const diff = els.difficultyFilter.value;
    const onlyFree = els.onlyFreeTrail.checked;
    const onlySaved = els.onlySaved.checked;
    const sortBy = els.sortFilter.value;

    const list = [];
    for (const t of state.trails) {
      const km = hasOrigin ? haversineKm(orig.lat, orig.lon, t.lat, t.lon) : null;
      if (hasOrigin && maxKm < 4000 && km !== null && km > maxKm) continue;
      if (state.region !== "all" && t.region !== state.region) continue;
      if (prov !== "all" && t.province !== prov) continue;
      if (diff !== "all" && t.difficulty !== diff) continue;
      if (onlyFree && !t.free_trail) continue;
      if (onlySaved && !state.userPrefs.saved[t.id]) continue;

      const evalRes = evaluateSpotWindow(t, startD, endD);
      if (kw) {
        const hay = `${t.name} ${t.route} ${t.province} ${t.city} ${t.difficulty} ${t.season_notes} ${t.supply_note}`.toLowerCase();
        if (!hay.includes(kw)) continue;
      }

      list.push({
        ...t,
        km,
        locCompact: hasOrigin && km !== null ? `${t.province} · ${formatShortDistance(km)}` : `${t.province} · ${t.city}`,
        travelLabel: hasOrigin ? formatTravelLabel(km) : `${t.province} · ${t.city}`,
        eval: evalRes,
      });
    }

    list.sort((a, b) => {
      if (sortBy === "distance") return (a.km ?? 99999) - (b.km ?? 99999);
      if (sortBy === "value") {
        if (a.free_trail !== b.free_trail) return a.free_trail ? -1 : 1;
        return b.eval.beautyScore - a.eval.beautyScore;
      }
      return b.eval.beautyScore - a.eval.beautyScore;
    });

    return list;
  }

  function renderTrailCard(t) {
    const isSaved = !!state.userPrefs.saved[t.id];
    const isVisited = !!state.userPrefs.visited[t.id];
    const fallbackCls = t.image_url ? "" : "no-img";
    const best = t.eval.bestDayObj;
    const weatherLine = best
      ? `${best.icon} ${best.date.slice(5)} ${best.tmin}~${best.tmax}°C · ${t.trail_km}km · ↗${t.elevation_gain}m`
      : `${t.trail_km}km · ↗${t.elevation_gain}m · ${t.duration}`;

    const tags = [];
    if (t.has_alert) tags.push(`<span class="subtle-tag warn">⚠️ 封山/管控</span>`);
    if (t.eval.isBestDaySevere) tags.push(`<span class="subtle-tag warn">天气风险</span>`);
    else if (t.free_trail) tags.push(`<span class="subtle-tag deal">0元野线</span>`);
    else if (t.eval.partialTag) tags.push(`<span class="subtle-tag">${escapeHtml(t.eval.partialTag)}</span>`);
    tags.push(`<span class="subtle-tag ${t.difficulty === "硬核" ? "highlight" : ""}">${escapeHtml(t.difficulty)} · ${escapeHtml(t.duration)}</span>`);
    if (isVisited) tags.push(`<span class="subtle-tag">已走过</span>`);

    return `
      <article class="spot-card" data-open-type="trail" data-open-id="${escapeHtml(t.id)}">
        <div class="cover-wrap ${fallbackCls}">
          ${
            t.image_url
              ? `<img src="${escapeHtml(t.image_url)}" loading="lazy" alt="${escapeHtml(t.name)}" onerror="this.parentElement.classList.add('no-img'); this.remove();" />`
              : ""
          }
          <button
            type="button"
            class="cover-fav-btn ${isSaved ? "is-saved" : ""}"
            data-action="save"
            data-id="${escapeHtml(t.id)}"
            title="${isSaved ? "取消想去" : "加入想去"}"
          >${isSaved ? "★" : "☆"}</button>
          <span class="cover-score ${t.eval.isBestDaySevere ? "is-warn" : ""}">${escapeHtml(t.eval.beautyScore)} 分</span>
        </div>

        <div class="spot-body">
          <div class="spot-title-row">
            <h2 class="spot-title">${escapeHtml(shortSpotTitle(t.name))}</h2>
            <span class="spot-loc">${escapeHtml(t.locCompact)}</span>
          </div>
          <p class="spot-weather-line">${escapeHtml(weatherLine)}</p>
          <div class="spot-meta-row">${tags.slice(0, 2).join("")}</div>
        </div>
      </article>`;
  }

  function buildTrailPrompt(t) {
    const orig = state.userPrefs.origin;
    const originText =
      orig.mode === "city" && orig.name
        ? `${orig.province}·${orig.name}`
        : orig.mode === "gps" && typeof orig.lat === "number"
        ? `当前GPS位置(${orig.lat.toFixed(2)}, ${orig.lon.toFixed(2)})`
        : "[请填写出发城市]";
    const startD = els.startDateInput.value || formatLocalDate(new Date());
    const endD = els.endDateInput.value || startD;
    const ev = evaluateSpotWindow(t, startD, endD);
    const wStr = ev.windowDays
      .map((d) => `${d.date.slice(5)} ${d.label} ${d.tmin}~${d.tmax}°C(雨${d.precip_prob}%, 风${d.wind_max}km/h)`)
      .join("；");
    const note = state.userPrefs.notes[t.id];

    return [
      `请作为资深领队，帮我制定「${t.name}」的徒步执行方案与安全检查表。`,
      "",
      "### 路线与实时气象信息（由晴川志整理）",
      `- 出发地：${originText} ｜ 计划窗口：${startD} ~ ${endD}`,
      `- 轨迹概览：${t.route}`,
      `- 强度数据：全长 ${t.trail_km}km ｜ 累计爬升 ${t.elevation_gain}m ｜ 最高海拔 ${t.elevation_max}m ｜ 建议耗时 ${t.duration} ｜ 难度：${t.difficulty} ｜ 门票：${t.free_trail ? "0元野线/基本免费" : "需景区门票"}`,
      `- 预报天气：${wStr || "暂无"}`,
      `- 气象评估：${ev.phenomenon}${ev.warning ? `（⚠️ ${ev.warning}）` : ""}`,
      `- 补给与下撤：${t.supply_note}`,
      `- 已知提醒：${t.hiking_tip}`,
      note ? `- 我的备忘：${note}` : "",
      "",
      "### 请按以下结构输出",
      "1. **当前天气窗口是否适合出发**（结合气温/降水/风速判断失温、滑坠、大雾风险及最佳起登日）",
      "2. **起点与终点交通接驳方案**（从出发地如何到达徒步起点、终点如何返程）",
      "3. **分段行程与时间节点**（含关门/天黑前安全下撤点、营地/客栈建议）",
      "4. **水粮配比与核心装备清单**（衣服分层、防雨防风、冰爪/头灯/登山杖/护膝/充电宝）",
      "5. **省钱攻略与应急预案**（天气突变如何安全下撤或平替周边路线）",
    ]
      .filter(Boolean)
      .join("\n");
  }

  function render() {
    const spots = computeFilteredSpots();
    const trails = computeFilteredTrails();
    const deals = computeFilteredDeals();
    state.renderedSpots = spots;
    state.renderedTrails = trails;
    state.renderedDeals = deals;

    const cloudCount = spots.filter((s) => s.eval.phenomenaList.some((p) => p.includes("云海"))).length;
    const freeDealsCount = state.deals.filter((d) => d.status !== "expired" && String(d.deal_type || "").includes("免")).length;
    els.headerMeta.textContent = `${state.spots.length} 处风光 · ${state.trails.length} 条徒步 · ${freeDealsCount} 条免票`;
    els.tabSpotsCount.textContent = spots.length;
    if (els.tabTrailsCount) els.tabTrailsCount.textContent = trails.length;
    els.tabDealsCount.textContent = deals.length;
    updateSavedCount();
    updateFilterDot();

    const isSpot = state.activeTab === "spots";
    const isTrail = state.activeTab === "trails";
    const isMap = state.activeTab === "map";
    const isDeal = state.activeTab === "deals";
    document.querySelectorAll(".spot-only-control").forEach((el) => (el.hidden = !isSpot && !isMap));
    document.querySelectorAll(".trail-only-control").forEach((el) => (el.hidden = !isTrail));
    document.querySelectorAll(".deal-only-control").forEach((el) => (el.hidden = !isDeal));

    els.cardsGrid.hidden = isMap;
    els.mapSection.hidden = !isMap;
    if (els.dealCategoryBar) els.dealCategoryBar.hidden = !isDeal;
    const toolbarEl = document.querySelector(".toolbar");
    if (toolbarEl) toolbarEl.hidden = isMap;
    if (els.liveLookupBar && isMap) els.liveLookupBar.hidden = true;

    if (isSpot) {
      els.resultCount.textContent = `共 ${spots.length} 处 · 点击卡片查看 14 天天气、顺路联游与 AI 指令`;
      els.cardsGrid.innerHTML = spots.length
        ? spots.map(renderSpotCard).join("")
        : `<div class="empty-state">当前条件下没有匹配的风光，试试放宽距离或重置筛选。</div>`;
    } else if (isTrail) {
      els.resultCount.textContent = `共 ${trails.length} 条合法精选路线 · 务必下载两步路/六只脚离线轨迹`;
      els.cardsGrid.innerHTML = trails.length
        ? trails.map(renderTrailCard).join("")
        : `<div class="empty-state">当前条件下没有匹配的徒步路线，试试放宽难度或距离。</div>`;
    } else if (isMap) {
      updateMapResultSummary();
      syncMapDatePresetUI();
      syncMapFilterDotUI();
      ensureMapAndRender();
    } else {
      const alertN = deals.filter((d) => d.deal_type === "封山/管控").length;
      const alertHint = alertN ? `（含 ${alertN} 条封山/管控预警）` : "";
      els.resultCount.textContent = `共 ${deals.length} 条景区免票、文博、年卡与管控情报${alertHint}`;
      els.cardsGrid.innerHTML = deals.length
        ? deals.map(renderDealCard).join("")
        : `<div class="empty-state">当前分类下没有匹配的情报，试试切换分类或放宽地区。</div>`;
    }
    renderLookupBar();
  }

  // ===== 极简纯矢量全国动态天气地图引擎 =====
  const MAP_W = 1000;
  const MAP_H = 680;
  const LON_MIN = 72.5;
  const LON_MAX = 136.0;
  const LAT_MIN = 17.5;
  const LAT_MAX = 54.0;

  function mercRadY(latDeg) {
    const rad = (latDeg * Math.PI) / 180;
    return Math.log(Math.tan(Math.PI / 4 + rad / 2));
  }

  const MY_TOP = mercRadY(LAT_MAX);
  const MY_BOT = mercRadY(LAT_MIN);
  const MX_SPAN = ((LON_MAX - LON_MIN) * Math.PI) / 180;
  const MY_SPAN = MY_TOP - MY_BOT;
  const MAP_SCALE = Math.min((MAP_W - 44) / MX_SPAN, (MAP_H - 58) / MY_SPAN);
  const MAP_OX = (MAP_W - MX_SPAN * MAP_SCALE) / 2;
  const MAP_OY = 20;

  function projectMain(lon, lat) {
    const x = MAP_OX + (((lon - LON_MIN) * Math.PI) / 180) * MAP_SCALE;
    const y = MAP_OY + (MY_TOP - mercRadY(lat)) * MAP_SCALE;
    return [x, y];
  }

  function projectScs(lon, lat) {
    const sx = ((lon - 105) / (123 - 105)) * 96 + 2;
    const sy = ((23.5 - lat) / (23.5 - 2.5)) * 124 + 3;
    return [sx, sy];
  }

  function geoFeatureToPath(feat, projector) {
    const ringToD = (ring) => {
      if (!ring || ring.length < 2) return "";
      let d = "";
      for (let i = 0; i < ring.length; i++) {
        const [x, y] = projector(ring[i][0], ring[i][1]);
        d += (i === 0 ? "M" : "L") + x.toFixed(1) + "," + y.toFixed(1);
      }
      return d + "Z";
    };
    const { type, coordinates } = feat;
    let out = "";
    if (type === "Polygon") {
      for (const r of coordinates) out += ringToD(r);
    } else if (type === "MultiPolygon") {
      for (const poly of coordinates) {
        for (const r of poly) out += ringToD(r);
      }
    }
    return out;
  }

  function classifyMapVisual(item) {
    const ev = item.eval;
    const isCloud = ev.phenomenaList.some((p) => p.includes("云海"));
    const isSnow = ev.phenomenaList.some((p) => p.includes("雪"));
    const isSunny = ev.phenomenaList.some((p) => p.includes("晴"));
    if (ev.isBestDaySevere) return { key: "warn", color: "#c94034", opacity: 0.96, rScale: 1.0 };
    if (isCloud) return { key: "cloud", color: "#d97706", opacity: 0.98, rScale: 1.12 };
    if (isSnow) return { key: "snow", color: "#0284c7", opacity: 0.96, rScale: 1.04 };
    if (isSunny) return { key: "sunny", color: "#15803d", opacity: 0.95, rScale: 0.98 };
    return { key: "mid", color: "#94a39e", opacity: 0.72, rScale: 0.82 };
  }

  function renderPinGlyph(kind) {
    if (kind === "trail") {
      // 徒步登山者（带登山杖）
      return `<circle cx="0.6" cy="-4.1" r="1.45" fill="#ffffff"/><path d="M0.3,-2.3 L-0.9,1.2 L-2.9,4.7 M-0.5,0.8 L1.9,2.3 L2.6,4.7 M-0.4,-1.4 L2.2,-0.1 L4.4,-0.8 M4.4,-1.8 L3.2,4.7" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (kind === "culture") {
      // 人文古迹（飞檐亭台楼阁 / 宫殿轮廓）
      return `<path d="M-5.5,-1.1 Q0,-5.1 5.5,-1.1 Z M-4.1,0 L4.1,0 L4.1,1.1 L-4.1,1.1 Z M-3.2,1.1 L-3.2,4.3 M0,1.1 L0,4.3 M3.2,1.1 L3.2,4.3 M-4.7,4.3 L4.7,4.3" fill="#ffffff" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    // 自然风光（叠嶂山峰）
    return `<path d="M-5.4,3.8 L-1.5,-3.6 L1.8,1.5 L3.6,-1.1 L5.5,3.8 Z" fill="#ffffff"/>`;
  }

  function getMapItems() {
    const items = [];
    if (state.mapLayer === "all" || state.mapLayer === "spots") {
      state.renderedSpots.forEach((s) =>
        items.push({ type: "spot", kind: s.style_group === "culture" ? "culture" : "nature", data: s, eval: s.eval, hasDeal: !!s.has_free_deal })
      );
    }
    if (state.mapLayer === "all" || state.mapLayer === "trails") {
      state.renderedTrails.forEach((t) =>
        items.push({ type: "trail", kind: "trail", data: t, eval: t.eval, hasDeal: !!t.free_trail })
      );
    }
    if (state.mapPhenom === "cloud") {
      return items.filter((it) => it.eval.phenomenaList.some((p) => p.includes("云海")));
    }
    if (state.mapPhenom === "snow") {
      return items.filter((it) => it.eval.phenomenaList.some((p) => p.includes("雪")));
    }
    if (state.mapPhenom === "sunny") {
      return items.filter((it) => !it.eval.isBestDaySevere && it.eval.phenomenaList.some((p) => p.includes("晴")));
    }
    if (state.mapPhenom === "free") {
      return items.filter((it) => it.hasDeal);
    }
    return items;
  }

  function updateMapResultSummary() {
    if (!els.resultCount) return;
    const mItems = getMapItems();
    const greatN = mItems.filter((x) => x.eval.beautyScore >= 90 && !x.eval.isBestDaySevere).length;
    const cloudN = mItems.filter((x) => x.eval.phenomenaList.some((p) => p.includes("云海"))).length;
    const tag = state.mapEngine === "amap" ? "高德实景" : "离线矢量";
    els.resultCount.textContent = `地图 ${mItems.length} 处 · ${greatN} 处 90+ 绝佳 · ${cloudN} 处云海（${tag}）`;
  }

  function syncMapDatePresetUI() {
    if (!els.mapDatePresets) return;
    els.mapDatePresets.querySelectorAll("[data-map-preset]").forEach((b) => {
      b.classList.toggle("active", b.dataset.mapPreset === state.activeDatePreset);
    });
  }

  function syncMapFilterDotUI() {
    if (!els.mapFilterDot) return;
    const isCustom = state.mapLayer !== "spots" || state.mapPhenom !== "all" || state.activeDatePreset !== "3days";
    els.mapFilterDot.hidden = !isCustom;
  }

  function toggleMapFilterDrawer(forceOpen) {
    if (!els.mapFilterDrawer || !els.mapFilterBtn) return;
    const nextOpen = typeof forceOpen === "boolean" ? forceOpen : els.mapFilterDrawer.hidden;
    els.mapFilterDrawer.hidden = !nextOpen;
    els.mapFilterBtn.classList.toggle("is-active", nextOpen);
    els.mapFilterBtn.setAttribute("aria-expanded", String(nextOpen));
  }

  // ===== WGS-84 → GCJ-02 坐标纠偏（高德地图使用国测局坐标系，避免景点偏移 300~700 米） =====
  const GCJ_PI = 3.1415926535897932384626;
  const GCJ_A = 6378245.0;
  const GCJ_EE = 0.00669342162296594323;

  function _transformLat(x, y) {
    let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += ((20.0 * Math.sin(6.0 * x * GCJ_PI) + 20.0 * Math.sin(2.0 * x * GCJ_PI)) * 2.0) / 3.0;
    ret += ((20.0 * Math.sin(y * GCJ_PI) + 40.0 * Math.sin((y / 3.0) * GCJ_PI)) * 2.0) / 3.0;
    ret += ((160.0 * Math.sin((y / 12.0) * GCJ_PI) + 320 * Math.sin((y * GCJ_PI) / 30.0)) * 2.0) / 3.0;
    return ret;
  }

  function _transformLon(x, y) {
    let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += ((20.0 * Math.sin(6.0 * x * GCJ_PI) + 20.0 * Math.sin(2.0 * x * GCJ_PI)) * 2.0) / 3.0;
    ret += ((20.0 * Math.sin(x * GCJ_PI) + 40.0 * Math.sin((x / 3.0) * GCJ_PI)) * 2.0) / 3.0;
    ret += ((150.0 * Math.sin((x / 12.0) * GCJ_PI) + 300.0 * Math.sin((x / 30.0) * GCJ_PI)) * 2.0) / 3.0;
    return ret;
  }

  function wgs84ToGcj02(lat, lon) {
    if (lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271) {
      return [lon, lat];
    }
    let dLat = _transformLat(lon - 105.0, lat - 35.0);
    let dLon = _transformLon(lon - 105.0, lat - 35.0);
    const radLat = (lat / 180.0) * GCJ_PI;
    let magic = Math.sin(radLat);
    magic = 1 - GCJ_EE * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    dLat = (dLat * 180.0) / (((GCJ_A * (1 - GCJ_EE)) / (magic * sqrtMagic)) * GCJ_PI);
    dLon = (dLon * 180.0) / ((GCJ_A / sqrtMagic) * Math.cos(radLat) * GCJ_PI);
    return [lon + dLon, lat + dLat];
  }

  function loadAmapScript(key) {
    if (window.AMap && typeof window.AMap.Map === "function") return Promise.resolve(window.AMap);
    window._AMapSecurityConfig = {
      serviceHost: `${window.location.origin}/_AMapService`,
    };
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => {
        script.remove();
        reject(new Error("高德地图脚本加载超时"));
      }, 10000);
      script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.AMap && typeof window.AMap.Map === "function") {
          resolve(window.AMap);
        } else {
          reject(new Error("高德地图对象初始化失败"));
        }
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject(new Error("高德地图脚本加载失败"));
      };
      document.head.appendChild(script);
    });
  }

  function applyAmapBasemapStyle(styleName) {
    if (!state.amap || !window.AMap) return;
    state.amapStyle = styleName;
    const isSat = styleName === "satellite";
    els.mapStage?.classList.toggle("amap-stage-sat", isSat);

    if (els.amapStyleToggle) {
      els.amapStyleToggle.querySelectorAll("[data-amap-style]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.amapStyle === styleName);
      });
    }

    if (isSat) {
      if (!state.amapSatelliteLayer) state.amapSatelliteLayer = new window.AMap.TileLayer.Satellite();
      if (!state.amapRoadNetLayer) state.amapRoadNetLayer = new window.AMap.TileLayer.RoadNet();
      state.amap.add([state.amapSatelliteLayer, state.amapRoadNetLayer]);
    } else {
      if (state.amapSatelliteLayer) state.amap.remove(state.amapSatelliteLayer);
      if (state.amapRoadNetLayer) state.amap.remove(state.amapRoadNetLayer);
      state.amap.setMapStyle(styleName === "whitesmoke" ? "amap://styles/whitesmoke" : "amap://styles/normal");
    }
  }

  function updateAmapLabels() {
    if (!state.amap || !state.amapMarkers.length) return;
    const zoom = state.amap.getZoom();
    const allowLabels = zoom >= 6.5;
    const placedBoxes = [];

    const sorted = [...state.amapMarkers].sort(
      (a, b) => (b.meta.priority || 0) - (a.meta.priority || 0)
    );
    sorted.forEach(({ marker, el, meta }) => {
      if (meta.isCluster) return;
      if (!allowLabels) {
        el.classList.remove("show-label");
        return;
      }
      const px = state.amap.lngLatToContainer(marker.getPosition());
      if (!px || typeof px.getX !== "function") return;
      const sx = px.getX();
      const sy = px.getY();
      const textLen = (meta.label || "").length;
      const box = { x1: sx + 12, y1: sy - 32, x2: sx + 22 + textLen * 11.5, y2: sy - 12 };
      const collides = placedBoxes.some(
        (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
      );
      if (collides) {
        el.classList.remove("show-label");
      } else {
        placedBoxes.push(box);
        el.classList.add("show-label");
      }
    });
  }

  function getDefaultAmapView() {
    const w = window.innerWidth;
    if (w < 640) return { zoom: 3.1, center: [104.5, 36.2] };
    if (w < 960) return { zoom: 3.7, center: [104.5, 36.2] };
    return { zoom: 4.3, center: [104.5, 36.2] };
  }

  function clearAmapLayers() {
    if (!state.amap) return;
    if (state.amapMarkers.length) {
      state.amap.remove(state.amapMarkers.map((x) => x.marker));
      state.amapMarkers = [];
    }
    if (state.amapOverlays.length) {
      state.amap.remove(state.amapOverlays);
      state.amapOverlays = [];
    }
  }

  function getAmapZoomModeKey(zoom) {
    // 3 档离散层级（避免缩放过程中频繁销毁重建全部标记引发卡顿）
    if (zoom < 5.4) return "rep-national";
    if (zoom < 7.6) return "rep-region";
    return "detail";
  }

  function getAmapPaddedBounds(padFactor = 0.35) {
    const b = state.amap?.getBounds?.();
    if (!b || typeof b.getSouthWest !== "function" || typeof b.getNorthEast !== "function") return null;
    const sw = b.getSouthWest();
    const ne = b.getNorthEast();
    const dLng = (ne.lng - sw.lng) * padFactor;
    const dLat = (ne.lat - sw.lat) * padFactor;
    return {
      minLng: sw.lng - dLng,
      maxLng: ne.lng + dLng,
      minLat: sw.lat - dLat,
      maxLat: ne.lat + dLat,
    };
  }

  function scheduleAmapRender(delayMs = 80) {
    if (state.amapRenderTimer) clearTimeout(state.amapRenderTimer);
    state.amapRenderTimer = setTimeout(() => {
      state.amapRenderTimer = null;
      renderAmapLayers();
    }, delayMs);
  }

  function renderAmapLayers() {
    if (!state.amap || !window.AMap || state.activeTab !== "map") return;
    clearAmapLayers();

    const AMap = window.AMap;
    const zoom = state.amap.getZoom();
    const isMobile = window.innerWidth < 640;
    const modeKey = getAmapZoomModeKey(zoom);
    const isRepMode = modeKey !== "detail";
    state.amapLastModeKey = modeKey;
    state.amapRenderedBounds = isRepMode ? null : getAmapPaddedBounds(0.35);

    const orig = state.userPrefs.origin;
    const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
    if (hasOrigin) {
      const originPos = wgs84ToGcj02(orig.lat, orig.lon);
      const km = getTabRadiusKm("map");
      if (km < 4000) {
        const circle = new AMap.Circle({
          center: originPos,
          radius: km * 1000,
          fillColor: "#1d5b42",
          fillOpacity: 0.06,
          strokeColor: "#1d5b42",
          strokeWeight: 1.5,
          strokeStyle: "dashed",
          strokeDasharray: [8, 6],
          bubble: true,
        });
        state.amapOverlays.push(circle);
      }
      const originEl = document.createElement("div");
      originEl.style.cssText = "width:12px;height:12px;border-radius:50%;background:#1d5b42;border:2px solid #fff;box-shadow:0 0 0 4px rgba(29,91,66,0.22);";
      const originMarker = new AMap.Marker({
        position: originPos,
        content: originEl,
        anchor: "center",
        zIndex: 85,
        title: `出发地：${orig.name || "当前设置"}`,
      });
      state.amapOverlays.push(originMarker);
    }

    // 我的实时定位脉冲蓝点
    if (state.myLiveLocation && typeof state.myLiveLocation.lat === "number") {
      const livePos = wgs84ToGcj02(state.myLiveLocation.lat, state.myLiveLocation.lon);
      const liveEl = document.createElement("div");
      liveEl.className = "qcz-live-loc";
      liveEl.innerHTML = `<span class="qcz-live-loc-ring"></span><span class="qcz-live-loc-core"></span>`;
      const liveMarker = new AMap.Marker({
        position: livePos,
        content: liveEl,
        anchor: "center",
        zIndex: 280,
        title: "我当前所在位置",
      });
      state.amapOverlays.push(liveMarker);
    }

    const items = getMapItems();
    const orderRank = { mid: 0, sunny: 1, snow: 2, cloud: 3, warn: 4 };
    const entries = [];
    const boundsBox = state.amapRenderedBounds;

    items.forEach((it) => {
      const d = it.data;
      if (typeof d.lat !== "number" || typeof d.lon !== "number") return;
      const pos = d._gcj || (d._gcj = wgs84ToGcj02(d.lat, d.lon));
      const isSel = !!(state.mapSelected && state.mapSelected.type === it.type && state.mapSelected.id === d.id);
      // 放大到市级以下时只创建视野范围（含外扩缓冲）内的节点，将 DOM 节点从 200+ 降到 ~20 个
      if (!isRepMode && boundsBox && !isSel) {
        if (pos[0] < boundsBox.minLng || pos[0] > boundsBox.maxLng || pos[1] < boundsBox.minLat || pos[1] > boundsBox.maxLat) {
          return;
        }
      }
      const vis = classifyMapVisual(it);
      const label = shortPinLabel(d.name);
      const priority =
        (vis.key === "cloud" ? 300 : vis.key === "snow" ? 220 : vis.key === "warn" ? 200 : vis.key === "sunny" ? 120 : 40) +
        it.eval.beautyScore +
        (isSel ? 500 : 0);
      let sx = null;
      let sy = null;
      if (isRepMode) {
        const pxObj = state.amap.lngLatToContainer(pos);
        sx = pxObj && typeof pxObj.getX === "function" ? pxObj.getX() : pxObj?.x ?? null;
        sy = pxObj && typeof pxObj.getY === "function" ? pxObj.getY() : pxObj?.y ?? null;
      }
      entries.push({ it, d, pos, vis, isSel, label, priority, sx, sy });
    });

    const attachPinEvents = (marker, it, d, isMicro = false) => {
      marker.on("mouseover", (ev) => {
        if (!els.mapTooltip || !ev.pixel) return;
        const px = ev.pixel.x ?? ev.pixel.getX?.();
        const py = ev.pixel.y ?? ev.pixel.getY?.();
        if (typeof px !== "number") return;
        els.mapTooltip.textContent = `${shortSpotTitle(d.name)} · ${it.eval.beautyScore}分${it.eval.bestDayObj ? " · " + it.eval.bestDayObj.icon : ""}`;
        els.mapTooltip.style.left = `${px}px`;
        els.mapTooltip.style.top = `${py - (isMicro ? 8 : 12)}px`;
        els.mapTooltip.hidden = false;
      });
      marker.on("mouseout", () => {
        if (els.mapTooltip) els.mapTooltip.hidden = true;
      });
      marker.on("click", () => {
        if (els.mapTooltip) els.mapTooltip.hidden = true;
        state.mapSelected = { type: it.type, id: d.id };
        renderAmapLayers();
      });
    };

    if (isRepMode && entries.every((e) => e.sx !== null && e.sy !== null)) {
      // 方案 A：代表点渲染为精巧「微胶囊」；其余景点改用高德原生 Canvas CircleMarker 绘制（零 DOM 卡顿）
      entries.sort((a, b) => b.priority - a.priority);
      const placedPillBoxes = [];
      const placedMicroPts = [];
      const padX = modeKey === "rep-region" ? 8 : isMobile ? 16 : 14;
      const padY = modeKey === "rep-region" ? 6 : isMobile ? 14 : 11;
      const microMinDist = modeKey === "rep-region" ? 7 : isMobile ? 11 : 9;

      const reps = [];
      const micros = [];

      entries.forEach((entry) => {
        const w = 28 + Math.min(entry.label.length, 6) * 11.5;
        const h = 24;
        const box = {
          x1: entry.sx - w / 2 - padX,
          x2: entry.sx + w / 2 + padX,
          y1: entry.sy - h / 2 - padY,
          y2: entry.sy + h / 2 + padY,
        };
        const collidesPill = placedPillBoxes.some(
          (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
        );
        if (entry.isSel || !collidesPill) {
          placedPillBoxes.push(box);
          reps.push(entry);
        } else {
          const tooCloseMicro = placedMicroPts.some((p) => Math.hypot(entry.sx - p.x, entry.sy - p.y) < microMinDist);
          if (!tooCloseMicro) {
            placedMicroPts.push({ x: entry.sx, y: entry.sy });
            micros.push(entry);
          }
        }
      });

      micros.forEach((entry) => {
        const { it, d, pos, vis } = entry;
        const cm = new AMap.CircleMarker({
          center: pos,
          radius: isMobile ? 4.5 : 5,
          strokeColor: "#ffffff",
          strokeWeight: 1.2,
          strokeOpacity: 0.92,
          fillColor: vis.color,
          fillOpacity: vis.key === "mid" ? 0.55 : 0.88,
          zIndex: 60 + orderRank[vis.key] * 5,
          cursor: "pointer",
          bubble: false,
        });
        attachPinEvents(cm, it, d, true);
        state.amapOverlays.push(cm);
      });

      reps.forEach((entry) => {
        const { it, d, pos, vis, isSel } = entry;
        const el = document.createElement("div");
        el.className = `qcz-amap-pill${isSel ? " is-selected" : ""}`;
        el.innerHTML = `
          <span class="qcz-pill-badge" style="background:${vis.color}">
            <svg viewBox="-7 -7 14 14" aria-hidden="true">${renderPinGlyph(it.kind)}</svg>
          </span>
          <span class="qcz-pill-name">${escapeHtml(entry.label)}</span>`;

        const marker = new AMap.Marker({
          position: pos,
          content: el,
          anchor: "bottom-center",
          zIndex: isSel ? 350 : 150 + orderRank[vis.key] * 20,
        });
        attachPinEvents(marker, it, d, false);
        state.amapMarkers.push({ marker, el, meta: { priority: entry.priority, label: entry.label, isCluster: true } });
      });
    } else {
      // 放大到市级以下：只针对视野内景点渲染清晰 ⛰️/🏛️/🥾 图标 + 避让标签（仅对选中点开动画避免多点耗性能）
      entries.sort((a, b) => a.priority - b.priority);
      entries.forEach((entry) => {
        const { it, d, pos, vis, isSel, label, priority } = entry;
        const el = document.createElement("div");
        el.className = `qcz-amap-pin${isSel ? " is-selected" : ""}`;
        el.style.opacity = isSel ? "1" : String(vis.opacity);
        el.innerHTML = `
          ${isSel ? `<span class="qcz-amap-halo" style="color:${vis.color}"></span>` : ""}
          <span class="qcz-amap-dot" style="background:${vis.color}">
            <svg viewBox="-7 -7 14 14" aria-hidden="true">${renderPinGlyph(it.kind)}</svg>
          </span>
          <span class="qcz-amap-stem" aria-hidden="true"></span>
          <span class="qcz-amap-label">${escapeHtml(label)}</span>`;

        const marker = new AMap.Marker({
          position: pos,
          content: el,
          anchor: "bottom-center",
          zIndex: isSel ? 350 : 120 + orderRank[vis.key] * 20,
        });
        attachPinEvents(marker, it, d, false);
        state.amapMarkers.push({ marker, el, meta: { priority, label, isCluster: false } });
      });
    }

    if (state.amapOverlays.length) {
      state.amap.add(state.amapOverlays);
    }
    if (state.amapMarkers.length) {
      state.amap.add(state.amapMarkers.map((x) => x.marker));
    }
    updateAmapLabels();
    renderMapPreviewCard();
  }

  function renderActiveMap() {
    if (state.mapEngine === "amap") {
      renderAmapLayers();
    } else {
      renderChinaMap();
    }
  }

  function activateSvgFallback() {
    state.mapEngine = "svg";
    if (els.amapContainer) els.amapContainer.hidden = true;
    if (els.amapStyleToggle) els.amapStyleToggle.hidden = true;
    if (els.chinaMapSvg) els.chinaMapSvg.hidden = false;
    if (els.mapScsInset) els.mapScsInset.hidden = false;
    els.mapStage?.classList.remove("is-amap", "amap-stage-sat");
    ensureChinaGeoAndRender();
  }

  async function ensureMapAndRender() {
    if (state.mapEngine === "amap") {
      requestAnimationFrame(() => {
        if (state.amapNeedsResize) {
          state.amap?.resize();
          state.amapNeedsResize = false;
        }
        renderAmapLayers();
      });
      return;
    }
    if (state.mapEngine === "svg") {
      ensureChinaGeoAndRender();
      return;
    }
    if (state.mapEngineInitializing) return;
    if (window.location.protocol !== "http:" && window.location.protocol !== "https:") {
      activateSvgFallback();
      return;
    }

    state.mapEngineInitializing = true;
    try {
      const resp = await fetch("/api/map-config", { cache: "no-store" });
      if (!resp.ok) throw new Error("map-config unavailable");
      const cfg = await resp.json();
      if (!cfg || !cfg.enabled || !cfg.key) {
        activateSvgFallback();
        return;
      }

      const AMap = await loadAmapScript(cfg.key);
      if (els.chinaMapSvg) els.chinaMapSvg.hidden = true;
      if (els.mapScsInset) els.mapScsInset.hidden = true;
      if (els.amapContainer) els.amapContainer.hidden = false;
      if (els.amapStyleToggle) els.amapStyleToggle.hidden = false;
      els.mapStage?.classList.add("is-amap");

      const initView = getDefaultAmapView();
      state.amap = new AMap.Map(els.amapContainer, {
        viewMode: "2D",
        zoom: initView.zoom,
        zooms: [3, 18],
        center: initView.center,
        mapStyle: "amap://styles/normal",
        resizeEnable: true,
        showBuildingBlock: false,
      });
      state.amap.on("zoomend", () => {
        const key = getAmapZoomModeKey(state.amap.getZoom());
        if (key !== state.amapLastModeKey || key === "detail") {
          scheduleAmapRender(70);
        } else {
          updateAmapLabels();
        }
      });
      state.amap.on("moveend", () => {
        const mode = getAmapZoomModeKey(state.amap.getZoom());
        if (mode === "detail") {
          const cur = state.amap.getBounds?.();
          const b = state.amapRenderedBounds;
          const sw = cur?.getSouthWest?.();
          const ne = cur?.getNorthEast?.();
          const escaped =
            !b ||
            !sw ||
            !ne ||
            sw.lng < b.minLng ||
            ne.lng > b.maxLng ||
            sw.lat < b.minLat ||
            ne.lat > b.maxLat;
          if (escaped) {
            scheduleAmapRender(80);
            return;
          }
          updateAmapLabels();
        }
      });
      state.amap.on("click", () => {
        toggleMapFilterDrawer(false);
        if (state.mapSelected) {
          state.mapSelected = null;
          renderAmapLayers();
        }
      });

      state.mapEngine = "amap";
      applyAmapBasemapStyle(state.amapStyle);
      updateMapResultSummary();
      requestAnimationFrame(() => {
        state.amap?.resize();
        renderAmapLayers();
      });
    } catch (_) {
      activateSvgFallback();
    } finally {
      state.mapEngineInitializing = false;
    }
  }

  async function ensureChinaGeoAndRender() {
    if (!state.chinaGeo && !state.chinaGeoLoading) {
      state.chinaGeoLoading = true;
      try {
        const resp = await fetch("data/china.json?v=20261220n");
        if (resp.ok) {
          state.chinaGeo = await resp.json();
        }
      } catch (err) {
        showToast(`地图边界加载失败：${err.message}`);
      } finally {
        state.chinaGeoLoading = false;
      }
    }
    renderChinaMap();
  }

  function shortPinLabel(name) {
    let clean = shortSpotTitle(name)
      .split(/[→+·\s]/)[0]
      .replace(/(?:南部登山|正穿轻徒步|反穿|大环线|轻徒步|徒步线|景区合法线|传统夜爬登顶线|绝壁穿越|经典徒步|奇石钻洞环线|一线天登顶徒步|国清寺|森林步道|竹海国家健身步道|高空栈道|红门)/g, "")
      .trim();
    if (clean.length > 6) {
      const stripped = clean.replace(/^(?:重庆|张家界|湘西|湖南|湖北|江西|安徽|浙江|福建|云南|四川|贵州|广西|广东|新疆|西藏|青海|甘肃|陕西|山西|河南|河北|山东|江苏|辽宁|吉林|黑龙江|内蒙古)/, "");
      if (stripped.length >= 2) clean = stripped;
    }
    return clean.length > 6 ? clean.slice(0, 6) : clean || shortSpotTitle(name).slice(0, 5);
  }

  function applyMapTransform() {
    const vp = document.getElementById("mapViewport");
    if (!vp) return;
    const { scale, tx, ty } = state.mapView;
    vp.setAttribute("transform", `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${scale.toFixed(3)})`);

    // 缩放时反比例调节图标徽章大小，避免放大后变巨型贴纸
    const pinInv = 1 / Math.pow(scale, 0.72);
    const labelInv = 1 / Math.sqrt(scale);
    const allowLabels = scale >= 1.9;
    const placedBoxes = [];

    // 高分/云海/雪景优先保留标签，碰撞重叠的自动隐藏，彻底告别密集堆字
    const pins = Array.from(vp.querySelectorAll(".map-pin")).sort(
      (a, b) => Number(b.dataset.priority || 0) - Number(a.dataset.priority || 0)
    );
    pins.forEach((el) => {
      const px = Number(el.dataset.x || 0);
      const py = Number(el.dataset.y || 0);
      const bs = Number(el.dataset.baseS || 1);
      el.setAttribute("transform", `translate(${px.toFixed(1)}, ${py.toFixed(1)}) scale(${(bs * pinInv).toFixed(3)})`);
      const lbl = el.querySelector(".map-pin-label");
      if (!lbl) return;
      if (!allowLabels) {
        lbl.classList.remove("is-visible");
        return;
      }
      const sx = px * scale + tx;
      const sy = py * scale + ty;
      const textLen = (lbl.textContent || "").length;
      const box = { x1: sx + 8, y1: sy - 9, x2: sx + 16 + textLen * 10.5, y2: sy + 9 };
      const collides = placedBoxes.some(
        (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
      );
      if (collides) {
        lbl.classList.remove("is-visible");
      } else {
        placedBoxes.push(box);
        lbl.classList.add("is-visible");
      }
    });
    vp.querySelectorAll(".prov-label").forEach((el) => {
      el.setAttribute("font-size", (10.5 * labelInv).toFixed(1));
    });
  }

  function renderChinaMap() {
    if (!els.chinaMapSvg || state.activeTab !== "map") return;
    if (!state.chinaGeo) {
      els.chinaMapSvg.innerHTML = `<text x="500" y="340" text-anchor="middle" fill="#6b7a72" font-size="15">正在加载全国矢量地图...</text>`;
      return;
    }

    const provPaths = [];
    const provLabels = [];
    const scsPaths = [];
    const shortProv = (name) =>
      String(name || "").replace(/(?:省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/g, "");

    for (const f of state.chinaGeo.features || []) {
      const isJD = String(f.adcode) === "100000_JD";
      if (!isJD) {
        const dMain = geoFeatureToPath(f, projectMain);
        if (dMain) {
          provPaths.push(`<path class="prov-path" d="${dMain}" />`);
        }
      }
      if (!isJD && Array.isArray(f.center) && f.center.length === 2 && f.name) {
        const nm = shortProv(f.name);
        if (!["香港", "澳门", "天津", "上海"].includes(nm)) {
          const [lx, ly] = projectMain(f.center[0], f.center[1]);
          if (lx > 20 && lx < MAP_W - 20 && ly > 20 && ly < MAP_H - 30) {
            provLabels.push(`<text class="prov-label" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${escapeHtml(nm)}</text>`);
          }
        }
      }
      if (isJD || ["海南省", "台湾省", "广东省", "广西壮族自治区"].includes(f.name)) {
        const dScs = geoFeatureToPath(f, projectScs);
        if (dScs) {
          scsPaths.push(`<path class="${isJD ? "jd-line" : "prov-path"}" d="${dScs}" />`);
        }
      }
    }

    // 出发地蓝点与半径虚线圈
    let originSvg = "";
    const orig = state.userPrefs.origin;
    const hasOrigin = orig.mode !== "none" && typeof orig.lat === "number" && typeof orig.lon === "number";
    if (hasOrigin) {
      const [ox, oy] = projectMain(orig.lon, orig.lat);
      const km = getTabRadiusKm("map");
      if (km < 4000) {
        const kmPerRadLon = 6371 * Math.cos((orig.lat * Math.PI) / 180);
        const rPx = (km / kmPerRadLon) * MAP_SCALE;
        originSvg += `<circle class="radius-circle" cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="${rPx.toFixed(1)}" />`;
      }
      originSvg += `
        <g pointer-events="none">
          <circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="9" fill="rgba(37,99,235,0.22)" />
          <circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="5" fill="#2563eb" stroke="#ffffff" stroke-width="2" />
        </g>`;
    }

    // 景点/徒步动态气象图标徽章（颜色=天气看点，内部图标=自然山峰/人文亭阁/徒步人）
    const items = getMapItems();
    const orderRank = { mid: 0, sunny: 1, snow: 2, cloud: 3, warn: 4 };
    items.sort((a, b) => {
      const va = classifyMapVisual(a);
      const vb = classifyMapVisual(b);
      if (orderRank[va.key] !== orderRank[vb.key]) return orderRank[va.key] - orderRank[vb.key];
      return a.eval.beautyScore - b.eval.beautyScore;
    });

    const pinsSvg = items
      .map((it) => {
        const d = it.data;
        if (typeof d.lat !== "number" || typeof d.lon !== "number") return "";
        const [x, y] = projectMain(d.lon, d.lat);
        if (x < 0 || x > MAP_W || y < 0 || y > MAP_H) return "";

        const vis = classifyMapVisual(it);
        const isSel = state.mapSelected && state.mapSelected.type === it.type && state.mapSelected.id === d.id;
        const baseS = vis.rScale * (isSel ? 1.18 : it.eval.beautyScore >= 96 ? 0.88 : 0.76);
        const halo =
          (vis.key === "cloud" || isSel)
            ? `<circle class="map-pin-halo" cx="0" cy="0" r="9.5" stroke="${vis.color}" />`
            : "";

        const priority =
          (vis.key === "cloud" ? 300 : vis.key === "snow" ? 220 : vis.key === "warn" ? 200 : vis.key === "sunny" ? 120 : 40) +
          it.eval.beautyScore +
          (isSel ? 500 : 0);

        return `
          <g class="map-pin" data-map-type="${it.type}" data-map-id="${escapeHtml(d.id)}" data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" data-base-s="${baseS.toFixed(2)}" data-priority="${priority}" opacity="${isSel ? 1 : vis.opacity}">
            ${halo}
            <circle class="map-pin-bg" cx="0" cy="0" r="9" fill="${vis.color}" stroke="${isSel ? "#1a1f1c" : "#ffffff"}" stroke-width="${isSel ? 2 : 1.5}" />
            <g pointer-events="none">${renderPinGlyph(it.kind)}</g>
            <text class="map-pin-label" x="12" y="3.5">${escapeHtml(shortPinLabel(d.name))}</text>
          </g>`;
      })
      .join("");

    els.chinaMapSvg.innerHTML = `
      <g id="mapViewport">
        ${provPaths.join("")}
        ${provLabels.join("")}
        ${originSvg}
        ${pinsSvg}
      </g>`;
    if (els.scsInsetSvg) {
      els.scsInsetSvg.innerHTML = scsPaths.join("");
    }
    applyMapTransform();
    renderMapPreviewCard();
  }

  function renderMapPreviewCard() {
    if (!els.mapPreviewCard) return;
    if (!state.mapSelected || state.activeTab !== "map") {
      els.mapPreviewCard.hidden = true;
      return;
    }
    const { type, id } = state.mapSelected;
    const item =
      type === "trail"
        ? state.renderedTrails.find((x) => x.id === id) || state.trails.find((x) => x.id === id)
        : state.renderedSpots.find((x) => x.id === id) || state.spots.find((x) => x.id === id);
    if (!item) {
      els.mapPreviewCard.hidden = true;
      return;
    }
    const ev = item.eval || evaluateSpotWindow(item, els.startDateInput.value, els.endDateInput.value);
    const best = ev.bestDayObj;
    const wLine = best ? `${best.icon} ${best.date.slice(5)} ${best.label} ${best.tmin}~${best.tmax}°C` : "";
    const extra = type === "trail" ? ` · ${item.trail_km}km · ${item.difficulty}` : item.has_free_deal ? " · 🎫可免票" : "";
    const fallbackCls = item.style_group === "culture" ? "culture-fallback" : "";

    els.mapPreviewCard.innerHTML = `
      <div class="mp-cover ${fallbackCls}">
        ${item.image_url ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.name)}" onerror="this.remove();" />` : ""}
        <button type="button" class="mp-close" data-mp-close="1" aria-label="关闭预览">✕</button>
      </div>
      <div class="mp-body">
        <div class="mp-title-row">
          <span class="mp-title">${escapeHtml(shortSpotTitle(item.name))}</span>
          <span class="mp-score">${escapeHtml(ev.beautyScore)} 分</span>
        </div>
        <div class="mp-meta">${escapeHtml(item.locCompact || `${item.province}·${item.city}`)}${escapeHtml(extra)}</div>
        ${wLine ? `<div class="mp-meta">${escapeHtml(wLine)}</div>` : ""}
        <div class="mp-actions">
          <button type="button" class="btn-action primary" style="padding:5px 12px;font-size:12px;flex:1;justify-content:center;" data-mp-detail="1">
            查看详情 / 规划联游 →
          </button>
        </div>
      </div>`;
    els.mapPreviewCard.hidden = false;
  }

  function openSpotModal(id, keepSelection = false) {
    const s = state.renderedSpots.find((x) => x.id === id) || state.spots.find((x) => x.id === id);
    if (!s) return;
    if (!keepSelection) {
      state.modalNearbySelected = new Set();
      state.showPromptBox = false;
      state.showPromptPreview = false;
    }
    state.openModalItem = { type: "spot", id };
    const isSaved = !!state.userPrefs.saved[s.id];
    const isVisited = !!state.userPrefs.visited[s.id];
    const note = state.userPrefs.notes[s.id] || "";
    const shortName = shortSpotTitle(s.name);
    const nearby = getNearbySpots(s, 150, 5);
    const selectedTotal = 1 + state.modalNearbySelected.size;
    const ev = s.eval || evaluateSpotWindow(s, els.startDateInput.value, els.endDateInput.value);
    const travelLabel =
      s.travelLabel ||
      (state.userPrefs.origin.mode !== "none" && typeof state.userPrefs.origin.lat === "number"
        ? formatTravelLabel(haversineKm(state.userPrefs.origin.lat, state.userPrefs.origin.lon, s.lat, s.lon))
        : `${s.province} · ${s.city}`);

    const weatherChips = (ev.windowDays || [])
      .map((d) => {
        const isBest = d.date === ev.bestDay;
        return `
          <div class="day-chip ${isBest ? "best-day" : ""}">
            <div class="d-meta">${escapeHtml(d.date.slice(5))}</div>
            <div class="d-icon">${escapeHtml(d.icon)}</div>
            <div class="d-temp">${escapeHtml(d.tmin)}~${escapeHtml(d.tmax)}°</div>
            <div class="d-meta">雨${escapeHtml(d.precip_prob)}%</div>
          </div>`;
      })
      .join("");

    const nearbyHtml = nearby.length
      ? `<div>
          <h3 class="modal-section-title">顺路周边（≤150km，点击勾选打包联游）</h3>
          <div class="nearby-list">
            ${nearby
              .map(({ spot: n, dist, eval: nev }) => {
                const active = state.modalNearbySelected.has(n.id);
                const icon = nev.bestDayObj ? nev.bestDayObj.icon : "🌤️";
                return `<button type="button" class="nearby-chip ${active ? "is-selected" : ""}" data-nearby-id="${escapeHtml(n.id)}">
                  <span>${active ? "✓ " : "+ "}${escapeHtml(shortSpotTitle(n.name))}</span>
                  <span class="nc-dist">${escapeHtml(Math.round(dist))}km · ${icon}</span>
                </button>`;
              })
              .join("")}
          </div>
        </div>`
      : "";

    const alertsHtml =
      s.matched_alerts && s.matched_alerts.length
        ? `<div class="modal-callout warn">
            <strong>⚠️ 近期封山 / 管控通告（出发前务必二次核实）：</strong>
            ${s.matched_alerts
              .map(
                (a) =>
                  `<div style="margin-top:4px;">· <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;">${escapeHtml(a.title)}</a>${a.published_at ? ` (${escapeHtml(a.published_at)})` : ""}</div>`
              )
              .join("")}
          </div>`
        : "";

    const dealsHtml =
      s.matched_deals && s.matched_deals.length
        ? `<div>
            <h3 class="modal-section-title">关联免票 / 优惠</h3>
            <div class="modal-callout deal">
              ${s.matched_deals
                .map(
                  (m) =>
                    `<div>· [${escapeHtml(m.deal_type)}] <a href="${escapeHtml(m.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.title)}</a></div>`
                )
                .join("")}
            </div>
          </div>`
        : "";

    const trailAlertsHtml =
      t.matched_alerts && t.matched_alerts.length
        ? `<div class="modal-callout warn">
            <strong>⚠️ 近期封山 / 管控通告（徒步出发前务必核实）：</strong>
            ${t.matched_alerts
              .map(
                (a) =>
                  `<div style="margin-top:4px;">· <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;">${escapeHtml(a.title)}</a>${a.published_at ? ` (${escapeHtml(a.published_at)})` : ""}</div>`
              )
              .join("")}
          </div>`
        : "";

    els.modalContent.innerHTML = `
      <div class="modal-hero ${s.style_group === "culture" ? "culture-fallback" : ""} ${s.image_url ? "" : "no-img"}">
        ${
          s.image_url
            ? `<img src="${escapeHtml(s.image_url)}" alt="${escapeHtml(s.name)}" onerror="this.parentElement.classList.add('no-img'); this.remove();" />`
            : ""
        }
      </div>
      <div class="modal-body">
        <div class="modal-title-row">
          <div>
            <h2 class="modal-title" id="modalTitle">${escapeHtml(s.name)}</h2>
            <p class="modal-sub">${escapeHtml(s.landscape_type)} · ${escapeHtml(travelLabel)} · 海拔 ${escapeHtml(s.elevation)}m</p>
          </div>
          <span class="modal-score-big">${escapeHtml(ev.beautyScore)} 分</span>
        </div>

        <p class="modal-sub" style="color:var(--ink);">${escapeHtml(s.season_notes)}</p>

        ${alertsHtml}
        ${ev.warning ? `<div class="modal-callout ${ev.isBestDaySevere ? "warn" : ""}" style="${ev.isBestDaySevere ? "" : "background:var(--amber-soft);color:var(--amber-ink);"}">${ev.isBestDaySevere ? "⚠️ " : "💡 "}${escapeHtml(ev.warning)}</div>` : ""}

        <div>
          <h3 class="modal-section-title">所选时间窗天气 · ${escapeHtml(ev.phenomenon)}</h3>
          ${renderModalDateBar()}
          <div class="modal-weather-strip">${weatherChips || '<span class="muted-meta">暂无逐日预报</span>'}</div>
        </div>

        ${nearbyHtml}

        ${dealsHtml}

        <div class="modal-kv">
          <div><strong>门票参考：</strong>${escapeHtml(s.ticket_normal)}</div>
          <div><strong>颜值底分：</strong>${escapeHtml(s.beauty_base)} 分</div>
        </div>

        <div>
          <h3 class="modal-section-title">出行与避坑贴士</h3>
          <div class="modal-callout">${escapeHtml(s.hiking_tip)}</div>
        </div>

        <input
          class="modal-note"
          type="text"
          data-modal-note-id="${escapeHtml(s.id)}"
          value="${escapeHtml(note)}"
          placeholder="写点自己的备忘（会一起打包进 AI 行程指令）..."
        />

        <div class="modal-actions">
          <div class="btn-group">
            <button type="button" class="btn-action ${isSaved ? "active-star" : ""}" data-modal-action="save" data-id="${escapeHtml(s.id)}">
              ${isSaved ? "★ 已加想去" : "☆ 想去"}
            </button>
            <button type="button" class="btn-action" data-modal-action="visit" data-id="${escapeHtml(s.id)}">
              ${isVisited ? "✓ 已打卡" : "标记打卡"}
            </button>
            ${
              s.isCustom
                ? `<button type="button" class="btn-action" data-modal-action="delete-custom" data-id="${escapeHtml(s.id)}" style="color:var(--warn-ink);">移除</button>`
                : ""
            }
          </div>
          <div class="btn-group" style="flex-wrap:wrap;">
            <button type="button" class="btn-action primary" data-modal-action="gen-spot-prompt" data-id="${escapeHtml(s.id)}">
              ${selectedTotal > 1 ? `打包 ${selectedTotal} 处联游指令` : "复制 AI 行程指令"}
            </button>
            <a class="btn-action" href="https://search.bilibili.com/all?keyword=${encodeURIComponent(shortName + " 风景 航拍")}" target="_blank" rel="noopener noreferrer">B站搜视频</a>
            <a class="btn-action" href="https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(shortName + " 实拍 风景")}" target="_blank" rel="noopener noreferrer">小红书实拍</a>
            <a class="btn-action" href="https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(shortName + " 封山 开放 最新")}" target="_blank" rel="noopener noreferrer">查封山/开放</a>
            <a class="btn-action" href="https://www.bing.com/search?q=${encodeURIComponent(shortName + " 最新门票 预约")}" target="_blank" rel="noopener noreferrer">公告 ↗</a>
          </div>
        </div>

        ${renderAiLaunchBox()}
      </div>`;

    els.detailModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function openTrailModal(id, keepState = false) {
    const t = state.renderedTrails.find((x) => x.id === id) || state.trails.find((x) => x.id === id);
    if (!t) return;
    if (!keepState) {
      state.showPromptBox = false;
      state.showPromptPreview = false;
    }
    state.openModalItem = { type: "trail", id };
    const isSaved = !!state.userPrefs.saved[t.id];
    const isVisited = !!state.userPrefs.visited[t.id];
    const note = state.userPrefs.notes[t.id] || "";
    const shortName = shortSpotTitle(t.name);
    const ev = evaluateSpotWindow(t, els.startDateInput.value, els.endDateInput.value);
    const travelLabel =
      state.userPrefs.origin.mode !== "none" && typeof state.userPrefs.origin.lat === "number"
        ? formatTravelLabel(haversineKm(state.userPrefs.origin.lat, state.userPrefs.origin.lon, t.lat, t.lon))
        : `${t.province} · ${t.city}`;

    const weatherChips = (ev.windowDays || [])
      .map((d) => {
        const isBest = d.date === ev.bestDay;
        return `
          <div class="day-chip ${isBest ? "best-day" : ""}">
            <div class="d-meta">${escapeHtml(d.date.slice(5))}</div>
            <div class="d-icon">${escapeHtml(d.icon)}</div>
            <div class="d-temp">${escapeHtml(d.tmin)}~${escapeHtml(d.tmax)}°</div>
            <div class="d-meta">雨${escapeHtml(d.precip_prob)}%</div>
          </div>`;
      })
      .join("");

    const trailAlertsHtml =
      t.matched_alerts && t.matched_alerts.length
        ? `<div class="modal-callout warn">
            <strong>⚠️ 近期封山 / 管控通告（徒步出发前务必核实）：</strong>
            ${t.matched_alerts
              .map(
                (a) =>
                  `<div style="margin-top:4px;">· <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;">${escapeHtml(a.title)}</a>${a.published_at ? ` (${escapeHtml(a.published_at)})` : ""}</div>`
              )
              .join("")}
          </div>`
        : "";

    els.modalContent.innerHTML = `
      <div class="modal-hero ${t.image_url ? "" : "no-img"}">
        ${t.image_url ? `<img src="${escapeHtml(t.image_url)}" alt="${escapeHtml(t.name)}" onerror="this.parentElement.classList.add('no-img'); this.remove();" />` : ""}
      </div>
      <div class="modal-body">
        <div class="modal-title-row">
          <div>
            <h2 class="modal-title" id="modalTitle">${escapeHtml(t.name)}</h2>
            <p class="modal-sub">${escapeHtml(travelLabel)} · ${t.free_trail ? "0元野线/免费" : "需景区门票"} · 最高海拔 ${escapeHtml(t.elevation_max)}m</p>
          </div>
          <span class="modal-score-big">${escapeHtml(ev.beautyScore)} 分</span>
        </div>

        <div class="trail-metrics-grid">
          <div class="trail-metric-box"><div class="tm-val">${escapeHtml(t.trail_km)} km</div><div class="tm-lbl">全程里程</div></div>
          <div class="trail-metric-box"><div class="tm-val">↗ ${escapeHtml(t.elevation_gain)} m</div><div class="tm-lbl">累计爬升</div></div>
          <div class="trail-metric-box"><div class="tm-val">${escapeHtml(t.duration)}</div><div class="tm-lbl">参考耗时</div></div>
          <div class="trail-metric-box"><div class="tm-val">${escapeHtml(t.difficulty)}</div><div class="tm-lbl">强度等级</div></div>
        </div>

        <div class="trail-route-line"><strong>路线轨迹：</strong>${escapeHtml(t.route)}</div>

        <p class="modal-sub" style="color:var(--ink);">${escapeHtml(t.season_notes)}</p>

        ${trailAlertsHtml}
        ${ev.warning ? `<div class="modal-callout ${ev.isBestDaySevere ? "warn" : ""}" style="${ev.isBestDaySevere ? "" : "background:var(--amber-soft);color:var(--amber-ink);"}">${ev.isBestDaySevere ? "⚠️ " : "💡 "}${escapeHtml(ev.warning)}${ev.isBestDaySevere ? "（高海拔/脊线徒步请务必评估撤退！）" : ""}</div>` : ""}

        <div>
          <h3 class="modal-section-title">所选时间窗天气 · ${escapeHtml(ev.phenomenon)}</h3>
          ${renderModalDateBar()}
          <div class="modal-weather-strip">${weatherChips || '<span class="muted-meta">暂无逐日预报</span>'}</div>
        </div>

        <div>
          <h3 class="modal-section-title">补给 / 营地 / 下撤点</h3>
          <div class="modal-callout">${escapeHtml(t.supply_note)}</div>
        </div>

        <div>
          <h3 class="modal-section-title">装备与安全提示（安全第一）</h3>
          <div class="modal-callout">${escapeHtml(t.hiking_tip)} <strong>请务必在「两步路/六只脚」提前下载离线轨迹并关注防火封山通告。</strong></div>
        </div>

        <input
          class="modal-note"
          type="text"
          data-modal-note-id="${escapeHtml(t.id)}"
          value="${escapeHtml(note)}"
          placeholder="记录你的配速、队友、补给备忘..."
        />

        <div class="modal-actions">
          <div class="btn-group">
            <button type="button" class="btn-action ${isSaved ? "active-star" : ""}" data-modal-action="save" data-id="${escapeHtml(t.id)}">
              ${isSaved ? "★ 已加想去" : "☆ 想去"}
            </button>
            <button type="button" class="btn-action" data-modal-action="visit" data-id="${escapeHtml(t.id)}">
              ${isVisited ? "✓ 已走过" : "打卡完成"}
            </button>
          </div>
          <div class="btn-group" style="flex-wrap:wrap;">
            <button type="button" class="btn-action primary" data-modal-action="gen-trail-prompt" data-id="${escapeHtml(t.id)}">复制 AI 徒步指令</button>
            <a class="btn-action" href="https://search.bilibili.com/all?keyword=${encodeURIComponent(shortName + " 徒步 攻略")}" target="_blank" rel="noopener noreferrer">B站搜攻略</a>
            <a class="btn-action" href="https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(shortName + " 徒步 路况")}" target="_blank" rel="noopener noreferrer">小红书路况</a>
            <a class="btn-action" href="https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(shortName + " 封山 开放 最新")}" target="_blank" rel="noopener noreferrer">查封山/开放</a>
          </div>
        </div>

        ${renderAiLaunchBox()}
      </div>`;

    els.detailModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function openPlannerModal(keepState = false) {
    const savedSpots = state.spots.filter((s) => state.userPrefs.saved[s.id]);
    if (!savedSpots.length) {
      showToast("先点击封面左上角 ☆ 收藏至少 2 处想去的景点吧");
      return;
    }

    if (!keepState) {
      state.plannerOrder = savedSpots.map((s) => s.id);
      state.plannerChecked = new Set(state.plannerOrder);
      state.showPromptBox = false;
      state.showPromptPreview = false;
    } else {
      const validIds = new Set(savedSpots.map((s) => s.id));
      state.plannerOrder = state.plannerOrder.filter((id) => validIds.has(id));
      savedSpots.forEach((s) => {
        if (!state.plannerOrder.includes(s.id)) state.plannerOrder.push(s.id);
      });
    }
    state.openModalItem = { type: "planner" };

    const spotMap = new Map(savedSpots.map((s) => [s.id, s]));
    const orderedSpots = state.plannerOrder.map((id) => spotMap.get(id)).filter(Boolean);
    const chosenSpots = orderedSpots.filter((s) => state.plannerChecked.has(s.id));

    // 检测相邻两站跨度是否 > 350km
    let farWarning = "";
    for (let i = 1; i < chosenSpots.length; i++) {
      const a = chosenSpots[i - 1];
      const b = chosenSpots[i];
      const dist = haversineKm(a.lat, a.lon, b.lat, b.lon);
      if (dist !== null && dist > 350) {
        farWarning = `「${shortSpotTitle(a.name)}」与「${shortSpotTitle(b.name)}」直线相距约 ${dist}km，跨度较大，注意高铁/飞机衔接或分次出行。`;
        break;
      }
    }

    const startD = els.startDateInput.value;
    const endD = els.endDateInput.value;
    const listHtml = orderedSpots
      .map((s, idx) => {
        const checked = state.plannerChecked.has(s.id);
        const ev = evaluateSpotWindow(s, startD, endD);
        const w = ev.bestDayObj ? `${ev.bestDayObj.icon} ${ev.bestDayObj.tmin}~${ev.bestDayObj.tmax}°C` : "";
        return `
          <div class="planner-item">
            <label class="planner-item-left">
              <input type="checkbox" data-planner-check="${escapeHtml(s.id)}" ${checked ? "checked" : ""} />
              <div class="planner-item-info">
                <div class="planner-item-name">${escapeHtml(shortSpotTitle(s.name))}</div>
                <div class="planner-item-meta">${escapeHtml(s.province)}·${escapeHtml(s.city)} ${w ? "· " + escapeHtml(w) : ""} · ${escapeHtml(ev.beautyScore)}分</div>
              </div>
            </label>
            <div class="planner-order-group">
              <button type="button" class="planner-order-btn" data-planner-move="up" data-id="${escapeHtml(s.id)}" ${idx === 0 ? "disabled" : ""} title="上移">↑</button>
              <button type="button" class="planner-order-btn" data-planner-move="down" data-id="${escapeHtml(s.id)}" ${idx === orderedSpots.length - 1 ? "disabled" : ""} title="下移">↓</button>
            </div>
          </div>`;
      })
      .join("");

    const stylePills = TRAVEL_STYLES.map(
      (st) =>
        `<button type="button" class="pill-sm ${state.plannerStyle === st ? "active" : ""}" data-planner-style="${escapeHtml(st)}">${escapeHtml(st)}</button>`
    ).join("");

    const trailAlertsHtml =
      t.matched_alerts && t.matched_alerts.length
        ? `<div class="modal-callout warn">
            <strong>⚠️ 近期封山 / 管控通告（徒步出发前务必核实）：</strong>
            ${t.matched_alerts
              .map(
                (a) =>
                  `<div style="margin-top:4px;">· <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;">${escapeHtml(a.title)}</a>${a.published_at ? ` (${escapeHtml(a.published_at)})` : ""}</div>`
              )
              .join("")}
          </div>`
        : "";

    els.modalContent.innerHTML = `
      <div class="modal-body" style="padding-top:26px;">
        <div>
          <h2 class="modal-title" id="modalTitle">多日联游行程打包器</h2>
          <p class="modal-sub">把「想去清单」里的景点按顺序串联，结合当前日期天气 (${escapeHtml(startD.slice(5))} ~ ${escapeHtml(endD.slice(5))}) 一键生成 AI 规划指令。</p>
        </div>

        <div>
          <h3 class="modal-section-title">1. 勾选并排列本次联游景点（已选 ${chosenSpots.length} 处）</h3>
          <div class="planner-list">${listHtml}</div>
        </div>

        ${farWarning ? `<div class="modal-callout warn">⚠️ ${escapeHtml(farWarning)}</div>` : ""}

        <div>
          <h3 class="modal-section-title">2. 选择出行风格</h3>
          <div class="pill-row">${stylePills}</div>
        </div>

        <div class="modal-actions">
          <span class="muted-meta">出发地与日期沿用顶部设置</span>
          <button type="button" class="btn-action primary" data-modal-action="gen-planner-prompt" ${chosenSpots.length === 0 ? "disabled" : ""}>
            复制联游 AI 指令 (${chosenSpots.length})
          </button>
        </div>

        ${renderAiLaunchBox()}
      </div>`;

    els.detailModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function openDealModal(id) {
    const d = state.renderedDeals.find((x) => x.id === id);
    if (!d) return;
    state.openModalItem = { type: "deal", id };
    const isSaved = !!state.userPrefs.saved[d.id];
    const note = state.userPrefs.notes[d.id] || "";

    const trailAlertsHtml =
      t.matched_alerts && t.matched_alerts.length
        ? `<div class="modal-callout warn">
            <strong>⚠️ 近期封山 / 管控通告（徒步出发前务必核实）：</strong>
            ${t.matched_alerts
              .map(
                (a) =>
                  `<div style="margin-top:4px;">· <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;">${escapeHtml(a.title)}</a>${a.published_at ? ` (${escapeHtml(a.published_at)})` : ""}</div>`
              )
              .join("")}
          </div>`
        : "";

    els.modalContent.innerHTML = `
      <div class="modal-body" style="padding-top:28px;">
        <div class="modal-title-row">
          <div>
            <span class="subtle-tag deal">${escapeHtml(d.deal_type || "优惠")}</span>
            <h2 class="modal-title" id="modalTitle" style="margin-top:8px;">${escapeHtml(d.spot_name)}</h2>
            <p class="modal-sub">${escapeHtml(d.title)}</p>
          </div>
        </div>

        <div class="modal-callout">${escapeHtml(d.summary)}</div>

        <div class="modal-kv">
          <div><strong>地区：</strong>${escapeHtml(d.travelLabel)}</div>
          <div><strong>适用人群：</strong>${escapeHtml(d.audience || "见公告")}</div>
          <div><strong>截止日期：</strong>${escapeHtml(d.valid_until || "详见原文")}</div>
          <div><strong>发布时间：</strong>${escapeHtml(d.published_at || "-")}</div>
        </div>

        <div>
          <h3 class="modal-section-title">避坑提示</h3>
          <div class="modal-callout">${escapeHtml(d.hiking_tip || "注意核对景交车/索道及实名预约要求。")}</div>
        </div>

        <input
          class="modal-note"
          type="text"
          data-modal-note-id="${escapeHtml(d.id)}"
          value="${escapeHtml(note)}"
          placeholder="写点自己的备忘..."
        />

        <div class="modal-actions">
          <button type="button" class="btn-action ${isSaved ? "active-star" : ""}" data-modal-action="save" data-id="${escapeHtml(d.id)}">
            ${isSaved ? "★ 已加想去" : "☆ 想去"}
          </button>
          <a class="btn-action primary" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">查看原文 / 核实 ↗</a>
        </div>
      </div>`;

    els.detailModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    els.detailModal.hidden = true;
    document.body.style.overflow = "";
    state.openModalItem = null;
  }

  function bindEvents() {
    // 顶部 Tab 切换
    els.tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = btn.dataset.tab;
        if (nextTab === "map" && state.activeTab !== "map") {
          state.amapNeedsResize = true;
        }
        state.activeTab = nextTab;
        els.tabBtns.forEach((b) => {
          const active = b.dataset.tab === state.activeTab;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", active ? "true" : "false");
        });
        updateRadiusUI(getTabRadiusKm(state.activeTab));
        render();
      });
    });

    // 三个折叠抽屉触发
    els.toggleOriginPanel.addEventListener("click", () => toggleDrawer(els.originPanel, els.toggleOriginPanel));
    els.toggleDatePanel.addEventListener("click", () => toggleDrawer(els.datePanel, els.toggleDatePanel));
    els.toggleMorePanel.addEventListener("click", () => toggleDrawer(els.morePanel, els.toggleMorePanel));

    // 自然 / 人文切换
    els.styleSegment.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-style]");
      if (!btn) return;
      state.styleGroup = btn.dataset.style;
      els.styleSegment.querySelectorAll(".mini-seg").forEach((b) => b.classList.toggle("active", b === btn));
      render();
    });

    // 省市两级出发城市联动
    els.originProvinceSelect?.addEventListener("change", () => {
      const prov = els.originProvinceSelect.value;
      if (!prov) {
        fillOriginCityOptions("");
        state.userPrefs.origin = { mode: "none", name: "", province: "", lat: null, lon: null };
      } else {
        fillOriginCityOptions(prov);
        const cityName = els.originCitySelect.value;
        const chosen = getOriginCitiesList().find((c) => c.province === prov && c.name === cityName);
        if (chosen) {
          state.userPrefs.origin = {
            mode: "city",
            name: chosen.name,
            province: chosen.province,
            lat: chosen.lat,
            lon: chosen.lon,
          };
        }
      }
      saveUserPrefs();
      updateOriginUI();
      render();
    });

    els.originCitySelect.addEventListener("change", () => {
      const prov = els.originProvinceSelect ? els.originProvinceSelect.value : "";
      if (!els.originCitySelect.value) {
        state.userPrefs.origin = { mode: "none", name: "", province: "", lat: null, lon: null };
      } else {
        const chosen = getOriginCitiesList().find(
          (c) => (!prov || c.province === prov) && c.name === els.originCitySelect.value
        );
        if (!chosen) return;
        state.userPrefs.origin = {
          mode: "city",
          name: chosen.name,
          province: chosen.province,
          lat: chosen.lat,
          lon: chosen.lon,
        };
      }
      saveUserPrefs();
      updateOriginUI();
      render();
    });

    // GPS 定位
    els.gpsBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        showToast("当前浏览器不支持定位，请直接下拉选择城市。");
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
          if (els.originProvinceSelect) els.originProvinceSelect.value = "";
          fillOriginCityOptions("");
          saveUserPrefs();
          updateOriginUI();
          render();
          showToast("已按你的当前位置重算距离");
          els.gpsBtn.disabled = false;
          els.gpsBtn.textContent = "定位当前位置";
        },
        (err) => {
          showToast(`定位失败：${err.message}`, 4000);
          els.gpsBtn.disabled = false;
          els.gpsBtn.textContent = "定位当前位置";
        },
        { timeout: 8000 }
      );
    });

    // 距离滑块与快捷档位（按当前标签页独立记忆）
    els.radiusSlider.addEventListener("input", () => {
      const km = Number(els.radiusSlider.value);
      setTabRadiusKm(km, state.activeTab);
      updateRadiusUI(km);
      saveUserPrefs();
      render();
    });

    els.radiusPresets.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-radius]");
      if (!btn) return;
      const km = Number(btn.dataset.radius);
      setTabRadiusKm(km, state.activeTab);
      updateRadiusUI(km);
      saveUserPrefs();
      render();
    });

    // 日期窗控制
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
        state.activeDatePreset = "";
        els.dateTriggerText.textContent = `${els.startDateInput.value.slice(5)}~${els.endDateInput.value.slice(5)}`;
        els.datePresets.querySelectorAll(".pill-sm").forEach((b) => b.classList.remove("active"));
        render();
      })
    );

    // 大区筛选
    els.regionPills.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-region]");
      if (!btn) return;
      state.region = btn.dataset.region;
      els.regionPills.querySelectorAll(".pill-sm").forEach((b) => b.classList.toggle("active", b === btn));
      render();
    });

    // 其他筛选项
    [
      els.searchInput,
      els.provinceFilter,
      els.landscapeFilter,
      els.difficultyFilter,
      els.dealTypeFilter,
      els.sortFilter,
      els.onlyGoodWeather,
      els.onlyHasDeal,
      els.onlyFreeTrail,
      els.hideExpired,
      els.onlySaved,
    ].forEach((el) => el.addEventListener("input", render));

    // 优惠情报快速分类胶囊
    els.dealCategoryBar?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-deal-cat]");
      if (!btn) return;
      state.dealCategory = btn.dataset.dealCat;
      els.dealCategoryBar.querySelectorAll("[data-deal-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      render();
    });

    // 重置筛选
    els.resetFiltersBtn.addEventListener("click", () => {
      state.region = "all";
      state.styleGroup = "all";
      state.dealCategory = "all";
      els.dealCategoryBar?.querySelectorAll("[data-deal-cat]").forEach((b) => b.classList.toggle("active", b.dataset.dealCat === "all"));
      els.searchInput.value = "";
      els.provinceFilter.value = "all";
      els.landscapeFilter.value = "all";
      els.difficultyFilter.value = "all";
      els.dealTypeFilter.value = "all";
      els.onlyGoodWeather.checked = false;
      els.onlyHasDeal.checked = false;
      els.onlyFreeTrail.checked = false;
      els.onlySaved.checked = false;
      els.regionPills.querySelectorAll(".pill-sm").forEach((b) => b.classList.toggle("active", b.dataset.region === "all"));
      els.styleSegment.querySelectorAll(".mini-seg").forEach((b) => b.classList.toggle("active", b.dataset.style === "all"));
      render();
    });

    // 卡片点击（收藏按钮不触发弹窗，点卡片打开详情）
    els.cardsGrid.addEventListener("click", (e) => {
      if (e.target.closest("[data-stop-modal]")) return;
      const favBtn = e.target.closest("[data-action='save']");
      if (favBtn) {
        e.stopPropagation();
        const id = favBtn.dataset.id;
        state.userPrefs.saved[id] = !state.userPrefs.saved[id];
        saveUserPrefs();
        render();
        return;
      }
      const card = e.target.closest("[data-open-id]");
      if (!card) return;
      if (card.dataset.openType === "spot") {
        openSpotModal(card.dataset.openId);
      } else if (card.dataset.openType === "trail") {
        openTrailModal(card.dataset.openId);
      } else {
        openDealModal(card.dataset.openId);
      }
    });

    // 搜索框回车触发在线查地点，改动关键词时清空旧候选并刷新提示条
    els.searchInput.addEventListener("input", () => {
      state.lookupCandidates = [];
      state.lookupError = "";
      renderLookupBar();
    });
    els.searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && state.activeTab === "spots" && els.searchInput.value.trim().length >= 2) {
        if (state.renderedSpots.length === 0) {
          e.preventDefault();
          runCustomLookup(els.searchInput.value.trim());
        }
      }
    });

    // 在线查任意地点交互
    els.liveLookupBar.addEventListener("click", (e) => {
      if (e.target.closest("[data-run-lookup]")) {
        runCustomLookup(els.searchInput.value.trim());
        return;
      }
      const candBtn = e.target.closest("[data-pick-cand]");
      if (candBtn) {
        const idx = Number(candBtn.dataset.pickCand);
        const cand = state.lookupCandidates[idx];
        if (cand) fetchAndAddCustomSpot(cand);
      }
    });

    // 多日联游打包器入口
    els.openPlannerBtn.addEventListener("click", () => openPlannerModal(false));

    // 弹窗交互
    els.modalCloseBtn.addEventListener("click", closeModal);
    els.detailModal.addEventListener("click", (e) => {
      if (e.target === els.detailModal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !els.detailModal.hidden) closeModal();
    });

    els.modalContent.addEventListener("click", async (e) => {
      // 弹窗内直接切换天气时间窗快捷档位（无需关闭弹窗）
      const modalPresetBtn = e.target.closest("[data-modal-preset]");
      if (modalPresetBtn && state.openModalItem) {
        applyDatePreset(modalPresetBtn.dataset.modalPreset);
        render();
        if (state.openModalItem.type === "spot") openSpotModal(state.openModalItem.id, true);
        else if (state.openModalItem.type === "trail") openTrailModal(state.openModalItem.id, true);
        return;
      }

      // 顺路周边勾选
      const nearbyBtn = e.target.closest("[data-nearby-id]");
      if (nearbyBtn && state.openModalItem?.type === "spot") {
        const nid = nearbyBtn.dataset.nearbyId;
        if (state.modalNearbySelected.has(nid)) state.modalNearbySelected.delete(nid);
        else state.modalNearbySelected.add(nid);
        state.showPromptBox = false;
        openSpotModal(state.openModalItem.id, true);
        return;
      }

      // 联游打包器：移动顺序
      const moveBtn = e.target.closest("[data-planner-move]");
      if (moveBtn && state.openModalItem?.type === "planner") {
        const id = moveBtn.dataset.id;
        const idx = state.plannerOrder.indexOf(id);
        const dir = moveBtn.dataset.plannerMove === "up" ? -1 : 1;
        const targetIdx = idx + dir;
        if (idx >= 0 && targetIdx >= 0 && targetIdx < state.plannerOrder.length) {
          const tmp = state.plannerOrder[idx];
          state.plannerOrder[idx] = state.plannerOrder[targetIdx];
          state.plannerOrder[targetIdx] = tmp;
          state.showPromptBox = false;
          openPlannerModal(true);
        }
        return;
      }

      // 联游打包器：切换出行风格
      const styleBtn = e.target.closest("[data-planner-style]");
      if (styleBtn && state.openModalItem?.type === "planner") {
        state.plannerStyle = styleBtn.dataset.plannerStyle;
        state.showPromptBox = false;
        openPlannerModal(true);
        return;
      }

      const btn = e.target.closest("[data-modal-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.modalAction;

      if (action === "toggle-preview") {
        state.showPromptPreview = !state.showPromptPreview;
        if (state.openModalItem?.type === "spot") openSpotModal(state.openModalItem.id, true);
        else if (state.openModalItem?.type === "trail") openTrailModal(state.openModalItem.id, true);
        else if (state.openModalItem?.type === "planner") openPlannerModal(true);
        return;
      }

      if (action === "gen-trail-prompt" && state.openModalItem?.type === "trail") {
        const trail = state.trails.find((x) => x.id === state.openModalItem.id);
        if (!trail) return;
        const prompt = buildTrailPrompt(trail);
        state.lastGeneratedPrompt = prompt;
        state.showPromptBox = true;
        const ok = await copyToClipboard(prompt);
        showToast(ok ? "徒步执行指令已复制！选个 AI 粘贴即可" : "已生成指令，点「预览/微调」手动复制");
        openTrailModal(trail.id, true);
        return;
      }

      if (action === "gen-spot-prompt" && state.openModalItem?.type === "spot") {
        const mainSpot = state.spots.find((x) => x.id === state.openModalItem.id);
        if (!mainSpot) return;
        const extraSpots = Array.from(state.modalNearbySelected)
          .map((eid) => state.spots.find((x) => x.id === eid))
          .filter(Boolean);
        const prompt = buildTripPrompt([mainSpot, ...extraSpots], state.plannerStyle);
        state.lastGeneratedPrompt = prompt;
        state.showPromptBox = true;
        const ok = await copyToClipboard(prompt);
        showToast(ok ? "行程指令已复制！选个 AI 粘贴即可" : "已生成指令，点「预览/微调」手动复制");
        openSpotModal(mainSpot.id, true);
        return;
      }

      if (action === "gen-planner-prompt" && state.openModalItem?.type === "planner") {
        const spotMap = new Map(state.spots.map((s) => [s.id, s]));
        const chosen = state.plannerOrder
          .filter((sid) => state.plannerChecked.has(sid))
          .map((sid) => spotMap.get(sid))
          .filter(Boolean);
        if (!chosen.length) return;
        const prompt = buildTripPrompt(chosen, state.plannerStyle);
        state.lastGeneratedPrompt = prompt;
        state.showPromptBox = true;
        const ok = await copyToClipboard(prompt);
        showToast(ok ? `已复制 ${chosen.length} 处联游指令！` : "已生成指令，点「预览/微调」手动复制");
        openPlannerModal(true);
        return;
      }

      if (action === "delete-custom") {
        state.userPrefs.customSpots = (state.userPrefs.customSpots || []).filter((x) => x.id !== id);
        delete state.userPrefs.saved[id];
        delete state.userPrefs.visited[id];
        state.spots = state.spots.filter((x) => x.id !== id);
        saveUserPrefs();
        closeModal();
        render();
        showToast("已移除自定义地点");
        return;
      }

      if (action === "save") {
        state.userPrefs.saved[id] = !state.userPrefs.saved[id];
      } else if (action === "visit") {
        state.userPrefs.visited[id] = !state.userPrefs.visited[id];
      }
      saveUserPrefs();
      render();
      if (state.openModalItem) {
        if (state.openModalItem.type === "spot") openSpotModal(id, true);
        else if (state.openModalItem.type === "trail") openTrailModal(id, true);
        else if (state.openModalItem.type === "deal") openDealModal(id);
      }
    });

    els.modalContent.addEventListener("change", (e) => {
      // 弹窗内自定义起止日期直接刷新
      const modalDateInput = e.target.closest("[data-modal-date]");
      if (modalDateInput && state.openModalItem) {
        if (modalDateInput.dataset.modalDate === "start") {
          els.startDateInput.value = modalDateInput.value;
          if (els.endDateInput.value < els.startDateInput.value) els.endDateInput.value = els.startDateInput.value;
        } else {
          els.endDateInput.value = modalDateInput.value;
          if (els.endDateInput.value < els.startDateInput.value) els.startDateInput.value = els.endDateInput.value;
        }
        state.activeDatePreset = "";
        els.dateTriggerText.textContent = `${els.startDateInput.value.slice(5)}~${els.endDateInput.value.slice(5)}`;
        els.datePresets.querySelectorAll(".pill-sm").forEach((b) => b.classList.remove("active"));
        render();
        if (state.openModalItem.type === "spot") openSpotModal(state.openModalItem.id, true);
        else if (state.openModalItem.type === "trail") openTrailModal(state.openModalItem.id, true);
        return;
      }
      const plannerCheck = e.target.closest("[data-planner-check]");
      if (plannerCheck && state.openModalItem?.type === "planner") {
        const sid = plannerCheck.dataset.plannerCheck;
        if (plannerCheck.checked) state.plannerChecked.add(sid);
        else state.plannerChecked.delete(sid);
        state.showPromptBox = false;
        openPlannerModal(true);
        return;
      }
      const input = e.target.closest("[data-modal-note-id]");
      if (!input) return;
      state.userPrefs.notes[input.dataset.modalNoteId] = input.value.trim();
      saveUserPrefs();
    });

    // 本地刷新
    els.refreshBtn.addEventListener("click", async () => {
      els.refreshBtn.disabled = true;
      els.refreshBtn.textContent = "刷新中...";
      try {
        const resp = await fetch("/api/refresh", { method: "POST" });
        const payload = await resp.json();
        if (!resp.ok || !payload.ok) throw new Error(payload.message || "刷新失败");
        showToast("已更新最新天气与优惠情报");
        await loadData();
      } catch (err) {
        showToast(`刷新失败：${err.message}`, 4500);
      } finally {
        els.refreshBtn.disabled = false;
        els.refreshBtn.textContent = "🔄 刷新";
      }
    });

    // 导出备份
    els.exportFavBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.userPrefs, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `qingchuanzhi-backup-${formatLocalDate(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("已导出收藏与备注备份");
    });

    // 导入备份（与当前本地记录安全合并）
    const isPlainObj = (v) => v && typeof v === "object" && !Array.isArray(v);
    els.importFavBtn?.addEventListener("click", () => {
      els.importFavInput?.click();
    });
    els.importFavInput?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!isPlainObj(parsed)) {
          throw new Error("文件内容不是有效的备份对象");
        }
        const knownKeys = ["saved", "visited", "notes", "customSpots", "origin", "maxRadiusKm", "radiusByTab"];
        if (!knownKeys.some((k) => k in parsed)) {
          throw new Error("未识别到收藏、打卡、备注或自定义地点字段");
        }

        let importedSaved = 0;
        if (isPlainObj(parsed.saved)) {
          const nextSaved = { ...(state.userPrefs.saved || {}) };
          for (const [k, v] of Object.entries(parsed.saved)) {
            if (v && typeof k === "string" && k.trim()) {
              nextSaved[k] = true;
              importedSaved += 1;
            }
          }
          state.userPrefs.saved = nextSaved;
        }

        let importedVisited = 0;
        if (isPlainObj(parsed.visited)) {
          const nextVisited = { ...(state.userPrefs.visited || {}) };
          for (const [k, v] of Object.entries(parsed.visited)) {
            if (v && typeof k === "string" && k.trim()) {
              nextVisited[k] = true;
              importedVisited += 1;
            }
          }
          state.userPrefs.visited = nextVisited;
        }

        let importedNotes = 0;
        if (isPlainObj(parsed.notes)) {
          const nextNotes = { ...(state.userPrefs.notes || {}) };
          for (const [k, v] of Object.entries(parsed.notes)) {
            if (typeof k === "string" && k.trim() && typeof v === "string" && v.trim()) {
              nextNotes[k] = v.trim();
              importedNotes += 1;
            }
          }
          state.userPrefs.notes = nextNotes;
        }

        let importedCustom = 0;
        if (Array.isArray(parsed.customSpots)) {
          const baseIds = new Set(state.spots.filter((s) => !s.isCustom).map((s) => s.id));
          const mergedMap = new Map();
          for (const item of state.userPrefs.customSpots || []) {
            if (item && typeof item.id === "string" && !baseIds.has(item.id)) {
              mergedMap.set(item.id, item);
            }
          }
          for (const item of parsed.customSpots) {
            if (
              isPlainObj(item) &&
              typeof item.id === "string" &&
              item.id.trim() &&
              typeof item.name === "string" &&
              item.name.trim() &&
              typeof item.lat === "number" &&
              Number.isFinite(item.lat) &&
              typeof item.lon === "number" &&
              Number.isFinite(item.lon) &&
              !baseIds.has(item.id)
            ) {
              mergedMap.set(item.id, { ...item, isCustom: true });
              importedCustom += 1;
            }
          }
          const nextCustom = Array.from(mergedMap.values()).slice(0, 20);
          state.userPrefs.customSpots = nextCustom;
          const baseSpots = state.spots.filter((s) => !s.isCustom);
          state.spots = [...nextCustom, ...baseSpots];
        }

        let originUpdated = false;
        if (isPlainObj(parsed.origin) && ["city", "gps"].includes(parsed.origin.mode)) {
          const o = parsed.origin;
          if (
            typeof o.lat === "number" &&
            Number.isFinite(o.lat) &&
            typeof o.lon === "number" &&
            Number.isFinite(o.lon)
          ) {
            state.userPrefs.origin = {
              mode: o.mode,
              name: typeof o.name === "string" ? o.name : "",
              province: typeof o.province === "string" ? o.province : "",
              lat: o.lat,
              lon: o.lon,
            };
            originUpdated = true;
          }
        }

        if (typeof parsed.maxRadiusKm === "number" && Number.isFinite(parsed.maxRadiusKm)) {
          const legacyKm = normalizeRadius(parsed.maxRadiusKm, 4000);
          state.userPrefs.maxRadiusKm = legacyKm;
          state.userPrefs.radiusByTab = {
            spots: legacyKm,
            trails: legacyKm,
            deals: legacyKm,
            map: legacyKm,
          };
        }
        if (isPlainObj(parsed.radiusByTab)) {
          if (!isPlainObj(state.userPrefs.radiusByTab)) {
            state.userPrefs.radiusByTab = { ...DEFAULT_RADIUS_BY_TAB };
          }
          for (const tk of ["spots", "trails", "deals", "map"]) {
            if (typeof parsed.radiusByTab[tk] === "number" && Number.isFinite(parsed.radiusByTab[tk])) {
              state.userPrefs.radiusByTab[tk] = normalizeRadius(parsed.radiusByTab[tk], 4000);
            }
          }
        }

        saveUserPrefs();
        syncOriginSelectors();
        updateRadiusUI(getTabRadiusKm());
        render();

        const parts = [];
        if (importedSaved) parts.push(`收藏 ${importedSaved} 项`);
        if (importedVisited) parts.push(`打卡 ${importedVisited} 项`);
        if (importedNotes) parts.push(`备注 ${importedNotes} 条`);
        if (importedCustom) parts.push(`自定义地点 ${importedCustom} 处`);
        if (originUpdated) parts.push("出发地已恢复");
        showToast(parts.length ? `已导入并合并：${parts.join(" · ")}` : "备份有效，未发现需要新增的记录", 4200);
      } catch (err) {
        showToast(`导入失败：${err.message}`, 4500);
      }
    });

    // ===== 地图交互：图层切换、看点筛选、时间窗、缩放/拖拽、悬停/点击预览 =====
    els.mapFilterBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMapFilterDrawer();
    });

    els.mapFilterClose?.addEventListener("click", () => toggleMapFilterDrawer(false));

    const focusOnCoord = (lat, lon, zoomLevel = 8.8) => {
      if (state.mapEngine === "amap" && state.amap) {
        const pos = wgs84ToGcj02(lat, lon);
        state.amap.setZoomAndCenter(zoomLevel, pos, false, 450);
        renderAmapLayers();
        return;
      }
      // 离线 SVG 兜底视图放大至坐标附近
      const [px, py] = projectMain(lon, lat);
      const scale = 3.2;
      state.mapView = {
        scale,
        tx: MAP_W / 2 - px * scale,
        ty: MAP_H / 2 - py * scale,
      };
      clampView(state.mapView);
      setViewportAnim(true);
      renderChinaMap();
    };

    els.mapLocateBtn?.addEventListener("click", () => {
      toggleMapFilterDrawer(false);
      const fresh = state.myLiveLocation && Date.now() - state.myLiveLocation.ts < 90000;
      if (fresh) {
        focusOnCoord(state.myLiveLocation.lat, state.myLiveLocation.lon);
        showToast("已一键回到你当前位置");
        // 后台静默刷新一次 GPS（防止已经溜达出一段距离）
        navigator.geolocation?.getCurrentPosition(
          (pos) => {
            state.myLiveLocation = { lat: pos.coords.latitude, lon: pos.coords.longitude, ts: Date.now() };
            renderActiveMap();
          },
          () => {},
          { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 }
        );
        return;
      }

      if (!navigator.geolocation) {
        const orig = state.userPrefs.origin;
        if (orig.mode !== "none" && typeof orig.lat === "number") {
          focusOnCoord(orig.lat, orig.lon, 8.2);
          showToast(`当前浏览器不支持 GPS，已回到出发地「${orig.name || "已设位置"}」`);
        } else {
          showToast("当前浏览器不支持定位，可在筛选中手动选出发地");
        }
        return;
      }

      els.mapLocateBtn.classList.add("is-locating");
      if (els.mapLocateText) els.mapLocateText.textContent = "定位中";

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          els.mapLocateBtn.classList.remove("is-locating");
          els.mapLocateBtn.classList.add("is-located");
          if (els.mapLocateText) els.mapLocateText.textContent = "回到";
          state.myLiveLocation = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            ts: Date.now(),
          };
          focusOnCoord(state.myLiveLocation.lat, state.myLiveLocation.lon);
          showToast("已定位并回到你当前周边区域");
        },
        () => {
          els.mapLocateBtn.classList.remove("is-locating");
          if (els.mapLocateText) els.mapLocateText.textContent = "定位";
          const orig = state.userPrefs.origin;
          if (orig.mode !== "none" && typeof orig.lat === "number") {
            focusOnCoord(orig.lat, orig.lon, 8.2);
            showToast(`GPS 定位受限，已回到你设置的出发地「${orig.name || "已设位置"}」`);
          } else {
            showToast("未获取到定位权限，请允许位置访问或先选择出发地");
          }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    });

    els.mapLayerToggle?.addEventListener("click", (e) => {
      const layerBtn = e.target.closest("[data-map-layer]");
      if (layerBtn) {
        state.mapLayer = layerBtn.dataset.mapLayer;
        els.mapLayerToggle.querySelectorAll("[data-map-layer]").forEach((b) => b.classList.toggle("active", b === layerBtn));
        render();
      }
    });

    els.mapPhenomToggle?.addEventListener("click", (e) => {
      const pBtn = e.target.closest("[data-map-phenom]");
      if (!pBtn) return;
      state.mapPhenom = pBtn.dataset.mapPhenom;
      els.mapPhenomToggle.querySelectorAll("[data-map-phenom]").forEach((b) => b.classList.toggle("active", b === pBtn));
      render();
    });

    els.mapDatePresets?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-map-preset]");
      if (!btn) return;
      applyDatePreset(btn.dataset.mapPreset);
      syncMapDatePresetUI();
      render();
    });

    const clampView = (v) => {
      const minTx = MAP_W - MAP_W * v.scale - 80;
      const maxTx = 80;
      const minTy = MAP_H - MAP_H * v.scale - 80;
      const maxTy = 80;
      if (v.scale <= 1.001) {
        v.scale = 1;
        v.tx = 0;
        v.ty = 0;
      } else {
        v.tx = Math.max(minTx, Math.min(maxTx, v.tx));
        v.ty = Math.max(minTy, Math.min(maxTy, v.ty));
      }
    };

    const setViewportAnim = (enabled) => {
      const vp = document.getElementById("mapViewport");
      if (vp) vp.classList.toggle("map-viewport-anim", enabled);
    };

    const zoomAt = (factor, cx = MAP_W / 2, cy = MAP_H / 2, smooth = false) => {
      const v = state.mapView;
      const nextScale = Math.max(1, Math.min(8, v.scale * factor));
      const ratio = nextScale / v.scale;
      v.tx = cx - (cx - v.tx) * ratio;
      v.ty = cy - (cy - v.ty) * ratio;
      v.scale = nextScale;
      clampView(v);
      setViewportAnim(smooth);
      applyMapTransform();
    };

    els.amapStyleToggle?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-amap-style]");
      if (!btn) return;
      applyAmapBasemapStyle(btn.dataset.amapStyle);
    });

    els.mapZoomIn?.addEventListener("click", () => {
      if (state.mapEngine === "amap" && state.amap) {
        state.amap.zoomIn();
        return;
      }
      zoomAt(1.3, MAP_W / 2, MAP_H / 2, true);
    });
    els.mapZoomOut?.addEventListener("click", () => {
      if (state.mapEngine === "amap" && state.amap) {
        state.amap.zoomOut();
        return;
      }
      zoomAt(1 / 1.3, MAP_W / 2, MAP_H / 2, true);
    });
    els.mapZoomReset?.addEventListener("click", () => {
      if (state.mapEngine === "amap" && state.amap) {
        const v = getDefaultAmapView();
        state.amap.setZoomAndCenter(v.zoom, v.center);
        return;
      }
      state.mapView = { scale: 1, tx: 0, ty: 0 };
      setViewportAnim(true);
      applyMapTransform();
    });

    if (els.mapStage) {
      let dragging = false;
      let moved = false;
      let startX = 0;
      let startY = 0;
      let baseTx = 0;
      let baseTy = 0;
      let rafId = null;

      els.mapStage.addEventListener("pointerdown", (e) => {
        if (!e.target.closest(".map-filter-drawer, #mapFilterBtn")) {
          toggleMapFilterDrawer(false);
        }
        if (state.mapEngine === "amap") return;
        if (e.target.closest(".map-preview-card, .map-right-dock, .map-filter-drawer, .amap-style-toggle")) return;
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        baseTx = state.mapView.tx;
        baseTy = state.mapView.ty;
        setViewportAnim(false);
        els.mapStage.classList.add("is-dragging");
      });

      window.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        const rect = els.chinaMapSvg.getBoundingClientRect();
        if (!rect.width) return;
        state.mapView.tx = baseTx + (dx * MAP_W) / rect.width;
        state.mapView.ty = baseTy + (dy * MAP_H) / rect.height;
        clampView(state.mapView);
        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = null;
            applyMapTransform();
          });
        }
      });

      window.addEventListener("pointerup", () => {
        dragging = false;
        els.mapStage.classList.remove("is-dragging");
      });

      // 丝滑阻尼滚轮 / 触控板双指缩放（兼容 Mac 触控板连续微小 deltaY 与捏合）
      let wheelPending = null;
      els.mapStage.addEventListener(
        "wheel",
        (e) => {
          if (state.activeTab !== "map" || state.mapEngine === "amap") return;
          e.preventDefault();
          const rect = els.chinaMapSvg.getBoundingClientRect();
          const cx = ((e.clientX - rect.left) / rect.width) * MAP_W;
          const cy = ((e.clientY - rect.top) / rect.height) * MAP_H;
          const modeScale = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 120 : 1;
          const normDelta = Math.max(-60, Math.min(60, e.deltaY * modeScale));
          const sensitivity = e.ctrlKey ? 0.0085 : 0.0022;
          const factor = Math.exp(-normDelta * sensitivity);

          const v = state.mapView;
          const nextScale = Math.max(1, Math.min(8, v.scale * factor));
          const ratio = nextScale / v.scale;
          v.tx = cx - (cx - v.tx) * ratio;
          v.ty = cy - (cy - v.ty) * ratio;
          v.scale = nextScale;
          clampView(v);

          if (!wheelPending) {
            wheelPending = requestAnimationFrame(() => {
              wheelPending = null;
              setViewportAnim(false);
              applyMapTransform();
            });
          }
        },
        { passive: false }
      );

      els.chinaMapSvg.addEventListener("pointermove", (e) => {
        if (dragging) {
          els.mapTooltip.hidden = true;
          return;
        }
        const pin = e.target.closest(".map-pin");
        if (!pin) {
          els.mapTooltip.hidden = true;
          return;
        }
        const type = pin.dataset.mapType;
        const id = pin.dataset.mapId;
        const item =
          type === "trail"
            ? state.renderedTrails.find((x) => x.id === id)
            : state.renderedSpots.find((x) => x.id === id);
        if (!item) return;
        const rect = els.mapStage.getBoundingClientRect();
        els.mapTooltip.textContent = `${shortSpotTitle(item.name)} · ${item.eval.beautyScore}分${item.eval.bestDayObj ? " · " + item.eval.bestDayObj.icon : ""}`;
        els.mapTooltip.style.left = `${e.clientX - rect.left}px`;
        els.mapTooltip.style.top = `${e.clientY - rect.top}px`;
        els.mapTooltip.hidden = false;
      });

      els.chinaMapSvg.addEventListener("pointerleave", () => {
        els.mapTooltip.hidden = true;
      });

      els.chinaMapSvg.addEventListener("click", (e) => {
        if (moved) return;
        const pin = e.target.closest(".map-pin");
        if (!pin) return;
        state.mapSelected = { type: pin.dataset.mapType, id: pin.dataset.mapId };
        renderChinaMap();
      });

      els.mapPreviewCard.addEventListener("click", (e) => {
        if (e.target.closest("[data-mp-close]")) {
          state.mapSelected = null;
          renderActiveMap();
          return;
        }
        if (e.target.closest("[data-mp-detail]") && state.mapSelected) {
          const { type, id } = state.mapSelected;
          if (type === "trail") openTrailModal(id);
          else openSpotModal(id);
        }
      });
    }
  }

  const NEW_SITE_URL = "https://qingchuanzhi.pages.dev";
  const OLD_SITE_HOSTS = new Set(["xlt14360-rgb.github.io"]);
  const MIGRATION_DISMISS_KEY = "qcz_migration_dismissed";

  function initMigrationNotice() {
    if (!els.migrationBanner) return;
    if (!OLD_SITE_HOSTS.has(window.location.hostname)) return;
    try {
      if (sessionStorage.getItem(MIGRATION_DISMISS_KEY) === "1") return;
    } catch (_) {}

    els.migrationBanner.hidden = false;

    els.copyNewUrlBtn?.addEventListener("click", async () => {
      const ok = await copyToClipboard(NEW_SITE_URL);
      showToast(ok ? `已复制新网址：${NEW_SITE_URL}` : `复制失败，请手动复制：${NEW_SITE_URL}`);
    });

    els.closeMigrationBtn?.addEventListener("click", () => {
      els.migrationBanner.hidden = true;
      try {
        sessionStorage.setItem(MIGRATION_DISMISS_KEY, "1");
      } catch (_) {}
    });
  }

  async function init() {
    initMigrationNotice();
    bindEvents();
    await detectLocalMode();
    await loadData();
  }

  init();
})();
