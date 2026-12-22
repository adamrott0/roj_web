import { db } from "../firebase-config.js";
import {
  doc, getDoc, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { escapeHtml, formatTimestamp, isValidEmail } from "../utils.js";
import { state, isCurrentUserSuperadmin, getAdminDisplayFullName } from "./stav.js";
import { logAction } from "./historie.js";

/**
 * Sekce Oznámení (admin/notifikace) – příjemci a parametry automatických e-mailů.
 */

const NOTIFICATIONS_DOC_REF = doc(db, "admin", "notifikace");
const WEB_CHECK_STATUS_REF = doc(db, "admin", "kontrola_webu");
const FLYER_WATCHDOG_REF = doc(db, "admin", "hlidac_listecku");

const DEFAULT_CONFIG = {
  weeklyCheckEnabled: true,
  weeklyCheckMode: "always",
  weeklyCheckEmails: [],
  missingFlyerEnabled: true,
  missingFlyerMode: "issues_only",
  missingFlyerDaysBefore: 10,
  missingFlyerUrgentDays: 3,
  missingFlyerEmails: []
};

const WEEKLY_MODE_LABELS = {
  always: "Vždy",
  issues_only: "Jen při chybě nebo varování"
};

const FLYER_MODE_LABELS = {
  issues_only: "Jen při chybějícím lístečku",
  always: "Vždy po každém běhu"
};

let currentConfig = { ...DEFAULT_CONFIG };
let isLoaded = false;
let statusResetTimer = null;
let notifyChangedCallback = null;

let statusEl = null;
let metaEl = null;
let suggestionsEl = null;
let weeklyLastRunEl = null;
let flyerLastRunEl = null;
let readonlyNoticeEl = null;

let weeklyEnabledInput = null;
let weeklyModeSelect = null;
let weeklyChipsEl = null;
let weeklyAddForm = null;
let weeklyAddInput = null;

let flyerEnabledInput = null;
let flyerModeSelect = null;
let flyerDaysInput = null;
let flyerUrgentDaysInput = null;
let flyerErrorEl = null;
let flyerChipsEl = null;
let flyerAddForm = null;
let flyerAddInput = null;

function normalizeEmailList(list) {
  if (!Array.isArray(list)) return [];
  const unique = new Set();
  for (const raw of list) {
    const email = String(raw || "").trim().toLowerCase();
    if (isValidEmail(email)) unique.add(email);
  }
  return Array.from(unique);
}

function normalizeConfig(data = {}) {
  const daysRaw = Number(data.missingFlyerDaysBefore);
  const urgentRaw = Number(data.missingFlyerUrgentDays);
  const daysBefore = Number.isInteger(daysRaw) && daysRaw >= 1 && daysRaw <= 60
    ? daysRaw
    : DEFAULT_CONFIG.missingFlyerDaysBefore;
  const urgentDays = Number.isInteger(urgentRaw) && urgentRaw >= 0 && urgentRaw <= 30
    ? urgentRaw
    : DEFAULT_CONFIG.missingFlyerUrgentDays;

  return {
    weeklyCheckEnabled: data.weeklyCheckEnabled !== false,
    weeklyCheckMode: data.weeklyCheckMode === "issues_only" ? "issues_only" : "always",
    weeklyCheckEmails: normalizeEmailList(data.weeklyCheckEmails),
    missingFlyerEnabled: data.missingFlyerEnabled !== false,
    missingFlyerMode: data.missingFlyerMode === "always" ? "always" : "issues_only",
    missingFlyerDaysBefore: daysBefore,
    missingFlyerUrgentDays: urgentDays > 0 && urgentDays >= daysBefore ? 0 : urgentDays,
    missingFlyerEmails: normalizeEmailList(data.missingFlyerEmails),
    editedAt: data.editedAt || null,
    editedBy: data.editedBy || ""
  };
}

function showStatus(text, isError = false) {
  if (!statusEl) return;
  clearTimeout(statusResetTimer);
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#a3362f" : "";
  if (text && !isError) {
    statusResetTimer = setTimeout(() => {
      if (statusEl.textContent === text) statusEl.textContent = "";
    }, 2500);
  }
}

function showFlyerError(msg) {
  if (!flyerErrorEl) return;
  if (!msg) {
    flyerErrorEl.textContent = "";
    flyerErrorEl.hidden = true;
    return;
  }
  flyerErrorEl.textContent = msg;
  flyerErrorEl.hidden = false;
}

function renderEmailChips(container, emails, listKey, emptyText, canEdit) {
  if (!container) return;
  if (!emails.length) {
    container.innerHTML = `<span class="meta email-chips__empty">${escapeHtml(emptyText)}</span>`;
    return;
  }

  container.innerHTML = emails.map((email) => `
    <span class="email-chip">
      <span>${escapeHtml(email)}</span>
      ${canEdit
        ? `<button type="button" class="email-chip__remove" data-remove-list="${listKey}" data-remove-email="${escapeHtml(email)}" aria-label="Odebrat ${escapeHtml(email)}">×</button>`
        : ""}
    </span>
  `).join("");
}

function syncPermissionsUI() {
  const canEdit = isCurrentUserSuperadmin();
  if (readonlyNoticeEl) readonlyNoticeEl.hidden = canEdit;

  if (weeklyEnabledInput) weeklyEnabledInput.disabled = !canEdit;
  if (weeklyModeSelect) weeklyModeSelect.disabled = !canEdit;
  if (weeklyAddInput) weeklyAddInput.disabled = !canEdit;
  if (weeklyAddForm) weeklyAddForm.hidden = !canEdit;

  if (flyerEnabledInput) flyerEnabledInput.disabled = !canEdit;
  if (flyerModeSelect) flyerModeSelect.disabled = !canEdit;
  if (flyerDaysInput) flyerDaysInput.disabled = !canEdit;
  if (flyerUrgentDaysInput) flyerUrgentDaysInput.disabled = !canEdit;
  if (flyerAddInput) flyerAddInput.disabled = !canEdit;
  if (flyerAddForm) flyerAddForm.hidden = !canEdit;

  return canEdit;
}

function renderMeta() {
  if (!metaEl) return;
  const baseNote = "Nastavení se ukládá jednotně pro celý web (admin/notifikace). Při výpadku Firebase nebo prázdném seznamu slouží jako záloha FALLBACK_MAIL_TO v GitHub Secrets.";
  if (currentConfig.editedBy || currentConfig.editedAt) {
    const who = getAdminDisplayFullName(currentConfig.editedBy);
    const when = formatTimestamp(currentConfig.editedAt);
    metaEl.textContent = `Poslední úprava: ${when} (${who}) · ${baseNote}`;
  } else {
    metaEl.textContent = baseNote;
  }
}

function renderNotifications() {
  const canEdit = syncPermissionsUI();

  if (weeklyEnabledInput) weeklyEnabledInput.checked = currentConfig.weeklyCheckEnabled;
  if (weeklyModeSelect) weeklyModeSelect.value = currentConfig.weeklyCheckMode;
  renderEmailChips(
    weeklyChipsEl,
    currentConfig.weeklyCheckEmails,
    "weekly",
    "Zatím bez příjemců (použije se záložní e-mail v GitHub Secrets)",
    canEdit
  );

  if (flyerEnabledInput) flyerEnabledInput.checked = currentConfig.missingFlyerEnabled;
  if (flyerModeSelect) flyerModeSelect.value = currentConfig.missingFlyerMode;
  if (flyerDaysInput) flyerDaysInput.value = String(currentConfig.missingFlyerDaysBefore);
  if (flyerUrgentDaysInput) flyerUrgentDaysInput.value = String(currentConfig.missingFlyerUrgentDays);
  renderEmailChips(
    flyerChipsEl,
    currentConfig.missingFlyerEmails,
    "flyer",
    "Zatím bez příjemců",
    canEdit
  );

  renderMeta();
}

export function refreshNotificationPermissions() {
  if (isLoaded) {
    renderNotifications();
  } else {
    syncPermissionsUI();
  }
}

export function refreshNotificationSuggestions() {
  if (!suggestionsEl) return;
  const emails = new Set();
  state.cachedAdmins.forEach((adm) => {
    const email = String(adm.email || adm.id || "").trim().toLowerCase();
    if (isValidEmail(email)) emails.add(email);
  });

  const sorted = Array.from(emails).sort((a, b) => a.localeCompare(b, "cs"));
  suggestionsEl.replaceChildren(...sorted.map((email) => {
    const opt = document.createElement("option");
    opt.value = email;
    return opt;
  }));
}

function renderWebCheckLastRun(statusData) {
  if (!weeklyLastRunEl) return;
  if (statusData && statusData.lastRunAt) {
    const when = formatTimestamp(statusData.lastRunAt);
    const fallbackSummary = statusData.lastStatus === "error"
      ? "Chyba"
      : statusData.lastStatus === "warning"
        ? "Varování"
        : "OK";
    const summary = statusData.lastSummary || fallbackSummary;
    const nodes = [
      document.createTextNode(`Poslední automatická kontrola: ${when} · ${summary}`)
    ];
    if (typeof statusData.runUrl === "string" && statusData.runUrl.startsWith("https://github.com/")) {
      const link = document.createElement("a");
      link.href = statusData.runUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Detail běhu ↗";
      nodes.push(document.createTextNode(" · "), link);
    }
    weeklyLastRunEl.replaceChildren(...nodes);
    weeklyLastRunEl.classList.toggle("is-error", statusData.lastStatus === "error");
    weeklyLastRunEl.classList.toggle("is-warning", statusData.lastStatus === "warning");
    weeklyLastRunEl.hidden = false;
  } else {
    weeklyLastRunEl.textContent = "Automatická kontrola zatím neproběhla (čeká na první noční běh kolem 1:00).";
    weeklyLastRunEl.classList.remove("is-error", "is-warning");
    weeklyLastRunEl.hidden = false;
  }
}

function renderLastRunStatus(watchdogData) {
  if (!flyerLastRunEl) return;
  if (watchdogData && watchdogData.lastRunAt) {
    const when = formatTimestamp(watchdogData.lastRunAt);
    const isErr = watchdogData.lastStatus === "error";
    const errDetail = isErr && watchdogData.lastError ? String(watchdogData.lastError).trim() : "";
    let summary = watchdogData.lastSummary || (isErr ? "Chyba" : "OK");
    if (errDetail && !summary.includes(errDetail)) {
      summary = `${summary} (${errDetail})`;
    }
    flyerLastRunEl.textContent = `Poslední automatická kontrola: ${when} · ${summary}`;
    flyerLastRunEl.classList.toggle("is-error", isErr);
    flyerLastRunEl.hidden = false;
  } else {
    flyerLastRunEl.textContent = "Automatická kontrola zatím neproběhla (čeká na první noční běh v 1:00).";
    flyerLastRunEl.classList.remove("is-error");
    flyerLastRunEl.hidden = false;
  }
}

export async function loadNotifications() {
  if (!statusEl) return;
  if (!isLoaded) showStatus("Načítám nastavení…");

  try {
    const [notifSnap, webCheckSnap, watchdogSnap] = await Promise.all([
      getDoc(NOTIFICATIONS_DOC_REF),
      getDoc(WEB_CHECK_STATUS_REF).catch(() => null),
      getDoc(FLYER_WATCHDOG_REF).catch(() => null)
    ]);
    currentConfig = notifSnap.exists() ? normalizeConfig(notifSnap.data()) : { ...DEFAULT_CONFIG };
    state.notificationConfig = currentConfig;
    isLoaded = true;
    refreshNotificationSuggestions();
    renderNotifications();
    renderWebCheckLastRun(webCheckSnap && webCheckSnap.exists() ? webCheckSnap.data() : null);
    renderLastRunStatus(watchdogSnap && watchdogSnap.exists() ? watchdogSnap.data() : null);
    notifyChangedCallback?.();
    if (statusEl.textContent === "Načítám nastavení…") statusEl.textContent = "";
  } catch (err) {
    console.error("Chyba při načítání oznámení:", err);
    showStatus("Chyba při načítání nastavení: " + err.message, true);
  }
}

async function saveNotifications(patch, targetName, changes) {
  if (!isCurrentUserSuperadmin()) return;
  const prevConfig = { ...currentConfig };
  const nextConfig = normalizeConfig({ ...currentConfig, ...patch });

  showStatus("Ukládám…");
  try {
    const payload = {
      weeklyCheckEnabled: nextConfig.weeklyCheckEnabled,
      weeklyCheckMode: nextConfig.weeklyCheckMode,
      weeklyCheckEmails: nextConfig.weeklyCheckEmails,
      missingFlyerEnabled: nextConfig.missingFlyerEnabled,
      missingFlyerMode: nextConfig.missingFlyerMode,
      missingFlyerDaysBefore: nextConfig.missingFlyerDaysBefore,
      missingFlyerUrgentDays: nextConfig.missingFlyerUrgentDays,
      missingFlyerEmails: nextConfig.missingFlyerEmails,
      editedAt: serverTimestamp(),
      editedBy: state.currentUser?.email || ""
    };

    await setDoc(NOTIFICATIONS_DOC_REF, payload, { merge: true });
    currentConfig = {
      ...nextConfig,
      editedAt: new Date(),
      editedBy: state.currentUser?.email || ""
    };
    state.notificationConfig = currentConfig;
    isLoaded = true;
    renderNotifications();
    notifyChangedCallback?.();
    showStatus("Uloženo ✓");
    await logAction("update", "oznameni", targetName, "", changes);
  } catch (err) {
    console.error("Chyba při ukládání oznámení:", err);
    currentConfig = prevConfig;
    state.notificationConfig = prevConfig;
    renderNotifications();
    showStatus("Chyba při ukládání: " + err.message, true);
  }
}

function handleAddEmail(listKey, inputEl) {
  if (!isCurrentUserSuperadmin() || !inputEl) return;
  const email = inputEl.value.trim().toLowerCase();
  if (!isValidEmail(email)) {
    inputEl.setCustomValidity("Zadej platnou e-mailovou adresu.");
    inputEl.reportValidity();
    return;
  }
  inputEl.setCustomValidity("");

  const isWeekly = listKey === "weekly";
  const field = isWeekly ? "weeklyCheckEmails" : "missingFlyerEmails";
  const targetName = isWeekly ? "Denní kontrola webu" : "Hlídač chybějících lístečků";
  const existing = currentConfig[field];

  if (existing.includes(email)) {
    showStatus("E-mail už v seznamu je.");
    inputEl.value = "";
    return;
  }

  inputEl.value = "";
  saveNotifications(
    { [field]: [...existing, email] },
    targetName,
    [`Přidán příjemce: ${email}`]
  );
}

function handleRemoveEmail(listKey, email) {
  if (!isCurrentUserSuperadmin()) return;
  const isWeekly = listKey === "weekly";
  const field = isWeekly ? "weeklyCheckEmails" : "missingFlyerEmails";
  const targetName = isWeekly ? "Denní kontrola webu" : "Hlídač chybějících lístečků";
  const nextList = currentConfig[field].filter((item) => item !== email);
  if (nextList.length === currentConfig[field].length) return;

  saveNotifications(
    { [field]: nextList },
    targetName,
    [`Odebrán příjemce: ${email}`]
  );
}

function formatDaysLabel(days) {
  if (days === 0) return "vypnuto";
  if (days === 1) return "1 den";
  if (days >= 2 && days <= 4) return `${days} dny`;
  return `${days} dní`;
}

function handleFlyerDaysChange() {
  if (!isCurrentUserSuperadmin() || !flyerDaysInput || !flyerUrgentDaysInput) return;
  const days = Number(flyerDaysInput.value);
  const urgent = Number(flyerUrgentDaysInput.value);

  if (!Number.isInteger(days) || days < 1 || days > 60) {
    showFlyerError("1. upozornění musí být celé číslo od 1 do 60 dní.");
    return;
  }
  if (!Number.isInteger(urgent) || urgent < 0 || urgent > 30) {
    showFlyerError("Urgentní připomínka musí být celé číslo od 0 do 30 dní.");
    return;
  }
  if (urgent > 0 && urgent >= days) {
    showFlyerError("Urgentní připomínka musí být méně dní před akcí než 1. upozornění.");
    return;
  }
  showFlyerError("");

  const changes = [];
  if (days !== currentConfig.missingFlyerDaysBefore) {
    changes.push(`1. upozornění: ${formatDaysLabel(currentConfig.missingFlyerDaysBefore)} → ${formatDaysLabel(days)}`);
  }
  if (urgent !== currentConfig.missingFlyerUrgentDays) {
    changes.push(`Urgentní připomínka: ${formatDaysLabel(currentConfig.missingFlyerUrgentDays)} → ${formatDaysLabel(urgent)}`);
  }
  if (!changes.length) return;

  saveNotifications(
    { missingFlyerDaysBefore: days, missingFlyerUrgentDays: urgent },
    "Hlídač chybějících lístečků",
    changes
  );
}

export function initNotifications({ onNotificationsChanged } = {}) {
  notifyChangedCallback = typeof onNotificationsChanged === "function" ? onNotificationsChanged : null;
  statusEl = document.getElementById("notifications-status");
  metaEl = document.getElementById("notifications-meta");
  suggestionsEl = document.getElementById("admin-email-suggestions");
  weeklyLastRunEl = document.getElementById("notif-weekly-last-run");
  flyerLastRunEl = document.getElementById("notif-flyer-last-run");
  readonlyNoticeEl = document.getElementById("notifications-readonly-notice");

  weeklyEnabledInput = document.getElementById("notif-weekly-enabled");
  weeklyModeSelect = document.getElementById("notif-weekly-mode");
  weeklyChipsEl = document.getElementById("notif-weekly-chips");
  weeklyAddForm = document.getElementById("notif-weekly-add-form");
  weeklyAddInput = document.getElementById("notif-weekly-input");

  flyerEnabledInput = document.getElementById("notif-flyer-enabled");
  flyerModeSelect = document.getElementById("notif-flyer-mode");
  flyerDaysInput = document.getElementById("notif-flyer-days");
  flyerUrgentDaysInput = document.getElementById("notif-flyer-urgent-days");
  flyerErrorEl = document.getElementById("notif-flyer-error");
  flyerChipsEl = document.getElementById("notif-flyer-chips");
  flyerAddForm = document.getElementById("notif-flyer-add-form");
  flyerAddInput = document.getElementById("notif-flyer-input");

  weeklyEnabledInput?.addEventListener("change", () => {
    const enabled = weeklyEnabledInput.checked;
    if (enabled === currentConfig.weeklyCheckEnabled) return;
    saveNotifications(
      { weeklyCheckEnabled: enabled },
      "Denní kontrola webu",
      [`Stav: ${currentConfig.weeklyCheckEnabled ? "Zapnuto" : "Pozastaveno"} → ${enabled ? "Zapnuto" : "Pozastaveno"}`]
    );
  });

  weeklyModeSelect?.addEventListener("change", () => {
    const mode = weeklyModeSelect.value === "issues_only" ? "issues_only" : "always";
    if (mode === currentConfig.weeklyCheckMode) return;
    saveNotifications(
      { weeklyCheckMode: mode },
      "Denní kontrola webu",
      [`Režim e-mailů: ${WEEKLY_MODE_LABELS[currentConfig.weeklyCheckMode]} → ${WEEKLY_MODE_LABELS[mode]}`]
    );
  });

  weeklyAddInput?.addEventListener("input", () => weeklyAddInput.setCustomValidity(""));
  weeklyAddForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    handleAddEmail("weekly", weeklyAddInput);
  });

  flyerEnabledInput?.addEventListener("change", () => {
    const enabled = flyerEnabledInput.checked;
    if (enabled === currentConfig.missingFlyerEnabled) return;
    saveNotifications(
      { missingFlyerEnabled: enabled },
      "Hlídač chybějících lístečků",
      [`Stav: ${currentConfig.missingFlyerEnabled ? "Zapnuto" : "Pozastaveno"} → ${enabled ? "Zapnuto" : "Pozastaveno"}`]
    );
  });

  flyerModeSelect?.addEventListener("change", () => {
    const mode = flyerModeSelect.value === "always" ? "always" : "issues_only";
    if (mode === currentConfig.missingFlyerMode) return;
    saveNotifications(
      { missingFlyerMode: mode },
      "Hlídač chybějících lístečků",
      [`Režim e-mailů: ${FLYER_MODE_LABELS[currentConfig.missingFlyerMode]} → ${FLYER_MODE_LABELS[mode]}`]
    );
  });

  flyerDaysInput?.addEventListener("change", handleFlyerDaysChange);
  flyerUrgentDaysInput?.addEventListener("change", handleFlyerDaysChange);

  flyerAddInput?.addEventListener("input", () => flyerAddInput.setCustomValidity(""));
  flyerAddForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    handleAddEmail("flyer", flyerAddInput);
  });

  const handleChipClick = (e) => {
    const btn = e.target.closest("[data-remove-email]");
    if (!btn) return;
    handleRemoveEmail(btn.dataset.removeList, btn.dataset.removeEmail);
  };
  weeklyChipsEl?.addEventListener("click", handleChipClick);
  flyerChipsEl?.addEventListener("click", handleChipClick);
}
