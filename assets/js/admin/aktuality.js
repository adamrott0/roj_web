import { db, getCollectionName } from "../firebase-config.js";
import {
  collection, doc, getDocs, addDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  escapeHtml, normalizeSearchText, formatTimestamp, getTodayIso, isValidHttpUrl
} from "../utils.js";
import { openModal, closeModal } from "../lightbox.js";
import { state, getAdminDisplayName, getAdminDisplayFullName } from "./stav.js";
import { confirmAction, openItemDetailModal } from "./dialogy.js";
import { logAction } from "./historie.js";

/**
 * Sekce Aktuality (CRUD, filtry, rychlé předvolby expirace, dvojité potvrzení při prázdném datu, mobilní detail).
 */

let editingNews = null;
const newsFilters = {
  period: "all",
  visibility: "all",
  importance: "all",
  search: ""
};

let newsList = null;
let countAktuality = null;
let filterPeriodBtns = [];
let filterVisibilityBtns = [];
let filterImportanceBtns = [];
let filterSearchInput = null;
let filterSummaryEl = null;
let filterResetBtn = null;

let newsModal = null;
let newsForm = null;
let newsModalTitle = null;
let newsSubmitBtn = null;
let newsFormStatus = null;

let newsTitleInput = null;
let newsBodyInput = null;
let newsExpiresAtInput = null;
let newsLinkTextInput = null;
let newsLinkUrlInput = null;
let newsImportantCheckbox = null;
let newsHideCheckbox = null;

