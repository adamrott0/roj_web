import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const SITE_URL = (process.env.SITE_URL || "https://www.oddil-roj.cz").replace(/\/+$/, "");
const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const RESEND_FROM = (process.env.RESEND_FROM || "Oddíl ROJ <web@oddil-roj.cz>").trim();
const FIREBASE_SERVICE_ACCOUNT = (process.env.FIREBASE_SERVICE_ACCOUNT || "").trim();
const FALLBACK_MAIL_TO = process.env.FALLBACK_MAIL_TO || "";
const TRIGGER_EVENT = (process.env.TRIGGER_EVENT || "local").trim();
const GITHUB_RUN_URL = (process.env.GITHUB_RUN_URL || "").trim();

const SCREENSHOTS_DIR = path.resolve("artifacts/screenshots");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SITE_PARSED = new URL(SITE_URL);
const SITE_HOST = SITE_PARSED.hostname.toLowerCase();
const SITE_APEX_HOST = SITE_HOST.replace(/^www\./, "");

const GOOGLE_CALENDAR_ICAL_URL =
  "https://calendar.google.com/calendar/ical/c_fda25uk1ll4t7rj9832db4rbo0%40group.calendar.google.com/public/basic.ics";
const GOOGLE_CALENDAR_EMBED_PREFIX = "https://calendar.google.com/calendar/embed";
const GOOGLE_MAPS_EMBED_URL =
  "https://www.google.com/maps/d/embed?mid=1FAmXWEym23zbm3VaTwwA1OLqigcJ5_Ja&ehbc=2E312F";
const GOOGLE_MAPS_EMBED_PREFIX = "https://www.google.com/maps/d/embed";
const RAJCE_GALLERY_URL = "https://rojifoto.rajce.idnes.cz/";
const RAJCE_EMBED_PREFIX = "https://rojifoto.rajce.idnes.cz/?insert=js";

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const FIREBASE_APP_HOSTS = new Set([
  "firestore.googleapis.com",
  "firebasestorage.googleapis.com",
  "identitytoolkit.googleapis.com",
  "securetoken.googleapis.com"
]);

const PAGES = [
  { slug: "uvod", name: "Úvod", path: "/" },
  { slug: "akce", name: "Akce", path: "/akce/" },
  { slug: "aktuality", name: "Aktuality", path: "/aktuality/" },
  { slug: "fotogalerie", name: "Fotogalerie", path: "/fotogalerie/" },
  { slug: "letni-tabor", name: "Letní tábor", path: "/letni-tabor/" },
  { slug: "kontakt", name: "Vedení a kontakt", path: "/kontakt/" }
];

const VIEWPORTS = [
  { key: "desktop", label: "Desktop", width: 1280, height: 800, isMobile: false, hasTouch: false },
  { key: "mobile", label: "Mobil", width: 390, height: 844, isMobile: true, hasTouch: true }
];

function parseEmailList(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(/[\s,;]+/);
  const unique = new Set();
  for (const item of items) {
    const email = String(item || "").trim().toLowerCase();
    if (EMAIL_RE.test(email)) unique.add(email);
  }
  return Array.from(unique);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatErrorDetail(err) {
  const base = err?.message || String(err);
  const causePart = err?.cause?.code || err?.cause?.message || "";
  if (causePart && !base.includes(causePart)) {
    return `${base} (${causePart})`;
  }
  return base;
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

async function fetchWithRetry(url, options = {}, { attempts = 3, baseDelayMs = 1500, timeoutMs = 20000, label = "HTTP" } = {}) {
  let lastErr = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (RETRYABLE_HTTP_STATUSES.has(res.status) && attempt < attempts) {
        console.warn(`[Retry] ${label} vrátil HTTP ${res.status} (pokus ${attempt}/${attempts}), opakuji…`);
        await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      const detail = formatErrorDetail(err);
      if (attempt < attempts) {
        console.warn(`[Retry] ${label} selhal: ${detail} (pokus ${attempt}/${attempts}), opakuji…`);
        await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
      } else {
        const enriched = new Error(detail, { cause: err });
        throw enriched;
      }
    }
  }
  throw lastErr || new Error(`${label}: neočekávané selhání fetchWithRetry`);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function createServiceAccountJwt(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: sa.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = `${header}.${payload}`;
  const sign = crypto.createSign("RSA-SHA256");
  sign.update(unsigned);
  const signature = sign
    .sign(sa.private_key, "base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return `${unsigned}.${signature}`;
}

function parseFirestoreArray(field) {
  const values = field?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return parseEmailList(values.map((v) => v?.stringValue).filter(Boolean));
}

async function getFirestoreAuth(errors, warnings) {
  if (!FIREBASE_SERVICE_ACCOUNT) {
    warnings.push({
      scope: "Firebase nastavení",
      message: "Není nastaven FIREBASE_SERVICE_ACCOUNT – používají se záložní příjemci FALLBACK_MAIL_TO."
    });
    return null;
  }

  const sa = JSON.parse(FIREBASE_SERVICE_ACCOUNT);
  const assertion = createServiceAccountJwt(sa);
  const tokenRes = await fetchWithRetry(
    sa.token_uri || "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion
      })
    },
    { label: "Google OAuth" }
  );
  if (!tokenRes.ok) {
    throw new Error(`OAuth token selhal (${tokenRes.status})`);
  }
  const { access_token: accessToken } = await tokenRes.json();
  return { accessToken, projectId: sa.project_id };
}

