import {
  createElement, escapeHtml, formatDateRange, getSchoolYear,
  getUniqueSchoolYears, isValidHttpUrl, hasValidCoords, buildMapyUrl,
  getSchoolYearColor
} from "./utils.js";

/**
 * Sdílený lazy-loaded modul pro interaktivní mapu výprav (veřejná sekce /akce/)
 * i výběr polohy akce v administraci (/admin/).
 * Používá lokálně uložený Leaflet + MarkerCluster (assets/vendor/leaflet/).
 */

const VENDOR_BASE_URL = new URL("../vendor/leaflet/", import.meta.url).href;
const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
const CZ_CENTER = [49.8, 15.47];
const CZ_ZOOM = 7;

const CHEVRON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;
const PIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;
const FULLSCREEN_ENTER_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/></svg>`;
const FULLSCREEN_EXIT_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" x2="21" y1="10" y2="3"/><line x1="3" x2="10" y1="21" y2="14"/></svg>`;
const RECENTER_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="7"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`;
const ADMIN_PIN_SVG = `<svg class="admin-map-pin-svg" viewBox="0 0 28 36" width="28" height="36" aria-hidden="true"><path d="M14 1.5C7.1 1.5 1.5 7.1 1.5 14c0 9.4 12.5 20.5 12.5 20.5S26.5 23.4 26.5 14C26.5 7.1 20.9 1.5 14 1.5Z" fill="#254c3b" stroke="#ffffff" stroke-width="2.5"/><circle cx="14" cy="13.5" r="5" fill="#ffffff"/></svg>`;

function addMapControlButtons(L, map, buttons) {
  const ControlClass = L.Control.extend({
    options: { position: "topright" },
    onAdd() {
      const bar = L.DomUtil.create("div", "leaflet-bar");
      L.DomEvent.disableClickPropagation(bar);
      L.DomEvent.disableScrollPropagation(bar);
      return bar;
    }
  });
  const control = new ControlClass();
  control.addTo(map);
  const bar = control.getContainer();
  const refs = {};
  buttons.forEach(({ key, title, ariaLabel, html, onClick }) => {
    const a = L.DomUtil.create("a", "map-ctrl-btn", bar);
    a.href = "#";
    a.setAttribute("role", "button");
    a.title = title;
    a.setAttribute("aria-label", ariaLabel || title);
    a.innerHTML = html;
    L.DomEvent.on(a, "click", (e) => {
      L.DomEvent.stop(e);
      onClick(a);
    });
    refs[key] = a;
  });
  return refs;
}

let leafletBasePromise = null;
let clusterPluginPromise = null;

function loadStylesheet(href) {
  return new Promise((resolve, reject) => {
    const existing = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
      .find((link) => link.href === href);
    if (existing) {
      resolve();
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`Nepodařilo se načíst styl: ${href}`));
    document.head.append(link);
  });
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = Array.from(document.querySelectorAll("script[src]"))
      .find((script) => script.src === src);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Nepodařilo se načíst skript: ${src}`));
    document.head.append(script);
  });
}

export async function ensureLeaflet({ withCluster = false } = {}) {
  if (!leafletBasePromise) {
    leafletBasePromise = (async () => {
      await loadStylesheet(`${VENDOR_BASE_URL}leaflet.css`);
      if (!window.L) {
        await loadScript(`${VENDOR_BASE_URL}leaflet.js`);
      }
      if (!window.L) {
        throw new Error("Knihovna Leaflet se nenačetla.");
      }
      // Zajistíme správnou cestu k výchozím ikonám markerů z lokálního adresáře (bez zdvojení imagePath)
      window.L.Icon.Default.imagePath = `${VENDOR_BASE_URL}images/`;
      return window.L;
    })().catch((err) => {
      leafletBasePromise = null;
      throw err;
    });
  }

  const L = await leafletBasePromise;

  if (withCluster) {
    if (!clusterPluginPromise) {
      clusterPluginPromise = (async () => {
        await loadStylesheet(`${VENDOR_BASE_URL}MarkerCluster.css`);
        if (typeof L.markerClusterGroup !== "function") {
          await loadScript(`${VENDOR_BASE_URL}leaflet.markercluster.js`);
        }
      })().catch((err) => {
        clusterPluginPromise = null;
        throw err;
      });
    }
    await clusterPluginPromise;
  }

  return L;
}