function getCreatedAtMs(item) {
  const ts = item?.createdAt;
  if (!ts) return 0;
  if (typeof ts.toDate === "function") {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? 0 : ts.getTime();
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function formatIsoDate(iso) {
  if (!iso) return "";
  const parts = String(iso).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return String(iso);
  return `${parts[2]}. ${parts[1]}. ${parts[0]}`;
}

function formatCzechDateFromTs(ts) {
  const ms = getCreatedAtMs({ createdAt: ts });
  if (!ms) return "–";
  const d = new Date(ms);
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

function isNewsArchived(item, todayIso) {
  return Boolean(item?.expiresAt && item.expiresAt < todayIso);
}

function truncateText(text, maxLen = 110) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trimEnd()}…`;
}

function sortNewsForAdmin(items, todayIso) {
  return [...items].sort((a, b) => {
    const aArch = isNewsArchived(a, todayIso);
    const bArch = isNewsArchived(b, todayIso);
    if (aArch !== bArch) return aArch ? 1 : -1;
    if (!aArch) {
      const impDiff = Number(Boolean(b.important)) - Number(Boolean(a.important));
      if (impDiff !== 0) return impDiff;
    }
    return getCreatedAtMs(b) - getCreatedAtMs(a);
  });
}

export async function loadNews() {
  if (!newsList) return;
  newsList.textContent = "Načítám aktuality…";
  const collRef = collection(db, getCollectionName("aktuality"));
  try {
    let snapshot;
    try {
      snapshot = await getDocs(query(collRef, orderBy("createdAt", "desc")));
    } catch {
      snapshot = await getDocs(collRef);
    }
    state.cachedNews = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (countAktuality) countAktuality.textContent = state.cachedNews.length;
    renderNews();
  } catch (err) {
    console.error(err);
    newsList.textContent = "Chyba při načítání aktualit: " + err.message;
  }
}

function isNewsFilterActive() {
  return (
    newsFilters.period !== "all" ||
    newsFilters.visibility !== "all" ||
    newsFilters.importance !== "all" ||
    newsFilters.search !== ""
  );
}

function syncNewsFilterControls(filteredCount, totalCount) {
  filterPeriodBtns.forEach((btn) => {
    const active = btn.dataset.newsPeriod === newsFilters.period;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  filterVisibilityBtns.forEach((btn) => {
    const active = btn.dataset.newsVisibility === newsFilters.visibility;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  filterImportanceBtns.forEach((btn) => {
    const active = btn.dataset.newsImportance === newsFilters.importance;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  if (filterSearchInput && filterSearchInput.value !== newsFilters.search) {
    filterSearchInput.value = newsFilters.search;
  }

  const active = isNewsFilterActive();
  if (filterSummaryEl) {
    if (active && totalCount > 0) {
      filterSummaryEl.textContent = `Zobrazeno ${filteredCount} z ${totalCount}`;
      filterSummaryEl.hidden = false;
    } else {
      filterSummaryEl.hidden = true;
    }
  }
  if (filterResetBtn) {
    filterResetBtn.hidden = !active;
  }
}

export function renderNews() {
  if (!newsList) return;
  const totalCount = state.cachedNews.length;
  const todayIso = getTodayIso();

  if (!totalCount) {
    syncNewsFilterControls(0, 0);
    newsList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zatím nejsou přidané žádné aktuality.</p>`;
    return;
  }

  const filterActive = isNewsFilterActive();
  const searchNorm = normalizeSearchText(newsFilters.search);

  const filteredItems = sortNewsForAdmin(
    state.cachedNews.filter((item) => {
      const archived = isNewsArchived(item, todayIso);
      if (newsFilters.period === "active" && archived) return false;
      if (newsFilters.period === "archived" && !archived) return false;
      if (newsFilters.visibility === "visible" && item.hide) return false;
      if (newsFilters.visibility === "hidden" && !item.hide) return false;
      if (newsFilters.importance === "important" && !item.important) return false;
      if (newsFilters.importance === "normal" && item.important) return false;
      if (searchNorm) {
        const matchesTitle = normalizeSearchText(item.title).includes(searchNorm);
        const matchesBody = normalizeSearchText(item.body).includes(searchNorm);
        const matchesLinkText = normalizeSearchText(item.linkText).includes(searchNorm);
        const matchesLinkUrl = normalizeSearchText(item.linkUrl).includes(searchNorm);
        if (!matchesTitle && !matchesBody && !matchesLinkText && !matchesLinkUrl) {
          return false;
        }
      }
      return true;
    }),
    todayIso
  );

  syncNewsFilterControls(filteredItems.length, totalCount);

  if (!filteredItems.length && filterActive) {
    newsList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zvoleným filtrům neodpovídá žádná aktualita.</p>`;
    return;
  }

  const rowsHtml = filteredItems.map((item) => {
    const rowClasses = [];
    if (item.hide) rowClasses.push("admin-row-hidden");
    if (item.important) rowClasses.push("admin-row-important");

    const hiddenBadge = item.hide
      ? `<span class="badge-hidden" style="margin-left:.35rem;">Skryto</span>`
      : "";

    const safeLink = isValidHttpUrl(item.linkUrl);
    const linkSubHtml = safeLink
      ? `<div class="admin-cell-sub">Odkaz: <a class="admin-news-link" href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml((item.linkText || "").trim() || safeLink)}</a></div>`
      : "";

    const expiresHtml = item.expiresAt
      ? `<span class="admin-cell-main">${escapeHtml(formatIsoDate(item.expiresAt))}</span>`
      : `<span class="meta">Bez omezení</span>`;

    const lastEditTs = item.editedAt || item.createdAt;
    const lastEditBy = item.editedBy || item.createdBy || "";
    const lastEditTitle = lastEditBy ? ` title="${escapeHtml(lastEditBy)}"` : "";

    return `
      <tr class="${rowClasses.join(" ")}">
        <td>
          <div class="admin-cell-main"><strong>${escapeHtml(item.title || "–")}</strong>${hiddenBadge}</div>
          <div class="admin-cell-sub">${escapeHtml(truncateText(item.body, 110))}</div>
          ${linkSubHtml}
        </td>
        <td style="white-space:nowrap;">
          <span class="admin-cell-main">${escapeHtml(formatCzechDateFromTs(item.createdAt))}</span>
        </td>
        <td style="white-space:nowrap;">
          ${expiresHtml}
        </td>
        <td class="admin-table-actions">
          <button type="button" class="btn secondary btn-sm" data-edit-news="${escapeHtml(item.id)}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-news="${escapeHtml(item.id)}">Smazat</button>
        </td>
        <td style="white-space: nowrap;">
          <div class="admin-cell-main"${lastEditTitle}>${escapeHtml(getAdminDisplayName(lastEditBy))}</div>
          <div class="admin-cell-sub">${formatTimestamp(lastEditTs)}</div>
        </td>
      </tr>
    `;
  }).join("");

  const mobileCardsHtml = filteredItems.map((item) => {
    const cardClasses = ["admin-mobile-card"];
    if (item.hide) cardClasses.push("admin-row-hidden");
    if (item.important) cardClasses.push("admin-row-important");

    const hiddenBadge = item.hide ? `<span class="badge-hidden">Skryto</span>` : "";
    const safeLink = isValidHttpUrl(item.linkUrl);
    const linkSubHtml = safeLink
      ? `<div class="admin-mobile-card__sub">Odkaz: <a class="admin-news-link" href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml((item.linkText || "").trim() || safeLink)}</a></div>`
      : "";

    const expiresText = item.expiresAt
      ? `Do ${formatIsoDate(item.expiresAt)}`
      : "Bez omezení";

    return `
      <article class="${cardClasses.join(" ")}">
        <div class="admin-mobile-card__meta-row">
          <span>${hiddenBadge || `<span class="meta">${escapeHtml(formatCzechDateFromTs(item.createdAt))}</span>`}</span>
          <span>${escapeHtml(expiresText)}</span>
        </div>
        <div class="admin-mobile-card__info">
          <div class="admin-mobile-card__title">${escapeHtml(item.title || "–")}</div>
          <div class="admin-mobile-card__sub">${escapeHtml(truncateText(item.body, 95))}</div>
          ${linkSubHtml}
        </div>
        <div class="admin-mobile-card__actions">
          <button type="button" class="btn secondary btn-sm" data-detail-news="${escapeHtml(item.id)}">Detail</button>
          <button type="button" class="btn secondary btn-sm" data-edit-news="${escapeHtml(item.id)}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-news="${escapeHtml(item.id)}">Smazat</button>
        </div>
      </article>
    `;
  }).join("");

  newsList.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table admin-table--news">
        <colgroup>
          <col>
          <col style="width: 7rem;">
          <col style="width: 7.5rem;">
          <col style="width: 9.5rem;">
          <col style="width: 9.5rem;">
        </colgroup>
        <thead>
          <tr>
            <th>Nadpis a text</th>
            <th>Zveřejněno</th>
            <th>Zobrazovat do</th>
            <th class="admin-table-actions">Akce</th>
            <th>Poslední úprava</th>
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
  `;
}