async function loadAdminEmails(firestoreAuth, warnings) {
  const emails = [];
  let pageToken = "";
  try {
    do {
      const url = new URL(
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firestoreAuth.projectId)}/databases/(default)/documents/admins`
      );
      url.searchParams.set("pageSize", "200");
      if (pageToken) url.searchParams.set("pageToken", pageToken);

      const res = await fetchWithRetry(
        url.toString(),
        {
          headers: { Authorization: `Bearer ${firestoreAuth.accessToken}` }
        },
        { label: "Firestore admins" }
      );
      if (!res.ok) {
        throw new Error(`Firestore REST admins vrátil HTTP ${res.status}`);
      }
      const json = await res.json();
      const docs = Array.isArray(json.documents) ? json.documents : [];
      for (const d of docs) {
        const docId = typeof d.name === "string" ? d.name.split("/").pop() : "";
        emails.push(d.fields?.email?.stringValue || docId);
      }
      pageToken = json.nextPageToken || "";
    } while (pageToken);
  } catch (err) {
    warnings.push({
      scope: "Firebase nastavení",
      message: `Nepodařilo se načíst e-maily správců (admins): ${formatErrorDetail(err)}`
    });
  }
  return parseEmailList(emails);
}

async function loadNotificationConfig(firestoreAuth, errors, warnings) {
  const fallbackEmails = parseEmailList(FALLBACK_MAIL_TO);
  const config = {
    weeklyCheckEnabled: true,
    weeklyCheckMode: "always",
    weeklyCheckSendToAllAdmins: false,
    recipients: fallbackEmails
  };

  if (!firestoreAuth) {
    return config;
  }

  try {
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firestoreAuth.projectId)}/databases/(default)/documents/admin/notifikace`;
    const docRes = await fetchWithRetry(
      docUrl,
      {
        headers: { Authorization: `Bearer ${firestoreAuth.accessToken}` }
      },
      { label: "Firestore admin/notifikace" }
    );

    if (docRes.status === 404) {
      warnings.push({
        scope: "Firebase nastavení",
        message: "Dokument admin/notifikace zatím neexistuje – používají se záložní příjemci FALLBACK_MAIL_TO."
      });
      return config;
    }
    if (!docRes.ok) {
      throw new Error(`Firestore REST vrátil HTTP ${docRes.status}`);
    }

    const docJson = await docRes.json();
    const fields = docJson.fields || {};
    if (fields.weeklyCheckEnabled && typeof fields.weeklyCheckEnabled.booleanValue === "boolean") {
      config.weeklyCheckEnabled = fields.weeklyCheckEnabled.booleanValue;
    }
    if (fields.weeklyCheckMode?.stringValue === "issues_only") {
      config.weeklyCheckMode = "issues_only";
    }
    config.weeklyCheckSendToAllAdmins = fields.weeklyCheckSendToAllAdmins?.booleanValue === true;

    const firestoreEmails = parseFirestoreArray(fields.weeklyCheckEmails);
    let resolvedEmails = firestoreEmails;
    if (config.weeklyCheckSendToAllAdmins) {
      const adminEmails = await loadAdminEmails(firestoreAuth, warnings);
      resolvedEmails = parseEmailList([...adminEmails, ...firestoreEmails]);
    }
    if (resolvedEmails.length > 0) {
      config.recipients = resolvedEmails;
    } else if (fallbackEmails.length > 0) {
      warnings.push({
        scope: "Firebase nastavení",
        message: "Seznam příjemců denní kontroly v administraci (admin/notifikace) je prázdný – použit záložní FALLBACK_MAIL_TO."
      });
    }
  } catch (err) {
    errors.push({
      scope: "Firebase nastavení",
      message: `Nepodařilo se načíst příjemce z Firestore (admin/notifikace): ${formatErrorDetail(err)}. Zpráva odeslána na záložní FALLBACK_MAIL_TO.`
    });
  }

  return config;
}

async function saveCheckStatus(firestoreAuth, { status, summary, errorsCount = 0, warningsCount = 0 }) {
  if (!firestoreAuth) return;

  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firestoreAuth.projectId)}/databases/(default)/documents/admin/kontrola_webu`;
  const body = {
    fields: {
      lastRunAt: { timestampValue: new Date().toISOString() },
      lastStatus: { stringValue: String(status || "ok") },
      lastSummary: { stringValue: String(summary || "") },
      errorsCount: { integerValue: String(Number(errorsCount) || 0) },
      warningsCount: { integerValue: String(Number(warningsCount) || 0) },
      runUrl: { stringValue: GITHUB_RUN_URL },
      siteUrl: { stringValue: SITE_URL },
      triggerEvent: { stringValue: TRIGGER_EVENT }
    }
  };

  try {
    const res = await fetchWithRetry(
      docUrl,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${firestoreAuth.accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      },
      { label: "Firestore kontrola_webu" }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Firestore REST PATCH vrátil HTTP ${res.status}: ${errText}`);
    }
  } catch (err) {
    console.error("Nepodařilo se uložit stav kontroly do Firestore:", formatErrorDetail(err));
  }
}

function isOwnResourceUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    const host = parsed.hostname.toLowerCase();
    if (host === SITE_HOST || host === SITE_APEX_HOST || host === `www.${SITE_APEX_HOST}`) {
      return true;
    }
    if ((host === "www.gstatic.com" || host === "gstatic.com") && parsed.pathname.startsWith("/firebasejs/")) {
      return true;
    }
    return FIREBASE_APP_HOSTS.has(host);
  } catch {
    return false;
  }
}

function isMainEmbedUrl(urlString) {
  return (
    urlString.startsWith(GOOGLE_CALENDAR_EMBED_PREFIX) ||
    urlString.startsWith(GOOGLE_MAPS_EMBED_PREFIX) ||
    urlString.startsWith(RAJCE_EMBED_PREFIX)
  );
}

async function checkTechnicalFiles(errors) {
  const checks = [
    {
      name: "robots.txt",
      url: `${SITE_URL}/robots.txt`,
      validate: async (res) => {
        if (!res.ok) return `HTTP ${res.status}`;
        const text = await res.text();
        return text.includes("User-agent") ? null : "Chybí direktiva User-agent";
      }
    },
    {
      name: "sitemap.xml",
      url: `${SITE_URL}/sitemap.xml`,
      validate: async (res) => {
        if (!res.ok) return `HTTP ${res.status}`;
        const text = await res.text();
        return text.includes("<urlset") ? null : "Chybí kořenový element <urlset";
      }
    },
    {
      name: "site.webmanifest",
      url: `${SITE_URL}/site.webmanifest`,
      validate: async (res) => {
        if (!res.ok) return `HTTP ${res.status}`;
        const json = await res.json();
        return json && json.name ? null : "Manifest neobsahuje název (name)";
      }
    },
    {
      name: "404 stránka",
      url: `${SITE_URL}/neexistujici-stranka-roj-check`,
      validate: async (res) => {
        if (res.status === 404) return null;
        const text = await res.text();
        return text.includes("404") ? null : `Neočekávaný status HTTP ${res.status}`;
      }
    }
  ];

  const results = [];
  for (const item of checks) {
    try {
      const res = await fetch(item.url, { redirect: "follow" });
      const problem = await item.validate(res);
      if (problem) {
        errors.push({ scope: item.name, message: `${item.url} – ${problem}` });
        results.push({ name: item.name, ok: false, detail: problem });
      } else {
        results.push({ name: item.name, ok: true, detail: "OK" });
      }
    } catch (err) {
      errors.push({ scope: item.name, message: `${item.url} – ${err.message}` });
      results.push({ name: item.name, ok: false, detail: err.message });
    }
  }
  return results;
}

async function checkExternalEmbeds(warnings) {
  const results = [];
  const commonHeaders = {
    "User-Agent": BROWSER_USER_AGENT,
    "Accept-Language": "cs-CZ,cs;q=0.9"
  };

  // 1. Google Kalendář (veřejný iCal feed)
  try {
    const res = await fetchWithRetry(
      GOOGLE_CALENDAR_ICAL_URL,
      { headers: commonHeaders, redirect: "follow" },
      { attempts: 3, timeoutMs: 15000, label: "Google Kalendář iCal" }
    );
    if (!res.ok) {
      const detail = `HTTP ${res.status}`;
      warnings.push({
        scope: "Google Kalendář",
        message: `Veřejný iCal feed není dostupný (${detail}) – zkontroluj, jestli je kalendář veřejný.`
      });
      results.push({ name: "Google Kalendář", status: "warning", detail });
    } else {
      const text = await res.text();
      if (text.includes("BEGIN:VCALENDAR") && text.includes("END:VCALENDAR")) {
        results.push({ name: "Google Kalendář", status: "ok", detail: "OK (veřejný feed dostupný)" });
      } else {
        const detail = "Neplatný obsah iCal feedu";
        warnings.push({
          scope: "Google Kalendář",
          message: "Odpověď iCal feedu neobsahuje platný kalendář (chybí BEGIN:VCALENDAR / END:VCALENDAR)."
        });
        results.push({ name: "Google Kalendář", status: "warning", detail });
      }
    }
  } catch (err) {
    const detail = formatErrorDetail(err);
    warnings.push({ scope: "Google Kalendář", message: `Nepodařilo se ověřit veřejný iCal feed: ${detail}` });
    results.push({ name: "Google Kalendář", status: "warning", detail });
  }

  // 2. Fotogalerie Rajče
  try {
    const res = await fetchWithRetry(
      RAJCE_GALLERY_URL,
      { headers: commonHeaders, redirect: "follow" },
      { attempts: 2, timeoutMs: 15000, label: "Fotogalerie Rajče" }
    );
    if (res.ok) {
      const text = await res.text();
      if (/rajce|rojifoto/i.test(text)) {
        results.push({ name: "Fotogalerie Rajče", status: "ok", detail: "OK (galerie dostupná)" });
      } else {
        const detail = "Neočekávaný obsah stránky";
        warnings.push({
          scope: "Fotogalerie Rajče",
          message: `${RAJCE_GALLERY_URL} vrátilo HTTP ${res.status}, ale obsah nevypadá jako galerie Rajče.`
        });
        results.push({ name: "Fotogalerie Rajče", status: "warning", detail });
      }
    } else if (res.status === 404 || res.status === 410 || res.status >= 500) {
      const detail = `HTTP ${res.status}`;
      warnings.push({
        scope: "Fotogalerie Rajče",
        message: `${RAJCE_GALLERY_URL} vrátilo ${detail}.`
      });
      results.push({ name: "Fotogalerie Rajče", status: "warning", detail });
    } else if (res.status === 403) {
      console.log(`[Info] Fotogalerie Rajče vrátila HTTP 403 z cloudové IP GitHubu.`);
      results.push({
        name: "Fotogalerie Rajče",
        status: "info",
        detail: "Blokováno WAF z cloudové IP GitHubu"
      });
    } else {
      const detail = `HTTP ${res.status}`;
      warnings.push({
        scope: "Fotogalerie Rajče",
        message: `${RAJCE_GALLERY_URL} vrátilo neočekávaný status ${detail}.`
      });
      results.push({ name: "Fotogalerie Rajče", status: "warning", detail });
    }
  } catch (err) {
    console.log(`[Info] Fotogalerie Rajče není dostupná z cloudové IP GitHubu: ${formatErrorDetail(err)}`);
    results.push({
      name: "Fotogalerie Rajče",
      status: "info",
      detail: "Blokováno WAF z cloudové IP GitHubu"
    });
  }

  // 3. Mapa tábora (Google Mapy)
  try {
    const res = await fetchWithRetry(
      GOOGLE_MAPS_EMBED_URL,
      { headers: commonHeaders, redirect: "follow" },
      { attempts: 2, timeoutMs: 15000, label: "Mapa tábora (Google Mapy)" }
    );
    if (res.ok) {
      results.push({ name: "Mapa tábora (Google Mapy)", status: "ok", detail: "OK" });
    } else {
      const detail = `HTTP ${res.status}`;
      warnings.push({
        scope: "Mapa tábora (Google Mapy)",
        message: `Vložená mapa tábora vrátila ${detail}.`
      });
      results.push({ name: "Mapa tábora (Google Mapy)", status: "warning", detail });
    }
  } catch (err) {
    const detail = formatErrorDetail(err);
    warnings.push({
      scope: "Mapa tábora (Google Mapy)",
      message: `Nepodařilo se ověřit vloženou mapu tábora: ${detail}`
    });
    results.push({ name: "Mapa tábora (Google Mapy)", status: "warning", detail });
  }

  return results;
}

