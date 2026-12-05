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
let lastVisibleLogDoc = null;
let hasMoreLogs = true;
let isLoadingLogs = false;

let logsList = null;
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

export async function loadLogs(append = false) {
  if (!logsList || isLoadingLogs) return;
  isLoadingLogs = true;

  if (!append) {
    state.cachedLogs = [];
    lastVisibleLogDoc = null;
    hasMoreLogs = true;
    logsList.innerHTML = `<p class="meta" style="padding:.5rem 1rem; margin:0;">Načítám historii změn…</p>`;
  } else {
    const loadMoreBtn = document.getElementById("load-more-logs-btn");
    if (loadMoreBtn) {
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = "Načítám další…";
    }
  }

  try {
    let q;
    const collRef = collection(db, getCollectionName("log"));
    if (append && lastVisibleLogDoc) {
      q = query(collRef, orderBy("createdAt", "desc"), startAfter(lastVisibleLogDoc), limit(LOGS_PAGE_SIZE));
    } else {
      q = query(collRef, orderBy("createdAt", "desc"), limit(LOGS_PAGE_SIZE));
    }

    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      hasMoreLogs = false;
    } else {
      lastVisibleLogDoc = snapshot.docs[snapshot.docs.length - 1];
      const newItems = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      state.cachedLogs = append ? [...state.cachedLogs, ...newItems] : newItems;
      if (snapshot.docs.length < LOGS_PAGE_SIZE) {
        hasMoreLogs = false;
      }
    }

    renderLogs();
  } catch (err) {
    console.error(err);
    if (!append) {
      logsList.innerHTML = `<p class="meta error" style="padding:.5rem 1rem; margin:0;">Chyba při načítání historie změn: ${escapeHtml(err.message)}</p>`;
    } else {
      alert("Nepodařilo se načíst další záznamy: " + err.message);
      renderLogs();
    }
  } finally {
    isLoadingLogs = false;
  }
}

export function renderLogs() {
  if (!logsList) return;
  if (!state.cachedLogs.length) {
    logsList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zatím zde nejsou žádné záznamy o provedených změnách.</p>`;
    return;
  }

  const canDeleteLog = isCurrentUserSuperadmin();

  const actionBadges = {
    create: `<span class="badge-log badge-log--create">+ Přidáno</span>`,
    update: `<span class="badge-log badge-log--update">✎ Upraveno</span>`,
    delete: `<span class="badge-log badge-log--delete">✕ Smazáno</span>`
  };

  const targetTypeLabels = {
    akce: "Akce",
    vedeni: "Vedení",
    admin: "Správci"
  };

  const rowsHtml = state.cachedLogs.map((item) => {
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
            <button type="button" class="btn-log-detail" data-show-log-changes="${item.id}" title="Zobrazit všech ${item.changes.length} změn">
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

  const mobileCardsHtml = state.cachedLogs.map((item) => {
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
            <button type="button" class="btn-log-detail" data-show-log-changes="${item.id}" title="Zobrazit všech ${item.changes.length} změn">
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
      <table class="admin-table">
        <thead>
          <tr>
            <th style="width: 9.5rem;">Datum a čas</th>
            <th style="width: 14rem;">Kdo</th>
            <th style="width: 7rem;">Akce</th>
            <th style="width: 6rem;">Sekce</th>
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
    <div style="display:flex; justify-content:center; align-items:center; padding:.65rem 1rem; border-top:1px solid var(--line); background:var(--white);">
      ${hasMoreLogs ? `
        <button type="button" class="btn secondary btn-sm" id="load-more-logs-btn">Načíst dalších 10 záznamů</button>
      ` : `
        <span class="meta" style="font-size:.8rem;">Zobrazeno všech ${state.cachedLogs.length} záznamů</span>
      `}
    </div>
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
      await loadLogs(false);
    } else {
      state.cachedLogs = state.cachedLogs.filter((l) => l.id !== logItem.id);
      renderLogs();
    }
  } catch (err) {
    console.error("Chyba při mazání záznamu z historie:", err);
    alert("Nepodařilo se smazat záznam z historie: " + err.message);
  }
}

function showLogDetail(logItem) {
  if (!logDetailModal || !logItem) return;
  const targetLabel = logItem.targetType === "akce" ? "akce" : (logItem.targetType === "vedeni" ? "vedoucího" : (logItem.targetType === "admin" ? "správce" : "položky"));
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
  logDetailModal = document.getElementById("log-detail-modal");
  logDetailTitle = document.getElementById("log-detail-title");
  logDetailMeta = document.getElementById("log-detail-meta");
  logDetailList = document.getElementById("log-detail-list");

  document.getElementById("refresh-log-btn")?.addEventListener("click", () => loadLogs());
  document.getElementById("close-log-detail-modal-btn")?.addEventListener("click", () => closeModal(logDetailModal));
  document.getElementById("close-log-detail-btn")?.addEventListener("click", () => closeModal(logDetailModal));

  logsList?.addEventListener("click", async (e) => {
    const moreBtn = e.target.closest("#load-more-logs-btn");
    const detailBtn = e.target.closest("[data-show-log-changes]");
    const deleteBtn = e.target.closest("[data-delete-log]");

    if (moreBtn) {
      await loadLogs(true);
    } else if (detailBtn) {
      const logItem = state.cachedLogs.find((l) => l.id === detailBtn.dataset.showLogChanges);
      if (logItem) showLogDetail(logItem);
    } else if (deleteBtn) {
      const logItem = state.cachedLogs.find((l) => l.id === deleteBtn.dataset.deleteLog);
      if (logItem) await deleteLogEntry(logItem);
    }
  });
}
