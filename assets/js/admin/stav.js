/**
 * Sdílený stav administrace a pomocné funkce pro zobrazení přezdívek správců.
 */

export const state = {
  currentUser: null,
  cachedEvents: [],
  cachedNews: [],
  cachedLeaders: [],
  cachedAdmins: [],
  cachedLogs: [],
  notificationConfig: null
};

export function isAdminSuper(adm) {
  return Boolean(adm && adm.isSuperadmin === true);
}

export function isCurrentUserSuperadmin() {
  const email = state.currentUser?.email?.toLowerCase();
  if (!email) return false;
  const found = state.cachedAdmins.find((a) => (a.email || a.id || "").toLowerCase() === email);
  return isAdminSuper(found);
}

export function getAdminDisplayName(email) {
  if (!email) return "–";
  const normalized = email.toLowerCase();
  const found = state.cachedAdmins.find((a) => (a.email || a.id).toLowerCase() === normalized);
  if (found && found.name && found.name.trim()) {
    return found.name.trim();
  }
  return email;
}

export function getAdminDisplayFullName(email) {
  if (!email) return "neznámý uživatel";
  const normalized = email.toLowerCase();
  const found = state.cachedAdmins.find((a) => (a.email || a.id).toLowerCase() === normalized);
  if (found && found.name && found.name.trim()) {
    return `${found.name.trim()} (${email})`;
  }
  return email;
}

export function updateUserBar() {
  const userEmailEl = document.getElementById("user-email");
  if (!userEmailEl || !state.currentUser) return;
  userEmailEl.textContent = getAdminDisplayName(state.currentUser.email);
  userEmailEl.title = state.currentUser.email;
}