async function runPageSpecificChecks(page, pageDef, scope, errors, warnings, embedState) {
  if (pageDef.slug === "uvod") {
    await page.waitForFunction(() => {
      const el = document.querySelector("[data-next-event]");
      return el && !el.textContent.includes("Načítám");
    }, { timeout: 15000 });

    const nextText = await page.locator("[data-next-event]").innerText();
    const hasErr = await page.locator(".next-event .is-error").count();
    if (!nextText.trim() || hasErr > 0) {
      errors.push({ scope, message: `Nejbližší akce na úvodu se nenačetla správně: "${nextText}"` });
    }

    const calIframe = page.locator('iframe[src*="calendar.google.com/calendar/embed"]').first();
    const calOk = (await calIframe.count()) > 0 && (await calIframe.isVisible());
    const calBox = calOk ? await calIframe.boundingBox() : null;
    if (!calOk || !calBox || calBox.width < 200 || calBox.height < 200) {
      errors.push({ scope, message: "Chybí nebo je skrytý vložený Google Kalendář (<iframe>)." });
    }

    await page.waitForFunction(() => {
      const el = document.querySelector("[data-news-home]");
      return el && !el.textContent.includes("Načítám");
    }, { timeout: 15000 });
    const newsErr = await page.locator("[data-news-home] .is-error").count();
    if (newsErr > 0) {
      const errText = await page.locator("[data-news-home] .is-error").first().innerText();
      errors.push({ scope, message: `Chyba načtení aktualit na úvodu: ${errText}` });
    }
  } else if (pageDef.slug === "aktuality") {
    await page.waitForFunction(() => {
      const box = document.querySelector("#aktuality-seznam");
      return box && !box.textContent.includes("Načítám");
    }, { timeout: 15000 });
    const statusErr = await page.locator("#aktuality-seznam .data-status.is-error").count();
    if (statusErr > 0) {
      const errText = await page.locator("#aktuality-seznam .data-status.is-error").first().innerText();
      errors.push({ scope, message: `Chyba načtení aktualit z Firebase: ${errText}` });
    }
  } else if (pageDef.slug === "akce") {
    await page.waitForFunction(() => {
      const box = document.querySelector("#akce-seznam");
      return box && !box.textContent.includes("Načítám");
    }, { timeout: 15000 });

    const statusErr = await page.locator("#akce-seznam .data-status.is-error").count();
    if (statusErr > 0) {
      const errText = await page.locator("#akce-seznam .data-status.is-error").first().innerText();
      errors.push({ scope, message: `Chyba načtení akcí z Firebase: ${errText}` });
      return;
    }

    const cardsCount = await page.locator("#akce-seznam .event-card").count();
    if (cardsCount === 0) {
      errors.push({ scope, message: "Na stránce Akce nebyla nalezena žádná karta akce (.event-card)." });
      return;
    }

    const dotsCount = await page.locator("#akce-seznam .btn-more-dots:visible").count();
    if (dotsCount > 0) {
      const firstDots = page.locator("#akce-seznam .btn-more-dots:visible").first();
      await firstDots.scrollIntoViewIfNeeded();
      await firstDots.click();
      const dropdownVisible = await page.locator(".event-card__dropdown:not([hidden])").first().isVisible();
      if (!dropdownVisible) {
        errors.push({ scope, message: "Menu tří teček (⋮) u akce se po kliknutí neotevřelo." });
      }
      await page.keyboard.press("Escape");
    }

    const flyerBtn = page.locator("#akce-seznam .event-card__button:visible").first();
    if (await flyerBtn.count()) {
      await flyerBtn.scrollIntoViewIfNeeded();
      await flyerBtn.click();
      await page.waitForSelector("#image-modal:not([hidden])", { timeout: 6000 });
      await page.waitForFunction(() => {
        const img = document.querySelector("#image-modal-img");
        return img && img.complete && img.naturalWidth > 0;
      }, { timeout: 10000 });
      await page.keyboard.press("Escape");
      await page.waitForSelector("#image-modal", { state: "hidden", timeout: 4000 });
    }
  } else if (pageDef.slug === "fotogalerie") {
    const scriptCount = await page.locator('script[src*="rojifoto.rajce.idnes.cz"]').count();
    if (scriptCount === 0) {
      errors.push({ scope, message: "Na stránce Fotogalerie chybí vkládací skript Rajčete." });
      return;
    }
    if (!embedState.rajceBlockedByWaf && embedState.rajceScriptOk) {
      try {
        await page.waitForFunction(() => {
          const section = document.querySelector("main .content-section");
          if (!section) return false;
          return Boolean(section.querySelector(".rajce-albums-view") || section.querySelector('a[href*="rajce"]'));
        }, { timeout: 4000 });
      } catch {
        warnings.push({ scope, message: "Skript Rajčete se načetl, ale nevykreslil žádná alba." });
      }
    }
  } else if (pageDef.slug === "letni-tabor") {
    const mapIframe = page.locator('iframe[src*="google.com/maps/d/embed"]').first();
    const mapOk = (await mapIframe.count()) > 0 && (await mapIframe.isVisible());
    const mapBox = mapOk ? await mapIframe.boundingBox() : null;
    if (!mapOk || !mapBox || mapBox.width < 200 || mapBox.height < 200) {
      errors.push({ scope, message: "Chybí nebo je skrytá vložená mapa tábora (Google Mapy <iframe>)." });
    }
  } else if (pageDef.slug === "kontakt") {
    await page.waitForFunction(() => {
      const box = document.querySelector("#vedeni-seznam");
      return box && !box.textContent.includes("Načítám");
    }, { timeout: 15000 });

    const statusErr = await page.locator("#vedeni-seznam .data-status.is-error").count();
    if (statusErr > 0) {
      const errText = await page.locator("#vedeni-seznam .data-status.is-error").first().innerText();
      errors.push({ scope, message: `Chyba načtení vedení z Firebase: ${errText}` });
      return;
    }

    const leadersCount = await page.locator("#vedeni-seznam .leader-card").count();
    if (leadersCount === 0) {
      errors.push({ scope, message: "Na stránce Vedení a kontakt nebyl nalezen žádný vedoucí (.leader-card)." });
    }
  }
}

