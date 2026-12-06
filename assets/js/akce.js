import { db, getCollectionName } from "./firebase-config.js";
import {
  collection, getDocs, query, orderBy
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { escapeHtml, formatDateRange, getTodayIso, sanitizeFilename, downloadImage } from "./utils.js";
import { openLightbox } from "./lightbox.js";

const CHEVRON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;

const SHARE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg>`;

const GCAL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/><line x1="12" x2="12" y1="14" y2="18"/><line x1="10" x2="14" y1="16" y2="16"/></svg>`;

const ICS_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/><path d="M12 14v4"/><path d="m9.5 16.5 2.5 2.5 2.5-2.5"/></svg>`;

const DOWNLOAD_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`;

const GOOGLE_CALENDAR_ID = "c_fda25uk1ll4t7rj9832db4rbo0@group.calendar.google.com";
const GOOGLE_CALENDAR_CID = "Y19mZGEyNXVrMWxsNHQ3cmo5ODMyZGI0cmJvMEBncm91cC5jYWxlbmRhci5nb29nbGUuY29t";
const GOOGLE_CALENDAR_SUBSCRIBE_URL = `https://calendar.google.com/calendar/u/0/r?cid=${GOOGLE_CALENDAR_CID}`;
const ICAL_SUBSCRIBE_URL = `webcal://calendar.google.com/calendar/ical/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/public/basic.ics`;

let eventsPromise = null;
let toastTimer = null;
let highlightTimer = null;

function getEventShareUrl(event) {
  return `${window.location.origin}${window.location.pathname}#akce-${event.id}`;
}

function parseIsoParts(iso) {
  if (!iso || typeof iso !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return [y, m, d];
}

function formatYmdCompact(y, m, d) {
  return `${String(y).padStart(4, "0")}${String(m).padStart(2, "0")}${String(d).padStart(2, "0")}`;
}

function getCalendarDateBounds(event) {
  const startParts = parseIsoParts(event.dateStart);
  if (!startParts) return null;
  const endParts = parseIsoParts(event.dateEnd) || startParts;

  // Vše v UTC, aby přechod na letní/zimní čas neposunul den konce události (DTEND je exkluzivní +1 den)
  const [sy, sm, sd] = startParts;
  const [ey, em, ed] = endParts;
  const exclusiveEnd = new Date(Date.UTC(ey, em - 1, ed + 1));

  return {
    startCompact: formatYmdCompact(sy, sm, sd),
    endCompact: formatYmdCompact(
      exclusiveEnd.getUTCFullYear(),
      exclusiveEnd.getUTCMonth() + 1,
      exclusiveEnd.getUTCDate()
    )
  };
}

function buildEventDescription(event) {
  const lines = [];
  if (event.mail) lines.push(`Kontakt e-mail: ${event.mail}`);
  if (event.phone) lines.push(`Kontakt telefon: ${event.phone}`);
  lines.push(`Podrobnosti: ${getEventShareUrl(event)}`);
  return lines.join("\n");
}

function buildGoogleCalendarUrl(event) {
  const bounds = getCalendarDateBounds(event);
  if (!bounds) return "";
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.name || "Akce Oddílu ROJ",
    dates: `${bounds.startCompact}/${bounds.endCompact}`,
    details: buildEventDescription(event)
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatIcsUtcStamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function buildVEventLines(event, stamp) {
  const bounds = getCalendarDateBounds(event);
  if (!bounds) return null;

  const shareUrl = getEventShareUrl(event);
  return [
    "BEGIN:VEVENT",
    `UID:akce-${event.id}@oddil-roj.cz`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${bounds.startCompact}`,
    `DTEND;VALUE=DATE:${bounds.endCompact}`,
    `SUMMARY:${escapeIcsText(event.name || "Akce Oddílu ROJ")}`,
    `DESCRIPTION:${escapeIcsText(buildEventDescription(event))}`,
    `URL:${shareUrl}`,
    "END:VEVENT"
  ];
}

function downloadIcsEvents(events, filename) {
  const stamp = formatIcsUtcStamp();
  const veventLines = [];
  events.forEach((ev) => {
    const block = buildVEventLines(ev, stamp);
    if (block) veventLines.push(...block);
  });
  if (!veventLines.length) return;

  const icsLines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Oddil ROJ//Akce//CS",
    "CALSCALE:GREGORIAN",
    ...veventLines,
    "END:VCALENDAR",
    ""
  ];

  const blob = new Blob([icsLines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

function downloadEventIcs(event) {
  downloadIcsEvents([event], `${sanitizeFilename(event.name || "akce")}_oddil_roj.ics`);
}

function showAkceToast(message) {
  let toast = document.querySelector(".akce-toast");
  if (!toast) {
    toast = createElement("div", "akce-toast");
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.add("is-visible");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2600);
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  textarea.remove();
  if (!ok) {
    throw new Error("Kopírování do schránky selhalo.");
  }
}

async function shareEvent(event) {
  const url = getEventShareUrl(event);
  const dateText = formatDateRange(event.dateStart, event.dateEnd);
  const shareText = dateText
    ? `${event.name} (${dateText}) – Oddíl ROJ`
    : `${event.name} – Oddíl ROJ`;

  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: event.name || "Akce Oddílu ROJ",
        text: shareText,
        url
      });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }

  try {
    await copyTextToClipboard(url);
    showAkceToast("Odkaz na akci byl zkopírován ✓");
  } catch (err) {
    console.warn("Nepodařilo se zkopírovat odkaz:", err);
    showAkceToast("Odkaz se nepodařilo zkopírovat.");
  }
}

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
    const q = query(collection(db, getCollectionName("akce")), orderBy("dateStart", "asc"));
    eventsPromise = getDocs(q).then((snap) =>
      snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    );
  }
  return eventsPromise;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createEventCard(event) {
  const article = createElement("article", "event-card");
  article.id = `akce-${event.id}`;
  if (!event.flyerUrl) {
    article.classList.add("event-card--no-flyer");
  }

  const body = createElement("div", "event-card__body");
  const details = createElement("div", "event-card__details");

  const time = createElement("time", "event-card__date", formatDateRange(event.dateStart, event.dateEnd));
  time.dateTime = event.dateStart;
  details.append(time);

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
      upcomingList.append(createElement("p", "events-empty", "Momentálně nejsou žádné naplánované akce."));
    }
    container.append(
      createGroupSection({
        title: "Nadcházející akce",
        defaultOpen: true,
        contentEl: upcomingList
      })
    );

    // 2. Proběhlé akce (defaultně zavřené)
    const pastList = createElement("div", "events-list");
    if (past.length) {
      past.forEach((ev) => pastList.append(createEventCard(ev)));
    } else {
      pastList.append(createElement("p", "events-empty", "Žádné proběhlé akce v evidenci."));
    }
    container.append(
      createGroupSection({
        title: "Proběhlé akce",
        defaultOpen: false,
        contentEl: pastList
      })
    );

    // 3. Kalendář akcí (defaultně zavřený)
    const calendarWrap = createElement("div", "calendar-section");
    calendarWrap.innerHTML = `
      <iframe src="https://calendar.google.com/calendar/embed?height=600&amp;wkst=2&amp;bgcolor=%23ffffff&amp;ctz=Europe%2FPrague&amp;src=Y19mZGEyNXVrMWxsNHQ3cmo5ODMyZGI0cmJvMEBncm91cC5jYWxlbmRhci5nb29nbGUuY29t&amp;color=%239E69AF" style="border: 0; width: 100%; height: 600px; border-radius: .5rem;" frameborder="0" scrolling="no" loading="lazy"></iframe>
      <div class="calendar-actions">
        <a class="btn secondary btn-sm events-action-btn" href="${GOOGLE_CALENDAR_SUBSCRIBE_URL}" target="_blank" rel="noopener noreferrer">
          ${GCAL_SVG} Přidat do Google Kalendáře
        </a>
        <a class="btn secondary btn-sm events-action-btn" href="${ICAL_SUBSCRIBE_URL}">
          ${ICS_SVG} Odebírat přes iCal (Apple / Outlook)
        </a>
      </div>
    `;
    if (upcoming.length) {
      const exportAllBtn = createElement("button", "btn secondary btn-sm events-action-btn");
      exportAllBtn.type = "button";
      exportAllBtn.innerHTML = `${ICS_SVG} Stáhnout nadcházející akce (.ics)`;
      exportAllBtn.addEventListener("click", () => {
        downloadIcsEvents(upcoming, "nadchazejici_akce_oddil_roj.ics");
      });
      calendarWrap.querySelector(".calendar-actions")?.append(exportAllBtn);
    }
    container.append(
      createGroupSection({
        title: "Kalendář akcí",
        defaultOpen: false,
        contentEl: calendarWrap
      })
    );

    focusEventFromHash();
  } catch (error) {
    console.error("Nepodařilo se načíst akce:", error);
    container.replaceChildren(
      createElement("p", "events-empty", "Akce se nepodařilo načíst. Zkuste to prosím později.")
    );
  }
}

export async function renderNextEvent() {
  const target = document.querySelector("[data-next-event]");
  if (!target) return;

  try {
    const events = await fetchEvents();
    const today = getTodayIso();
    const visibleEvents = events.filter((ev) => !ev.hide);
    const nextEvent = visibleEvents.find((ev) => (ev.dateEnd || ev.dateStart) >= today);

    if (!nextEvent) {
      target.textContent = "Další akce brzy doplníme.";
      return;
    }

    target.innerHTML = `${escapeHtml(nextEvent.name)} <span class="next-event__sep">–</span> <span class="next-event__date">${formatDateRange(nextEvent.dateStart, nextEvent.dateEnd)}</span>`;
  } catch (error) {
    console.error("Nepodařilo se načíst nejbližší akci:", error);
  }
}

window.addEventListener("hashchange", focusEventFromHash);

renderEvents();
renderNextEvent();
