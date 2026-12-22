import { formatDateRange, sanitizeFilename } from "./utils.js";

/**
 * Kalendářové funkce a sdílení akcí pro veřejnou stránku /akce/:
 * - odkazy pro živý odběr oddílového Google Kalendáře i iCal (webcal://)
 * - sestavení odkazu na přidání jedné akce do Google Kalendáře
 * - generování a stažení jednotlivých i hromadných .ics souborů (RFC 5545)
 * - sdílení odkazu na konkrétní akci (Web Share API / kopírování do schránky)
 */

const GOOGLE_CALENDAR_ID = "c_fda25uk1ll4t7rj9832db4rbo0@group.calendar.google.com";
const GOOGLE_CALENDAR_CID = "Y19mZGEyNXVrMWxsNHQ3cmo5ODMyZGI0cmJvMEBncm91cC5jYWxlbmRhci5nb29nbGUuY29t";

export const GOOGLE_CALENDAR_SUBSCRIBE_URL = `https://calendar.google.com/calendar/u/0/r?cid=${GOOGLE_CALENDAR_CID}`;
export const ICAL_SUBSCRIBE_URL = `webcal://calendar.google.com/calendar/ical/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/public/basic.ics`;

let toastTimer = null;

function getEventsPageUrl() {
  const { origin, hostname, pathname } = window.location;
  if (hostname.includes("github.io")) {
    const repoName = pathname.split("/")[1];
    return `${origin}/${repoName}/akce/`;
  }
  return `${origin}/akce/`;
}

function getEventShareUrl(event) {
  return `${getEventsPageUrl()}#akce-${event.id}`;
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
  const contacts = [event.mail, event.phone].filter(Boolean);
  const url = getEventShareUrl(event);
  if (contacts.length) {
    return `Kontakt: ${contacts.join(", ")}; Podrobnosti: ${url}`;
  }
  return `Podrobnosti: ${url}`;
}

export function buildGoogleCalendarUrl(event) {
  const bounds = getCalendarDateBounds(event);
  if (!bounds) return "";
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.name || "Výprava Oddíl ROJ",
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
    `SUMMARY:${escapeIcsText(event.name || "Výprava Oddíl ROJ")}`,
    `DESCRIPTION:${escapeIcsText(buildEventDescription(event))}`,
    `URL:${shareUrl}`,
    "END:VEVENT"
  ];
}

export function downloadIcsEvents(events, filename) {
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

export function downloadEventIcs(event) {
  downloadIcsEvents([event], `${sanitizeFilename(event.name || "akce")}_oddil_roj.ics`);
}

function showAkceToast(message) {
  let toast = document.querySelector(".akce-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "akce-toast";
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

export async function shareEvent(event) {
  const url = getEventShareUrl(event);
  const eventName = event.name || "Výprava Oddíl ROJ";
  const dateText = formatDateRange(event.dateStart, event.dateEnd);
  const shareText = dateText
    ? `ROJ ${eventName} ${dateText}`
    : `ROJ ${eventName}`;

  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: eventName,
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
