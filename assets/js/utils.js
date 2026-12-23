/**
 * Sdílené utility pro web Oddíl ROJ
 * Formátování datumu, telefonů, timestamps, escapování HTML a stahování souborů.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email) {
  return EMAIL_RE.test(String(email || "").trim().toLowerCase());
}

export function isValidHttpUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

export function hasValidCoords(ev) {
  return (
    typeof ev?.lat === "number" &&
    typeof ev?.lng === "number" &&
    Number.isFinite(ev.lat) &&
    Number.isFinite(ev.lng) &&
    Math.abs(ev.lat) <= 90 &&
    Math.abs(ev.lng) <= 180
  );
}

export function buildMapyUrl(lat, lng, zoom = 14) {
  return `https://mapy.com/fnc/v1/showmap?mapset=outdoor&center=${lng},${lat}&zoom=${zoom}&marker=true`;
}

const CURATED_YEAR_COLORS = [
  { bg: "#256d49", border: "#1b5236", text: "#ffffff", softBg: "#e3f2ea", softText: "#1b5236" }, // tmavší lesní zelená
  { bg: "#2563eb", border: "#1d4ed8", text: "#ffffff", softBg: "#e4edfd", softText: "#1d4ed8" }, // výrazná modrá
  { bg: "#eab308", border: "#ca8a04", text: "#17231f", softBg: "#fef7d6", softText: "#854d0e" }, // sytá žlutá
  { bg: "#dc2626", border: "#b91c1c", text: "#ffffff", softBg: "#fde8e8", softText: "#991b1b" }, // karmínově červená
  { bg: "#7c3aed", border: "#6d28d9", text: "#ffffff", softBg: "#efe8fe", softText: "#5b21b6" }, // sytá fialová
  { bg: "#ea580c", border: "#c2410c", text: "#ffffff", softBg: "#feecdf", softText: "#9a3412" }, // teplá oranžová
  { bg: "#0d9488", border: "#0f766e", text: "#ffffff", softBg: "#def7f4", softText: "#115e59" }, // tyrkysová
  { bg: "#db2777", border: "#be185d", text: "#ffffff", softBg: "#fce7f3", softText: "#9d174d" }  // malinová
];

/**
 * Vrátí dobře rozlišitelnou barvu pro školní rok (nejdřív ruční paleta 8 barev, pak zlatý úhel v HSL).
 */
export function getSchoolYearColor(schoolYear, index = -1) {
  if (Number.isInteger(index) && index >= 0 && index < CURATED_YEAR_COLORS.length) {
    return CURATED_YEAR_COLORS[index];
  }
  const startYear = parseInt(String(schoolYear || "").split("/")[0], 10) || 2025;
  const offset = index >= 0 ? index : startYear - 2020;
  const hue = Math.round(((offset * 137.508) % 360 + 360) % 360);
  const lightness = hue >= 45 && hue <= 165 ? 35 : 43;
  return {
    bg: `hsl(${hue}, 66%, ${lightness}%)`,
    border: `hsl(${hue}, 70%, ${lightness - 8}%)`,
    text: "#ffffff",
    softBg: `hsl(${hue}, 55%, 92%)`,
    softText: `hsl(${hue}, 68%, 28%)`
  };
}

export function isOfflineError(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const code = String(err?.code || "").toLowerCase();
  if (
    code === "unavailable" ||
    code === "auth/network-request-failed" ||
    code === "storage/retry-limit-exceeded"
  ) {
    return true;
  }
  const msg = String(err?.message || "").toLowerCase();
  return (
    msg.includes("client is offline") ||
    msg.includes("network-request-failed") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed")
  );
}

export function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

export function normalizeSearchText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function normalizeDigits(str) {
  return String(str || "").replace(/\D/g, "");
}

export function matchesContactQuery(mail, phone, searchNorm, searchDigits) {
  if (normalizeSearchText(mail).includes(searchNorm)) return true;
  if (normalizeSearchText(phone).includes(searchNorm)) return true;
  if (searchDigits.length >= 2 && !/[a-z]/i.test(searchNorm) && normalizeDigits(phone).includes(searchDigits)) {
    return true;
  }
  return false;
}