async function scrollAndWarmLazyImages(page) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img")).filter((img) => {
      if (img.closest(".rajce-albums-view")) return false;
      const src = img.currentSrc || img.getAttribute("src") || "";
      return src && !src.includes("rajce");
    });

    imgs.forEach((img) => {
      if (img.loading === "lazy") img.loading = "eager";
    });

    const step = Math.max(300, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);

    const waitAll = Promise.all(imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener("load", resolve, { once: true });
        img.addEventListener("error", resolve, { once: true });
      });
    }));

    await Promise.race([
      waitAll,
      new Promise((resolve) => setTimeout(resolve, 8000))
    ]);
  });
}

async function checkSinglePageViewport(browser, pageDef, viewport, allErrors, allWarnings) {
  const scope = `${pageDef.name} (${viewport.label})`;
  const screenshotName = `${pageDef.slug}-${viewport.key}.png`;
  const screenshotPath = path.join(SCREENSHOTS_DIR, screenshotName);
  const pageErrors = [];
  const pageWarnings = [];
  const embedState = { rajceBlockedByWaf: false, rajceScriptOk: false };

  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.isMobile,
    hasTouch: viewport.hasTouch,
    locale: "cs-CZ"
  });
  const page = await context.newPage();

  page.on("pageerror", (err) => {
    const stack = String(err?.stack || "");
    const urlsInStack = stack.match(/https?:\/\/[^\s)]+/g) || [];
    const hasOnlyThirdPartyUrls =
      urlsInStack.length > 0 && urlsInStack.every((u) => !isOwnResourceUrl(u));
    if (hasOnlyThirdPartyUrls) {
      console.log(`[Info] ${scope}: Ignorována JS chyba třetí strany: ${err.message}`);
      return;
    }
    pageErrors.push({ scope, message: `JS chyba: ${err.message}`, screenshotName });
  });

  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    const locUrl = msg.location()?.url || "";
    if (locUrl && !isOwnResourceUrl(locUrl)) {
      console.log(`[Info] ${scope}: Ignorována konzole třetí strany (${locUrl}): ${text}`);
      return;
    }
    if (!locUrl && text.startsWith("Failed to load resource:")) {
      console.log(`[Info] ${scope}: ${text}`);
      return;
    }
    pageErrors.push({ scope, message: `Console error: ${text}`, screenshotName });
  });

  page.on("requestfailed", (req) => {
    const url = req.url();
    const reason = req.failure()?.errorText || "neznámá chyba";
    if (reason === "net::ERR_ABORTED") return;
    if (isOwnResourceUrl(url)) {
      pageErrors.push({ scope, message: `Selhaný vlastní požadavek (${reason}): ${url}`, screenshotName });
    } else if (
      url.startsWith(RAJCE_EMBED_PREFIX) &&
      (reason === "net::ERR_CONNECTION_RESET" || reason === "net::ERR_BLOCKED_BY_RESPONSE.NotSameOrigin")
    ) {
      embedState.rajceBlockedByWaf = true;
      console.log(`[Info] ${scope}: Rajče z cloudového runneru blokovalo požadavek (${reason}): ${url}`);
    } else if (isMainEmbedUrl(url)) {
      pageWarnings.push({ scope, message: `Externí embed se nenačetl (${reason}): ${url}`, screenshotName });
    } else {
      console.log(`[Info] ${scope}: Ignorován požadavek třetí strany (${reason}): ${url}`);
    }
  });

  page.on("response", (res) => {
    const status = res.status();
    const url = res.url();
    if (url.startsWith(RAJCE_EMBED_PREFIX) && res.ok()) {
      embedState.rajceScriptOk = true;
    }
    if (status < 400) return;
    if (isOwnResourceUrl(url)) {
      pageErrors.push({ scope, message: `Vlastní zdroj vrátil HTTP ${status}: ${url}`, screenshotName });
    } else if (isMainEmbedUrl(url)) {
      if (url.startsWith(RAJCE_EMBED_PREFIX) && status === 403) {
        embedState.rajceBlockedByWaf = true;
        console.log(`[Info] ${scope}: Rajče z cloudového runneru vrátilo HTTP 403: ${url}`);
      } else {
        pageWarnings.push({ scope, message: `Externí embed vrátil HTTP ${status}: ${url}`, screenshotName });
      }
    } else {
      console.log(`[Info] ${scope}: Ignorována odpověď třetí strany (HTTP ${status}): ${url}`);
    }
  });

  try {
    const targetUrl = `${SITE_URL}${pageDef.path}`;
    const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    if (!response || !response.ok()) {
      pageErrors.push({
        scope,
        message: `Stránka ${targetUrl} vrátila HTTP ${response ? response.status() : "bez odpovědi"}`,
        screenshotName
      });
    }

    await page.waitForSelector(".site-header", { timeout: 10000 });
    await page.waitForSelector(".site-footer", { timeout: 10000 });

    await runPageSpecificChecks(page, pageDef, scope, pageErrors, pageWarnings, embedState);
    await scrollAndWarmLazyImages(page);

    const domCheck = await page.evaluate((isMobileViewport) => {
      const issues = [];
      if (document.body.innerHTML.includes("{{ROOT}}")) {
        issues.push("V HTML zůstala nenahrazená značka {{ROOT}}.");
      }

      const h1 = document.querySelector("main h1");
      if (!h1 || !h1.textContent.trim()) {
        issues.push("Chybí nebo je prázdný hlavní nadpis <h1>.");
      }

      if (document.documentElement.scrollWidth > window.innerWidth + 2) {
        issues.push(
          `Horizontální přetékání stránky: scrollWidth=${document.documentElement.scrollWidth}px > viewport=${window.innerWidth}px.`
        );
      }

      const navLinks = document.querySelectorAll(".site-navigation a").length;
      if (navLinks < 4) {
        issues.push(`V navigaci je málo odkazů (${navLinks}).`);
      }

      const imgs = Array.from(document.querySelectorAll("img"));
      for (const img of imgs) {
        if (img.closest(".rajce-albums-view")) continue;
        const src = img.currentSrc || img.getAttribute("src") || "";
        if (!src || src.startsWith("data:")) continue;
        try {
          const u = new URL(src, window.location.href);
          if (u.hostname.includes("rajce")) continue;
        } catch {
          // pokračuj ke kontrole naturalWidth
        }
        if (!img.complete || img.naturalWidth === 0) {
          issues.push(`Obrázek se nenačetl: ${src}`);
        }
      }

      if (!isMobileViewport) {
        const navEl = document.querySelector(".site-navigation");
        if (!navEl || getComputedStyle(navEl).display === "none") {
          issues.push("Desktopová navigace není viditelná.");
        }
      }

      return issues;
    }, viewport.isMobile);

    for (const msg of domCheck) {
      pageErrors.push({ scope, message: msg, screenshotName });
    }

    if (viewport.isMobile) {
      const toggle = page.locator(".menu-toggle");
      if (!(await toggle.isVisible())) {
        pageErrors.push({ scope, message: "Tlačítko mobilního menu (.menu-toggle) není viditelné.", screenshotName });
      } else {
        await toggle.click();
        const opened = await page.locator(".site-navigation").isVisible();
        if (!opened) {
          pageErrors.push({ scope, message: "Po kliknutí na mobilní menu se navigace neotevřela.", screenshotName });
        }
        await toggle.click();
      }
    }

    await page.screenshot({ path: screenshotPath, fullPage: true });
  } catch (err) {
    pageErrors.push({ scope, message: `Výjimka při kontrole: ${err.message}`, screenshotName });
    try {
      await page.screenshot({ path: screenshotPath, fullPage: true });
    } catch {
      // screenshot nemusí být dostupný při pádu kontextu
    }
  } finally {
    await context.close();
  }

  allErrors.push(...pageErrors);
  allWarnings.push(...pageWarnings);

  return {
    page: pageDef.name,
    viewport: viewport.label,
    screenshotName,
    errors: pageErrors.length,
    warnings: pageWarnings.length
  };
}