function formatShownEventsCs(count) {
  if (count === 1) return "Zobrazena 1 akce";
  if (count >= 2 && count <= 4) return `Zobrazeny ${count} akce`;
  return `Zobrazeno ${count} akcí`;
}

function createFullscreenScrollLock(stageEl) {
  let locked = false;
  let savedScrollY = 0;

  const preventScroll = (e) => {
    if (e.target instanceof Element && stageEl.contains(e.target)) return;
    e.preventDefault();
  };

  const lockPosition = () => {
    if (!locked) return;
    if (window.scrollY !== savedScrollY) {
      window.scrollTo({ top: savedScrollY, behavior: "instant" });
    }
  };

  const preventKeys = (e) => {
    if (!locked) return;
    const scrollKeys = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);
    if (!scrollKeys.has(e.key)) return;
    if (e.target instanceof Element && stageEl.contains(e.target)) return;
    e.preventDefault();
  };

  return {
    lock() {
      if (locked) return;
      locked = true;
      savedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      window.addEventListener("wheel", preventScroll, { passive: false });
      window.addEventListener("touchmove", preventScroll, { passive: false });
      window.addEventListener("scroll", lockPosition, { passive: false });
      window.addEventListener("keydown", preventKeys, { passive: false });
    },
    unlock() {
      if (!locked) return;
      locked = false;
      window.removeEventListener("wheel", preventScroll, { passive: false });
      window.removeEventListener("touchmove", preventScroll, { passive: false });
      window.removeEventListener("scroll", lockPosition, { passive: false });
      window.removeEventListener("keydown", preventKeys, { passive: false });
      window.scrollTo({ top: savedScrollY, behavior: "instant" });
    }
  };
}

function createPopupContentHtml(ev, isUpcoming, yearColor) {
  const safeAlbumUrl = isValidHttpUrl(ev.albumUrl);
  const mapyUrl = buildMapyUrl(ev.lat, ev.lng);
  const badgeHtml = isUpcoming
    ? `<span class="trips-map-popup__badge trips-map-popup__badge--upcoming">Nadcházející</span>`
    : ev.schoolYear
      ? `<span class="trips-map-popup__badge" style="background:${yearColor.softBg};color:${yearColor.softText};">${escapeHtml(ev.schoolYear)}</span>`
      : "";
  const locationHtml = ev.locationName
    ? `<div class="trips-map-popup__meta">${PIN_SVG}<span>${escapeHtml(ev.locationName)}</span></div>`
    : "";
  const dateHtml = `<div class="trips-map-popup__date">${escapeHtml(formatDateRange(ev.dateStart, ev.dateEnd))}</div>`;

  const actionParts = [];
  if (ev.flyerUrl) {
    actionParts.push(`<button type="button" class="btn btn-sm" data-map-flyer-id="${escapeHtml(ev.id)}">Zobrazit lísteček</button>`);
  }
  if (safeAlbumUrl) {
    actionParts.push(`<a class="btn secondary btn-sm" href="${escapeHtml(safeAlbumUrl)}" target="_blank" rel="noopener noreferrer">Fotoalbum ↗</a>`);
  }
  const actionsHtml = actionParts.length
    ? `<div class="trips-map-popup__actions">${actionParts.join("")}</div>`
    : "";

  return `
    <div class="trips-map-popup">
      <div class="trips-map-popup__title-row">
        <strong class="trips-map-popup__title">${escapeHtml(ev.name || "Akce")}</strong>
        ${badgeHtml}
      </div>
      ${locationHtml}
      ${dateHtml}
      ${actionsHtml}
      <a class="trips-map-popup__ext" href="${escapeHtml(mapyUrl)}" target="_blank" rel="noopener noreferrer">Otevřít v Mapy.com ↗</a>
    </div>
  `;
}

/**
 * Vytvoří interaktivní mapu výprav pro stránku /akce/.
 * Knihovnu i dlaždice načítá až při prvním rozbalení (onExpand / focusEvent).
 */
