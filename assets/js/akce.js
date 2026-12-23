import { db, getCollectionName } from "./firebase-config.js";
import {
  collection, getDocs, query, orderBy
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  createElement, escapeHtml, formatDateRange, getTodayIso, getSchoolYear, getUniqueSchoolYears,
  sanitizeFilename, downloadImage, isOfflineError, isValidHttpUrl, hasValidCoords, buildMapyUrl
} from "./utils.js";
import {
  GOOGLE_CALENDAR_SUBSCRIBE_URL,
  ICAL_SUBSCRIBE_URL,
  buildGoogleCalendarUrl,
  downloadIcsEvents,
  downloadEventIcs,
  shareEvent
} from "./kalendar.js";
import { openLightbox } from "./lightbox.js";
import { createTripsMapWidget } from "./mapa.js";

const CHEVRON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;

const SHARE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg>`;

const GCAL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/><line x1="12" x2="12" y1="14" y2="18"/><line x1="10" x2="14" y1="16" y2="16"/></svg>`;

const ICS_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/><path d="M12 14v4"/><path d="m9.5 16.5 2.5 2.5 2.5-2.5"/></svg>`;

const DOWNLOAD_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`;

const PIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;

const MAP_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" x2="9" y1="3" y2="18"/><line x1="15" x2="15" y1="6" y2="21"/></svg>`;

let eventsPromise = null;
let highlightTimer = null;
let selectPastSchoolYear = null;
let focusEventOnMap = null;
let retryEventsOnOnline = false;
let retryNextEventOnOnline = false;

function focusEventFromHash() {
  const rawHash = window.location.hash;
  if (!rawHash || !rawHash.startsWith("#akce-")) return;

  let targetId = "";
  try {
    targetId = decodeURIComponent(rawHash.slice(1));
  } catch {
    targetId = rawHash.slice(1);
  }
  if (!targetId) return;

  const card = document.getElementById(targetId);
  if (!card) return;

  if (card.hidden && card.dataset.schoolYear && selectPastSchoolYear) {
    selectPastSchoolYear(card.dataset.schoolYear);
  }

  const parentGroup = card.closest("details.events-group");
  if (parentGroup && !parentGroup.open) {
    parentGroup.open = true;
  }

  document.querySelectorAll(".event-card--highlighted").forEach((el) => {
    el.classList.remove("event-card--highlighted");
  });
  card.classList.add("event-card--highlighted");

  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => {
    card.classList.remove("event-card--highlighted");
  }, 2600);

  requestAnimationFrame(() => {
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

function fetchEvents() {
  if (!eventsPromise) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return Promise.reject(new Error("client is offline"));
    }
    const q = query(collection(db, getCollectionName("akce")), orderBy("dateStart", "asc"));
    eventsPromise = getDocs(q)
      .then((snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })))
      .catch((err) => {
        eventsPromise = null;
        throw err;
      });
  }
  return eventsPromise;
}