async function buildAttachments(errors, warnings) {
  const affectedNames = new Set();
  for (const item of [...errors, ...warnings]) {
    if (item.screenshotName) affectedNames.add(item.screenshotName);
  }
  if (affectedNames.size === 0 && (errors.length > 0 || warnings.length > 0)) {
    affectedNames.add("uvod-desktop.png");
    affectedNames.add("uvod-mobile.png");
  }

  const attachments = [];
  let totalBytes = 0;
  const MAX_FILES = 6;
  const MAX_BYTES = 14 * 1024 * 1024;

  for (const filename of affectedNames) {
    if (attachments.length >= MAX_FILES) break;
    const fullPath = path.join(SCREENSHOTS_DIR, filename);
    try {
      const buf = await fs.readFile(fullPath);
      if (totalBytes + buf.length > MAX_BYTES) continue;
      totalBytes += buf.length;
      attachments.push({
        filename,
        content: buf.toString("base64")
      });
    } catch {
      // soubor neexistuje
    }
  }
  return attachments;
}

function formatTriggerLabel(trigger) {
  switch (trigger) {
    case "schedule":
      return "pravidelná denní kontrola";
    case "workflow_run":
      return "po nasazení do main";
    case "workflow_dispatch":
      return "ruční spuštění";
    default:
      return trigger || "neznámý";
  }
}

