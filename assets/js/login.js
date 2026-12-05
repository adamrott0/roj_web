import { db, auth } from "./firebase-config.js";
import {
  GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  doc, getDoc, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { state, SUPERADMIN_EMAIL, updateUserBar } from "./admin/stav.js";
import { initSharedModals } from "./admin/dialogy.js";
import { initEvents, loadEvents, renderEvents } from "./admin/akce.js";
import { initLeaders, loadLeaders, renderLeaders } from "./admin/vedeni.js";
import { initAdmins, loadAdmins } from "./admin/spravci.js";
import { initLogs, loadLogs, renderLogs } from "./admin/historie.js";

/**
 * Vstupní bod administrace (/admin/) – přihlášení přes Google, inicializace Superadmina a přepínání záložek.
 */

const provider = new GoogleAuthProvider();

const loginView = document.getElementById("login-view");
const adminView = document.getElementById("admin-view");
const userBar = document.getElementById("user-bar");
const authError = document.getElementById("auth-error");

const tabBtnAkce = document.getElementById("tab-btn-akce");
const tabBtnVedeni = document.getElementById("tab-btn-vedeni");
const tabBtnAdmins = document.getElementById("tab-btn-admins");
const tabBtnLog = document.getElementById("tab-btn-log");
const viewAkce = document.getElementById("view-akce");
const viewVedeni = document.getElementById("view-vedeni");
const viewAdmins = document.getElementById("view-admins");
const viewLog = document.getElementById("view-log");

function showAuthError(msg) {
  if (!authError) return;
  authError.textContent = msg;
  authError.hidden = false;
}

function switchTab(tabName) {
  const isAkce = tabName === "akce";
  const isVedeni = tabName === "vedeni";
  const isAdmins = tabName === "admins";
  const isLog = tabName === "log";

  tabBtnAkce?.classList.toggle("is-active", isAkce);
  tabBtnAkce?.setAttribute("aria-selected", isAkce ? "true" : "false");
  if (viewAkce) viewAkce.hidden = !isAkce;

  tabBtnVedeni?.classList.toggle("is-active", isVedeni);
  tabBtnVedeni?.setAttribute("aria-selected", isVedeni ? "true" : "false");
  if (viewVedeni) viewVedeni.hidden = !isVedeni;

  tabBtnAdmins?.classList.toggle("is-active", isAdmins);
  tabBtnAdmins?.setAttribute("aria-selected", isAdmins ? "true" : "false");
  if (viewAdmins) viewAdmins.hidden = !isAdmins;

  tabBtnLog?.classList.toggle("is-active", isLog);
  tabBtnLog?.setAttribute("aria-selected", isLog ? "true" : "false");
  if (viewLog) viewLog.hidden = !isLog;

  if (isAdmins) {
    loadAdmins();
  } else if (isLog) {
    loadLogs();
  }
}

initSharedModals();
initEvents();
initLeaders();
initLogs();
initAdmins({
  onAdminsChanged: () => {
    if (state.cachedEvents.length) renderEvents();
    if (state.cachedLeaders.length) renderLeaders();
    if (state.cachedLogs.length) renderLogs();
  }
});

tabBtnAkce?.addEventListener("click", () => switchTab("akce"));
tabBtnVedeni?.addEventListener("click", () => switchTab("vedeni"));
tabBtnAdmins?.addEventListener("click", () => switchTab("admins"));
tabBtnLog?.addEventListener("click", () => switchTab("log"));

document.getElementById("login-btn")?.addEventListener("click", async () => {
  if (authError) authError.hidden = true;
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    showAuthError("Přihlášení se nezdařilo: " + err.message);
  }
});

document.getElementById("logout-btn")?.addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    state.currentUser = null;
    if (loginView) loginView.hidden = false;
    if (adminView) adminView.hidden = true;
    if (userBar) userBar.hidden = true;
    return;
  }

  // Ověření vůči Firestore Security Rules
  try {
    await getDoc(doc(db, "admin", "access"));
  } catch {
    await signOut(auth);
    showAuthError(`Účet ${user.email} nemá oprávnění pro vstup do administrace.`);
    return;
  }

  state.currentUser = user;
  updateUserBar();
  if (authError) authError.hidden = true;
  if (loginView) loginView.hidden = true;
  if (adminView) adminView.hidden = false;
  if (userBar) userBar.hidden = false;

  // Pokud je přihlášen Superadmin, zkontrolujeme zda existuje jeho dokument v admins a případně ho automaticky inicializujeme
  if (user.email?.toLowerCase() === SUPERADMIN_EMAIL) {
    try {
      const superDocRef = doc(db, "admins", SUPERADMIN_EMAIL);
      const superDoc = await getDoc(superDocRef);
      if (!superDoc.exists()) {
        await setDoc(superDocRef, {
          email: SUPERADMIN_EMAIL,
          name: "Adam",
          isSuperadmin: true,
          editedAt: serverTimestamp(),
          editedBy: SUPERADMIN_EMAIL
        });
      }
    } catch (err) {
      console.warn("Automatická inicializace Superadmina se nezdařila:", err);
    }
  }

  await loadAdmins();
  await Promise.all([loadEvents(), loadLeaders()]);
});
