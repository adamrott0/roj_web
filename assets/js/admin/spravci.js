import { db } from "../firebase-config.js";
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { escapeHtml, formatTimestamp } from "../utils.js";
import { openModal, closeModal } from "../lightbox.js";
import {
  state, isAdminSuper, isCurrentUserSuperadmin, getAdminDisplayName, getAdminDisplayFullName, updateUserBar
} from "./stav.js";
import { confirmAction } from "./dialogy.js";
import { logAction } from "./historie.js";

/**
 * Sekce Správci (jednotná kolekce "admins" nezávisle na isTesting).
 */

let editingAdmin = null;
let onAdminsChangedCallback = null;

let adminsList = null;
let countAdmins = null;
let adminModal = null;
let adminForm = null;
let adminModalTitle = null;
let adminSubmitBtn = null;
let adminFormStatus = null;
let adminDocIdInput = null;
let adminEmailInput = null;
let adminNameInput = null;
let adminSuperField = null;
let adminIsSuperCheckbox = null;
let adminSuperHelp = null;
let adminSuperNotice = null;

export async function loadAdmins() {
  if (!adminsList) return;

  try {
    const q = query(collection(db, "admins"), orderBy("email", "asc"));
    const snapshot = await getDocs(q);
    state.cachedAdmins = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

    updateUserBar();

    if (countAdmins) countAdmins.textContent = state.cachedAdmins.length;

    if (state.cachedAdmins.length === 0) {
      adminsList.innerHTML = `
        <div class="meta" style="padding:1rem;">
          Zatím nejsou v databázi evidováni žádní správci. Klikněte na <strong>+ Přidat správce</strong> pro přidání prvního účtu.
        </div>
      `;
      return;
    }

    let rowsHtml = "";
    let mobileCardsHtml = "";

    state.cachedAdmins.forEach((adm) => {
      const email = adm.email || adm.id;
      const isSuper = isAdminSuper(adm);
      const isSelf = email.toLowerCase() === state.currentUser?.email?.toLowerCase();

      const superBadge = isSuper ? `<span class="badge-admin-super" style="margin-left:.5rem;">Hlavní správce</span>` : "";
      const nameDisplay = adm.name ? escapeHtml(adm.name) : '<span class="meta">–</span>';
      const editorName = getAdminDisplayName(adm.editedBy);
      const editedByDisplay = adm.editedBy
        ? `<span title="${escapeHtml(adm.editedBy)}">${escapeHtml(editorName)}</span>`
        : '<span class="meta">–</span>';
      const editedAtDisplay = adm.editedAt ? formatTimestamp(adm.editedAt) : '<span class="meta">–</span>';

      let deleteActionHtml = "";
      if (isSuper) {
        deleteActionHtml = `<span class="meta" style="font-size:.8rem; padding:0 .5rem;" title="Hlavního správce nelze odstranit">Nelze smazat</span>`;
      } else if (isSelf) {
        deleteActionHtml = `<span class="meta" style="font-size:.8rem; padding:0 .5rem;" title="Nemůžete odstranit svůj vlastní účet">Váš účet</span>`;
      } else {
        deleteActionHtml = `<button type="button" class="btn danger btn-sm delete-admin-btn" data-id="${escapeHtml(adm.id)}" title="Odebrat přístup do administrace">Smazat</button>`;
      }

      rowsHtml += `
        <tr>
          <td>
            <strong>${escapeHtml(email)}</strong>${superBadge}
          </td>
          <td>${nameDisplay}</td>
          <td class="admin-table-actions">
            <button type="button" class="btn secondary btn-sm edit-admin-btn" data-id="${escapeHtml(adm.id)}">Upravit</button>
            ${deleteActionHtml}
          </td>
          <td style="white-space: nowrap;">
            <div class="admin-cell-main" title="${escapeHtml(adm.editedBy || "")}">${editedByDisplay}</div>
            <div class="admin-cell-sub">${editedAtDisplay}</div>
          </td>
        </tr>
      `;

      const mobileTitle = adm.name ? escapeHtml(adm.name) : escapeHtml(email);
      mobileCardsHtml += `
        <article class="admin-mobile-card">
          <div class="admin-mobile-card__info">
            <div class="admin-mobile-card__title">
              ${mobileTitle}${superBadge}
            </div>
            <div class="admin-mobile-card__sub">${escapeHtml(email)}</div>
            <div class="admin-mobile-card__sub">Poslední úprava: ${editedByDisplay} · ${editedAtDisplay}</div>
          </div>
          <div class="admin-mobile-card__actions">
            <button type="button" class="btn secondary btn-sm edit-admin-btn" data-id="${escapeHtml(adm.id)}">Upravit</button>
            ${deleteActionHtml}
          </div>
        </article>
      `;
    });

    adminsList.innerHTML = `
      <div class="admin-table-wrap">
        <table class="admin-table admin-table--admins">
          <colgroup>
            <col style="width: 34%;">
            <col>
            <col style="width: 11.5rem;">
            <col style="width: 10rem;">
          </colgroup>
          <thead>
            <tr>
              <th>Google E-mail</th>
              <th>Jméno / Přezdívka</th>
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
  } catch (err) {
    console.error("Chyba při načítání správců:", err);
    adminsList.innerHTML = `<div class="status error" style="margin:1rem;">Nepodařilo se načíst seznam správců: ${escapeHtml(err.message)}</div>`;
  }
}

function openAdminModal(admin = null) {
  editingAdmin = admin;
  setAdminStatus("");

  if (!adminModal) return;

  const callerIsSuper = isCurrentUserSuperadmin();
  const targetIsSuper = admin ? isAdminSuper(admin) : false;
  const currentEmail = (state.currentUser?.email || "").toLowerCase();
  const targetEmail = admin ? (admin.email || admin.id || "").toLowerCase() : "";
  const isSelf = Boolean(admin && targetEmail === currentEmail);

  if (admin) {
    if (adminModalTitle) adminModalTitle.textContent = "Upravit správce";
    if (adminDocIdInput) adminDocIdInput.value = admin.id;
    if (adminEmailInput) {
      adminEmailInput.value = admin.email || admin.id;
      adminEmailInput.disabled = true; // E-mail je ID dokumentu, nemění se
    }
    if (adminNameInput) adminNameInput.value = admin.name || "";
    if (adminSubmitBtn) adminSubmitBtn.textContent = "Uložit změny";
  } else {
    if (adminModalTitle) adminModalTitle.textContent = "Přidat správce";
    if (adminDocIdInput) adminDocIdInput.value = "";
    if (adminEmailInput) {
      adminEmailInput.value = "";
      adminEmailInput.disabled = false;
    }
    if (adminNameInput) adminNameInput.value = "";
    if (adminSubmitBtn) adminSubmitBtn.textContent = "Uložit správce";
  }

  if (adminSuperField) {
    adminSuperField.hidden = !callerIsSuper;
  }
  if (adminIsSuperCheckbox) {
    adminIsSuperCheckbox.checked = targetIsSuper;
    adminIsSuperCheckbox.disabled = isSelf;
  }
  if (adminSuperHelp) {
    adminSuperHelp.textContent = isSelf
      ? "Sám sobě nemůžete odebrat roli Hlavního správce (pojistka, aby vždy zůstal alespoň jeden). Odebrat ji může jiný Hlavní správce."
      : "Může upravovat nastavení Oznámení, mazat historii změn a spravovat hlavní roli u ostatních správců.";
  }
  if (adminSuperNotice) {
    adminSuperNotice.hidden = !(targetIsSuper && !callerIsSuper);
  }

  openModal(adminModal);
  (admin ? adminNameInput : adminEmailInput)?.focus();
}

async function handleAdminSubmit(e) {
  e.preventDefault();
  setAdminStatus("");

  const email = (adminEmailInput?.value || "").trim().toLowerCase();
  const name = (adminNameInput?.value || "").trim();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    setAdminStatus("Zadejte prosím platnou e-mailovou adresu.", true);
    adminEmailInput?.focus();
    return;
  }

  const callerIsSuper = isCurrentUserSuperadmin();

  try {
    if (adminSubmitBtn) adminSubmitBtn.disabled = true;

    if (editingAdmin) {
      const docRef = doc(db, "admins", editingAdmin.id);
      const changes = [];
      if ((editingAdmin.name || "") !== name) {
        changes.push(`Jméno: „${editingAdmin.name || "–"}“ → „${name || "–"}“`);
      }

      const prevIsSuper = isAdminSuper(editingAdmin);
      const isSelf = (editingAdmin.email || editingAdmin.id || "").toLowerCase() === (state.currentUser?.email || "").toLowerCase();
      const nextIsSuper = callerIsSuper && !isSelf && adminIsSuperCheckbox
        ? adminIsSuperCheckbox.checked
        : prevIsSuper;

      const updatePayload = {
        name,
        editedAt: serverTimestamp(),
        editedBy: state.currentUser?.email || "neznámý"
      };
      if (nextIsSuper !== prevIsSuper) {
        updatePayload.isSuperadmin = nextIsSuper;
        changes.push(`Role: ${prevIsSuper ? "Hlavní správce" : "Správce"} → ${nextIsSuper ? "Hlavní správce" : "Správce"}`);
      }

      await updateDoc(docRef, updatePayload);

      logAction("update", "admin", email, `Úprava údajů správce ${email}`, changes);
    } else {
      const docRef = doc(db, "admins", email);
      const existing = await getDoc(docRef);
      if (existing.exists()) {
        setAdminStatus(`Správce s e-mailem ${email} již existuje.`, true);
        adminEmailInput?.focus();
        return;
      }

      const nextIsSuper = callerIsSuper && adminIsSuperCheckbox
        ? adminIsSuperCheckbox.checked
        : false;

      await setDoc(docRef, {
        email,
        name,
        isSuperadmin: nextIsSuper,
        editedAt: serverTimestamp(),
        editedBy: state.currentUser?.email || "neznámý"
      });

      logAction(
        "create",
        "admin",
        email,
        `Přidán nový správce: ${email}${name ? ` (${name})` : ""}${nextIsSuper ? " · Hlavní správce" : ""}`,
        []
      );
    }

    closeModal(adminModal);
    await loadAdmins();
    onAdminsChangedCallback?.();
  } catch (err) {
    console.error("Chyba při ukládání správce:", err);
    setAdminStatus("Chyba při ukládání: " + err.message, true);
  } finally {
    if (adminSubmitBtn) adminSubmitBtn.disabled = false;
  }
}

async function deleteAdmin(adm) {
  const email = (adm.email || adm.id).toLowerCase();
  if (isAdminSuper(adm)) {
    alert("Hlavního správce nelze odstranit.");
    return;
  }
  if (email === state.currentUser?.email?.toLowerCase()) {
    alert("Nemůžete odstranit svůj vlastní účet.");
    return;
  }

  const displayTarget = getAdminDisplayFullName(adm.email || adm.id);

  const confirmed = await confirmAction(
    "Odstranit správce",
    `Opravdu si přejete odebrat přístup do administrace pro uživatele ${displayTarget}?`
  );
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, "admins", adm.id));
    logAction("delete", "admin", adm.email || adm.id, `Odebrán správce ${adm.email || adm.id}`, []);
    await loadAdmins();
    onAdminsChangedCallback?.();
  } catch (err) {
    console.error("Chyba při mazání správce:", err);
    alert("Nepodařilo se smazat správce: " + err.message);
  }
}

function setAdminStatus(msg, isError = false) {
  if (!adminFormStatus) return;
  adminFormStatus.textContent = msg;
  adminFormStatus.classList.toggle("error", isError);
}

export function initAdmins({ onAdminsChanged } = {}) {
  onAdminsChangedCallback = onAdminsChanged || null;

  adminsList = document.getElementById("admins-list");
  countAdmins = document.getElementById("count-admins");
  adminModal = document.getElementById("admin-modal");
  adminForm = document.getElementById("admin-form");
  adminModalTitle = document.getElementById("admin-modal-title");
  adminSubmitBtn = document.getElementById("admin-submit-btn");
  adminFormStatus = document.getElementById("admin-form-status");
  adminDocIdInput = document.getElementById("admin-doc-id");
  adminEmailInput = document.getElementById("admin-email");
  adminNameInput = document.getElementById("admin-name");
  adminSuperField = document.getElementById("admin-super-field");
  adminIsSuperCheckbox = document.getElementById("admin-is-superadmin");
  adminSuperHelp = document.getElementById("admin-super-help");
  adminSuperNotice = document.getElementById("admin-super-notice");

  document.getElementById("open-admin-modal-btn")?.addEventListener("click", () => openAdminModal(null));
  document.getElementById("close-admin-modal-btn")?.addEventListener("click", () => closeModal(adminModal));
  document.getElementById("admin-cancel-btn")?.addEventListener("click", () => closeModal(adminModal));
  adminForm?.addEventListener("submit", handleAdminSubmit);

  adminsList?.addEventListener("click", async (e) => {
    const editBtn = e.target.closest(".edit-admin-btn");
    const deleteBtn = e.target.closest(".delete-admin-btn");

    if (editBtn) {
      const found = state.cachedAdmins.find((a) => a.id === editBtn.dataset.id);
      if (found) openAdminModal(found);
    } else if (deleteBtn) {
      const found = state.cachedAdmins.find((a) => a.id === deleteBtn.dataset.id);
      if (found) await deleteAdmin(found);
    }
  });
}