function createEventCard(event) {
  const safeAlbumUrl = isValidHttpUrl(event.albumUrl);
  const hasCoords = hasValidCoords(event);

  const article = createElement("article", "event-card");
  article.id = `akce-${event.id}`;
  if (!event.flyerUrl && !safeAlbumUrl) {
    article.classList.add("event-card--no-flyer");
  }

  const body = createElement("div", "event-card__body");
  const details = createElement("div", "event-card__details");

  const time = createElement("time", "event-card__date", formatDateRange(event.dateStart, event.dateEnd));
  time.dateTime = event.dateStart;
  details.append(time);

  if (hasCoords) {
    const locLink = createElement("a", "event-card__location");
    locLink.href = buildMapyUrl(event.lat, event.lng);
    locLink.target = "_blank";
    locLink.rel = "noopener noreferrer";
    locLink.title = "Otevřít místo v Mapy.com";
    locLink.innerHTML = `${PIN_SVG}<span>${escapeHtml(event.locationName || "Místo na mapě")}</span>`;
    details.append(locLink);
  } else if (event.locationName) {
    const locSpan = createElement("span", "event-card__location");
    locSpan.innerHTML = `${PIN_SVG}<span>${escapeHtml(event.locationName)}</span>`;
    details.append(locSpan);
  }

  if (event.mail) {
    const mail = createElement("a", "event-card__contact", event.mail);
    mail.href = `mailto:${event.mail}`;
    details.append(mail);
  }
  if (event.phone) {
    const phone = createElement("a", "event-card__contact", event.phone);
    phone.href = `tel:${event.phone.replace(/\s+/g, "")}`;
    details.append(phone);
  }

  body.append(createElement("h3", "event-card__title", event.name), details);

  const actions = createElement("div", "event-card__actions");

  if (event.flyerUrl) {
    const viewBtn = createElement("button", "event-card__button", "Zobrazit lísteček");
    viewBtn.type = "button";
    viewBtn.addEventListener("click", () => {
      openLightbox({
        src: event.flyerUrl,
        alt: `Lístek akce: ${event.name}`
      });
    });
    actions.append(viewBtn);
  }

  if (safeAlbumUrl) {
    const albumLink = createElement("a", "event-card__button event-card__button--secondary", "Fotoalbum");
    albumLink.href = safeAlbumUrl;
    albumLink.target = "_blank";
    albumLink.rel = "noopener noreferrer";
    actions.append(albumLink);
  }

  // Tlačítko se třemi tečkami pro další možnosti (sdílení, kalendář, stažení lístečku)
  const moreWrapper = createElement("div", "event-card__more");
  const dotsBtn = createElement("button", "btn-more-dots");
  dotsBtn.type = "button";
  dotsBtn.title = "Možnosti akce";
  dotsBtn.setAttribute("aria-label", "Možnosti akce");
  dotsBtn.setAttribute("aria-haspopup", "true");
  dotsBtn.setAttribute("aria-expanded", "false");
  dotsBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="5" r="2"/>
      <circle cx="12" cy="12" r="2"/>
      <circle cx="12" cy="19" r="2"/>
    </svg>
  `;

  const dropdown = createElement("div", "event-card__dropdown");
  dropdown.hidden = true;

  if (event.flyerUrl) {
    const safeName = sanitizeFilename(event.name || "akce");
    const ext = event.flyerPath?.split(".").pop() || "webp";
    const filename = `listecek_${safeName}.${ext}`;

    const dlBtn = createElement("button", "event-card__dropdown-item");
    dlBtn.type = "button";
    dlBtn.innerHTML = `${DOWNLOAD_SVG} Stáhnout lísteček`;
    dlBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeAllEventDropdowns();
      downloadImage(event.flyerUrl, filename, dlBtn);
    });
    dropdown.append(dlBtn);
  }

  const shareBtn = createElement("button", "event-card__dropdown-item");
  shareBtn.type = "button";
  shareBtn.innerHTML = `${SHARE_SVG} Sdílet akci`;
  shareBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAllEventDropdowns();
    shareEvent(event);
  });
  dropdown.append(shareBtn);

  if (hasCoords) {
    const showOnMapBtn = createElement("button", "event-card__dropdown-item");
    showOnMapBtn.type = "button";
    showOnMapBtn.innerHTML = `${MAP_SVG} Ukázat na mapě výprav`;
    showOnMapBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeAllEventDropdowns();
      focusEventOnMap?.(event.id);
    });
    dropdown.append(showOnMapBtn);
  }

  const gcalUrl = buildGoogleCalendarUrl(event);
  if (gcalUrl) {
    const sep = createElement("div", "event-card__dropdown-sep");
    sep.setAttribute("role", "separator");
    dropdown.append(sep);

    const gcalLink = createElement("a", "event-card__dropdown-item");
    gcalLink.href = gcalUrl;
    gcalLink.target = "_blank";
    gcalLink.rel = "noopener noreferrer";
    gcalLink.innerHTML = `${GCAL_SVG} Přidat do Google Kalendáře`;
    gcalLink.addEventListener("click", (e) => {
      e.stopPropagation();
      closeAllEventDropdowns();
    });
    dropdown.append(gcalLink);

    const icsBtn = createElement("button", "event-card__dropdown-item");
    icsBtn.type = "button";
    icsBtn.innerHTML = `${ICS_SVG} Stáhnout do kalendáře (.ics)`;
    icsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeAllEventDropdowns();
      downloadEventIcs(event);
    });
    dropdown.append(icsBtn);
  }

  dotsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !dropdown.hidden && !dropdown.classList.contains("is-closing");
    closeAllEventDropdowns(isOpen ? null : dropdown);
    if (!isOpen) {
      openEventDropdown(dropdown, dotsBtn);
    }
  });

  moreWrapper.append(dotsBtn, dropdown);
  actions.append(moreWrapper);
  body.append(actions);

  article.append(body);
  return article;
}

function openEventDropdown(dropdown, dotsBtn) {
  if (dropdown._closeTimer) {
    clearTimeout(dropdown._closeTimer);
    dropdown._closeTimer = null;
  }
  dropdown.classList.remove("is-closing");
  dropdown.hidden = false;
  dotsBtn?.setAttribute("aria-expanded", "true");
}

function closeEventDropdown(dropdown, dotsBtn) {
  if (dropdown.hidden || dropdown.classList.contains("is-closing")) return;
  dotsBtn?.setAttribute("aria-expanded", "false");
  dropdown.classList.add("is-closing");

  const finalize = () => {
    if (dropdown._closeTimer) {
      clearTimeout(dropdown._closeTimer);
      dropdown._closeTimer = null;
    }
    if (!dropdown.classList.contains("is-closing")) return;
    dropdown.classList.remove("is-closing");
    dropdown.hidden = true;
  };

  dropdown.addEventListener("animationend", finalize, { once: true });
  dropdown._closeTimer = setTimeout(finalize, 170);
}

function closeAllEventDropdowns(exceptDropdown = null) {
  document.querySelectorAll(".event-card__dropdown").forEach((d) => {
    if (d === exceptDropdown) return;
    const btn = d.closest(".event-card__more")?.querySelector(".btn-more-dots");
    closeEventDropdown(d, btn);
  });
}

// Zavírání rozbalených dropdownů při kliknutí mimo nebo klávesou Escape
document.addEventListener("click", (e) => {
  if (!e.target.closest(".event-card__more")) {
    closeAllEventDropdowns();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeAllEventDropdowns();
  }
});

function setupAnimatedDetails(details, summary, contentWrap) {
  let anim = null;
  let closing = false;
  let opening = false;

  const cleanUp = (open) => {
    details.open = open;
    details.classList.remove("is-closing");
    contentWrap.style.height = "";
    contentWrap.style.marginTop = "";
    contentWrap.style.opacity = "";
    contentWrap.style.overflow = "";
    anim = null;
    closing = false;
    opening = false;
  };

  summary.addEventListener("click", (e) => {
    if (typeof contentWrap.animate !== "function") {
      return;
    }

    e.preventDefault();

    if (closing || !details.open) {
      // Otevření
      if (anim) anim.cancel();
      opening = true;
      closing = false;
      details.classList.remove("is-closing");

      const startHeight = details.open ? contentWrap.getBoundingClientRect().height : 0;
      const startMargin = details.open ? getComputedStyle(contentWrap).marginTop : "0px";
      const startOpacity = details.open ? Number(getComputedStyle(contentWrap).opacity) : 0;

      details.open = true;
      const targetHeight = contentWrap.scrollHeight;
      const targetMargin = getComputedStyle(contentWrap).marginTop;

      contentWrap.style.overflow = "hidden";
      anim = contentWrap.animate(
        [
          { height: `${startHeight}px`, marginTop: startMargin, opacity: startOpacity },
          { height: `${targetHeight}px`, marginTop: targetMargin, opacity: 1 }
        ],
        { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
      anim.onfinish = () => cleanUp(true);
      anim.oncancel = () => { opening = false; };
    } else if (opening || details.open) {
      // Zavření
      if (anim) anim.cancel();
      closing = true;
      opening = false;
      details.classList.add("is-closing");

      const startHeight = contentWrap.getBoundingClientRect().height;
      const startMargin = getComputedStyle(contentWrap).marginTop;
      const startOpacity = Number(getComputedStyle(contentWrap).opacity);

      contentWrap.style.overflow = "hidden";
      anim = contentWrap.animate(
        [
          { height: `${startHeight}px`, marginTop: startMargin, opacity: startOpacity },
          { height: "0px", marginTop: "0px", opacity: 0 }
        ],
        { duration: 210, easing: "ease" }
      );
      anim.onfinish = () => cleanUp(false);
      anim.oncancel = () => { closing = false; };
    }
  });
}

function createGroupSection({ title, defaultOpen = false, contentEl }) {
  const details = createElement("details", "events-group");
  if (defaultOpen) details.open = true;

  const summary = createElement("summary", "events-group__header");
  const titleEl = createElement("h2", "events-heading", title);

  const icon = createElement("span", "events-group__icon");
  icon.innerHTML = CHEVRON_SVG;

  summary.append(titleEl, icon);

  const contentWrap = createElement("div", "events-group__content");
  contentWrap.append(contentEl);

  details.append(summary, contentWrap);
  setupAnimatedDetails(details, summary, contentWrap);
  return details;
}

function renderCalendarActions(container, upcoming = []) {
  if (!container) return;
  container.innerHTML = `
    <a class="btn secondary btn-sm events-action-btn" href="${GOOGLE_CALENDAR_SUBSCRIBE_URL}" target="_blank" rel="noopener noreferrer">
      ${GCAL_SVG} Přidat do Google Kalendáře
    </a>
    <a class="btn secondary btn-sm events-action-btn" href="${ICAL_SUBSCRIBE_URL}">
      ${ICS_SVG} Odebírat přes iCal (Apple / Outlook)
    </a>
  `;
  if (upcoming.length) {
    const exportAllBtn = createElement("button", "btn secondary btn-sm events-action-btn");
    exportAllBtn.type = "button";
    exportAllBtn.innerHTML = `${ICS_SVG} Stáhnout nadcházející akce (.ics)`;
    exportAllBtn.addEventListener("click", () => {
      downloadIcsEvents(upcoming, "nadchazejici_akce_oddil_roj.ics");
    });
    container.append(exportAllBtn);
  }
}

async function renderEvents() {
  const container = document.querySelector("#akce-seznam");
  if (!container) return;

  container.replaceChildren(createElement("p", "events-empty", "Načítám akce…"));

  try {
    const events = await fetchEvents();
    const today = getTodayIso();
    const visibleEvents = events.filter((ev) => !ev.hide);

    const upcoming = visibleEvents.filter((ev) => (ev.dateEnd || ev.dateStart) >= today);
    const past = visibleEvents.filter((ev) => (ev.dateEnd || ev.dateStart) < today).reverse();

    container.replaceChildren();

    // 1. Nadcházející akce (defaultně otevřené)
    const upcomingList = createElement("div", "events-list");
    if (upcoming.length) {
      upcoming.forEach((ev) => upcomingList.append(createEventCard(ev)));
    } else {
      upcomingList.append(createElement("p", "events-empty", "Další akce brzy doplníme."));
    }
    container.append(
      createGroupSection({
        title: "Nadcházející akce",
        defaultOpen: true,
        contentEl: upcomingList
      })
    );

    // 2. Proběhlé akce (defaultně zavřené, s filtrem podle školního roku)
    selectPastSchoolYear = null;
    const pastWrap = createElement("div", "events-past-wrap");
    const pastList = createElement("div", "events-list");
    if (past.length) {
      past.forEach((ev) => {
        const card = createEventCard(ev);
        card.dataset.schoolYear = getSchoolYear(ev.dateStart);
        pastList.append(card);
      });

      const schoolYears = getUniqueSchoolYears(past);
      if (schoolYears.length > 0) {
        const filterBar = createElement("div", "events-year-filter");
        filterBar.setAttribute("role", "group");
        filterBar.setAttribute("aria-label", "Filtrovat proběhlé akce podle školního roku");
        filterBar.append(createElement("span", "events-year-filter__label", "Školní rok:"));

        const filterButtons = [];
        let currentYear = "";
        let switchAnim = null;
        const applyYearFilter = (year, animate = false) => {
          if (year === currentYear) return;
          currentYear = year;
          closeAllEventDropdowns();
          filterButtons.forEach((btn) => {
            const active = btn.dataset.schoolYear === year;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
          });
          pastList.querySelectorAll(".event-card").forEach((card) => {
            card.hidden = year !== "all" && card.dataset.schoolYear !== year;
          });
          if (animate && typeof pastList.animate === "function") {
            if (switchAnim) switchAnim.cancel();
            switchAnim = pastList.animate(
              [
                { opacity: 0, transform: "translateY(10px)" },
                { opacity: 1, transform: "translateY(0)" }
              ],
              { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
            );
            switchAnim.onfinish = () => { switchAnim = null; };
            switchAnim.oncancel = () => { switchAnim = null; };
          }
        };

        const addYearPill = (value, label) => {
          const btn = createElement("button", "events-year-pill", label);
          btn.type = "button";
          btn.dataset.schoolYear = value;
          btn.setAttribute("aria-pressed", "false");
          btn.addEventListener("click", () => applyYearFilter(value, true));
          filterButtons.push(btn);
          filterBar.append(btn);
        };

        const pastCountsByYear = new Map();
        past.forEach((ev) => {
          const sy = getSchoolYear(ev.dateStart);
          if (sy) pastCountsByYear.set(sy, (pastCountsByYear.get(sy) || 0) + 1);
        });

        schoolYears.forEach((sy) => addYearPill(sy, `${sy} (${pastCountsByYear.get(sy) || 0})`));
        addYearPill("all", `Vše (${past.length})`);

        selectPastSchoolYear = (year) => applyYearFilter(year, false);
        applyYearFilter(schoolYears[0], false);
        pastWrap.append(filterBar);
      }
    } else {
      pastList.append(createElement("p", "events-empty", "Seznam proběhlých akcí je prázdný."));
    }
    pastWrap.append(pastList);
    container.append(
      createGroupSection({
        title: "Proběhlé akce",
        defaultOpen: false,
        contentEl: pastWrap
      })
    );

    // 3. Kalendář akcí (defaultně zavřený)
    const calendarWrap = createElement("div", "calendar-section");
    calendarWrap.innerHTML = `
      <iframe src="https://calendar.google.com/calendar/embed?height=600&amp;wkst=2&amp;bgcolor=%23ffffff&amp;ctz=Europe%2FPrague&amp;src=Y19mZGEyNXVrMWxsNHQ3cmo5ODMyZGI0cmJvMEBncm91cC5jYWxlbmRhci5nb29nbGUuY29t&amp;color=%239E69AF" style="border: 0; width: 100%; height: 600px; border-radius: .5rem;" frameborder="0" scrolling="no" loading="lazy"></iframe>
      <div class="calendar-actions"></div>
    `;
    renderCalendarActions(calendarWrap.querySelector(".calendar-actions"), upcoming);
    container.append(
      createGroupSection({
        title: "Kalendář akcí",
        defaultOpen: false,
        contentEl: calendarWrap
      })
    );

    // 4. Mapa výprav (defaultně zavřená, Leaflet se načítá až po rozbalení)
    const tripsMapWidget = createTripsMapWidget({
      events: visibleEvents,
      today,
      onOpenFlyer: (ev) => {
        if (ev?.flyerUrl) {
          openLightbox({
            src: ev.flyerUrl,
            alt: `Lístek akce: ${ev.name}`
          });
        }
      }
    });
    const mapGroup = createGroupSection({
      title: "Mapa výprav",
      defaultOpen: false,
      contentEl: tripsMapWidget.element
    });
    mapGroup.addEventListener("toggle", () => {
      if (mapGroup.open) {
        tripsMapWidget.onExpand();
      }
    });
    container.append(mapGroup);

    focusEventOnMap = async (eventId) => {
      if (!mapGroup.open) {
        mapGroup.open = true;
      }
      mapGroup.scrollIntoView({ behavior: "smooth", block: "start" });
      await tripsMapWidget.focusEvent(eventId);
    };

    retryEventsOnOnline = false;
    focusEventFromHash();
  } catch (error) {
    console.error("Nepodařilo se načíst akce:", error);
    const offline = isOfflineError(error);
    retryEventsOnOnline = offline;
    const msg = offline
      ? "Akce se nepodařilo načíst – zkontrolujte prosím připojení k internetu."
      : "Akce se nepodařilo načíst. Zkuste to prosím později.";
    container.replaceChildren(
      createElement("p", "events-empty data-status is-error", msg)
    );
  }
}

async function renderNextEvent() {
  const target = document.querySelector("[data-next-event]");
  const homeCalendarActions = document.querySelector("[data-calendar-actions]");
  renderCalendarActions(homeCalendarActions, []);
  if (!target) return;

  target.classList.remove("is-error");
  try {
    const events = await fetchEvents();
    const today = getTodayIso();
    const visibleEvents = events.filter((ev) => !ev.hide);
    const upcoming = visibleEvents.filter((ev) => (ev.dateEnd || ev.dateStart) >= today);
    const nextEvent = upcoming[0];

    renderCalendarActions(homeCalendarActions, upcoming);

    retryNextEventOnOnline = false;
    if (!nextEvent) {
      target.textContent = "Další akce brzy doplníme.";
      return;
    }

    target.innerHTML = `${escapeHtml(nextEvent.name)} <span class="next-event__date">${formatDateRange(nextEvent.dateStart, nextEvent.dateEnd)}</span>`;
  } catch (error) {
    console.error("Nepodařilo se načíst nejbližší akci:", error);
    const offline = isOfflineError(error);
    retryNextEventOnOnline = offline;
    target.classList.add("is-error");
    target.textContent = offline
      ? "Nejbližší akci nelze načíst – zkontrolujte prosím připojení k internetu."
      : "Nejbližší akci se nepodařilo načíst. Zkuste to prosím později.";
  }
}

window.addEventListener("hashchange", focusEventFromHash);
window.addEventListener("online", () => {
  if (retryEventsOnOnline) renderEvents();
  if (retryNextEventOnOnline) renderNextEvent();
});

renderEvents();
renderNextEvent();