export function diffCalendarDays(fromIso, toIso) {
  if (!fromIso || !toIso) return null;
  const fromParts = String(fromIso).split("-").map(Number);
  const toParts = String(toIso).split("-").map(Number);
  if (fromParts.length !== 3 || toParts.length !== 3) return null;
  if (fromParts.some(Number.isNaN) || toParts.some(Number.isNaN)) return null;

  const fromUtc = Date.UTC(fromParts[0], fromParts[1] - 1, fromParts[2]);
  const toUtc = Date.UTC(toParts[0], toParts[1] - 1, toParts[2]);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function formatDaysRemaining(days) {
  if (days === 0) return "dnes";
  if (days === 1) return "zítra";
  if (days >= 2 && days <= 4) return `za ${days} dny`;
  return `za ${days} dní`;
}

export function formatDateRange(start, end) {
  if (!start) return "";
  const startParts = start.split("-").map(Number);
  if (startParts.length < 3 || startParts.some(isNaN)) return start;
  const [sy, sm, sd] = startParts;

  // Používáme nedělitelné mezery (\u00A0), aby se termín nikdy nezalomil uprostřed data
  const nbsp = "\u00A0";

  if (!end || end === start) {
    return `${sd}.${nbsp}${sm}.${nbsp}${sy}`;
  }

  const endParts = end.split("-").map(Number);
  if (endParts.length < 3 || endParts.some(isNaN)) {
    return `${sd}.${nbsp}${sm}.${nbsp}${sy}${nbsp}–${nbsp}${end}`;
  }
  const [ey, em, ed] = endParts;

  if (sy === ey && sm === em) {
    return `${sd}.${nbsp}–${nbsp}${ed}.${nbsp}${sm}.${nbsp}${sy}`;
  }
  if (sy === ey) {
    return `${sd}.${nbsp}${sm}.${nbsp}–${nbsp}${ed}.${nbsp}${em}.${nbsp}${sy}`;
  }
  return `${sd}.${nbsp}${sm}.${nbsp}${sy}${nbsp}–${nbsp}${ed}.${nbsp}${em}.${nbsp}${ey}`;
}

export function formatTimestamp(ts) {
  if (!ts) return "–";
  let date;
  if (typeof ts.toDate === "function") {
    date = ts.toDate();
  } else if (ts.seconds) {
    date = new Date(ts.seconds * 1000);
  } else if (ts instanceof Date) {
    date = ts;
  } else {
    date = new Date(ts);
  }
  if (Number.isNaN(date.getTime())) return "–";

  const d = date.getDate();
  const m = date.getMonth() + 1;
  const y = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${d}. ${m}. ${y} ${hh}:${mm}`;
}

export function formatPhoneNumber(value) {
  if (!value) return "";
  const trimmed = value.trim();
  const isInternational = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  if (!digits) return isInternational ? "+" : "";

  if (isInternational && digits.startsWith("420")) {
    const rest = digits.slice(3, 12);
    const groups = rest.match(/.{1,3}/g) || [];
    return `+420 ${groups.join(" ")}`.trim();
  }

  if (!isInternational) {
    const groups = digits.slice(0, 9).match(/.{1,3}/g) || [];
    return groups.join(" ");
  }

  const groups = digits.slice(0, 15).match(/.{1,3}/g) || [];
  return `+${groups.join(" ")}`;
}

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Vrátí školní rok pro ISO datum (září–srpen, např. "2025/2026").
 */
export function getSchoolYear(isoDate) {
  if (!isoDate) return "";
  const parts = String(isoDate).split("-").map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return "";
  const [year, month] = parts;
  if (month < 1 || month > 12) return "";
  const startYear = month >= 9 ? year : year - 1;
  return `${startYear}/${startYear + 1}`;
}

/**
 * Vrátí unikátní školní roky ze seznamu akcí seřazené od nejnovějšího.
 */
export function getUniqueSchoolYears(events) {
  const years = new Set();
  for (const ev of events || []) {
    const sy = getSchoolYear(ev?.dateStart);
    if (sy) years.add(sy);
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function sanitizeFilename(name) {
  return String(name || "soubor")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "soubor";
}

export async function downloadImage(url, filename, buttonEl) {
  const originalHtml = buttonEl ? buttonEl.innerHTML : "";
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.textContent = "Stahuji…";
  }
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  } catch (err) {
    console.warn("Přímé stažení se nezdařilo, otevírám v novém okně:", err);
    window.open(url, "_blank", "noopener,noreferrer");
  } finally {
    if (buttonEl) {
      buttonEl.disabled = false;
      buttonEl.innerHTML = originalHtml;
    }
  }
}
