import { db, getCollectionName } from "../firebase-config.js";
import {
  collection, doc, getDocs, addDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  escapeHtml, normalizeSearchText, normalizeDigits, matchesContactQuery,
  formatTimestamp, formatPhoneNumber
} from "../utils.js";
import { openModal, closeModal } from "../lightbox.js";
import { state, getAdminDisplayName, getAdminDisplayFullName } from "./stav.js";
import { confirmAction, openItemDetailModal } from "./dialogy.js";
import { uploadLeaderPhoto, safeDeleteStorageFile } from "./obrazky.js";
import { logAction } from "./historie.js";

/**
 * Sekce Vedení (CRUD, změna pořadí, ořez fotky 2:3, mobilní karty a detail).
 */

let editingLeader = null;
let previewObjectUrl = null;
const leaderFilters = {
  visibility: "all",
  search: ""
};

let leadersList = null;
let countVedeni = null;
let filterVisibilityBtns = [];
let filterSearchInput = null;
let filterSummaryEl = null;
let filterResetBtn = null;
let leaderModal = null;
let leaderForm = null;
let leaderModalTitle = null;
let leaderSubmitBtn = null;
let leaderFormStatus = null;

let ldrNameInput = null;
let ldrRoleInput = null;
let ldrMailInput = null;
let ldrPhoneInput = null;
let ldrPhotoInput = null;
let currentLeaderPhotoBox = null;
let currentLeaderPhotoLink = null;
let leaderPhotoPreviewBox = null;
let leaderPhotoPreviewImg = null;
let leaderPhotoPreviewLabel = null;
let ldrHideCheckbox = null;

export async function loadLeaders() {
  if (!leadersList) return;
  leadersList.textContent = "Načítám vedoucí…";
  try {
    const q = query(collection(db, getCollectionName("vedeni")), orderBy("order", "asc"));
    const snapshot = await getDocs(q);
    state.cachedLeaders = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (countVedeni) countVedeni.textContent = state.cachedLeaders.length;
    renderLeaders();
  } catch (err) {
    console.error(err);
    leadersList.textContent = "Chyba při načítání vedoucích: " + err.message;
  }
}

function isLeaderFilterActive() {
  return leaderFilters.visibility !== "all" || leaderFilters.search !== "";
}

