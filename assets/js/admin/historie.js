import { db, getCollectionName } from "../firebase-config.js";
import {
  collection, doc, addDoc, getDocs, deleteDoc, query, orderBy, serverTimestamp, limit, startAfter
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { escapeHtml, formatTimestamp } from "../utils.js";
import { openModal, closeModal } from "../lightbox.js";
import {
  state, isCurrentUserSuperadmin, getAdminDisplayName, getAdminDisplayFullName
} from "./stav.js";
import { confirmAction } from "./dialogy.js";

/**
 * Sekce Historie změn (Audit log) – zápis, stránkování, detail a mazání (pouze Superadmin).
 */

const LOGS_PAGE_SIZE = 10;
const LOGS_FILTER_BATCH_SIZE = 25;
let lastVisibleLogDoc = null;
let hasMoreToFetch = true;
let visibleLimit = LOGS_PAGE_SIZE;
let activeLoadSeq = 0;
let activeBatchPromise = null;

const logFilters = {
  section: "all",
  action: "all",
  user: "all"
};

let logsList = null;
let filterSectionSelect = null;
let filterActionSelect = null;
let filterUserSelect = null;
let filterSummaryEl = null;
let filterResetBtn = null;
let logDetailModal = null;
let logDetailTitle = null;
let logDetailMeta = null;
let logDetailList = null;

export async function logAction(action, targetType, targetName, details = "", changes = []) {
  if (!state.currentUser) return;
  try {
    const entry = {
      createdAt: serverTimestamp(),
      userEmail: state.currentUser.email,
      action,
      targetType,
      targetName: targetName || "",
      details: details || "",
      changes: Array.isArray(changes) ? changes : []
    };
    await addDoc(collection(db, getCollectionName("log")), entry);
  } catch (err) {
    console.warn("Zápis do historie změn se nezdařil:", err);
  }
}

function isLogFilterActive() {
  return (
    logFilters.section !== "all" ||
    logFilters.action !== "all" ||
    logFilters.user !== "all"
  );
}

function getFilteredLogs() {
  return state.cachedLogs.filter((item) => {
    if (logFilters.section !== "all" && item.targetType !== logFilters.section) return false;
    if (logFilters.action !== "all" && item.action !== logFilters.action) return false;
    if (logFilters.user !== "all" && (item.userEmail || "").trim().toLowerCase() !== logFilters.user) return false;
    return true;
  });
}

async function fetchNextLogsBatch(batchSize) {
  if (activeBatchPromise) {
    await activeBatchPromise;
    return;
  }
  if (!hasMoreToFetch) return;

  activeBatchPromise = (async () => {
    const collRef = collection(db, getCollectionName("log"));
    const q = lastVisibleLogDoc
      ? query(collRef, orderBy("createdAt", "desc"), startAfter(lastVisibleLogDoc), limit(batchSize))
      : query(collRef, orderBy("createdAt", "desc"), limit(batchSize));

    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      hasMoreToFetch = false;
      return;
    }

    lastVisibleLogDoc = snapshot.docs[snapshot.docs.length - 1];
    const newItems = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    const existingIds = new Set(state.cachedLogs.map((l) => l.id));
    state.cachedLogs = [...state.cachedLogs, ...newItems.filter((item) => !existingIds.has(item.id))];

    if (snapshot.docs.length < batchSize) {
      hasMoreToFetch = false;
    }
  })();

  try {
    await activeBatchPromise;
  } finally {
    activeBatchPromise = null;
  }
}

async function ensureEnoughMatchingLogs({ resetLimit = false, showLoading = true } = {}) {
  if (!logsList) return;
  const seq = ++activeLoadSeq;
  if (resetLimit) {
    visibleLimit = LOGS_PAGE_SIZE;
  }

  const getMatchingCount = () => (isLogFilterActive() ? getFilteredLogs().length : state.cachedLogs.length);
  const needsFetch = () => hasMoreToFetch && getMatchingCount() < visibleLimit;

  if (needsFetch()) {
    if (showLoading) {
      const loadingMsg = isLogFilterActive() ? "Načítám odpovídající záznamy…" : "Načítám historii změn…";
      logsList.innerHTML = `<p class="meta" style="padding:.5rem 1rem; margin:0;">${loadingMsg}</p>`;
    } else {
      const loadMoreBtn = document.getElementById("load-more-logs-btn");
      if (loadMoreBtn) {
        loadMoreBtn.disabled = true;
        loadMoreBtn.textContent = "Načítám další…";
      }
    }
  }

  try {
    while (needsFetch()) {
      const batchSize = isLogFilterActive() ? LOGS_FILTER_BATCH_SIZE : LOGS_PAGE_SIZE;
      await fetchNextLogsBatch(batchSize);
      if (seq !== activeLoadSeq) return;
    }
    if (seq !== activeLoadSeq) return;
    renderLogs();
  } catch (err) {
    if (seq !== activeLoadSeq) return;
    console.error(err);
    if (state.cachedLogs.length === 0) {
      logsList.innerHTML = `<p class="meta error" style="padding:.5rem 1rem; margin:0;">Chyba při načítání historie změn: ${escapeHtml(err.message)}</p>`;
    } else {
      alert("Nepodařilo se načíst další záznamy: " + err.message);
      renderLogs();
    }
  }
}

