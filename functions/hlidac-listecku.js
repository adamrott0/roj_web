const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADMIN_URL = "https://www.oddil-roj.cz/admin/";

export function getPragueDateIso(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

/**
 * Rozdíl celých kalendářních dnů (toIso - fromIso) bez vlivu změny letního/zimního času.
 */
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

export function parseEmailList(raw) {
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

function formatDateRangeCs(dateStart, dateEnd) {
  if (!dateStart) return "–";
  const formatOne = (iso) => {
    const [y, m, d] = String(iso).split("-").map(Number);
    if (!y || !m || !d) return iso;
    return `${d}. ${m}. ${y}`;
  };
  if (!dateEnd || dateEnd === dateStart) return formatOne(dateStart);
  const [y1, m1, d1] = String(dateStart).split("-").map(Number);
  const [y2, m2, d2] = String(dateEnd).split("-").map(Number);
  if (y1 === y2 && m1 === m2) return `${d1}.–${d2}. ${m1}. ${y1}`;
  if (y1 === y2) return `${d1}. ${m1}.–${d2}. ${m2}. ${y1}`;
  return `${formatOne(dateStart)} – ${formatOne(dateEnd)}`;
}

export function formatDaysRemainingCs(days) {
  if (days === 0) return "dnes";
  if (days === 1) return "zítra";
  if (days >= 2 && days <= 4) return `za ${days} dny`;
  return `za ${days} dní`;
}

function formatDaysCs(days) {
  return `${days} ${days === 1 ? "den" : days <= 4 ? "dny" : "dní"}`;
}

function formatPragueDateTimeCs(date = new Date()) {
  const parts = {};
  for (const part of new Intl.DateTimeFormat("cs-CZ", {
    timeZone: "Europe/Prague",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  return `${parts.day}. ${parts.month}. ${parts.year} ${parts.hour}:${parts.minute}`;
}

function normalizeConfig(data = {}) {
  const daysRaw = Number(data.missingFlyerDaysBefore);
  const urgentRaw = Number(data.missingFlyerUrgentDays);
  const daysBefore = Number.isInteger(daysRaw) && daysRaw >= 1 && daysRaw <= 60 ? daysRaw : 10;
  const urgentRawNorm = Number.isInteger(urgentRaw) && urgentRaw >= 0 && urgentRaw <= 30 ? urgentRaw : 3;
  const urgentDays = urgentRawNorm > 0 && urgentRawNorm >= daysBefore ? 0 : urgentRawNorm;

  return {
    missingFlyerEnabled: data.missingFlyerEnabled !== false,
    missingFlyerMode: data.missingFlyerMode === "always" ? "always" : "issues_only",
    missingFlyerDaysBefore: daysBefore,
    missingFlyerUrgentDays: urgentDays,
    missingFlyerEmails: parseEmailList(data.missingFlyerEmails),
    missingFlyerSendToAllAdmins: data.missingFlyerSendToAllAdmins === true
  };
}

function renderEventRowsHtml(items, badgeBg, badgeText) {
  return items.map((ev) => {
    const contactParts = [ev.mail, ev.phone].filter(Boolean).map((c) => escapeHtml(c));
    const contactHtml = contactParts.length
      ? `<div style="font-size:13px;color:#5c6860;margin-top:2px;">Kontakt u akce: ${contactParts.join(" · ")}</div>`
      : "";
    return `
      <li style="margin:0 0 10px;padding:10px 12px;background:#ffffff;border:1px solid #e2dfd4;border-radius:6px;list-style:none;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between;">
          <strong style="font-size:15px;color:#1b2620;">${escapeHtml(ev.name || "Bez názvu")}</strong>
          <span style="display:inline-block;padding:2px 7px;border-radius:4px;font-size:12px;font-weight:600;white-space:nowrap;background:${badgeBg};color:${badgeText};">
            ${escapeHtml(formatDaysRemainingCs(ev.daysUntil))}
          </span>
        </div>
        <div style="font-size:13px;color:#415047;margin-top:3px;">Termín: ${escapeHtml(formatDateRangeCs(ev.dateStart, ev.dateEnd))}</div>
        ${contactHtml}
      </li>
    `;
  }).join("");
}

function formatEventCountCs(count) {
  return `${count} ${count === 1 ? "akce" : count <= 4 ? "akce" : "akcí"}`;
}

function buildReminderEmail({ now, config, urgentNew, warningNew, alreadyNotified }) {
  const subject = "ROJ kontrola lístečků";
  const newCount = urgentNew.length + warningNew.length;
  const hasAnyMissing = newCount > 0 || alreadyNotified.length > 0;

  let heading;
  let accentColor;
  let primaryListHtml = "";
  let secondaryWarningHtml = "";
  let existingSection = "";

  if (urgentNew.length > 0) {
    accentColor = "#a3362f";
    heading = `🚨 Nové akce bez lístečku blíže než ${formatDaysCs(config.missingFlyerUrgentDays)}`;
    primaryListHtml = `
      <ul style="margin:16px 0 0;padding:0;">
        ${renderEventRowsHtml(urgentNew, "#fde8e7", "#991b1b")}
      </ul>
    `;
    if (warningNew.length > 0) {
      secondaryWarningHtml = `
        <h3 style="color:#9a550c;margin:18px 0 8px;font-size:15px;">
          ⚠️ Nové akce bez lístečku blíže než ${formatDaysCs(config.missingFlyerDaysBefore)}
        </h3>
        <ul style="margin:0;padding:0;">
          ${renderEventRowsHtml(warningNew, "#fef3c7", "#92400e")}
        </ul>
      `;
    }
  } else if (warningNew.length > 0) {
    accentColor = "#b86b15";
    heading = `⚠️ Nové akce bez lístečku blíže než ${formatDaysCs(config.missingFlyerDaysBefore)}`;
    primaryListHtml = `
      <ul style="margin:16px 0 0;padding:0;">
        ${renderEventRowsHtml(warningNew, "#fef3c7", "#92400e")}
      </ul>
    `;
  } else if (alreadyNotified.length > 0) {
    accentColor = "#b86b15";
    heading = "⚠️ Blížící se akce bez lístečku (o těch už bylo dříve upozorněno)";
    primaryListHtml = `
      <ul style="margin:16px 0 0;padding:0;">
        ${renderEventRowsHtml(alreadyNotified, "#fef3c7", "#92400e")}
      </ul>
    `;
  } else {
    accentColor = "#2d5a3c";
    heading = `✅ Všechny akce blíže než ${formatDaysCs(config.missingFlyerDaysBefore)} mají lísteček`;
  }

  if (newCount > 0 && alreadyNotified.length > 0) {
    existingSection = `
      <hr style="border:0;border-top:1px solid #d7d4c8;margin:20px 0 14px;">
      <h3 style="color:#5c6860;margin:0 0 8px;font-size:14px;">
        Ostatní blížící se akce bez lístečku (o těch už bylo dříve upozorněno)
      </h3>
      <ul style="margin:0;padding:0;">
        ${renderEventRowsHtml(alreadyNotified, "#ecebe4", "#49544d")}
      </ul>
    `;
  }

  const ctaLabel = hasAnyMissing
    ? "Otevřít administraci a doplnit lísteček →"
    : "Otevřít administraci →";

  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1b2620;max-width:640px;line-height:1.5;background:#f5f4ee;padding:18px;border-radius:10px;">
      <div style="background:${accentColor};color:#ffffff;padding:14px 18px;border-radius:8px;">
        <h2 style="margin:0;font-size:18px;">${escapeHtml(heading)}</h2>
        <p style="margin:4px 0 0;font-size:13px;opacity:.92;">Kontrola databáze akcí (${escapeHtml(formatPragueDateTimeCs(now))})</p>
      </div>

      ${primaryListHtml}
      ${secondaryWarningHtml}
      ${existingSection}

      <p style="margin:20px 0 0;">
        <a href="${ADMIN_URL}" style="display:inline-block;background:${accentColor};color:#ffffff;text-decoration:none;padding:9px 16px;border-radius:6px;font-weight:600;font-size:14px;">
          ${ctaLabel}
        </a>
      </p>
    </div>
  `;

  return { subject, html };
}

export async function runMissingFlyerCheck({
  db,
  serverTimestamp = () => new Date(),
  resendApiKey,
  resendFrom,
  fallbackMailTo,
  now = new Date()
}) {
  const todayIso = getPragueDateIso(now);
  const notifRef = db.doc("admin/notifikace");
  const stateRef = db.doc("admin/hlidac_listecku");

  const [notifSnap, stateSnap] = await Promise.all([notifRef.get(), stateRef.get()]);
  const config = normalizeConfig(notifSnap.exists ? notifSnap.data() : {});
  const prevState = stateSnap.exists ? stateSnap.data() : {};
  const prevSent = prevState?.sent && typeof prevState.sent === "object" ? prevState.sent : {};

  if (!config.missingFlyerEnabled) {
    await stateRef.set({
      lastRunAt: serverTimestamp(),
      lastRunDate: todayIso,
      lastStatus: "paused",
      lastSummary: "Hlídač je v administraci pozastaven",
      lastError: ""
    }, { merge: true });
    return { status: "paused", todayIso };
  }

  const eventsSnap = await db.collection("akce").orderBy("dateStart", "asc").get();
  const nextSent = {};
  const urgentNew = [];
  const warningNew = [];
  const alreadyNotified = [];

  for (const docSnap of eventsSnap.docs) {
    const ev = { id: docSnap.id, ...docSnap.data() };
    if (ev.hide || ev.flyerUrl || !ev.dateStart) continue;

    const daysUntil = diffCalendarDays(todayIso, ev.dateStart);
    if (daysUntil === null || daysUntil < 0 || daysUntil > config.missingFlyerDaysBefore) continue;

    const stage = config.missingFlyerUrgentDays > 0 && daysUntil <= config.missingFlyerUrgentDays
      ? "urgent"
      : "warning";

    const rawPrev = prevSent[ev.id];
    const prev = rawPrev && rawPrev.dateStart === ev.dateStart ? rawPrev : null;
    if (prev) {
      nextSent[ev.id] = prev;
    }

    const item = { ...ev, daysUntil, stage };
    if (stage === "urgent" && prev?.stage !== "urgent") {
      urgentNew.push(item);
    } else if (stage === "warning" && !prev) {
      warningNew.push(item);
    } else {
      alreadyNotified.push(item);
    }
  }

  const hasNewAlerts = urgentNew.length > 0 || warningNew.length > 0;
  const shouldSendEmail = hasNewAlerts || config.missingFlyerMode === "always";

  if (!shouldSendEmail) {
    const summary = alreadyNotified.length > 0
      ? `Vše již nahlášeno (${formatEventCountCs(alreadyNotified.length)} stále bez lístečku)`
      : "Všechny blížící se akce mají lísteček";

    await stateRef.set({
      sent: nextSent,
      lastRunAt: serverTimestamp(),
      lastRunDate: todayIso,
      lastStatus: "ok",
      lastSummary: summary,
      lastError: ""
    });
    return { status: "ok", emailSent: false, todayIso, alreadyNotifiedCount: alreadyNotified.length };
  }

  const fallbackEmails = parseEmailList(fallbackMailTo);
  let resolvedEmails = config.missingFlyerEmails;
  if (config.missingFlyerSendToAllAdmins) {
    const adminsSnap = await db.collection("admins").get();
    const adminEmails = adminsSnap.docs.map((d) => d.data()?.email || d.id);
    resolvedEmails = parseEmailList([...adminEmails, ...config.missingFlyerEmails]);
  }
  const recipients = resolvedEmails.length > 0 ? resolvedEmails : fallbackEmails;
  const trimmedKey = String(resendApiKey || "").trim();
  const fromAddr = String(resendFrom || "Oddíl ROJ <web@oddil-roj.cz>").trim();

  try {
    if (!recipients.length) {
      throw new Error("Nejsou nastaveni žádní příjemci (admin/notifikace ani FALLBACK_MAIL_TO).");
    }
    if (!trimmedKey) {
      throw new Error("Chybí secret RESEND_API_KEY.");
    }

    const { subject, html } = buildReminderEmail({
      now,
      config,
      urgentNew,
      warningNew,
      alreadyNotified
    });

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: fromAddr,
        to: recipients,
        subject,
        html
      })
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Resend API chyba (${res.status}): ${errBody}`);
    }

    const sentIso = now.toISOString();
    for (const ev of [...urgentNew, ...warningNew]) {
      nextSent[ev.id] = {
        stage: ev.stage,
        dateStart: ev.dateStart,
        sentAt: sentIso
      };
    }

    const lastStatus = hasNewAlerts || alreadyNotified.length > 0 ? "sent" : "ok";
    const summary = hasNewAlerts
      ? `Odeslán e-mail (${urgentNew.length} urgentních, ${warningNew.length} nových)`
      : alreadyNotified.length > 0
        ? `Odeslán denní přehled (${formatEventCountCs(alreadyNotified.length)} stále bez lístečku)`
        : "Odeslán denní přehled (všechny blížící se akce mají lísteček)";

    await stateRef.set({
      sent: nextSent,
      lastRunAt: serverTimestamp(),
      lastRunDate: todayIso,
      lastStatus,
      lastSummary: summary,
      lastError: ""
    });

    return {
      status: lastStatus,
      emailSent: true,
      todayIso,
      urgentCount: urgentNew.length,
      warningCount: warningNew.length,
      alreadyNotifiedCount: alreadyNotified.length,
      recipients
    };
  } catch (err) {
    await stateRef.set({
      lastRunAt: serverTimestamp(),
      lastRunDate: todayIso,
      lastStatus: "error",
      lastSummary: "Chyba při odesílání upozornění",
      lastError: err.message || String(err)
    }, { merge: true });
    throw err;
  }
}