function setFormStatus(msg, isError = false) {
  if (!newsFormStatus) return;
  newsFormStatus.textContent = msg;
  newsFormStatus.classList.toggle("error", Boolean(isError));
}

function openNewsModal(item = null) {
  editingNews = item;
  if (!newsForm || !newsModal) return;

  newsForm.reset();
  setFormStatus("");

  if (item) {
    if (newsModalTitle) newsModalTitle.textContent = "Upravit aktualitu";
    if (newsSubmitBtn) newsSubmitBtn.textContent = "Uložit změny";
    if (newsTitleInput) newsTitleInput.value = item.title || "";
    if (newsBodyInput) newsBodyInput.value = item.body || "";
    if (newsExpiresAtInput) newsExpiresAtInput.value = item.expiresAt || "";
    if (newsLinkTextInput) newsLinkTextInput.value = item.linkText || "";
    if (newsLinkUrlInput) newsLinkUrlInput.value = item.linkUrl || "";
    if (newsImportantCheckbox) newsImportantCheckbox.checked = Boolean(item.important);
    if (newsHideCheckbox) newsHideCheckbox.checked = Boolean(item.hide);
  } else {
    if (newsModalTitle) newsModalTitle.textContent = "Přidat aktualitu";
    if (newsSubmitBtn) newsSubmitBtn.textContent = "Uložit aktualitu";
  }

  openModal(newsModal);
  newsTitleInput?.focus();
}

function openNewsDetail(item) {
  if (!item) return;
  const archived = isNewsArchived(item, getTodayIso());
  const safeLink = isValidHttpUrl(item.linkUrl);
  const lastEditTs = item.editedAt || item.createdAt;
  const lastEditBy = item.editedBy || item.createdBy || "";

  const statusParts = [];
  statusParts.push(archived ? "V archivu" : "Aktivní");
  statusParts.push(item.important ? "Důležitá" : "Normální");
  statusParts.push(item.hide ? "Skrytá na webu" : "Viditelná na webu");

  const bodyHtml = `
    <dl class="admin-detail-dl">
      <dt>Stav</dt>
      <dd>${escapeHtml(statusParts.join(" · "))}</dd>
      <dt>Text</dt>
      <dd style="white-space:pre-line;">${escapeHtml(item.body || "–")}</dd>
      <dt>Zveřejněno</dt>
      <dd>${escapeHtml(formatCzechDateFromTs(item.createdAt))}</dd>
      <dt>Zobrazovat do</dt>
      <dd>${escapeHtml(item.expiresAt ? formatIsoDate(item.expiresAt) : "Bez omezení")}</dd>
      ${safeLink ? `
      <dt>Odkaz</dt>
      <dd><a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml((item.linkText || "").trim() || safeLink)}</a></dd>` : ""}
      <dt>Poslední úprava</dt>
      <dd>${escapeHtml(formatTimestamp(lastEditTs))} · ${escapeHtml(getAdminDisplayFullName(lastEditBy))}</dd>
    </dl>
  `;

  openItemDetailModal({
    title: item.title || "Aktualita",
    bodyHtml,
    onEdit: () => openNewsModal(item),
    onDelete: () => handleDeleteNews(item)
  });
}