function buildEmailHtml({ heading, startedAt, techResults, embedResults = [], matrixResults, errors, warnings }) {
  const czTime = new Intl.DateTimeFormat("cs-CZ", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Prague"
  }).format(startedAt);

  const badgeBg = errors.length > 0 ? "#a3362f" : warnings.length > 0 ? "#b86b15" : "#2d5a3c";

  const renderIssueList = (items, emptyText) => {
    if (!items.length) return `<p style="color:#5c6860;margin:.4rem 0;">${emptyText}</p>`;
    return `<ul style="margin:.4rem 0 0 1.2rem;padding:0;">${items
      .map((i) => `<li style="margin:.35rem 0;"><strong>${escapeHtml(i.scope)}:</strong> ${escapeHtml(i.message)}</li>`)
      .join("")}</ul>`;
  };

  const rowsHtml = matrixResults
    .map((r) => {
      const status = r.errors > 0
        ? `❌ Chyby (${r.errors})`
        : r.warnings > 0
          ? `⚠️ Varování (${r.warnings})`
          : "✅ OK";
      return `
        <tr>
          <td style="padding:6px 10px;border-bottom:1px solid #e5e3da;">${escapeHtml(r.page)}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #e5e3da;">${escapeHtml(r.viewport)}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #e5e3da;">${status}</td>
        </tr>
      `;
    })
    .join("");

  const techHtml = techResults
    .map((t) => `<li><strong>${escapeHtml(t.name)}:</strong> ${t.ok ? "✅ OK" : `❌ ${escapeHtml(t.detail)}`}</li>`)
    .join("");

  const embedIcon = (status) => {
    switch (status) {
      case "ok":
        return "✅";
      case "warning":
        return "⚠️";
      case "info":
        return "ℹ️";
      default:
        return "❌";
    }
  };
  const embedsHtml = embedResults
    .map((e) => `<li><strong>${escapeHtml(e.name)}:</strong> ${embedIcon(e.status)} ${escapeHtml(e.detail)}</li>`)
    .join("");

  const runLinkHtml = GITHUB_RUN_URL
    ? `<p style="margin-top:16px;"><a href="${escapeHtml(GITHUB_RUN_URL)}" style="color:#2d5a3c;">Otevřít detail běhu a všechny screenshoty na GitHubu →</a></p>`
    : "";

  return `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1b2620;max-width:680px;line-height:1.5;">
      <div style="background:${badgeBg};color:#fff;padding:14px 18px;border-radius:8px;">
        <h2 style="margin:0;font-size:18px;">${escapeHtml(heading)}</h2>
        <p style="margin:4px 0 0;font-size:13px;opacity:.92;">${escapeHtml(SITE_URL)} · ${escapeHtml(czTime)} · spouštěč: ${escapeHtml(formatTriggerLabel(TRIGGER_EVENT))}</p>
      </div>

      ${errors.length > 0 ? `<h3 style="color:#a3362f;margin:18px 0 6px;">Kritické chyby (${errors.length})</h3>${renderIssueList(errors, "")}` : ""}
      ${warnings.length > 0 ? `<h3 style="color:#b86b15;margin:18px 0 6px;">Varování / třetí strany (${warnings.length})</h3>${renderIssueList(warnings, "")}` : ""}

      <h3 style="margin:18px 0 8px;">Přehled stránek (Desktop &amp; Mobil)</h3>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">
        <thead>
          <tr style="background:#f5f4ee;text-align:left;">
            <th style="padding:7px 10px;border-bottom:1px solid #d7d4c8;">Stránka</th>
            <th style="padding:7px 10px;border-bottom:1px solid #d7d4c8;">Zařízení</th>
            <th style="padding:7px 10px;border-bottom:1px solid #d7d4c8;">Stav</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <h3 style="margin:18px 0 6px;">Technické soubory a 404</h3>
      <ul style="margin:.4rem 0 0 1.2rem;padding:0;font-size:14px;">${techHtml}</ul>

      <h3 style="margin:18px 0 6px;">Externí embedy (Kalendář, Rajče, Mapa tábora)</h3>
      <ul style="margin:.4rem 0 0 1.2rem;padding:0;font-size:14px;">${embedsHtml}</ul>

      ${runLinkHtml}
    </div>
  `;
}

