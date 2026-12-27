import { db, getCollectionName } from "./firebase-config.js";
import {
  collection, getDocs, query, orderBy
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  createElement, getTodayIso, isOfflineError, isValidHttpUrl
} from "./utils.js";

/**
 * Veřejná sekce Aktuality (blok na Úvodu a stránka /aktuality/).
 * - Aktivní = neskrytá a bez vypršení (nebo expiresAt >= dnešek, tj. včetně dne vypršení).
 * - V archivu = neskrytá s expiresAt < dnešek.
 * - Důležité aktuality mají pouze jemné barevné odlišení bez štítku „Důležité“.
 */

const CHEVRON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;
const SHARE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg>`;
const DOTS_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>`;
const HOME_NEWS_LIMIT = 3;

let newsPromise = null;
let highlightTimer = null;
let toastTimer = null;
let retryHomeOnOnline = false;
let retryArchiveOnOnline = false;
let dropdownListenersBound = false;

function getNewsPageUrl() {
  const { origin, hostname, pathname } = window.location;
  if (hostname.includes("github.io")) {
    const repoName = pathname.split("/")[1];
    return `${origin}/${repoName}/aktuality/`;
  }
  return `${origin}/aktuality/`;
}

function getNewsShareUrl(item) {
  return `${getNewsPageUrl()}#aktualita-${encodeURIComponent(item.id)}`;
}

function showNewsToast(message) {
  let toast = document.querySelector(".news-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "news-toast";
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

async function shareNewsItem(item) {
  const url = getNewsShareUrl(item);
  const title = (item.title || "Aktualita Oddíl ROJ").trim();
  const shareText = `ROJ ${title}`;

  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title,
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
    showNewsToast("Odkaz na aktualitu byl zkopírován ✓");
  } catch (err) {
    console.warn("Nepodařilo se zkopírovat odkaz na aktualitu:", err);
    showNewsToast("Odkaz se nepodařilo zkopírovat.");
  }
}

function openNewsDropdown(dropdown, dotsBtn) {
  if (dropdown._closeTimer) {
    clearTimeout(dropdown._closeTimer);
    dropdown._closeTimer = null;
  }
  dropdown.classList.remove("is-closing");
  dropdown.hidden = false;
  dotsBtn?.setAttribute("aria-expanded", "true");
}

function closeNewsDropdown(dropdown, dotsBtn) {
  if (dropdown.hidden || dropdown.classList.contains("is-closing")) return;
  dotsBtn?.setAttribute("aria-expanded", "false");
  dropdown.classList.add("is-closing");

  const finalize = () => {
    if (dropdown._closeTimer) {
      clearTimeout(dropdown._closeTimer);
      dropdown._closeTimer = null;
    }
    dropdown.hidden = true;
    dropdown.classList.remove("is-closing");
  };

  dropdown.addEventListener("animationend", finalize, { once: true });
  dropdown._closeTimer = setTimeout(finalize, 180);
}

function closeAllNewsDropdowns(exceptDropdown = null) {
  document.querySelectorAll(".news-card__dropdown").forEach((dd) => {
    if (dd === exceptDropdown) return;
    const btn = dd.closest(".news-card__more")?.querySelector(".news-dots-btn");
    closeNewsDropdown(dd, btn);
  });
}

function bindNewsDropdownGlobalListeners() {
  if (dropdownListenersBound) return;
  dropdownListenersBound = true;
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".news-card__more")) {
      closeAllNewsDropdowns();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllNewsDropdowns();
    }
  });
}

function getCreatedAtMs(item) {
  const ts = item?.createdAt;
  if (!ts) return 0;
  if (typeof ts.toDate === "function") {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }
  if (typeof ts.seconds === "number") {
    return ts.seconds * 1000;
  }
  if (ts instanceof Date) {
    return Number.isNaN(ts.getTime()) ? 0 : ts.getTime();
  }
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function formatCzechDate(ts) {
  const ms = getCreatedAtMs({ createdAt: ts });
  if (!ms) return "";
  const date = new Date(ms);
  const nbsp = "\u00A0";
  return `${date.getDate()}.${nbsp}${date.getMonth() + 1}.${nbsp}${date.getFullYear()}`;
}

function isNewsActive(item, todayIso) {
  if (!item || item.hide) return false;
  return !item.expiresAt || item.expiresAt >= todayIso;
}

function isNewsArchived(item, todayIso) {
  if (!item || item.hide) return false;
  return Boolean(item.expiresAt && item.expiresAt < todayIso);
}

function sortActiveNews(items) {
  return [...items].sort((a, b) => {
    const impDiff = Number(Boolean(b.important)) - Number(Boolean(a.important));
    if (impDiff !== 0) return impDiff;
    return getCreatedAtMs(b) - getCreatedAtMs(a);
  });
}

function sortArchivedNews(items) {
  return [...items].sort((a, b) => getCreatedAtMs(b) - getCreatedAtMs(a));
}

function fetchNews() {
  if (!newsPromise) {
    const collRef = collection(db, getCollectionName("aktuality"));
    const q = query(collRef, orderBy("createdAt", "desc"));
    newsPromise = getDocs(q)
      .then((snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })))
      .catch(async (err) => {
        // Fallback při chybějícím indexu nebo starších dokumentech bez createdAt
        if (!isOfflineError(err)) {
          try {
            const snap = await getDocs(collRef);
            return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          } catch (fallbackErr) {
            newsPromise = null;
            throw fallbackErr;
          }
        }
        newsPromise = null;
        throw err;
      });
  }
  return newsPromise;
}