function syncLeaderFilterControls(filteredCount, totalCount) {
  filterVisibilityBtns.forEach((btn) => {
    const active = btn.dataset.leaderVisibility === leaderFilters.visibility;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  if (filterSearchInput && filterSearchInput.value !== leaderFilters.search) {
    filterSearchInput.value = leaderFilters.search;
  }

  const active = isLeaderFilterActive();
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

export function renderLeaders() {
  if (!leadersList) return;
  const totalCount = state.cachedLeaders.length;

  if (!totalCount) {
    syncLeaderFilterControls(0, 0);
    leadersList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zatím nejsou přidaní žádní vedoucí.</p>`;
    return;
  }

  const filterActive = isLeaderFilterActive();
  const searchNorm = normalizeSearchText(leaderFilters.search);
  const searchDigits = normalizeDigits(leaderFilters.search);

  const filteredItems = state.cachedLeaders
    .map((ldr, origIdx) => ({ ldr, origIdx }))
    .filter(({ ldr }) => {
      if (leaderFilters.visibility === "visible" && ldr.hide) return false;
      if (leaderFilters.visibility === "hidden" && !ldr.hide) return false;
      if (searchNorm) {
        const matchesName = normalizeSearchText(ldr.name).includes(searchNorm);
        const matchesRole = normalizeSearchText(ldr.role).includes(searchNorm);
        if (!matchesName && !matchesRole && !matchesContactQuery(ldr.mail, ldr.phone, searchNorm, searchDigits)) {
          return false;
        }
      }
      return true;
    });

  syncLeaderFilterControls(filteredItems.length, totalCount);

  if (!filteredItems.length) {
    leadersList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zvoleným filtrům neodpovídá žádný vedoucí.</p>`;
    return;
  }

  const rowsHtml = filteredItems.map(({ ldr, origIdx }) => {
    const disableUp = filterActive || origIdx === 0;
    const disableDown = filterActive || origIdx === totalCount - 1;
    const upTitle = filterActive ? "Řazení je při zapnutém filtru vypnuté" : "Posunout nahoru";
    const downTitle = filterActive ? "Řazení je při zapnutém filtru vypnuté" : "Posunout dolů";
    const thumbHtml = ldr.photoUrl
      ? `<img src="${escapeHtml(ldr.photoUrl)}" alt="" class="admin-thumb" data-preview-img="${escapeHtml(ldr.photoUrl)}" loading="lazy" title="Kliknutím zobrazíte fotku">`
      : `<div class="admin-thumb admin-thumb--empty" title="Bez fotky"><span>–</span></div>`;

    return `
      <tr>
        <td style="width: 2rem; padding-right: 0;">
          <div class="admin-arrows">
            <button type="button" class="btn-arrow" data-order-up="${origIdx}" title="${upTitle}" ${disableUp ? "disabled" : ""}>▲</button>
            <button type="button" class="btn-arrow" data-order-down="${origIdx}" title="${downTitle}" ${disableDown ? "disabled" : ""}>▼</button>
          </div>
        </td>
        <td class="admin-order-cell">
          ${origIdx + 1}.
        </td>
        <td style="width: 3.5rem;">
          ${thumbHtml}
        </td>
        <td>
          <div class="admin-cell-main">
            <strong>${escapeHtml(ldr.name)}</strong>
            ${ldr.hide ? `<span class="badge-hidden">Skryto</span>` : ""}
          </div>
          <div class="admin-cell-sub">${escapeHtml(ldr.role || "")}</div>
        </td>
        <td>
          ${ldr.mail ? `<div class="admin-cell-main"><a href="mailto:${escapeHtml(ldr.mail)}">${escapeHtml(ldr.mail)}</a></div>` : ""}
          ${ldr.phone ? `<div class="admin-cell-sub"><a href="tel:${escapeHtml(ldr.phone.replace(/\s+/g, ""))}">${escapeHtml(ldr.phone)}</a></div>` : (!ldr.mail ? `<span class="meta">–</span>` : "")}
        </td>
        <td class="admin-table-actions">
          <button type="button" class="btn secondary btn-sm" data-edit-leader="${escapeHtml(ldr.id)}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-leader="${escapeHtml(ldr.id)}">Smazat</button>
        </td>
        <td style="white-space: nowrap;">
          <div class="admin-cell-main" title="${escapeHtml(ldr.updatedBy || "")}">${escapeHtml(getAdminDisplayName(ldr.updatedBy))}</div>
          <div class="admin-cell-sub">${formatTimestamp(ldr.updatedAt)}</div>
        </td>
      </tr>
    `;
  }).join("");

  const mobileCardsHtml = filteredItems.map(({ ldr, origIdx }) => {
    const disableUp = filterActive || origIdx === 0;
    const disableDown = filterActive || origIdx === totalCount - 1;
    const upTitle = filterActive ? "Řazení je při zapnutém filtru vypnuté" : "Posunout nahoru";
    const downTitle = filterActive ? "Řazení je při zapnutém filtru vypnuté" : "Posunout dolů";
    const thumbHtml = ldr.photoUrl
      ? `<img src="${escapeHtml(ldr.photoUrl)}" alt="" class="admin-thumb" data-preview-img="${escapeHtml(ldr.photoUrl)}" loading="lazy" title="Kliknutím zobrazíte fotku">`
      : `<div class="admin-thumb admin-thumb--empty" title="Bez fotky"><span>–</span></div>`;

    return `
      <article class="admin-mobile-card">
        <div class="admin-mobile-card__top">
          <div class="admin-mobile-card__order">
            <button type="button" class="btn-arrow" data-order-up="${origIdx}" title="${upTitle}" ${disableUp ? "disabled" : ""}>▲</button>
            <span class="admin-order-cell" style="width:auto; font-size:.82rem;">${origIdx + 1}.</span>
            <button type="button" class="btn-arrow" data-order-down="${origIdx}" title="${downTitle}" ${disableDown ? "disabled" : ""}>▼</button>
          </div>
          ${thumbHtml}
          <div class="admin-mobile-card__info">
            <div class="admin-mobile-card__title">
              ${escapeHtml(ldr.name)}${ldr.hide ? `<span class="badge-hidden">Skryto</span>` : ""}
            </div>
            <div class="admin-mobile-card__sub">${escapeHtml(ldr.role || "–")}</div>
          </div>
        </div>
        <div class="admin-mobile-card__actions">
          <button type="button" class="btn secondary btn-sm" data-detail-leader="${escapeHtml(ldr.id)}">Detail</button>
          <button type="button" class="btn secondary btn-sm" data-edit-leader="${escapeHtml(ldr.id)}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-leader="${escapeHtml(ldr.id)}">Smazat</button>
        </div>
      </article>
    `;
  }).join("");

  leadersList.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table admin-table--vedeni">
        <colgroup>
          <col style="width: 2.75rem;">
          <col style="width: 2.5rem;">
          <col style="width: 4.5rem;">
          <col>
          <col style="width: 15rem;">
          <col style="width: 9.5rem;">
          <col style="width: 9.5rem;">
        </colgroup>
        <thead>
          <tr>
            <th style="padding-right: 0;"></th>
            <th style="text-align: center;">#</th>
            <th>Fotka</th>
            <th>Jméno a role</th>
            <th>Kontakt</th>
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

async function confirmAndDeleteLeader(ldr) {
  const ok = await confirmAction(
    `Smazat vedoucího „${ldr.name}“?`,
    "Smazáním se odstraní profil vedoucího i nahraná profilová fotka. Tuto operaci nelze vrátit zpět."
  );
  if (!ok) return;
  await deleteLeader(ldr);
}

function openLeaderDetail(ldr) {
  const idx = state.cachedLeaders.findIndex((x) => x.id === ldr.id);

  const mediaHtml = ldr.photoUrl
    ? `<div class="admin-detail-media">
         <img src="${escapeHtml(ldr.photoUrl)}" alt="Profilová fotka" class="admin-detail-thumb" data-preview-img="${escapeHtml(ldr.photoUrl)}" title="Kliknutím zvětšíte">
       </div>`
    : "";

  const mailHtml = ldr.mail
    ? `<a href="mailto:${escapeHtml(ldr.mail)}">${escapeHtml(ldr.mail)}</a>`
    : '<span class="meta">–</span>';
  const phoneHtml = ldr.phone
    ? `<a href="tel:${escapeHtml(ldr.phone.replace(/\s+/g, ""))}">${escapeHtml(ldr.phone)}</a>`
    : '<span class="meta">–</span>';
  const visibilityHtml = ldr.hide
    ? '<span class="badge-hidden" style="margin-left:0;">Skryto na webu</span>'
    : "Zobrazeno na webu";
  const editedByHtml = ldr.updatedBy
    ? `${escapeHtml(getAdminDisplayFullName(ldr.updatedBy))} · ${formatTimestamp(ldr.updatedAt)}`
    : '<span class="meta">–</span>';

  const bodyHtml = `
    ${mediaHtml}
    <dl class="admin-detail-dl">
      <dt>Oddílová funkce</dt>
      <dd>${escapeHtml(ldr.role || "–")}</dd>
      <dt>Pořadí na webu</dt>
      <dd>${idx >= 0 ? `${idx + 1}.` : "–"}</dd>
      <dt>Viditelnost</dt>
      <dd>${visibilityHtml}</dd>
      <dt>E-mail</dt>
      <dd>${mailHtml}</dd>
      <dt>Telefon</dt>
      <dd>${phoneHtml}</dd>
      <dt>Poslední úprava</dt>
      <dd>${editedByHtml}</dd>
    </dl>
  `;

  openItemDetailModal({
    title: ldr.name || "Detail vedoucího",
    bodyHtml,
    onEdit: () => startEditLeader(ldr),
    onDelete: () => confirmAndDeleteLeader(ldr)
  });
}

async function swapLeaderOrder(indexA, indexB) {
  if (indexA < 0 || indexB < 0 || indexA >= state.cachedLeaders.length || indexB >= state.cachedLeaders.length) return;

  const leaderA = state.cachedLeaders[indexA];
  const leaderB = state.cachedLeaders[indexB];

  let orderA = leaderA.order !== undefined ? Number(leaderA.order) : (indexA + 1);
  let orderB = leaderB.order !== undefined ? Number(leaderB.order) : (indexB + 1);

  if (orderA === orderB) {
    orderA = indexA + 1;
    orderB = indexB + 1;
  }

  // Optimistická aktualizace v paměti a překreslení
  leaderA.order = orderB;
  leaderB.order = orderA;
  state.cachedLeaders[indexA] = leaderB;
  state.cachedLeaders[indexB] = leaderA;
  renderLeaders();

  try {
    const batch = writeBatch(db);
    const collName = getCollectionName("vedeni");
    batch.update(doc(db, collName, leaderA.id), { order: orderB, updatedAt: serverTimestamp() });
    batch.update(doc(db, collName, leaderB.id), { order: orderA, updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (err) {
    console.error("Chyba při změně pořadí:", err);
    alert("Nepodařilo se změnit pořadí: " + err.message);
    await loadLeaders();
  }
}

function revokePreviewUrl() {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
}

function clearLeaderPhotoPreview() {
  revokePreviewUrl();
  if (leaderPhotoPreviewBox) leaderPhotoPreviewBox.hidden = true;
  if (leaderPhotoPreviewImg) leaderPhotoPreviewImg.removeAttribute("src");
}

function showLeaderPhotoPreview(src, label = "Náhled výsledného ořezu (2:3)") {
  if (!leaderPhotoPreviewBox || !leaderPhotoPreviewImg || !src) return;
  leaderPhotoPreviewImg.src = src;
  if (leaderPhotoPreviewLabel) leaderPhotoPreviewLabel.textContent = label;
  leaderPhotoPreviewBox.hidden = false;
}

function handleLeaderPhotoChange() {
  revokePreviewUrl();
  const file = ldrPhotoInput?.files?.[0];
  if (!file) {
    if (editingLeader?.photoUrl) {
      showLeaderPhotoPreview(editingLeader.photoUrl, "Aktuální fotka (ořez 2:3)");
    } else {
      clearLeaderPhotoPreview();
    }
    return;
  }

  if (!file.type.startsWith("image/")) {
    clearLeaderPhotoPreview();
    setLeaderStatus("Vybraný soubor není obrázek (povoleno JPG, PNG, WebP).", true);
    return;
  }

  setLeaderStatus("");
  previewObjectUrl = URL.createObjectURL(file);
  showLeaderPhotoPreview(previewObjectUrl, "Náhled výsledného ořezu (2:3)");
}

function startEditLeader(ldr) {
  editingLeader = ldr;
  leaderModalTitle.textContent = `Úprava vedoucího: ${ldr.name}`;
  leaderSubmitBtn.textContent = "Uložit změny";

  ldrNameInput.value = ldr.name || "";
  ldrRoleInput.value = ldr.role || "";
  ldrMailInput.value = ldr.mail || "";
  if (ldrPhoneInput) ldrPhoneInput.value = ldr.phone || "";
  ldrPhotoInput.value = "";
  ldrPhotoInput.required = false;
  if (ldrHideCheckbox) ldrHideCheckbox.checked = Boolean(ldr.hide);

  revokePreviewUrl();
  if (ldr.photoUrl) {
    currentLeaderPhotoLink.href = ldr.photoUrl;
    currentLeaderPhotoLink.dataset.previewImg = ldr.photoUrl;
    currentLeaderPhotoBox.hidden = false;
    showLeaderPhotoPreview(ldr.photoUrl, "Aktuální fotka (ořez 2:3)");
  } else {
    currentLeaderPhotoBox.hidden = true;
    clearLeaderPhotoPreview();
  }

  setLeaderStatus("");
  openModal(leaderModal);
  ldrNameInput?.focus();
}

function resetLeaderForm() {
  editingLeader = null;
  leaderForm?.reset();
  leaderModalTitle.textContent = "Přidat nového vedoucího";
  leaderSubmitBtn.textContent = "Uložit vedoucího";
  ldrPhotoInput.value = "";
  ldrPhotoInput.required = true;
  currentLeaderPhotoBox.hidden = true;
  clearLeaderPhotoPreview();
  if (ldrHideCheckbox) ldrHideCheckbox.checked = false;
  setLeaderStatus("");
}

async function handleLeaderSubmit(e) {
  e.preventDefault();

  const newFile = ldrPhotoInput.files[0];
  if (!editingLeader && !newFile) {
    setLeaderStatus("Profilová fotka je povinná.", true);
    ldrPhotoInput.focus();
    return;
  }

  setLeaderStatus("Ukládám…");
  leaderSubmitBtn.disabled = true;

  try {
    let photoUrl = editingLeader?.photoUrl || "";
    let photoPath = editingLeader?.photoPath || "";
    const oldPath = editingLeader?.photoPath || "";

    if (newFile) {
      setLeaderStatus("Ořezávám fotku na poměr 2:3 a nahrávám…");
      const uploaded = await uploadLeaderPhoto(newFile);
      photoUrl = uploaded.url;
      photoPath = uploaded.path;
      if (oldPath) await safeDeleteStorageFile(oldPath);
    }

    // Určení pořadí: u nového nejvyšší order + 1, u editace zachovat stávající
    let order;
    if (editingLeader) {
      order = editingLeader.order !== undefined
        ? Number(editingLeader.order)
        : (state.cachedLeaders.indexOf(editingLeader) + 1);
    } else {
      const maxOrder = state.cachedLeaders.reduce((max, l) => Math.max(max, Number(l.order) || 0), 0);
      order = maxOrder + 1;
    }

    const payload = {
      name: ldrNameInput.value.trim(),
      role: ldrRoleInput.value.trim(),
      mail: ldrMailInput.value.trim(),
      phone: ldrPhoneInput ? ldrPhoneInput.value.trim() : "",
      photoUrl,
      photoPath,
      hide: Boolean(ldrHideCheckbox.checked),
      order,
      updatedBy: state.currentUser.email,
      updatedAt: serverTimestamp()
    };

    if (editingLeader) {
      const changes = [];
      if ((editingLeader.name || "") !== payload.name) {
        changes.push(`Jméno: „${editingLeader.name || "–"}“ → „${payload.name}“`);
      }
      if ((editingLeader.role || "") !== payload.role) {
        changes.push(`Funkce: „${editingLeader.role || "–"}“ → „${payload.role}“`);
      }
      if ((editingLeader.mail || "") !== payload.mail) {
        changes.push(`E-mail: „${editingLeader.mail || "–"}“ → „${payload.mail || "–"}“`);
      }
      if ((editingLeader.phone || "") !== payload.phone) {
        changes.push(`Telefon: „${editingLeader.phone || "–"}“ → „${payload.phone || "–"}“`);
      }
      if (newFile) {
        changes.push("Profilová fotka: nahrána nová fotka");
      }
      if (Boolean(editingLeader.hide) !== payload.hide) {
        changes.push(payload.hide ? "Viditelnost: skryto na webu" : "Viditelnost: zobrazeno na webu");
      }

      await updateDoc(doc(db, getCollectionName("vedeni"), editingLeader.id), payload);
      const summary = changes.length > 0 ? changes.join("; ") : "Úprava údajů vedoucího";
      logAction("update", "vedeni", payload.name, summary, changes);
    } else {
      await addDoc(collection(db, getCollectionName("vedeni")), payload);
      logAction("create", "vedeni", payload.name, `Funkce: ${payload.role}`, []);
    }

    closeModal(leaderModal);
    resetLeaderForm();
    await loadLeaders();
  } catch (err) {
    console.error(err);
    setLeaderStatus("Chyba při ukládání: " + err.message, true);
  } finally {
    leaderSubmitBtn.disabled = false;
  }
}

async function deleteLeader(ldr) {
  try {
    if (ldr.photoPath) await safeDeleteStorageFile(ldr.photoPath);
    await deleteDoc(doc(db, getCollectionName("vedeni"), ldr.id));
    logAction("delete", "vedeni", ldr.name, `Funkce: ${ldr.role || "–"}`, []);
    if (editingLeader?.id === ldr.id) {
      closeModal(leaderModal);
      resetLeaderForm();
    }
    await loadLeaders();
  } catch (err) {
    alert("Nepodařilo se smazat vedoucího: " + err.message);
  }
}

function setLeaderStatus(msg, isError = false) {
  if (!leaderFormStatus) return;
  leaderFormStatus.textContent = msg;
  leaderFormStatus.classList.toggle("error", isError);
}

export function initLeaders() {
  leadersList = document.getElementById("leaders-list");
  countVedeni = document.getElementById("count-vedeni");
  filterVisibilityBtns = Array.from(document.querySelectorAll("[data-leader-visibility]"));
  filterSearchInput = document.getElementById("filter-leaders-search");
  filterSummaryEl = document.getElementById("filter-leaders-summary");
  filterResetBtn = document.getElementById("filter-leaders-reset");
  leaderModal = document.getElementById("leader-modal");
  leaderForm = document.getElementById("leader-form");
  leaderModalTitle = document.getElementById("leader-modal-title");
  leaderSubmitBtn = document.getElementById("leader-submit-btn");
  leaderFormStatus = document.getElementById("leader-form-status");

  ldrNameInput = document.getElementById("ldr-name");
  ldrRoleInput = document.getElementById("ldr-role");
  ldrMailInput = document.getElementById("ldr-mail");
  ldrPhoneInput = document.getElementById("ldr-phone");
  ldrPhotoInput = document.getElementById("ldr-photo");
  currentLeaderPhotoBox = document.getElementById("current-leader-photo-box");
  currentLeaderPhotoLink = document.getElementById("current-leader-photo-link");
  leaderPhotoPreviewBox = document.getElementById("leader-photo-preview-box");
  leaderPhotoPreviewImg = document.getElementById("leader-photo-preview-img");
  leaderPhotoPreviewLabel = document.getElementById("leader-photo-preview-label");
  ldrHideCheckbox = document.getElementById("ldr-hide");

  ldrPhotoInput?.addEventListener("change", handleLeaderPhotoChange);

  ldrPhoneInput?.addEventListener("input", (e) => {
    e.target.value = formatPhoneNumber(e.target.value);
  });

  filterVisibilityBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.leaderVisibility || "all";
      leaderFilters.visibility = leaderFilters.visibility === value ? "all" : value;
      renderLeaders();
    });
  });

  filterSearchInput?.addEventListener("input", (e) => {
    leaderFilters.search = e.target.value;
    renderLeaders();
  });

  filterResetBtn?.addEventListener("click", () => {
    leaderFilters.visibility = "all";
    leaderFilters.search = "";
    renderLeaders();
  });

  document.getElementById("open-leader-modal-btn")?.addEventListener("click", () => {
    resetLeaderForm();
    openModal(leaderModal);
    ldrNameInput?.focus();
  });
  document.getElementById("close-leader-modal-btn")?.addEventListener("click", () => {
    closeModal(leaderModal);
    clearLeaderPhotoPreview();
  });
  document.getElementById("leader-cancel-btn")?.addEventListener("click", () => {
    closeModal(leaderModal);
    clearLeaderPhotoPreview();
  });
  leaderForm?.addEventListener("submit", handleLeaderSubmit);

  leadersList?.addEventListener("click", async (e) => {
    const detailBtn = e.target.closest("[data-detail-leader]");
    const upBtn = e.target.closest("[data-order-up]");
    const downBtn = e.target.closest("[data-order-down]");
    const editBtn = e.target.closest("[data-edit-leader]");
    const deleteBtn = e.target.closest("[data-delete-leader]");

    if (detailBtn) {
      const ldr = state.cachedLeaders.find((x) => x.id === detailBtn.dataset.detailLeader);
      if (ldr) openLeaderDetail(ldr);
    } else if (upBtn) {
      if (!isLeaderFilterActive()) {
        const idx = Number(upBtn.dataset.orderUp);
        await swapLeaderOrder(idx, idx - 1);
      }
    } else if (downBtn) {
      if (!isLeaderFilterActive()) {
        const idx = Number(downBtn.dataset.orderDown);
        await swapLeaderOrder(idx, idx + 1);
      }
    } else if (editBtn) {
      const ldr = state.cachedLeaders.find((x) => x.id === editBtn.dataset.editLeader);
      if (ldr) startEditLeader(ldr);
    } else if (deleteBtn) {
      const ldr = state.cachedLeaders.find((x) => x.id === deleteBtn.dataset.deleteLeader);
      if (ldr) await confirmAndDeleteLeader(ldr);
    }
  });
}