export async function loadLogs() {
  if (!logsList) return;
  state.cachedLogs = [];
  lastVisibleLogDoc = null;
  hasMoreToFetch = true;
  await ensureEnoughMatchingLogs({ resetLimit: true, showLoading: true });
}

function syncLogUserFilterOptions() {
  if (!filterUserSelect) return;

  const emails = new Set();
  state.cachedAdmins.forEach((adm) => {
    const email = (adm.email || adm.id || "").trim().toLowerCase();
    if (email) emails.add(email);
  });
  state.cachedLogs.forEach((item) => {
    const email = (item.userEmail || "").trim().toLowerCase();
    if (email) emails.add(email);
  });
  if (logFilters.user !== "all") {
    emails.add(logFilters.user);
  }

  const sortedEmails = Array.from(emails).sort((a, b) =>
    getAdminDisplayName(a).localeCompare(getAdminDisplayName(b), "cs")
  );

  const defaultOption = document.createElement("option");
  defaultOption.value = "all";
  defaultOption.textContent = "Všichni správci";

  const options = [
    defaultOption,
    ...sortedEmails.map((email) => {
      const opt = document.createElement("option");
      opt.value = email;
      opt.textContent = getAdminDisplayName(email);
      return opt;
    })
  ];

  filterUserSelect.replaceChildren(...options);
  filterUserSelect.value = logFilters.user;
}

function syncLogFilterControls(shownCount, matchingTotalCount) {
  if (filterSectionSelect) filterSectionSelect.value = logFilters.section;
  if (filterActionSelect) filterActionSelect.value = logFilters.action;
  if (filterUserSelect) filterUserSelect.value = logFilters.user;

  const active = isLogFilterActive();
  if (filterSummaryEl) {
    if (active) {
      if (matchingTotalCount === 0) {
        filterSummaryEl.textContent = "0 záznamů";
      } else if (hasMoreToFetch) {
        filterSummaryEl.textContent = `Zobrazeno ${shownCount} odpovídajících`;
      } else {
        filterSummaryEl.textContent = `Zobrazeno ${shownCount} z ${matchingTotalCount}`;
      }
      filterSummaryEl.hidden = false;
    } else {
      filterSummaryEl.hidden = true;
    }
  }
  if (filterResetBtn) {
    filterResetBtn.hidden = !active;
  }
}