async function handleDeleteNews(item) {
  if (!item) return;
  const confirmed = await confirmAction(
    "Smazat aktualitu?",
    `Opravdu chceš trvale smazat aktualitu „${item.title || ""}“? Tuto operaci nelze vrátit zpět.`
  );
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, getCollectionName("aktuality"), item.id));
    await logAction(
      "delete",
      "aktuality",
      item.title || "Aktualita",
      "Smazána aktualita",
      [`Smazáno: ${item.title || "–"}`]
    );
    await loadNews();
  } catch (err) {
    console.error("Chyba při mazání aktuality:", err);
    alert("Nepodařilo se smazat aktualitu: " + err.message);
  }
}

function buildNewsChanges(prev, next) {
  const changes = [];
  if ((prev.title || "") !== next.title) {
    changes.push(`Nadpis: „${prev.title || ""}“ → „${next.title}“`);
  }
  if ((prev.body || "") !== next.body) {
    changes.push("Upraven text aktuality");
  }
  if ((prev.expiresAt || "") !== next.expiresAt) {
    const oldVal = prev.expiresAt ? formatIsoDate(prev.expiresAt) : "bez omezení";
    const newVal = next.expiresAt ? formatIsoDate(next.expiresAt) : "bez omezení";
    changes.push(`Zobrazovat do: ${oldVal} → ${newVal}`);
  }
  if ((prev.linkUrl || "") !== next.linkUrl) {
    changes.push(`URL odkazu: ${prev.linkUrl || "–"} → ${next.linkUrl || "–"}`);
  }
  if ((prev.linkText || "") !== next.linkText) {
    changes.push(`Text odkazu: ${prev.linkText || "–"} → ${next.linkText || "–"}`);
  }
  if (Boolean(prev.important) !== next.important) {
    changes.push(`Důležitost: ${prev.important ? "Důležitá" : "Normální"} → ${next.important ? "Důležitá" : "Normální"}`);
  }
  if (Boolean(prev.hide) !== next.hide) {
    changes.push(`Viditelnost: ${prev.hide ? "Skryto" : "Viditelné"} → ${next.hide ? "Skryto" : "Viditelné"}`);
  }
  return changes;
}

async function handleNewsSubmit(e) {
  e.preventDefault();
  if (!newsForm) return;

  const title = (newsTitleInput?.value || "").trim();
  const body = (newsBodyInput?.value || "").trim();
  const expiresAt = (newsExpiresAtInput?.value || "").trim();
  const rawLinkText = (newsLinkTextInput?.value || "").trim();
  const rawLinkUrl = (newsLinkUrlInput?.value || "").trim();
  const important = Boolean(newsImportantCheckbox?.checked);
  const hide = Boolean(newsHideCheckbox?.checked);

  if (!title || !body) {
    setFormStatus("Vyplň prosím nadpis i text aktuality.", true);
    return;
  }

  let linkUrl = "";
  if (rawLinkUrl) {
    linkUrl = isValidHttpUrl(rawLinkUrl);
    if (!linkUrl) {
      setFormStatus("URL odkazu musí začínat na http:// nebo https://.", true);
      newsLinkUrlInput?.focus();
      return;
    }
  } else if (rawLinkText) {
    setFormStatus("Pokud vyplníš text odkazu, zadej prosím i jeho URL.", true);
    newsLinkUrlInput?.focus();
    return;
  }

  // Dvojité potvrzení při nevyplněném datu vypršení
  if (!expiresAt) {
    const proceed = await confirmAction(
      "Uložit bez data vypršení?",
      "Nevyplnil/a jsi datum, kdy má aktualita zmizet z úvodní stránky. Zůstane tam natrvalo, dokud ji později ručně nesmažeš nebo neskryješ. Chceš ji přesto uložit?",
      { confirmLabel: "Uložit bez data", confirmVariant: "primary" }
    );
    if (!proceed) return;
  }

  if (newsSubmitBtn) newsSubmitBtn.disabled = true;
  setFormStatus("Ukládám…");

  const payload = {
    title,
    body,
    important,
    expiresAt,
    linkText: linkUrl ? rawLinkText : "",
    linkUrl,
    hide,
    editedAt: serverTimestamp(),
    editedBy: state.currentUser?.email || ""
  };

  try {
    if (editingNews) {
      const changes = buildNewsChanges(editingNews, payload);
      await updateDoc(doc(db, getCollectionName("aktuality"), editingNews.id), payload);
      await logAction(
        "update",
        "aktuality",
        title,
        changes.length ? `Upraveno (${changes.length} změn)` : "Uloženo beze změny",
        changes
      );
    } else {
      await addDoc(collection(db, getCollectionName("aktuality")), {
        ...payload,
        createdAt: serverTimestamp(),
        createdBy: state.currentUser?.email || ""
      });
      const details = [];
      if (important) details.push("Označena jako důležitá");
      details.push(expiresAt ? `Zobrazovat do: ${formatIsoDate(expiresAt)}` : "Bez data vypršení");
      if (hide) details.push("Skryto na webu");
      if (linkUrl) details.push(`Odkaz: ${rawLinkText || linkUrl}`);
      await logAction("create", "aktuality", title, "Přidána nová aktualita", details);
    }

    closeModal(newsModal);
    await loadNews();
  } catch (err) {
    console.error("Chyba při ukládání aktuality:", err);
    setFormStatus("Chyba při ukládání: " + err.message, true);
  } finally {
    if (newsSubmitBtn) newsSubmitBtn.disabled = false;
  }
}

