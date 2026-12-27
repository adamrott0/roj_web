import { db, auth, isTesting } from "./firebase-config.js";
import {
  GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  collection, doc, getDoc, getDocs, writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { state, updateUserBar, isCurrentUserSuperadmin } from "./admin/stav.js";
import { isOfflineError } from "./utils.js";
import { openModal, closeModal } from "./lightbox.js";
import { initSharedModals, confirmAction } from "./admin/dialogy.js";
import { safeDeleteStorageFile } from "./admin/obrazky.js";
import { initEvents, loadEvents, renderEvents } from "./admin/akce.js";
import { initNews, loadNews, renderNews } from "./admin/aktuality.js";
import { initLeaders, loadLeaders, renderLeaders } from "./admin/vedeni.js";
import { initAdmins, loadAdmins } from "./admin/spravci.js";
import {
  initNotifications, loadNotifications, refreshNotificationSuggestions, refreshNotificationPermissions
} from "./admin/oznameni.js";
import { initLogs, loadLogs, renderLogs, logAction } from "./admin/historie.js";

/**
 * Vstupní bod administrace (/admin/) – přihlášení přes Google, inicializace Superadmina a přepínání záložek.
 */

const provider = new GoogleAuthProvider();

const loginView = document.getElementById("login-view");
const adminView = document.getElementById("admin-view");
const userBar = document.getElementById("user-bar");
const authError = document.getElementById("auth-error");
const syncTestDataBtn = document.getElementById("sync-test-data-btn");
const SYNC_TEST_BTN_LABEL = "Nakopírovat ostrá data do testu";
let syncBtnResetTimer = null;

const clearTestDataBtn = document.getElementById("clear-test-data-btn");
const CLEAR_TEST_BTN_LABEL = "Smazat testovací data";
let clearBtnResetTimer = null;
const clearTestModal = document.getElementById("clear-test-data-modal");
const clearTestAkceInput = document.getElementById("clear-test-akce");
const clearTestAktualityInput = document.getElementById("clear-test-aktuality");
const clearTestVedeniInput = document.getElementById("clear-test-vedeni");
const clearTestAkceCount = document.getElementById("clear-test-akce-count");
const clearTestAktualityCount = document.getElementById("clear-test-aktuality-count");
const clearTestVedeniCount = document.getElementById("clear-test-vedeni-count");
const clearTestCloseBtn = document.getElementById("close-clear-test-modal-btn");
const clearTestCancelBtn = document.getElementById("clear-test-cancel-btn");
const clearTestConfirmBtn = document.getElementById("clear-test-confirm-btn");

const tabBtnAkce = document.getElementById("tab-btn-akce");
const tabBtnAktuality = document.getElementById("tab-btn-aktuality");
const tabBtnVedeni = document.getElementById("tab-btn-vedeni");
const tabBtnAdmins = document.getElementById("tab-btn-admins");
const tabBtnOznameni = document.getElementById("tab-btn-oznameni");
const tabBtnLog = document.getElementById("tab-btn-log");
const viewAkce = document.getElementById("view-akce");
const viewAktuality = document.getElementById("view-aktuality");
const viewVedeni = document.getElementById("view-vedeni");
const viewAdmins = document.getElementById("view-admins");
const viewOznameni = document.getElementById("view-oznameni");
const viewLog = document.getElementById("view-log");

function showAuthError(msg) {
  if (!authError) return;
  authError.textContent = msg;
  authError.hidden = false;
}

function syncTestingButtonsVisibility() {
  const canUseTestTools = Boolean(isTesting && state.currentUser && isCurrentUserSuperadmin());
  if (syncTestDataBtn) syncTestDataBtn.hidden = !canUseTestTools;
  if (clearTestDataBtn) clearTestDataBtn.hidden = !canUseTestTools;
}

function switchTab(tabName) {
  const isAkce = tabName === "akce";
  const isAktuality = tabName === "aktuality";
  const isVedeni = tabName === "vedeni";
  const isAdmins = tabName === "admins";
  const isOznameni = tabName === "oznameni";
  const isLog = tabName === "log";

  tabBtnAkce?.classList.toggle("is-active", isAkce);
  tabBtnAkce?.setAttribute("aria-selected", isAkce ? "true" : "false");
  if (viewAkce) viewAkce.hidden = !isAkce;

  tabBtnAktuality?.classList.toggle("is-active", isAktuality);
  tabBtnAktuality?.setAttribute("aria-selected", isAktuality ? "true" : "false");
  if (viewAktuality) viewAktuality.hidden = !isAktuality;

  tabBtnVedeni?.classList.toggle("is-active", isVedeni);
  tabBtnVedeni?.setAttribute("aria-selected", isVedeni ? "true" : "false");
  if (viewVedeni) viewVedeni.hidden = !isVedeni;

  tabBtnAdmins?.classList.toggle("is-active", isAdmins);
  tabBtnAdmins?.setAttribute("aria-selected", isAdmins ? "true" : "false");
  if (viewAdmins) viewAdmins.hidden = !isAdmins;

  tabBtnOznameni?.classList.toggle("is-active", isOznameni);
  tabBtnOznameni?.setAttribute("aria-selected", isOznameni ? "true" : "false");
  if (viewOznameni) viewOznameni.hidden = !isOznameni;

  tabBtnLog?.classList.toggle("is-active", isLog);
  tabBtnLog?.setAttribute("aria-selected", isLog ? "true" : "false");
  if (viewLog) viewLog.hidden = !isLog;

  if (isAdmins) {
    loadAdmins();
  } else if (isOznameni) {
    loadNotifications();
  } else if (isLog) {
    loadLogs();
  }
}

initSharedModals();
initEvents();
initNews();
initLeaders();
initNotifications({
  onNotificationsChanged: () => {
    if (state.cachedEvents.length) renderEvents();
  }
});
initLogs();
initAdmins({
  onAdminsChanged: () => {
    syncTestingButtonsVisibility();
    refreshNotificationSuggestions();
    refreshNotificationPermissions();
    if (state.cachedEvents.length) renderEvents();
    if (state.cachedNews.length) renderNews();
    if (state.cachedLeaders.length) renderLeaders();
    if (state.cachedLogs.length) renderLogs();
  }
});

tabBtnAkce?.addEventListener("click", () => switchTab("akce"));
tabBtnAktuality?.addEventListener("click", () => switchTab("aktuality"));
tabBtnVedeni?.addEventListener("click", () => switchTab("vedeni"));
tabBtnAdmins?.addEventListener("click", () => switchTab("admins"));
tabBtnOznameni?.addEventListener("click", () => switchTab("oznameni"));
tabBtnLog?.addEventListener("click", () => switchTab("log"));

async function copyProdCollectionToTest(baseName, stripPathField) {
  const testName = `test_${baseName}`;
  const [prodSnap, testSnap] = await Promise.all([
    getDocs(collection(db, baseName)),
    getDocs(collection(db, testName))
  ]);

  const ops = [];
  testSnap.docs.forEach((d) => {
    ops.push((batch) => batch.delete(doc(db, testName, d.id)));
  });
  prodSnap.docs.forEach((d) => {
    const data = { ...d.data() };
    // Bezpečnostní pojistka: zkopírovaný záznam si nesmí držet cestu k produkčnímu souboru ve Storage
    if (stripPathField && data[stripPathField]) {
      data[stripPathField] = "";
    }
    ops.push((batch) => batch.set(doc(db, testName, d.id), data));
  });

  const BATCH_CHUNK = 400;
  for (let i = 0; i < ops.length; i += BATCH_CHUNK) {
    const batch = writeBatch(db);
    ops.slice(i, i + BATCH_CHUNK).forEach((applyOp) => applyOp(batch));
    await batch.commit();
  }

  return prodSnap.docs.length;
}

async function clearTestCollection(baseName, storagePathField) {
  if (!isTesting) {
    throw new Error("Mazání je povoleno pouze v testovacím režimu.");
  }

  const testName = `test_${baseName}`;
  const snap = await getDocs(collection(db, testName));
  const storagePaths = [];

  const docs = snap.docs;
  docs.forEach((d) => {
    const data = d.data();
    const path = storagePathField ? data[storagePathField] : "";
    if (path) storagePaths.push(path);
  });

  const BATCH_CHUNK = 400;
  for (let i = 0; i < docs.length; i += BATCH_CHUNK) {
    const batch = writeBatch(db);
    docs.slice(i, i + BATCH_CHUNK).forEach((d) => batch.delete(doc(db, testName, d.id)));
    await batch.commit();
  }

  if (storagePaths.length > 0) {
    await Promise.all(storagePaths.map((p) => safeDeleteStorageFile(p)));
  }

  return docs.length;
}

function openClearTestModal() {
  return new Promise((resolve) => {
    if (!clearTestModal || !clearTestAkceInput || !clearTestAktualityInput || !clearTestVedeniInput || !clearTestConfirmBtn) {
      return resolve(null);
    }

    clearTestAkceInput.checked = true;
    clearTestAktualityInput.checked = true;
    clearTestVedeniInput.checked = true;
    if (clearTestAkceCount) clearTestAkceCount.textContent = `(${state.cachedEvents.length})`;
    if (clearTestAktualityCount) clearTestAktualityCount.textContent = `(${state.cachedNews.length})`;
    if (clearTestVedeniCount) clearTestVedeniCount.textContent = `(${state.cachedLeaders.length})`;

    const syncConfirmDisabled = () => {
      clearTestConfirmBtn.disabled = !clearTestAkceInput.checked && !clearTestAktualityInput.checked && !clearTestVedeniInput.checked;
    };
    syncConfirmDisabled();
    openModal(clearTestModal);

    const cleanup = (result) => {
      closeModal(clearTestModal);
      clearTestAkceInput.removeEventListener("change", syncConfirmDisabled);
      clearTestAktualityInput.removeEventListener("change", syncConfirmDisabled);
      clearTestVedeniInput.removeEventListener("change", syncConfirmDisabled);
      clearTestCloseBtn?.removeEventListener("click", onCancel);
      clearTestCancelBtn?.removeEventListener("click", onCancel);
      clearTestConfirmBtn.removeEventListener("click", onConfirm);
      document.removeEventListener("keydown", onKeyDown);
      clearTestModal.removeEventListener("click", onBackdrop);
      resolve(result);
    };

    const onCancel = () => cleanup(null);
    const onConfirm = () => {
      const akce = clearTestAkceInput.checked;
      const aktuality = clearTestAktualityInput.checked;
      const vedeni = clearTestVedeniInput.checked;
      if (!akce && !aktuality && !vedeni) return;
      cleanup({ akce, aktuality, vedeni });
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") cleanup(null);
    };
    const onBackdrop = (e) => {
      if (e.target === clearTestModal) cleanup(null);
    };

    clearTestAkceInput.addEventListener("change", syncConfirmDisabled);
    clearTestAktualityInput.addEventListener("change", syncConfirmDisabled);
    clearTestVedeniInput.addEventListener("change", syncConfirmDisabled);
    clearTestCloseBtn?.addEventListener("click", onCancel);
    clearTestCancelBtn?.addEventListener("click", onCancel);
    clearTestConfirmBtn.addEventListener("click", onConfirm);
    document.addEventListener("keydown", onKeyDown);
    clearTestModal.addEventListener("click", onBackdrop);
    clearTestConfirmBtn.focus();
  });
}

clearTestDataBtn?.addEventListener("click", async () => {
  if (!isTesting || !state.currentUser || !isCurrentUserSuperadmin()) return;

  const selection = await openClearTestModal();
  if (!selection || (!selection.akce && !selection.aktuality && !selection.vedeni)) return;

  clearTimeout(clearBtnResetTimer);
  clearTestDataBtn.disabled = true;
  if (syncTestDataBtn) syncTestDataBtn.disabled = true;
  clearTestDataBtn.textContent = "Mažu testovací data…";

  let clearedOk = false;
  try {
    const [akceCount, aktualityCount, vedeniCount] = await Promise.all([
      selection.akce ? clearTestCollection("akce", "flyerPath") : Promise.resolve(null),
      selection.aktuality ? clearTestCollection("aktuality", null) : Promise.resolve(null),
      selection.vedeni ? clearTestCollection("vedeni", "photoPath") : Promise.resolve(null)
    ]);

    const summaryParts = [];
    const changes = [];
    if (akceCount !== null) {
      summaryParts.push(`${akceCount} akcí`);
      changes.push(`Akce: smazáno ${akceCount} záznamů z test_akce`);
    }
    if (aktualityCount !== null) {
      summaryParts.push(`${aktualityCount} aktualit`);
      changes.push(`Aktuality: smazáno ${aktualityCount} záznamů z test_aktuality`);
    }
    if (vedeniCount !== null) {
      summaryParts.push(`${vedeniCount} vedoucích`);
      changes.push(`Vedení: smazáno ${vedeniCount} záznamů z test_vedeni`);
    }

    await logAction(
      "delete",
      "system",
      "Smazání testovacích dat",
      `Smazáno (${summaryParts.join(", ")})`,
      changes
    );

    await Promise.all([
      selection.akce ? loadEvents() : Promise.resolve(),
      selection.aktuality ? loadNews() : Promise.resolve(),
      selection.vedeni ? loadLeaders() : Promise.resolve(),
      (viewLog && !viewLog.hidden) || state.cachedLogs.length > 0 ? loadLogs() : Promise.resolve()
    ]);

    clearedOk = true;
    clearTestDataBtn.textContent = `Smazáno ✓ (${summaryParts.join(", ")})`;
    clearBtnResetTimer = setTimeout(() => {
      clearTestDataBtn.textContent = CLEAR_TEST_BTN_LABEL;
    }, 3500);
  } catch (err) {
    console.error("Chyba při mazání testovacích dat:", err);
    alert("Nepodařilo se smazat testovací data: " + err.message);
  } finally {
    clearTestDataBtn.disabled = false;
    if (syncTestDataBtn) syncTestDataBtn.disabled = false;
    if (!clearedOk) {
      clearTestDataBtn.textContent = CLEAR_TEST_BTN_LABEL;
    }
  }
});

syncTestDataBtn?.addEventListener("click", async () => {
  if (!isTesting || !state.currentUser || !isCurrentUserSuperadmin()) return;

  const ok = await confirmAction(
    "Nakopírovat ostrá data do testu?",
    "Stávající záznamy v testovacích kolekcích (test_akce, test_aktuality a test_vedeni) budou nahrazeny čerstvou kopií ostrých dat. Ostrá databáze ani nahrané obrázky ve Storage se nijak nezmění."
  );
  if (!ok) return;

  clearTimeout(syncBtnResetTimer);
  syncTestDataBtn.disabled = true;
  syncTestDataBtn.textContent = "Kopíruji ostrá data…";

  let copiedOk = false;
  try {
    const [akceCount, aktualityCount, vedeniCount] = await Promise.all([
      copyProdCollectionToTest("akce", "flyerPath"),
      copyProdCollectionToTest("aktuality", null),
      copyProdCollectionToTest("vedeni", "photoPath")
    ]);
    await logAction(
      "update",
      "system",
      "Synchronizace testovacích dat",
      `Nakopírováno z ostré databáze (${akceCount} akcí, ${aktualityCount} aktualit, ${vedeniCount} vedoucích)`,
      [
        `Akce: nakopírováno ${akceCount} záznamů do test_akce`,
        `Aktuality: nakopírováno ${aktualityCount} záznamů do test_aktuality`,
        `Vedení: nakopírováno ${vedeniCount} záznamů do test_vedeni`
      ]
    );
    await Promise.all([
      loadEvents(),
      loadNews(),
      loadLeaders(),
      (viewLog && !viewLog.hidden) || state.cachedLogs.length > 0 ? loadLogs() : Promise.resolve()
    ]);
    copiedOk = true;
    syncTestDataBtn.textContent = `Nakopírováno ✓ (${akceCount} akcí, ${aktualityCount} aktualit, ${vedeniCount} vedoucích)`;
    syncBtnResetTimer = setTimeout(() => {
      syncTestDataBtn.textContent = SYNC_TEST_BTN_LABEL;
    }, 3500);
  } catch (err) {
    console.error("Chyba při kopírování ostrých dat do testu:", err);
    alert("Nepodařilo se nakopírovat ostrá data do testu: " + err.message);
  } finally {
    syncTestDataBtn.disabled = false;
    if (!copiedOk) {
      syncTestDataBtn.textContent = SYNC_TEST_BTN_LABEL;
    }
  }
});

let retryAuthOnOnline = false;

async function handleAuthenticatedUser(user) {
  if (!user) {
    retryAuthOnOnline = false;
    state.currentUser = null;
    if (loginView) loginView.hidden = false;
    if (adminView) adminView.hidden = true;
    if (userBar) userBar.hidden = true;
    syncTestingButtonsVisibility();
    return;
  }

  // Ověření vůči Firestore Security Rules
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("client is offline");
    }
    await getDoc(doc(db, "admin", "access"));
  } catch (err) {
    if (isOfflineError(err)) {
      retryAuthOnOnline = true;
      state.currentUser = null;
      if (loginView) loginView.hidden = false;
      if (adminView) adminView.hidden = true;
      if (userBar) userBar.hidden = true;
      syncTestingButtonsVisibility();
      showAuthError("Nelze ověřit přístup do administrace – nemáš připojení k internetu. Po obnovení připojení se stránka načte automaticky.");
      return;
    }
    retryAuthOnOnline = false;
    await signOut(auth);
    showAuthError(`Účet ${user.email} nemá oprávnění pro vstup do administrace.`);
    return;
  }

  retryAuthOnOnline = false;
  state.currentUser = user;
  updateUserBar();
  if (authError) authError.hidden = true;
  if (loginView) loginView.hidden = true;
  if (adminView) adminView.hidden = false;
  if (userBar) userBar.hidden = false;
  syncTestingButtonsVisibility();

  await Promise.all([loadAdmins(), loadNotifications()]);
  syncTestingButtonsVisibility();
  await Promise.all([loadEvents(), loadNews(), loadLeaders()]);
}

document.getElementById("login-btn")?.addEventListener("click", async () => {
  if (authError) authError.hidden = true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    showAuthError("Nepodařilo se přihlásit – nemáš připojení k internetu. Zkontroluj připojení a zkus to znovu.");
    return;
  }
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (isOfflineError(err)) {
      showAuthError("Nepodařilo se přihlásit – nemáš připojení k internetu. Zkontroluj připojení a zkus to znovu.");
    } else {
      showAuthError("Přihlášení se nezdařilo: " + err.message);
    }
  }
});

document.getElementById("logout-btn")?.addEventListener("click", () => signOut(auth));

window.addEventListener("online", () => {
  if (retryAuthOnOnline && auth.currentUser) {
    handleAuthenticatedUser(auth.currentUser);
  }
});

onAuthStateChanged(auth, (user) => {
  handleAuthenticatedUser(user);
});