function buildNewsCard(item) {
  const card = createElement("article", "news-card");
  card.id = `aktualita-${item.id}`;
  if (item.important) {
    card.classList.add("news-card--important");
  }

  const header = createElement("div", "news-card__header");
  const headerMain = createElement("div", "news-card__header-main");
  const titleEl = createElement("h3", "news-card__title", item.title || "Aktualita");
  headerMain.append(titleEl);

  const dateText = formatCzechDate(item.createdAt);
  if (dateText) {
    const dateEl = createElement("time", "news-card__date", dateText);
    const ms = getCreatedAtMs(item);
    if (ms) {
      dateEl.dateTime = new Date(ms).toISOString().slice(0, 10);
    }
    headerMain.append(dateEl);
  }
  header.append(headerMain);

  const moreWrapper = createElement("div", "news-card__more");
  const dotsBtn = createElement("button", "news-dots-btn");
  dotsBtn.type = "button";
  dotsBtn.title = "Možnosti aktuality";
  dotsBtn.setAttribute("aria-label", "Možnosti aktuality");
  dotsBtn.setAttribute("aria-haspopup", "true");
  dotsBtn.setAttribute("aria-expanded", "false");
  dotsBtn.innerHTML = DOTS_SVG;

  const dropdown = createElement("div", "news-card__dropdown");
  dropdown.hidden = true;

  const shareBtn = createElement("button", "news-card__dropdown-item");
  shareBtn.type = "button";
  shareBtn.innerHTML = `${SHARE_SVG} Sdílet aktualitu`;
  shareBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAllNewsDropdowns();
    shareNewsItem(item);
  });
  dropdown.append(shareBtn);

  dotsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !dropdown.hidden && !dropdown.classList.contains("is-closing");
    closeAllNewsDropdowns(isOpen ? null : dropdown);
    if (!isOpen) {
      openNewsDropdown(dropdown, dotsBtn);
    }
  });

  moreWrapper.append(dotsBtn, dropdown);
  header.append(moreWrapper);
  card.append(header);

  if (item.body) {
    const bodyEl = createElement("p", "news-card__body", item.body);
    card.append(bodyEl);
  }

  const safeLinkUrl = isValidHttpUrl(item.linkUrl);
  if (safeLinkUrl) {
    const actions = createElement("div", "news-card__actions");
    const link = createElement("a", "btn btn-sm", (item.linkText || "").trim() || "Více informací");
    link.href = safeLinkUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    actions.append(link);
    card.append(actions);
  }

  return card;
}