export function createTripsMapWidget({ events, today, onOpenFlyer }) {
  const mappable = (events || [])
    .filter((ev) => !ev.hide && hasValidCoords(ev))
    .map((ev) => ({
      ...ev,
      schoolYear: getSchoolYear(ev.dateStart),
      isUpcoming: (ev.dateEnd || ev.dateStart) >= today
    }));

  if (!mappable.length) {
    return {
      element: createElement("p", "events-empty", "Zatím žádná akce nemá zadanou polohu na mapě."),
      onExpand: () => {},
      focusEvent: async () => false
    };
  }

  const schoolYears = getUniqueSchoolYears(mappable);
  const yearColorMap = new Map(schoolYears.map((sy, idx) => [sy, getSchoolYearColor(sy, idx)]));
  const hasUpcoming = mappable.some((ev) => ev.isUpcoming);

  let currentPeriod = "all"; // "all" | "past" | "upcoming"
  const selectedYears = new Set(schoolYears); // výchozí = všechny roky vybrané

  const wrap = createElement("div", "trips-map-wrap");

  // Filtr období (Vše / Proběhlé / Nadcházející)
  const periodBar = createElement("div", "trips-map-filter-row trips-map-period-filter");
  periodBar.setAttribute("role", "group");
  periodBar.setAttribute("aria-label", "Filtrovat výpravy na mapě podle období");
  periodBar.append(createElement("span", "events-year-filter__label", "Období:"));

  const periodButtons = [];
  const addPeriodBtn = (value, label) => {
    const btn = createElement("button", "trips-map-period-pill", label);
    btn.type = "button";
    btn.dataset.period = value;
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => {
      if (currentPeriod === value) return;
      currentPeriod = value;
      syncControls();
      applyFilters(true);
    });
    periodButtons.push(btn);
    periodBar.append(btn);
  };

  addPeriodBtn("all", "Vše");
  addPeriodBtn("past", "Proběhlé");
  addPeriodBtn("upcoming", "Nadcházející");
  wrap.append(periodBar);

  // Multi-select filtr školních roků (všechny roky vč. nadcházejících; celá pilulka ve své barvě = legenda)
  const yearBar = createElement("div", "trips-map-filter-row trips-map-year-filter");
  yearBar.setAttribute("role", "group");
  yearBar.setAttribute("aria-label", "Filtrovat školní roky na mapě");
  let yearAllBtn = null;
  const yearButtons = [];

  if (schoolYears.length > 0) {
    yearBar.append(createElement("span", "events-year-filter__label", "Školní rok:"));

    yearAllBtn = createElement("button", "trips-map-year-pill trips-map-year-pill--all", "Vše");
    yearAllBtn.type = "button";
    yearAllBtn.setAttribute("aria-pressed", "true");
    yearAllBtn.addEventListener("click", () => {
      if (selectedYears.size === schoolYears.length) {
        selectedYears.clear();
      } else {
        schoolYears.forEach((sy) => selectedYears.add(sy));
      }
      syncControls();
      applyFilters(true);
    });
    yearBar.append(yearAllBtn);

    schoolYears.forEach((sy) => {
      const color = yearColorMap.get(sy);
      const btn = createElement("button", "trips-map-year-pill", sy);
      btn.type = "button";
      btn.dataset.schoolYear = sy;
      btn.style.setProperty("--year-bg", color.bg);
      btn.style.setProperty("--year-border", color.border);
      btn.style.setProperty("--year-text", color.text || "#ffffff");
      btn.style.setProperty("--year-soft-bg", color.softBg);
      btn.style.setProperty("--year-soft-text", color.softText);
      btn.setAttribute("aria-pressed", "true");
      btn.addEventListener("click", () => {
        if (selectedYears.has(sy)) {
          selectedYears.delete(sy);
        } else {
          selectedYears.add(sy);
        }
        syncControls();
        applyFilters(true);
      });
      yearButtons.push(btn);
      yearBar.append(btn);
    });

    wrap.append(yearBar);
  }

  const metaLine = createElement("p", "trips-map-meta");
  const statusEl = createElement("p", "trips-map-status", "");
  statusEl.hidden = true;
  const stage = createElement("div", "trips-map-stage");
  const canvas = createElement("div", "trips-map-canvas");
  stage.append(canvas);
  wrap.append(metaLine, statusEl, stage);

  let map = null;
  let clusterGroup = null;
  let initPromise = null;
  let initialFitDone = false;
  let isFullscreen = false;
  let savedInlineHeight = "";
  let fsBtnEl = null;
  let lastVisibleMarkers = [];
  const scrollLock = createFullscreenScrollLock(stage);
  const markersById = new Map();
  const eventsById = new Map(mappable.map((ev) => [ev.id, ev]));

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      map?.invalidateSize({ pan: false });
    });
    ro.observe(stage);
  }

  function setFullscreen(next) {
    const target = Boolean(next);
    if (target === isFullscreen) return;
    isFullscreen = target;
    if (isFullscreen) {
      savedInlineHeight = stage.style.height;
      stage.style.height = "";
      scrollLock.lock();
    } else {
      stage.style.height = savedInlineHeight;
      scrollLock.unlock();
    }
    stage.classList.toggle("is-fullscreen", isFullscreen);
    if (fsBtnEl) {
      fsBtnEl.innerHTML = isFullscreen ? FULLSCREEN_EXIT_SVG : FULLSCREEN_ENTER_SVG;
      const label = isFullscreen ? "Zavřít celou obrazovku" : "Zobrazit mapu přes celou obrazovku";
      fsBtnEl.title = label;
      fsBtnEl.setAttribute("aria-label", label);
    }
    if (map) {
      if (isFullscreen) {
        map.scrollWheelZoom.enable();
      } else {
        map.scrollWheelZoom.disable();
      }
      requestAnimationFrame(() => map?.invalidateSize({ pan: false }));
      setTimeout(() => map?.invalidateSize({ pan: false }), 160);
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !isFullscreen) return;
    const imageModal = document.getElementById("image-modal");
    if (imageModal && !imageModal.hidden) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setFullscreen(false);
  }, true);

  function matchesPeriod(ev) {
    if (currentPeriod === "upcoming") return ev.isUpcoming;
    if (currentPeriod === "past") return !ev.isUpcoming;
    return true;
  }

  function syncControls() {
    periodButtons.forEach((btn) => {
      const active = btn.dataset.period === currentPeriod;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (schoolYears.length > 0) {
      const periodEvents = mappable.filter(matchesPeriod);
      const countsByYear = new Map();
      periodEvents.forEach((ev) => {
        if (ev.schoolYear) {
          countsByYear.set(ev.schoolYear, (countsByYear.get(ev.schoolYear) || 0) + 1);
        }
      });

      const allSelected = selectedYears.size === schoolYears.length;
      if (yearAllBtn) {
        yearAllBtn.textContent = `Vše (${periodEvents.length})`;
        yearAllBtn.classList.toggle("is-active", allSelected);
        yearAllBtn.setAttribute("aria-pressed", String(allSelected));
      }

      yearButtons.forEach((btn) => {
        const sy = btn.dataset.schoolYear;
        const active = selectedYears.has(sy);
        btn.textContent = `${sy} (${countsByYear.get(sy) || 0})`;
        btn.classList.toggle("is-muted", !active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }
  }

  function getFilteredEvents() {
    return mappable.filter((ev) => matchesPeriod(ev) && selectedYears.has(ev.schoolYear));
  }

  function updateSummary(filtered) {
    const parts = [formatShownEventsCs(filtered.length)];
    if (hasUpcoming && currentPeriod !== "past" && filtered.some((ev) => ev.isUpcoming)) {
      parts.push("bílé body = nadcházející");
    }
    metaLine.textContent = parts.join(" · ");
  }

  function fitMapToMarkers(markers, L) {
    if (!map) return;
    if (!markers.length) {
      map.setView(CZ_CENTER, CZ_ZOOM);
      return;
    }
    if (markers.length === 1) {
      map.setView(markers[0].getLatLng(), 12);
      return;
    }
    const group = L.featureGroup(markers);
    map.fitBounds(group.getBounds(), { padding: [36, 36], maxZoom: 12 });
  }

  function applyFilters(shouldFit = true) {
    const filtered = getFilteredEvents();
    updateSummary(filtered);
    if (!map || !clusterGroup || !window.L) return;

    clusterGroup.clearLayers();
    const visibleMarkers = [];
    filtered.forEach((ev) => {
      const marker = markersById.get(ev.id);
      if (marker) {
        clusterGroup.addLayer(marker);
        visibleMarkers.push(marker);
      }
    });

    lastVisibleMarkers = visibleMarkers;
    if (shouldFit) {
      fitMapToMarkers(visibleMarkers, window.L);
    }
  }

  async function initMap() {
    if (map) return map;
    if (initPromise) return initPromise;

    statusEl.hidden = false;
    statusEl.classList.remove("is-error");
    statusEl.textContent = "Načítám mapu…";

    initPromise = (async () => {
      const L = await ensureLeaflet({ withCluster: true });

      map = L.map(canvas, {
        center: CZ_CENTER,
        zoom: CZ_ZOOM,
        scrollWheelZoom: false
      });

      L.tileLayer(OSM_TILE_URL, {
        maxZoom: 19,
        attribution: OSM_ATTRIBUTION
      }).addTo(map);

      // Scrollování kolečkem aktivujeme až po kliknutí do mapy (nebo ve fullscreenu)
      map.on("click", () => map.scrollWheelZoom.enable());
      map.on("mouseout", () => {
        if (!isFullscreen) map.scrollWheelZoom.disable();
      });

      const ctrlRefs = addMapControlButtons(L, map, [
        {
          key: "fullscreen",
          title: "Zobrazit mapu přes celou obrazovku",
          html: FULLSCREEN_ENTER_SVG,
          onClick: () => setFullscreen(!isFullscreen)
        },
        {
          key: "recenter",
          title: "Vycentrovat na zobrazené výpravy",
          html: RECENTER_SVG,
          onClick: () => fitMapToMarkers(lastVisibleMarkers, L)
        }
      ]);
      fsBtnEl = ctrlRefs.fullscreen;

      clusterGroup = L.markerClusterGroup({
        maxClusterRadius: 42,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        iconCreateFunction: (cluster) => {
          const count = cluster.getChildCount();
          return L.divIcon({
            html: `<span class="trips-map-cluster__inner">${count}</span>`,
            className: "trips-map-cluster",
            iconSize: L.point(36, 36)
          });
        }
      });

      mappable.forEach((ev) => {
        const yearColor = yearColorMap.get(ev.schoolYear) || getSchoolYearColor(ev.schoolYear);
        const icon = ev.isUpcoming
          ? L.divIcon({
              className: "trips-map-pin-wrap",
              html: `<span class="trips-map-pin trips-map-pin--upcoming"></span>`,
              iconSize: [20, 20],
              iconAnchor: [10, 10],
              popupAnchor: [0, -10]
            })
          : L.divIcon({
              className: "trips-map-pin-wrap",
              html: `<span class="trips-map-pin trips-map-pin--past" style="background:${yearColor.bg};border-color:#fff;"></span>`,
              iconSize: [16, 16],
              iconAnchor: [8, 8],
              popupAnchor: [0, -8]
            });

        const marker = L.marker([ev.lat, ev.lng], {
          icon,
          title: ev.name || "Akce",
          zIndexOffset: ev.isUpcoming ? 300 : 0
        });
        marker.bindPopup(createPopupContentHtml(ev, ev.isUpcoming, yearColor), {
          maxWidth: 280,
          closeButton: true
        });
        markersById.set(ev.id, marker);
      });

      map.on("popupopen", (e) => {
        const btn = e.popup.getElement()?.querySelector("[data-map-flyer-id]");
        if (!btn) return;
        btn.addEventListener("click", () => {
          const targetEv = eventsById.get(btn.dataset.mapFlyerId);
          if (targetEv && typeof onOpenFlyer === "function") {
            onOpenFlyer(targetEv);
          }
        });
      });

      map.addLayer(clusterGroup);
      statusEl.hidden = true;
      applyFilters(false);
      return map;
    })().catch((err) => {
      console.error("Chyba při načítání mapy:", err);
      initPromise = null;
      statusEl.hidden = false;
      statusEl.classList.add("is-error");
      statusEl.textContent = "Mapu se nepodařilo načíst. Zkontrolujte prosím připojení k internetu.";
      throw err;
    });

    return initPromise;
  }

  syncControls();
  updateSummary(getFilteredEvents());

  async function onExpand() {
    try {
      await initMap();
    } catch {
      return;
    }
    requestAnimationFrame(() => {
      map?.invalidateSize();
      if (!initialFitDone) {
        initialFitDone = true;
        applyFilters(true);
      }
    });
    setTimeout(() => {
      if (map) {
        map.invalidateSize();
        if (!initialFitDone) {
          initialFitDone = true;
          applyFilters(true);
        }
      }
    }, 260);
  }

  async function focusEvent(eventId) {
    if (!eventsById.has(eventId)) return false;
    try {
      await initMap();
    } catch {
      return false;
    }
    const filteredIds = new Set(getFilteredEvents().map((ev) => ev.id));
    if (!filteredIds.has(eventId)) {
      currentPeriod = "all";
      schoolYears.forEach((sy) => selectedYears.add(sy));
      syncControls();
      applyFilters(false);
    }
    const marker = markersById.get(eventId);
    if (!marker || !clusterGroup || !map) return false;
    initialFitDone = true;
    const showMarker = () => {
      if (!map || !clusterGroup) return;
      map.invalidateSize({ pan: false });
      clusterGroup.zoomToShowLayer(marker, () => {
        map.panTo(marker.getLatLng(), { animate: true });
        marker.openPopup();
      });
    };
    showMarker();
    setTimeout(showMarker, 240);
    return true;
  }

  return {
    element: wrap,
    onExpand,
    focusEvent
  };
}

/**
 * Rozbalovací výběr polohy kliknutím do mapy pro formulář akce v /admin/.
 */
export function createAdminLocationPicker({ container }) {
  if (!container) {
    return {
      setCoords: () => {},
      getCoords: () => null,
      reset: () => {},
      close: () => {}
    };
  }

  const details = createElement("details", "admin-map-picker");
  const summary = createElement("summary", "admin-map-picker__summary");
  const summaryLabel = createElement("span", "admin-map-picker__label", "Poloha na mapě: nezadána");
  const chevron = createElement("span", "admin-map-picker__icon");
  chevron.setAttribute("aria-hidden", "true");
  chevron.innerHTML = CHEVRON_SVG;
  summary.append(summaryLabel, chevron);

  const body = createElement("div", "admin-map-picker__body");
  const stage = createElement("div", "admin-map-picker__stage");
  const canvas = createElement("div", "admin-map-picker__canvas");
  stage.append(canvas);
  const actions = createElement("div", "admin-map-picker__actions");
  const clearBtn = createElement("button", "btn secondary btn-sm", "Vymazat polohu");
  clearBtn.type = "button";
  clearBtn.hidden = true;
  const statusEl = createElement("span", "meta admin-map-picker__status");
  actions.append(clearBtn, statusEl);
  body.append(stage, actions);
  details.append(summary, body);
  container.replaceChildren(details);

  let currentCoords = null; // { lat, lng } | null
  let map = null;
  let marker = null;
  let initPromise = null;
  let isFullscreen = false;
  let fsBtnEl = null;
  const scrollLock = createFullscreenScrollLock(stage);

  const roundCoord = (val) => Math.round(val * 100000) / 100000;

  function setFullscreen(next) {
    const target = Boolean(next);
    if (target === isFullscreen) return;
    isFullscreen = target;
    stage.classList.toggle("is-fullscreen", isFullscreen);
    if (isFullscreen) {
      scrollLock.lock();
    } else {
      scrollLock.unlock();
    }
    if (fsBtnEl) {
      fsBtnEl.innerHTML = isFullscreen ? FULLSCREEN_EXIT_SVG : FULLSCREEN_ENTER_SVG;
      const label = isFullscreen ? "Zavřít celou obrazovku" : "Zvětšit mapu přes celou obrazovku";
      fsBtnEl.title = label;
      fsBtnEl.setAttribute("aria-label", label);
    }
    if (map) {
      requestAnimationFrame(() => map?.invalidateSize({ pan: false }));
      setTimeout(() => map?.invalidateSize({ pan: false }), 160);
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !isFullscreen) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setFullscreen(false);
  }, true);

  function syncUi() {
    if (currentCoords) {
      summaryLabel.textContent = `Poloha na mapě: ${currentCoords.lat.toFixed(5)}, ${currentCoords.lng.toFixed(5)}`;
      clearBtn.hidden = false;
    } else {
      summaryLabel.textContent = "Poloha na mapě: nezadána";
      clearBtn.hidden = true;
    }
  }

  function updateMarker(L) {
    if (!map) return;
    if (!currentCoords) {
      if (marker) {
        map.removeLayer(marker);
        marker = null;
      }
      return;
    }
    if (!marker) {
      const pinIcon = L.divIcon({
        className: "admin-map-pin-wrap",
        html: ADMIN_PIN_SVG,
        iconSize: [28, 36],
        iconAnchor: [14, 36]
      });
      marker = L.marker([currentCoords.lat, currentCoords.lng], {
        draggable: true,
        icon: pinIcon
      }).addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        currentCoords = { lat: roundCoord(pos.lat), lng: roundCoord(pos.lng) };
        syncUi();
      });
    } else {
      marker.setLatLng([currentCoords.lat, currentCoords.lng]);
    }
  }

  async function initMap() {
    if (map) return map;
    if (initPromise) return initPromise;

    statusEl.textContent = "Načítám mapu…";
    initPromise = (async () => {
      const L = await ensureLeaflet({ withCluster: false });
      const startCenter = currentCoords ? [currentCoords.lat, currentCoords.lng] : CZ_CENTER;
      const startZoom = currentCoords ? 13 : CZ_ZOOM;

      map = L.map(canvas, {
        center: startCenter,
        zoom: startZoom
      });
      L.tileLayer(OSM_TILE_URL, {
        maxZoom: 19,
        attribution: OSM_ATTRIBUTION
      }).addTo(map);

      const ctrlRefs = addMapControlButtons(L, map, [
        {
          key: "fullscreen",
          title: "Zvětšit mapu přes celou obrazovku",
          html: FULLSCREEN_ENTER_SVG,
          onClick: () => setFullscreen(!isFullscreen)
        }
      ]);
      fsBtnEl = ctrlRefs.fullscreen;

      map.on("click", (e) => {
        currentCoords = { lat: roundCoord(e.latlng.lat), lng: roundCoord(e.latlng.lng) };
        updateMarker(L);
        syncUi();
      });

      updateMarker(L);
      statusEl.textContent = "";
      return map;
    })().catch((err) => {
      console.error("Chyba při načítání mapy v administraci:", err);
      initPromise = null;
      statusEl.textContent = "Mapu se nepodařilo načíst.";
      throw err;
    });

    return initPromise;
  }

  clearBtn.addEventListener("click", () => {
    currentCoords = null;
    if (window.L) updateMarker(window.L);
    syncUi();
  });

  details.addEventListener("toggle", async () => {
    if (!details.open) return;
    try {
      await initMap();
      requestAnimationFrame(() => {
        map?.invalidateSize();
        if (currentCoords) {
          map?.setView([currentCoords.lat, currentCoords.lng], Math.max(map.getZoom(), 12));
        }
      });
      setTimeout(() => map?.invalidateSize(), 180);
    } catch {
      // Chyba je již zobrazena ve statusEl
    }
  });

  syncUi();

  return {
    setCoords(lat, lng) {
      if (hasValidCoords({ lat, lng })) {
        currentCoords = { lat: roundCoord(lat), lng: roundCoord(lng) };
      } else {
        currentCoords = null;
      }
      if (window.L) updateMarker(window.L);
      syncUi();
    },
    getCoords() {
      return currentCoords ? { ...currentCoords } : null;
    },
    reset() {
      currentCoords = null;
      if (isFullscreen) setFullscreen(false);
      if (window.L) updateMarker(window.L);
      details.open = false;
      syncUi();
    },
    close() {
      if (isFullscreen) setFullscreen(false);
      details.open = false;
    }
  };
}
