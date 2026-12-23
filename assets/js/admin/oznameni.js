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
const CHEVRON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;

const DEFAULT_CONFIG = {
  weeklyCheckEnabled: true,
  weeklyCheckMode: "always",
  weeklyCheckEmails: [],
  weeklyCheckSendToAllAdmins: false,
  missingFlyerEnabled: true,
  missingFlyerMode: "issues_only",
  missingFlyerDaysBefore: 10,
  missingFlyerUrgentDays: 3,
  missingFlyerEmails: [],
  missingFlyerSendToAllAdmins: false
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
let weeklyLastRunEl = null;
let flyerLastRunEl = null;
let readonlyNoticeEl = null;

let weeklyEnabledInput = null;
let weeklyModeSelect = null;
let weeklyAllAdminsInput = null;
let weeklyChipsEl = null;
let weeklyAddForm = null;
let weeklyAddInput = null;
let weeklyAdminSuggestionsEl = null;

let flyerEnabledInput = null;
let flyerModeSelect = null;
let flyerDaysInput = null;
let flyerUrgentDaysInput = null;
let flyerErrorEl = null;
let flyerAllAdminsInput = null;
let flyerChipsEl = null;
let flyerAddForm = null;
let flyerAddInput = null;
let flyerAdminSuggestionsEl = null;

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
    weeklyCheckSendToAllAdmins: data.weeklyCheckSendToAllAdmins === true,
    missingFlyerEnabled: data.missingFlyerEnabled !== false,
    missingFlyerMode: data.missingFlyerMode === "always" ? "always" : "issues_only",
    missingFlyerDaysBefore: daysBefore,
    missingFlyerUrgentDays: urgentDays > 0 && urgentDays >= daysBefore ? 0 : urgentDays,
    missingFlyerEmails: normalizeEmailList(data.missingFlyerEmails),
    missingFlyerSendToAllAdmins: data.missingFlyerSendToAllAdmins === true,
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

function getUniqueAdminEntries() {
  const byEmail = new Map();
  state.cachedAdmins.forEach((adm) => {
    const email = String(adm.email || adm.id || "").trim().toLowerCase();
    if (!isValidEmail(email)) return;
    const name = String(adm.name || "").trim();
    if (!byEmail.has(email) || (!byEmail.get(email).name && name)) {
      byEmail.set(email, { email, name });
    }
  });
  return Array.from(byEmail.values());
}

function formatAdminOptionLabel(entry) {
  return entry.name ? `${entry.name} (${entry.email})` : entry.email;
}

function renderEmailChips(container, emails, listKey, emptyText, canEdit, sendToAllAdmins = false) {
  if (!container) return;
  const parts = [];

  if (sendToAllAdmins) {
    const existingSet = new Set(emails);
    const additionalAdminCount = getUniqueAdminEntries()
      .filter((entry) => !existingSet.has(entry.email))
      .length;
    parts.push(`<span class="email-chip email-chip--all-admins" title="Počet dalších správců mimo ručně uvedený seznam">Všichni správci stránek (${additionalAdminCount})</span>`);
  }

  emails.forEach((email) => {
    parts.push(`
      <span class="email-chip">
        <span>${escapeHtml(email)}</span>
        ${canEdit
          ? `<button type="button" class="email-chip__remove" data-remove-list="${listKey}" data-remove-email="${escapeHtml(email)}" aria-label="Odebrat ${escapeHtml(email)}">×</button>`
          : ""}
      </span>
    `);
  });

  if (!parts.length) {
    container.innerHTML = `<span class="meta email-chips__empty">${escapeHtml(emptyText)}</span>`;
    return;
  }

  container.innerHTML = parts.join("");
}

function syncPermissionsUI() {
  const canEdit = isCurrentUserSuperadmin();
  if (readonlyNoticeEl) readonlyNoticeEl.hidden = canEdit;

  if (weeklyEnabledInput) weeklyEnabledInput.disabled = !canEdit;
  if (weeklyModeSelect) weeklyModeSelect.disabled = !canEdit;
  if (weeklyAllAdminsInput) weeklyAllAdminsInput.disabled = !canEdit;
  if (weeklyAddInput) weeklyAddInput.disabled = !canEdit;
  if (weeklyAddForm) weeklyAddForm.hidden = !canEdit;

  if (flyerEnabledInput) flyerEnabledInput.disabled = !canEdit;
  if (flyerModeSelect) flyerModeSelect.disabled = !canEdit;
  if (flyerDaysInput) flyerDaysInput.disabled = !canEdit;
  if (flyerUrgentDaysInput) flyerUrgentDaysInput.disabled = !canEdit;
  if (flyerAllAdminsInput) flyerAllAdminsInput.disabled = !canEdit;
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

function renderAdminSuggestions(container, listKey, existingEmails, canEdit, sendToAllAdmins) {
  if (!container) return;
  const wasOpen = container.querySelector("details.admin-email-suggestions__group")?.open === true;
  if (!canEdit || sendToAllAdmins) {
    container.hidden = true;
    container.innerHTML = "";
    return;
  }

  const existing = new Set(existingEmails);
  const available = getUniqueAdminEntries()
    .filter((entry) => !existing.has(entry.email))
    .sort((a, b) => formatAdminOptionLabel(a).localeCompare(formatAdminOptionLabel(b), "cs"));

  if (!available.length) {
    container.hidden = true;
    container.innerHTML = "";
    return;
  }

  container.hidden = false;
  container.innerHTML = `
    <details class="admin-email-suggestions__group"${wasOpen ? " open" : ""}>
      <summary class="admin-email-suggestions__summary">
        <span>Přidat ze správců (${available.length})</span>
        <span class="admin-email-suggestions__icon" aria-hidden="true">${CHEVRON_SVG}</span>
      </summary>
      <div class="admin-email-suggestions__list">
        ${available.map((entry) => {
          const label = formatAdminOptionLabel(entry);
          return `
            <div class="admin-email-suggestions__row">
              <span class="admin-email-suggestions__text">${escapeHtml(label)}</span>
              <button type="button" class="btn secondary btn-sm" data-add-admin-list="${listKey}" data-add-admin-email="${escapeHtml(entry.email)}">+ Přidat</button>
            </div>
          `;
        }).join("")}
      </div>
    </details>
  `;
}

function renderNotifications() {
  const canEdit = syncPermissionsUI();

  if (weeklyEnabledInput) weeklyEnabledInput.checked = currentConfig.weeklyCheckEnabled;
  if (weeklyModeSelect) weeklyModeSelect.value = currentConfig.weeklyCheckMode;
  if (weeklyAllAdminsInput) weeklyAllAdminsInput.checked = currentConfig.weeklyCheckSendToAllAdmins;
  renderEmailChips(
    weeklyChipsEl,
    currentConfig.weeklyCheckEmails,
    "weekly",
    "Zatím bez příjemců (použije se záložní e-mail v GitHub Secrets)",
    canEdit,
    currentConfig.weeklyCheckSendToAllAdmins
  );
  renderAdminSuggestions(
    weeklyAdminSuggestionsEl,
    "weekly",
    currentConfig.weeklyCheckEmails,
    canEdit,
    currentConfig.weeklyCheckSendToAllAdmins
  );

  if (flyerEnabledInput) flyerEnabledInput.checked = currentConfig.missingFlyerEnabled;
  if (flyerModeSelect) flyerModeSelect.value = currentConfig.missingFlyerMode;
  if (flyerDaysInput) flyerDaysInput.value = String(currentConfig.missingFlyerDaysBefore);
  if (flyerUrgentDaysInput) flyerUrgentDaysInput.value = String(currentConfig.missingFlyerUrgentDays);
  if (flyerAllAdminsInput) flyerAllAdminsInput.checked = currentConfig.missingFlyerSendToAllAdmins;
  renderEmailChips(
    flyerChipsEl,
    currentConfig.missingFlyerEmails,
    "flyer",
    "Zatím bez příjemců",
    canEdit,
    currentConfig.missingFlyerSendToAllAdmins
  );
  renderAdminSuggestions(
    flyerAdminSuggestionsEl,
    "flyer",
    currentConfig.missingFlyerEmails,
    canEdit,
    currentConfig.missingFlyerSendToAllAdmins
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
  if (isLoaded) {
    renderNotifications();
  }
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
    weeklyLastRunEl.textContent = "Automatická kontrola zatím neproběhla (čeká na první běh kolem 22:38).";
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
      weeklyCheckSendToAllAdmins: nextConfig.weeklyCheckSendToAllAdmins,
      missingFlyerEnabled: nextConfig.missingFlyerEnabled,
      missingFlyerMode: nextConfig.missingFlyerMode,
      missingFlyerDaysBefore: nextConfig.missingFlyerDaysBefore,
      missingFlyerUrgentDays: nextConfig.missingFlyerUrgentDays,
      missingFlyerEmails: nextConfig.missingFlyerEmails,
      missingFlyerSendToAllAdmins: nextConfig.missingFlyerSendToAllAdmins,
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

async function addEmailToList(listKey, rawEmail) {
  if (!isCurrentUserSuperadmin()) return false;
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!isValidEmail(email)) return false;

  const isWeekly = listKey === "weekly";
  const field = isWeekly ? "weeklyCheckEmails" : "missingFlyerEmails";
  const targetName = isWeekly ? "Denní kontrola webu" : "Hlídač chybějících lístečků";
  const existing = currentConfig[field];

  if (existing.includes(email)) {
    showStatus("E-mail už v seznamu je.");
    return false;
  }

  await saveNotifications(
    { [field]: [...existing, email] },
    targetName,
    [`Přidán příjemce: ${email}`]
  );
  return true;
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
  inputEl.value = "";
  addEmailToList(listKey, email);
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
  weeklyLastRunEl = document.getElementById("notif-weekly-last-run");
  flyerLastRunEl = document.getElementById("notif-flyer-last-run");
  readonlyNoticeEl = document.getElementById("notifications-readonly-notice");

  weeklyEnabledInput = document.getElementById("notif-weekly-enabled");
  weeklyModeSelect = document.getElementById("notif-weekly-mode");
  weeklyAllAdminsInput = document.getElementById("notif-weekly-all-admins");
  weeklyChipsEl = document.getElementById("notif-weekly-chips");
  weeklyAddForm = document.getElementById("notif-weekly-add-form");
  weeklyAddInput = document.getElementById("notif-weekly-input");
  weeklyAdminSuggestionsEl = document.getElementById("notif-weekly-admin-suggestions");

  flyerEnabledInput = document.getElementById("notif-flyer-enabled");
  flyerModeSelect = document.getElementById("notif-flyer-mode");
  flyerDaysInput = document.getElementById("notif-flyer-days");
  flyerUrgentDaysInput = document.getElementById("notif-flyer-urgent-days");
  flyerErrorEl = document.getElementById("notif-flyer-error");
  flyerAllAdminsInput = document.getElementById("notif-flyer-all-admins");
  flyerChipsEl = document.getElementById("notif-flyer-chips");
  flyerAddForm = document.getElementById("notif-flyer-add-form");
  flyerAddInput = document.getElementById("notif-flyer-input");
  flyerAdminSuggestionsEl = document.getElementById("notif-flyer-admin-suggestions");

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

  weeklyAllAdminsInput?.addEventListener("change", () => {
    const enabled = weeklyAllAdminsInput.checked;
    if (enabled === currentConfig.weeklyCheckSendToAllAdmins) return;
    saveNotifications(
      { weeklyCheckSendToAllAdmins: enabled },
      "Denní kontrola webu",
      [`Posílat všem správcům: ${currentConfig.weeklyCheckSendToAllAdmins ? "Ano" : "Ne"} → ${enabled ? "Ano" : "Ne"}`]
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

  flyerAllAdminsInput?.addEventListener("change", () => {
    const enabled = flyerAllAdminsInput.checked;
    if (enabled === currentConfig.missingFlyerSendToAllAdmins) return;
    saveNotifications(
      { missingFlyerSendToAllAdmins: enabled },
      "Hlídač chybějících lístečků",
      [`Posílat všem správcům: ${currentConfig.missingFlyerSendToAllAdmins ? "Ano" : "Ne"} → ${enabled ? "Ano" : "Ne"}`]
    );
  });

  flyerDaysInput?.addEventListener("change", handleFlyerDaysChange);
  flyerUrgentDaysInput?.addEventListener("change", handleFlyerDaysChange);

  flyerAddInput?.addEventListener("input", () => flyerAddInput.setCustomValidity(""));
  flyerAddForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    handleAddEmail("flyer", flyerAddInput);
  });

  const handleSuggestionClick = async (e) => {
    const btn = e.target.closest("[data-add-admin-email]");
    if (!btn) return;
    btn.disabled = true;
    await addEmailToList(btn.dataset.addAdminList, btn.dataset.addAdminEmail);
  };
  weeklyAdminSuggestionsEl?.addEventListener("click", handleSuggestionClick);
  flyerAdminSuggestionsEl?.addEventListener("click", handleSuggestionClick);

  const handleChipClick = (e) => {
    const btn = e.target.closest("[data-remove-email]");
    if (!btn) return;
    handleRemoveEmail(btn.dataset.removeList, btn.dataset.removeEmail);
  };
  weeklyChipsEl?.addEventListener("click", handleChipClick);
  flyerChipsEl?.addEventListener("click", handleChipClick);
}