export function initNews() {
  newsList = document.getElementById("news-list");
  countAktuality = document.getElementById("count-aktuality");
  filterPeriodBtns = Array.from(document.querySelectorAll("[data-news-period]"));
  filterVisibilityBtns = Array.from(document.querySelectorAll("[data-news-visibility]"));
  filterImportanceBtns = Array.from(document.querySelectorAll("[data-news-importance]"));
  filterSearchInput = document.getElementById("filter-news-search");
  filterSummaryEl = document.getElementById("filter-news-summary");
  filterResetBtn = document.getElementById("filter-news-reset");

  newsModal = document.getElementById("news-modal");
  newsForm = document.getElementById("news-form");
  newsModalTitle = document.getElementById("news-modal-title");
  newsSubmitBtn = document.getElementById("news-submit-btn");
  newsFormStatus = document.getElementById("news-form-status");

  newsTitleInput = document.getElementById("news-title");
  newsBodyInput = document.getElementById("news-body");
  newsExpiresAtInput = document.getElementById("news-expires-at");
  newsLinkTextInput = document.getElementById("news-link-text");
  newsLinkUrlInput = document.getElementById("news-link-url");
  newsImportantCheckbox = document.getElementById("news-important");
  newsHideCheckbox = document.getElementById("news-hide");

  document.getElementById("open-news-modal-btn")?.addEventListener("click", () => openNewsModal(null));
  document.getElementById("close-news-modal-btn")?.addEventListener("click", () => closeModal(newsModal));
  document.getElementById("news-cancel-btn")?.addEventListener("click", () => closeModal(newsModal));

  newsForm?.addEventListener("submit", handleNewsSubmit);

  filterPeriodBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.newsPeriod;
      newsFilters.period = newsFilters.period === val ? "all" : val;
      renderNews();
    });
  });

  filterVisibilityBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.newsVisibility;
      newsFilters.visibility = newsFilters.visibility === val ? "all" : val;
      renderNews();
    });
  });

  filterImportanceBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.newsImportance;
      newsFilters.importance = newsFilters.importance === val ? "all" : val;
      renderNews();
    });
  });

  filterSearchInput?.addEventListener("input", (e) => {
    newsFilters.search = e.target.value || "";
    renderNews();
  });

  filterResetBtn?.addEventListener("click", () => {
    newsFilters.period = "all";
    newsFilters.visibility = "all";
    newsFilters.importance = "all";
    newsFilters.search = "";
    renderNews();
  });

  newsList?.addEventListener("click", async (e) => {
    const detailBtn = e.target.closest("[data-detail-news]");
    const editBtn = e.target.closest("[data-edit-news]");
    const deleteBtn = e.target.closest("[data-delete-news]");

    if (detailBtn) {
      const item = state.cachedNews.find((n) => n.id === detailBtn.dataset.detailNews);
      if (item) openNewsDetail(item);
    } else if (editBtn) {
      const item = state.cachedNews.find((n) => n.id === editBtn.dataset.editNews);
      if (item) openNewsModal(item);
    } else if (deleteBtn) {
      const item = state.cachedNews.find((n) => n.id === deleteBtn.dataset.deleteNews);
      if (item) await handleDeleteNews(item);
    }
  });
}
