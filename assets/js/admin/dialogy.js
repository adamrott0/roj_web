import { openModal, closeModal } from "../lightbox.js";

/**
 * Sdílené dialogy v administraci: potvrzovací dialog (#confirm-modal) a mobilní detail položky (#item-detail-modal).
 */

let detailModalEl = null;
let detailTitleEl = null;
let detailBodyEl = null;
let detailActionsEl = null;

export function initSharedModals() {
  detailModalEl = document.getElementById("item-detail-modal");
  detailTitleEl = document.getElementById("item-detail-title");
  detailBodyEl = document.getElementById("item-detail-body");
  detailActionsEl = document.getElementById("item-detail-actions");

  document.getElementById("close-item-detail-modal-btn")?.addEventListener("click", () => {
    closeModal(detailModalEl);
  });
}

export function confirmAction(title, text, options = {}) {
  return new Promise((resolve) => {
    const {
      confirmLabel = "Potvrdit",
      confirmVariant = "danger"
    } = options;
    const modal = document.getElementById("confirm-modal");
    const titleEl = document.getElementById("confirm-modal-title");
    const textEl = document.getElementById("confirm-modal-text");
    const cancelBtn = document.getElementById("confirm-modal-cancel");
    const confirmBtn = document.getElementById("confirm-modal-confirm");

    if (!modal) {
      return resolve(window.confirm(`${title}\n\n${text}`));
    }

    const prevLabel = confirmBtn ? confirmBtn.textContent : "Potvrdit";
    const hadDanger = confirmBtn ? confirmBtn.classList.contains("danger") : true;
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = text;
    if (confirmBtn) {
      confirmBtn.textContent = confirmLabel;
      confirmBtn.classList.toggle("danger", confirmVariant !== "primary");
    }
    openModal(modal);

    const cleanup = (result) => {
      closeModal(modal);
      if (confirmBtn) {
        confirmBtn.textContent = prevLabel;
        confirmBtn.classList.toggle("danger", hadDanger);
      }
      cancelBtn?.removeEventListener("click", onCancel);
      confirmBtn?.removeEventListener("click", onConfirm);
      document.removeEventListener("keydown", onKeyDown);
      modal.removeEventListener("click", onBackdrop);
      resolve(result);
    };

    const onCancel = () => cleanup(false);
    const onConfirm = () => cleanup(true);
    const onKeyDown = (e) => {
      if (e.key === "Escape") cleanup(false);
    };
    const onBackdrop = (e) => {
      if (e.target === modal) cleanup(false);
    };

    cancelBtn?.addEventListener("click", onCancel);
    confirmBtn?.addEventListener("click", onConfirm);
    document.addEventListener("keydown", onKeyDown);
    modal.addEventListener("click", onBackdrop);
    confirmBtn?.focus();
  });
}

export function openItemDetailModal({ title, bodyHtml, onEdit, onDelete }) {
  if (!detailModalEl || !detailTitleEl || !detailBodyEl || !detailActionsEl) return;

  detailTitleEl.textContent = title || "Detail";
  detailBodyEl.innerHTML = bodyHtml || "";
  detailActionsEl.innerHTML = `
    <button type="button" class="btn" id="detail-edit-btn">Upravit</button>
    <button type="button" class="btn danger" id="detail-delete-btn">Smazat</button>
    <button type="button" class="btn secondary" id="detail-close-btn">Zavřít</button>
  `;

  document.getElementById("detail-edit-btn")?.addEventListener("click", () => {
    closeModal(detailModalEl);
    onEdit?.();
  });
  document.getElementById("detail-delete-btn")?.addEventListener("click", async () => {
    closeModal(detailModalEl);
    await onDelete?.();
  });
  document.getElementById("detail-close-btn")?.addEventListener("click", () => {
    closeModal(detailModalEl);
  });

  openModal(detailModalEl);
}