function focusNewsFromHash() {
  const rawHash = window.location.hash;
  if (!rawHash || !rawHash.startsWith("#aktualita-")) return;

  let targetId = "";
  try {
    targetId = decodeURIComponent(rawHash.slice(1));
  } catch {
    targetId = rawHash.slice(1);
  }
  if (!targetId) return;

  const card = document.getElementById(targetId);
  if (!card) return;

  const parentArchive = card.closest("details.news-archive-group");
  if (parentArchive && !parentArchive.open) {
    parentArchive.open = true;
  }

  document.querySelectorAll(".news-card--highlighted").forEach((el) => {
    el.classList.remove("news-card--highlighted");
  });
  card.classList.add("news-card--highlighted");

  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => {
    card.classList.remove("news-card--highlighted");
  }, 2600);

  requestAnimationFrame(() => {
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

async function renderHomeNews(container) {
  try {
    const items = await fetchNews();
    retryHomeOnOnline = false;

    const todayIso = getTodayIso();
    const active = sortActiveNews(items.filter((item) => isNewsActive(item, todayIso)));
    const shown = active.slice(0, HOME_NEWS_LIMIT);

    const fragment = document.createDocumentFragment();
    if (shown.length > 0) {
      const list = createElement("div", "news-list");
      shown.forEach((item) => list.append(buildNewsCard(item)));
      fragment.append(list);
    } else {
      fragment.append(createElement("p", "news-empty", "Seznam aktualit je prázdný."));
    }

    const footer = createElement("div", "news-home-footer");
    const allLink = createElement("a", "section-arrow-link");
    allLink.href = "aktuality/";
    allLink.textContent = "Zobrazit všechny aktuality ";
    const arrow = createElement("span", "", "→");
    arrow.setAttribute("aria-hidden", "true");
    allLink.append(arrow);
    footer.append(allLink);
    fragment.append(footer);

    container.replaceChildren(fragment);
  } catch (err) {
    console.error("Chyba při načítání aktualit na úvodu:", err);
    const offline = isOfflineError(err);
    retryHomeOnOnline = offline;
    const statusText = offline
      ? "Aktuality se nepodařilo načíst – nemáte připojení k internetu. Po obnovení se načtou automaticky."
      : "Aktuality se momentálně nepodařilo načíst.";
    const statusEl = createElement("p", "news-status is-error", statusText);

    const footer = createElement("div", "news-home-footer");
    const allLink = createElement("a", "section-arrow-link");
    allLink.href = "aktuality/";
    allLink.textContent = "Zobrazit všechny aktuality ";
    const arrow = createElement("span", "", "→");
    arrow.setAttribute("aria-hidden", "true");
    allLink.append(arrow);
    footer.append(allLink);

    container.replaceChildren(statusEl, footer);
  }
}

async function renderArchivePage(container) {
  try {
    const items = await fetchNews();
    retryArchiveOnOnline = false;

    const todayIso = getTodayIso();
    const active = sortActiveNews(items.filter((item) => isNewsActive(item, todayIso)));
    const archived = sortArchivedNews(items.filter((item) => isNewsArchived(item, todayIso)));

    const fragment = document.createDocumentFragment();

    if (active.length > 0) {
      const activeList = createElement("div", "news-list");
      active.forEach((item) => activeList.append(buildNewsCard(item)));
      fragment.append(activeList);
    } else {
      fragment.append(createElement("p", "news-empty", "Seznam aktualit je prázdný."));
    }

    const archiveGroup = createElement("details", "news-archive-group");
    const summary = createElement("summary", "news-archive-group__header");
    const heading = createElement("h2", "news-archive-group__heading", "Starší aktuality");
    const icon = createElement("span", "news-archive-group__icon");
    icon.innerHTML = CHEVRON_SVG;
    summary.append(heading, icon);
    archiveGroup.append(summary);

    const content = createElement("div", "news-archive-group__content");
    if (archived.length > 0) {
      const archiveList = createElement("div", "news-list");
      archived.forEach((item) => archiveList.append(buildNewsCard(item)));
      content.append(archiveList);
    } else {
      content.append(createElement("p", "news-empty", "Archiv aktualit je zatím prázdný."));
    }
    archiveGroup.append(content);
    fragment.append(archiveGroup);

    container.replaceChildren(fragment);
    focusNewsFromHash();
  } catch (err) {
    console.error("Chyba při načítání stránky aktualit:", err);
    const offline = isOfflineError(err);
    retryArchiveOnOnline = offline;
    const statusText = offline
      ? "Aktuality se nepodařilo načíst – nemáte připojení k internetu. Po obnovení se stránka načte automaticky."
      : "Aktuality se momentálně nepodařilo načíst. Zkuste to prosím později.";
    const statusEl = createElement("p", "data-status news-status is-error", statusText);
    container.replaceChildren(statusEl);
  }
}

function initNewsPublic() {
  bindNewsDropdownGlobalListeners();
  const homeContainer = document.querySelector("[data-news-home]");
  const archiveContainer = document.getElementById("aktuality-seznam");

  if (homeContainer) {
    renderHomeNews(homeContainer);
  }
  if (archiveContainer) {
    renderArchivePage(archiveContainer);
    window.addEventListener("hashchange", focusNewsFromHash);
  }

  window.addEventListener("online", () => {
    if (retryHomeOnOnline && homeContainer) {
      newsPromise = null;
      renderHomeNews(homeContainer);
    }
    if (retryArchiveOnOnline && archiveContainer) {
      newsPromise = null;
      renderArchivePage(archiveContainer);
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initNewsPublic);
} else {
  initNewsPublic();
}
