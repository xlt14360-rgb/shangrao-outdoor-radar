(() => {
  const STORAGE_KEY = "shangrao_outdoor_radar_user_v1";

  const state = {
    deals: [],
    updatedAt: "",
    isLocal: false,
    province: "all",
    userData: loadUserData(),
  };

  const els = {
    refreshBtn: document.getElementById("refreshBtn"),
    exportFavBtn: document.getElementById("exportFavBtn"),
    updatedAt: document.getElementById("updatedAt"),
    modeBadge: document.getElementById("modeBadge"),
    statActive: document.getElementById("statActive"),
    statFree: document.getElementById("statFree"),
    statNear: document.getElementById("statNear"),
    statSaved: document.getElementById("statSaved"),
    searchInput: document.getElementById("searchInput"),
    dealTypeFilter: document.getElementById("dealTypeFilter"),
    hsrFilter: document.getElementById("hsrFilter"),
    sortFilter: document.getElementById("sortFilter"),
    provincePills: document.getElementById("provincePills"),
    onlyOutdoor: document.getElementById("onlyOutdoor"),
    hideExpired: document.getElementById("hideExpired"),
    onlySaved: document.getElementById("onlySaved"),
    resultCount: document.getElementById("resultCount"),
    dealsGrid: document.getElementById("dealsGrid"),
    toast: document.getElementById("toast"),
  };

  function loadUserData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : { saved: {}, visited: {}, notes: {} };
    } catch {
      return { saved: {}, visited: {}, notes: {} };
    }
  }

  function saveUserData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.userData));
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
      // GitHub Pages 或直接文件预览时保持静态模式
    }
    els.modeBadge.textContent = "在线只读看板";
  }

  async function loadDeals() {
    const endpoint = state.isLocal ? "/api/deals" : `data/deals.json?t=${Date.now()}`;
    try {
      const resp = await fetch(endpoint, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      state.deals = Array.isArray(data.deals) ? data.deals : [];
      state.updatedAt = data.updated_at || "未知";
      els.updatedAt.textContent = `更新于：${state.updatedAt}`;
      updateTopStats();
      render();
    } catch (err) {
      els.dealsGrid.innerHTML = `<div class="empty-state">加载数据失败：${escapeHtml(err.message)}。<br/>请先运行 <code>python3 server.py</code> 或 <code>python3 run.py</code> 生成数据。</div>`;
    }
  }

  function updateTopStats() {
    const active = state.deals.filter((d) => d.status !== "expired");
    const free = active.filter((d) => String(d.deal_type || "").includes("免"));
    const near = active.filter((d) => typeof d.hsr_hours === "number" && d.hsr_hours <= 2.0);
    els.statActive.textContent = active.length;
    els.statFree.textContent = free.length;
    els.statNear.textContent = near.length;
    updateSavedStat();
  }

  function updateSavedStat() {
    const count = Object.values(state.userData.saved || {}).filter(Boolean).length;
    els.statSaved.textContent = count;
  }

  function getFilteredDeals() {
    const kw = els.searchInput.value.trim().toLowerCase();
    const dealType = els.dealTypeFilter.value;
    const hsrMax = els.hsrFilter.value === "all" ? null : parseFloat(els.hsrFilter.value);
    const onlyOutdoor = els.onlyOutdoor.checked;
    const hideExpired = els.hideExpired.checked;
    const onlySaved = els.onlySaved.checked;
    const sortBy = els.sortFilter.value;

    const list = state.deals.filter((d) => {
      if (hideExpired && d.status === "expired") return false;
      if (onlyOutdoor && d.outdoor_friendly === false) return false;
      if (onlySaved && !state.userData.saved[d.id]) return false;
      if (state.province !== "all" && d.province !== state.province) return false;
      if (dealType !== "all" && d.deal_type !== dealType) return false;
      if (hsrMax !== null) {
        if (typeof d.hsr_hours !== "number" || d.hsr_hours > hsrMax) return false;
      }
      if (kw) {
        const hay = `${d.spot_name} ${d.title} ${d.summary} ${d.province} ${d.city} ${d.audience} ${d.hiking_tip}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "hsr") {
        const ha = typeof a.hsr_hours === "number" ? a.hsr_hours : 99;
        const hb = typeof b.hsr_hours === "number" ? b.hsr_hours : 99;
        return ha - hb;
      }
      if (sortBy === "newest") {
        return String(b.published_at || "").localeCompare(String(a.published_at || ""));
      }
      if (sortBy === "expiring") {
        const da = typeof a.days_left === "number" && a.days_left >= 0 ? a.days_left : 9999;
        const db = typeof b.days_left === "number" && b.days_left >= 0 ? b.days_left : 9999;
        return da - db;
      }
      return (b.score || 0) - (a.score || 0);
    });

    return list;
  }

  function renderStatusBadge(d) {
    if (d.status === "expired") {
      return `<span class="tag tag-expired">已过期</span>`;
    }
    if (d.status === "expiring_soon" && typeof d.days_left === "number") {
      return `<span class="tag tag-expiring">⏳ 剩 ${d.days_left} 天截止</span>`;
    }
    if (typeof d.days_left === "number") {
      return `<span class="tag tag-live">有效 · 剩 ${d.days_left} 天</span>`;
    }
    return "";
  }

  function render() {
    const items = getFilteredDeals();
    els.resultCount.textContent = `当前筛选出 ${items.length} 条优惠（共 ${state.deals.length} 条）`;

    if (items.length === 0) {
      els.dealsGrid.innerHTML = `<div class="empty-state">当前条件下没有找到优惠。<br/>可以放宽高铁耗时、切换地区，或点击右上角采集最新数据。</div>`;
      return;
    }

    els.dealsGrid.innerHTML = items
      .map((d) => {
        const isSaved = !!state.userData.saved[d.id];
        const isVisited = !!state.userData.visited[d.id];
        const note = state.userData.notes[d.id] || "";
        const srcBadge =
          d.source_type === "curated"
            ? `<span class="tag tag-curated">常驻精选</span>`
            : `<span class="tag tag-live">实时采集</span>`;

        return `
        <article class="card ${d.status === "expired" ? "expired" : ""}" data-id="${escapeHtml(d.id)}">
          <div class="card-top">
            <div class="badges">
              <span class="tag tag-free">${escapeHtml(d.deal_type || "优惠")}</span>
              <span class="tag tag-hsr">🚄 ${escapeHtml(d.hsr_label || "高铁待查")}</span>
              ${srcBadge}
              ${renderStatusBadge(d)}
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
            <div><strong>发布：</strong>${escapeHtml(d.published_at || "-")} · ${escapeHtml(d.source || "")}</div>
          </div>

          <div class="pitfall-box">
            <strong>🥾 户外省钱避坑：</strong>${escapeHtml(d.hiking_tip || "注意核对景交车/索道费用及实名预约要求。")}
          </div>

          <input
            class="note-input"
            type="text"
            data-note-id="${escapeHtml(d.id)}"
            value="${escapeHtml(note)}"
            placeholder="写点自己的出行备注（如：下周六早班高铁、带登山杖）..."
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
      })
      .join("");
  }

  function bindEvents() {
    [els.searchInput, els.dealTypeFilter, els.hsrFilter, els.sortFilter, els.onlyOutdoor, els.hideExpired, els.onlySaved].forEach(
      (el) => el.addEventListener("input", render)
    );

    els.provincePills.addEventListener("click", (e) => {
      const btn = e.target.closest(".pill");
      if (!btn) return;
      state.province = btn.dataset.province;
      els.provincePills.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      render();
    });

    els.dealsGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if (action === "save") {
        state.userData.saved[id] = !state.userData.saved[id];
      } else if (action === "visit") {
        state.userData.visited[id] = !state.userData.visited[id];
      }
      saveUserData();
      render();
    });

    els.dealsGrid.addEventListener("change", (e) => {
      const input = e.target.closest("[data-note-id]");
      if (!input) return;
      const id = input.dataset.noteId;
      state.userData.notes[id] = input.value.trim();
      saveUserData();
    });

    els.refreshBtn.addEventListener("click", async () => {
      els.refreshBtn.disabled = true;
      els.refreshBtn.textContent = "⏳ 正在全网搜寻最新免票...";
      try {
        const resp = await fetch("/api/refresh", { method: "POST" });
        const payload = await resp.json();
        if (!resp.ok || !payload.ok) {
          throw new Error(payload.message || "采集失败");
        }
        const added = payload.result?.new_deals_count ?? 0;
        const rawCount = payload.result?.stats?.fetch?.raw_count ?? 0;
        showToast(`采集完成！扫描到 ${rawCount} 条资讯，新增 ${added} 条有效优惠。`);
        await loadDeals();
      } catch (err) {
        showToast(`刷新失败：${err.message}`, 5000);
      } finally {
        els.refreshBtn.disabled = false;
        els.refreshBtn.textContent = "🔄 立即采集最新优惠";
      }
    });

    els.exportFavBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.userData, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `shangrao-radar-favorites-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("已导出你的收藏与备注文件！");
    });
  }

  async function init() {
    bindEvents();
    await detectLocalMode();
    await loadDeals();
  }

  init();
})();
