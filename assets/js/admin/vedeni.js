import { db, getCollectionName } from "../firebase-config.js";
import {
  collection, doc, getDocs, addDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  escapeHtml, formatTimestamp, formatPhoneNumber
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

let leadersList = null;
let countVedeni = null;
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

export function renderLeaders() {
  if (!leadersList) return;
  if (!state.cachedLeaders.length) {
    leadersList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zatím nejsou přidaní žádní vedoucí.</p>`;
    return;
  }

  const rowsHtml = state.cachedLeaders.map((ldr, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === state.cachedLeaders.length - 1;
    const thumbHtml = ldr.photoUrl
      ? `<img src="${escapeHtml(ldr.photoUrl)}" alt="" class="admin-thumb" data-preview-img="${escapeHtml(ldr.photoUrl)}" loading="lazy" title="Kliknutím zobrazíte fotku">`
      : `<div class="admin-thumb admin-thumb--empty" title="Bez fotky"><span>–</span></div>`;

    return `
      <tr>
        <td style="width: 2rem; padding-right: 0;">
          <div class="admin-arrows">
            <button type="button" class="btn-arrow" data-order-up="${idx}" title="Posunout nahoru" ${isFirst ? "disabled" : ""}>▲</button>
            <button type="button" class="btn-arrow" data-order-down="${idx}" title="Posunout dolů" ${isLast ? "disabled" : ""}>▼</button>
          </div>
        </td>
        <td class="admin-order-cell">
          ${idx + 1}.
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
          <button type="button" class="btn secondary btn-sm" data-edit-leader="${ldr.id}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-leader="${ldr.id}">Smazat</button>
        </td>
        <td style="white-space: nowrap;">
          <div class="admin-cell-main" title="${escapeHtml(ldr.updatedBy || "")}">${escapeHtml(getAdminDisplayName(ldr.updatedBy))}</div>
          <div class="admin-cell-sub">${formatTimestamp(ldr.updatedAt)}</div>
        </td>
      </tr>
    `;
  }).join("");

  const mobileCardsHtml = state.cachedLeaders.map((ldr, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === state.cachedLeaders.length - 1;
    const thumbHtml = ldr.photoUrl
      ? `<img src="${escapeHtml(ldr.photoUrl)}" alt="" class="admin-thumb" data-preview-img="${escapeHtml(ldr.photoUrl)}" loading="lazy" title="Kliknutím zobrazíte fotku">`
      : `<div class="admin-thumb admin-thumb--empty" title="Bez fotky"><span>–</span></div>`;

    return `
      <article class="admin-mobile-card">
        <div class="admin-mobile-card__top">
          <div class="admin-mobile-card__order">
            <button type="button" class="btn-arrow" data-order-up="${idx}" title="Posunout nahoru" ${isFirst ? "disabled" : ""}>▲</button>
            <span class="admin-order-cell" style="width:auto; font-size:.82rem;">${idx + 1}.</span>
            <button type="button" class="btn-arrow" data-order-down="${idx}" title="Posunout dolů" ${isLast ? "disabled" : ""}>▼</button>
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
          <button type="button" class="btn secondary btn-sm" data-detail-leader="${ldr.id}">Detail</button>
          <button type="button" class="btn secondary btn-sm" data-edit-leader="${ldr.id}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-leader="${ldr.id}">Smazat</button>
        </div>
      </article>
    `;
  }).join("");

  leadersList.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th style="width: 2rem; padding-right: 0;"></th>
            <th style="width: 2.5rem; text-align: center;">#</th>
            <th style="width: 3.5rem;">Fotka</th>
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

  if (ldr.photoUrl) {
    currentLeaderPhotoLink.href = ldr.photoUrl;
    currentLeaderPhotoLink.dataset.previewImg = ldr.photoUrl;
    currentLeaderPhotoBox.hidden = false;
  } else {
    currentLeaderPhotoBox.hidden = true;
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
  ldrHideCheckbox = document.getElementById("ldr-hide");

  ldrPhoneInput?.addEventListener("input", (e) => {
    e.target.value = formatPhoneNumber(e.target.value);
  });

  document.getElementById("open-leader-modal-btn")?.addEventListener("click", () => {
    resetLeaderForm();
    openModal(leaderModal);
    ldrNameInput?.focus();
  });
  document.getElementById("close-leader-modal-btn")?.addEventListener("click", () => closeModal(leaderModal));
  document.getElementById("leader-cancel-btn")?.addEventListener("click", () => closeModal(leaderModal));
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
      const idx = Number(upBtn.dataset.orderUp);
      await swapLeaderOrder(idx, idx - 1);
    } else if (downBtn) {
      const idx = Number(downBtn.dataset.orderDown);
      await swapLeaderOrder(idx, idx + 1);
    } else if (editBtn) {
      const ldr = state.cachedLeaders.find((x) => x.id === editBtn.dataset.editLeader);
      if (ldr) startEditLeader(ldr);
    } else if (deleteBtn) {
      const ldr = state.cachedLeaders.find((x) => x.id === deleteBtn.dataset.deleteLeader);
      if (ldr) await confirmAndDeleteLeader(ldr);
    }
  });
}