export function renderLogs() {
  if (!logsList) return;

  syncLogUserFilterOptions();

  const allMatching = getFilteredLogs();
  const shownLogs = allMatching.slice(0, visibleLimit);
  const filterActive = isLogFilterActive();
  const canLoadMore = shownLogs.length === visibleLimit && (allMatching.length > visibleLimit || hasMoreToFetch);

  syncLogFilterControls(shownLogs.length, allMatching.length);

  if (!shownLogs.length) {
    const emptyText = filterActive
      ? "Zvoleným filtrům neodpovídá žádný záznam."
      : "Zatím zde nejsou žádné záznamy o provedených změnách.";
    logsList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">${emptyText}</p>`;
    return;
  }

  const paginationFooterHtml = `
    <div style="display:flex; justify-content:center; align-items:center; padding:.65rem 1rem; border-top:1px solid var(--line); background:var(--white);">
      ${canLoadMore ? `
        <button type="button" class="btn secondary btn-sm" id="load-more-logs-btn">Načíst dalších 10 záznamů</button>
      ` : `
        <span class="meta" style="font-size:.8rem;">${filterActive ? `Zobrazeno všech ${shownLogs.length} odpovídajících záznamů` : `Zobrazeno všech ${shownLogs.length} záznamů`}</span>
      `}
    </div>
  `;

  const canDeleteLog = isCurrentUserSuperadmin();

  const actionBadges = {
    create: `<span class="badge-log badge-log--create">+ Přidáno</span>`,
    update: `<span class="badge-log badge-log--update">✎ Upraveno</span>`,
    delete: `<span class="badge-log badge-log--delete">✕ Smazáno</span>`
  };

  const targetTypeLabels = {
    akce: "Akce",
    vedeni: "Vedení",
    admin: "Správci",
    oznameni: "Oznámení",
    system: "Systém"
  };

  const rowsHtml = shownLogs.map((item) => {
    const badge = actionBadges[item.action] || `<span class="badge-log">${escapeHtml(item.action)}</span>`;
    const section = targetTypeLabels[item.targetType] || escapeHtml(item.targetType || "–");

    let detailHtml = "";
    if (Array.isArray(item.changes) && item.changes.length > 0) {
      if (item.changes.length === 1) {
        detailHtml = `<div class="admin-cell-sub">${escapeHtml(item.changes[0])}</div>`;
      } else {
        detailHtml = `
          <div class="admin-cell-sub">
            <span>${escapeHtml(item.changes[0])}</span>
            <button type="button" class="btn-log-detail" data-show-log-changes="${escapeHtml(item.id)}" title="Zobrazit všech ${item.changes.length} změn">
              +${item.changes.length - 1} další (zobrazit detail)
            </button>
          </div>
        `;
      }
    } else if (item.details) {
      detailHtml = `<div class="admin-cell-sub">${escapeHtml(item.details)}</div>`;
    }

    const deleteCellHtml = canDeleteLog
      ? `<td class="admin-table-actions">
           <button type="button" class="btn danger btn-sm" data-delete-log="${escapeHtml(item.id)}" title="Smazat záznam z historie">Smazat</button>
         </td>`
      : "";

    return `
      <tr>
        <td style="white-space: nowrap;">
          <span class="admin-cell-main">${formatTimestamp(item.createdAt)}</span>
        </td>
        <td style="white-space: nowrap;">
          <span class="admin-cell-main" title="${escapeHtml(item.userEmail || "")}">${escapeHtml(getAdminDisplayName(item.userEmail))}</span>
        </td>
        <td style="white-space: nowrap;">
          ${badge}
        </td>
        <td style="white-space: nowrap;">
          <span class="meta">${section}</span>
        </td>
        <td>
          <div class="admin-cell-main"><strong>${escapeHtml(item.targetName || "–")}</strong></div>
          ${detailHtml}
        </td>
        ${deleteCellHtml}
      </tr>
    `;
  }).join("");

  const mobileCardsHtml = shownLogs.map((item) => {
    const badge = actionBadges[item.action] || `<span class="badge-log">${escapeHtml(item.action)}</span>`;
    const section = targetTypeLabels[item.targetType] || escapeHtml(item.targetType || "–");

    let detailHtml = "";
    if (Array.isArray(item.changes) && item.changes.length > 0) {
      if (item.changes.length === 1) {
        detailHtml = `<div class="admin-mobile-card__sub">${escapeHtml(item.changes[0])}</div>`;
      } else {
        detailHtml = `
          <div class="admin-mobile-card__sub">
            <span>${escapeHtml(item.changes[0])}</span>
            <button type="button" class="btn-log-detail" data-show-log-changes="${escapeHtml(item.id)}" title="Zobrazit všech ${item.changes.length} změn">
              +${item.changes.length - 1} další
            </button>
          </div>
        `;
      }
    } else if (item.details) {
      detailHtml = `<div class="admin-mobile-card__sub">${escapeHtml(item.details)}</div>`;
    }

    const mobileDeleteHtml = canDeleteLog
      ? `<div class="admin-mobile-card__actions">
           <button type="button" class="btn danger btn-sm" data-delete-log="${escapeHtml(item.id)}">Smazat</button>
         </div>`
      : "";

    return `
      <article class="admin-mobile-card">
        <div class="admin-mobile-card__meta-row">
          <span>${badge} <span class="meta" style="margin-left:.25rem;">${section}</span></span>
          <span>${formatTimestamp(item.createdAt)}</span>
        </div>
        <div class="admin-mobile-card__info">
          <div class="admin-mobile-card__title">${escapeHtml(item.targetName || "–")}</div>
          ${detailHtml}
          <div class="admin-mobile-card__sub">Provedl/a: <span title="${escapeHtml(item.userEmail || "")}">${escapeHtml(getAdminDisplayName(item.userEmail))}</span></div>
        </div>
        ${mobileDeleteHtml}
      </article>
    `;
  }).join("");

  logsList.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table admin-table--log">
        <colgroup>
          <col style="width: 9.5rem;">
          <col style="width: 9rem;">
          <col style="width: 6.5rem;">
          <col style="width: 5.5rem;">
          <col>
          ${canDeleteLog ? `<col style="width: 5.5rem;">` : ""}
        </colgroup>
        <thead>
          <tr>
            <th>Datum a čas</th>
            <th>Kdo</th>
            <th>Akce</th>
            <th>Sekce</th>
            <th>Položka a detaily</th>
            ${canDeleteLog ? `<th class="admin-table-actions">Smazat</th>` : ""}
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
    <div class="admin-mobile-list">
      ${mobileCardsHtml}
    </div>
    ${paginationFooterHtml}
  `;
}

async function deleteLogEntry(logItem) {
  if (!isCurrentUserSuperadmin() || !logItem) return;

  const targetTypeLabels = { akce: "Akce", vedeni: "Vedení", admin: "Správci" };
  const section = targetTypeLabels[logItem.targetType] || logItem.targetType || "–";
  const confirmed = await confirmAction(
    "Smazat záznam z historie?",
    `Opravdu chcete trvale odstranit záznam z ${formatTimestamp(logItem.createdAt)} (${section}: ${logItem.targetName || "–"})? Tuto operaci nelze vrátit zpět.`
  );
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, getCollectionName("log"), logItem.id));
    if (lastVisibleLogDoc?.id === logItem.id) {
      await loadLogs();
    } else {
      state.cachedLogs = state.cachedLogs.filter((l) => l.id !== logItem.id);
      await ensureEnoughMatchingLogs({ resetLimit: false, showLoading: false });
    }
  } catch (err) {
    console.error("Chyba při mazání záznamu z historie:", err);
    alert("Nepodařilo se smazat záznam z historie: " + err.message);
  }
}

function showLogDetail(logItem) {
  if (!logDetailModal || !logItem) return;
  const targetLabelMap = {
    akce: "akce",
    vedeni: "vedoucího",
    admin: "správce",
    oznameni: "oznámení",
    system: "systému"
  };
  const targetLabel = targetLabelMap[logItem.targetType] || "položky";
  if (logDetailTitle) {
    logDetailTitle.textContent = `Změny u ${targetLabel} „${logItem.targetName || ""}“`;
  }
  if (logDetailMeta) {
    const userDisplay = getAdminDisplayFullName(logItem.userEmail);
    logDetailMeta.textContent = `${formatTimestamp(logItem.createdAt)} · provedl/a ${userDisplay}`;
  }
  if (logDetailList) {
    const list = Array.isArray(logItem.changes) && logItem.changes.length > 0
      ? logItem.changes
      : (logItem.details ? [logItem.details] : ["Žádné podrobnosti k dispozici."]);
    logDetailList.innerHTML = list.map((c) => `<li>${escapeHtml(c)}</li>`).join("");
  }
  openModal(logDetailModal);
}

export function initLogs() {
  logsList = document.getElementById("logs-list");
  filterSectionSelect = document.getElementById("filter-log-section");
  filterActionSelect = document.getElementById("filter-log-action");
  filterUserSelect = document.getElementById("filter-log-user");
  filterSummaryEl = document.getElementById("filter-log-summary");
  filterResetBtn = document.getElementById("filter-log-reset");
  logDetailModal = document.getElementById("log-detail-modal");
  logDetailTitle = document.getElementById("log-detail-title");
  logDetailMeta = document.getElementById("log-detail-meta");
  logDetailList = document.getElementById("log-detail-list");

  filterSectionSelect?.addEventListener("change", (e) => {
    logFilters.section = e.target.value || "all";
    ensureEnoughMatchingLogs({ resetLimit: true, showLoading: true });
  });

  filterActionSelect?.addEventListener("change", (e) => {
    logFilters.action = e.target.value || "all";
    ensureEnoughMatchingLogs({ resetLimit: true, showLoading: true });
  });

  filterUserSelect?.addEventListener("change", (e) => {
    logFilters.user = e.target.value || "all";
    ensureEnoughMatchingLogs({ resetLimit: true, showLoading: true });
  });

  filterResetBtn?.addEventListener("click", () => {
    logFilters.section = "all";
    logFilters.action = "all";
    logFilters.user = "all";
    ensureEnoughMatchingLogs({ resetLimit: true, showLoading: true });
  });

  document.getElementById("refresh-log-btn")?.addEventListener("click", () => loadLogs());
  document.getElementById("close-log-detail-modal-btn")?.addEventListener("click", () => closeModal(logDetailModal));
  document.getElementById("close-log-detail-btn")?.addEventListener("click", () => closeModal(logDetailModal));

  logsList?.addEventListener("click", async (e) => {
    const moreBtn = e.target.closest("#load-more-logs-btn");
    const detailBtn = e.target.closest("[data-show-log-changes]");
    const deleteBtn = e.target.closest("[data-delete-log]");

    if (moreBtn) {
      visibleLimit += LOGS_PAGE_SIZE;
      await ensureEnoughMatchingLogs({ resetLimit: false, showLoading: false });
    } else if (detailBtn) {
      const logItem = state.cachedLogs.find((l) => l.id === detailBtn.dataset.showLogChanges);
      if (logItem) showLogDetail(logItem);
    } else if (deleteBtn) {
      const logItem = state.cachedLogs.find((l) => l.id === deleteBtn.dataset.deleteLog);
      if (logItem) await deleteLogEntry(logItem);
    }
  });
}