async function sendResendEmail({ recipients, subject, html, attachments }) {
  if (!RESEND_API_KEY) {
    console.log("RESEND_API_KEY není nastaven – e-mail se neodesílá.");
    return;
  }
  if (!recipients.length) {
    console.log("Seznam příjemců (admin/notifikace i FALLBACK_MAIL_TO) je prázdný – e-mail se neodesílá.");
    return;
  }

  const body = {
    from: RESEND_FROM,
    to: recipients,
    subject,
    html
  };
  if (attachments.length > 0) {
    body.attachments = attachments;
  }

  const res = await fetchWithRetry(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    },
    { label: "Resend API" }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Resend API chyba (${res.status}): ${errText}`);
  }
  const data = await res.json();
  console.log(`E-mail odeslán přes Resend (id: ${data.id || "?"}, příjemců: ${recipients.length}).`);
}

async function main() {
  const startedAt = new Date();
  await fs.mkdir(SCREENSHOTS_DIR, { recursive: true });

  const errors = [];
  const warnings = [];
  let firestoreAuth = null;

  try {
    try {
      firestoreAuth = await getFirestoreAuth(errors, warnings);
    } catch (err) {
      errors.push({
        scope: "Firebase nastavení",
        message: `Nepodařilo se načíst příjemce z Firestore (admin/notifikace): ${formatErrorDetail(err)}. Zpráva odeslána na záložní FALLBACK_MAIL_TO.`
      });
    }

    const config = await loadNotificationConfig(firestoreAuth, errors, warnings);
    if (TRIGGER_EVENT === "schedule" && !config.weeklyCheckEnabled) {
      console.log("Denní kontrola webu je v administraci pozastavena (weeklyCheckEnabled = false). Ukončuji bez testu.");
      await saveCheckStatus(firestoreAuth, {
        status: "paused",
        summary: "Kontrola je v administraci pozastavena"
      });
      return;
    }

    console.log(`Spouštím kontrolu webu: ${SITE_URL}`);
    const techResults = await checkTechnicalFiles(errors);
    const embedResults = await checkExternalEmbeds(warnings);

    const matrixResults = [];
    const browser = await chromium.launch({ headless: true });
    try {
      for (const pageDef of PAGES) {
        for (const viewport of VIEWPORTS) {
          console.log(`Kontroluji: ${pageDef.name} [${viewport.label}]`);
          const res = await checkSinglePageViewport(browser, pageDef, viewport, errors, warnings);
          matrixResults.push(res);
        }
      }
    } finally {
      await browser.close();
    }

    const subject = "ROJ kontrola webu";
    const heading = errors.length > 0
      ? `❌ Chyba při kontrole webu (${errors.length})`
      : warnings.length > 0
        ? `⚠️ Kontrola webu s varováními (${warnings.length})`
        : "✅ Kontrola webu v pořádku";

    console.log("\n=== VÝSLEDEK KONTROLY ===");
    console.log(heading);
    if (errors.length) console.log("Chyby:", errors);
    if (warnings.length) console.log("Varování:", warnings);

    const shouldSendEmail =
      TRIGGER_EVENT !== "schedule" ||
      config.weeklyCheckMode === "always" ||
      errors.length > 0 ||
      warnings.length > 0;

    if (shouldSendEmail) {
      const attachments = errors.length > 0 || warnings.length > 0
        ? await buildAttachments(errors, warnings)
        : [];
      const html = buildEmailHtml({ heading, startedAt, techResults, embedResults, matrixResults, errors, warnings });
      try {
        await sendResendEmail({
          recipients: config.recipients,
          subject,
          html,
          attachments
        });
      } catch (mailErr) {
        const detail = formatErrorDetail(mailErr);
        console.error("Odeslání reportu selhalo:", detail);
        errors.push({ scope: "E-mail", message: detail });
      }
    } else {
      console.log("Režim e-mailů je nastaven na 'Jen při chybě nebo varování' a vše je OK – e-mail neodeslán.");
    }

    const finalStatus = errors.length > 0 ? "error" : warnings.length > 0 ? "warning" : "ok";
    const finalSummary = errors.length > 0
      ? `Chyby (${errors.length})${warnings.length > 0 ? `, varování (${warnings.length})` : ""}`
      : warnings.length > 0
        ? `Varování (${warnings.length}), bez kritických chyb`
        : "Vše OK (desktop i mobil)";

    await saveCheckStatus(firestoreAuth, {
      status: finalStatus,
      summary: finalSummary,
      errorsCount: errors.length,
      warningsCount: warnings.length
    });

    if (errors.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error("Fatální chyba kontroly webu:", err);
    await saveCheckStatus(firestoreAuth, {
      status: "error",
      summary: `Fatální chyba: ${String(err?.message || err).slice(0, 180)}`,
      errorsCount: Math.max(1, errors.length),
      warningsCount: warnings.length
    });
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatální chyba kontroly webu:", err);
  process.exitCode = 1;
});
