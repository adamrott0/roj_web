import { auth, isTesting } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { initNightMode } from "./nocni-rezim.js?v=2";

const host = window.location.hostname;
const path = window.location.pathname;

let siteRoot = '/';
if (host.includes('github.io')) {
  const repoName = path.split('/')[1]; 
  siteRoot = `/${repoName}/`;
}

let currentUser = null;
let componentsLoaded = false;

async function loadComponent(selector, path) {
  const target = document.querySelector(selector);
  if (!target) return;
  const response = await fetch(siteRoot + path);
  if (!response.ok) throw new Error(`Component failed to load: ${path}`);
  
  target.innerHTML = (await response.text()).replaceAll("{{ROOT}}", siteRoot);
}

function updateAuthUI(user) {
  currentUser = user;
  if (!componentsLoaded) return;

  const navigation = document.querySelector(".site-navigation");
  const footerLogoutContainer = document.getElementById("footer-logout-container");
  const footerLogoutBtn = document.getElementById("footer-logout-btn");

  if (user) {
    if (navigation && !navigation.querySelector('[data-page="admin"]')) {
      const adminLink = document.createElement("a");
      adminLink.href = `${siteRoot}admin/`;
      adminLink.dataset.page = "admin";
      adminLink.className = "nav-leader-link";
      adminLink.textContent = "Sekce pro vedení";
      navigation.append(adminLink);

      if (document.body.dataset.page === "admin") {
        adminLink.setAttribute("aria-current", "page");
      }
    }

    if (footerLogoutContainer) {
      footerLogoutContainer.hidden = false;
    }

    if (footerLogoutBtn && !footerLogoutBtn.dataset.bound) {
      footerLogoutBtn.dataset.bound = "true";
      footerLogoutBtn.addEventListener("click", () => signOut(auth));
    }
  } else {
    navigation?.querySelector('[data-page="admin"]')?.remove();
    if (footerLogoutContainer) {
      footerLogoutContainer.hidden = true;
    }
  }
}

function setupNavigation() {
  const navigation = document.querySelector(".site-navigation");
  const toggle = document.querySelector(".menu-toggle");
  if (!navigation || !toggle) return;

  const page = document.body.dataset.page;
  navigation.querySelector(`[data-page="${page}"]`)?.setAttribute("aria-current", "page");

  let menuCloseTimer = null;
  let onMenuAnimEnd = null;

  const finishClose = () => {
    clearTimeout(menuCloseTimer);
    menuCloseTimer = null;
    if (onMenuAnimEnd) {
      navigation.removeEventListener("animationend", onMenuAnimEnd);
      onMenuAnimEnd = null;
    }
    document.body.classList.remove("menu-closing");
  };

  const openMenu = () => {
    finishClose();
    document.body.classList.add("menu-open");
    toggle.setAttribute("aria-expanded", "true");
  };

  const closeMenu = () => {
    if (!document.body.classList.contains("menu-open")) return;
    finishClose();
    document.body.classList.remove("menu-open");
    toggle.setAttribute("aria-expanded", "false");

    if (window.matchMedia("(max-width: 52rem), (hover: none) and (pointer: coarse) and (max-height: 32rem)").matches) {
      document.body.classList.add("menu-closing");
      onMenuAnimEnd = (e) => {
        if (e.target === navigation) finishClose();
      };
      navigation.addEventListener("animationend", onMenuAnimEnd);
      menuCloseTimer = setTimeout(finishClose, 180);
    }
  };

  toggle.addEventListener("click", () => {
    if (document.body.classList.contains("menu-open")) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  navigation.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      closeMenu();
    }
  });
}

function setupStickyHeader() {
  const header = document.querySelector(".site-header");
  if (!header) return;

  const SHRINK_AT = 60;
  const EXPAND_AT = 15;
  let isScrolled = false;
  let rafId = 0;

  const update = () => {
    rafId = 0;
    const y = window.scrollY;
    if (!isScrolled && y > SHRINK_AT) {
      isScrolled = true;
      header.classList.add("is-scrolled");
    } else if (isScrolled && y < EXPAND_AT) {
      isScrolled = false;
      header.classList.remove("is-scrolled");
    }
  };

  const onScroll = () => {
    if (!rafId) rafId = requestAnimationFrame(update);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  update();
}

async function initializeComponents() {
  initNightMode();
  try {
    await Promise.all([
      loadComponent("[data-component=header]", "components/header.html"),
      loadComponent("[data-component=footer]", "components/footer.html")
    ]);
    componentsLoaded = true;
    const testingBadge = document.getElementById("header-testing-badge");
    const testingBanner = document.getElementById("header-testing-banner");
    if (testingBadge) {
      testingBadge.hidden = !isTesting;
    }
    if (testingBanner) {
      testingBanner.hidden = !isTesting;
    }
    document.body.classList.toggle("is-testing-mode", isTesting);
    setupNavigation();
    setupStickyHeader();
    updateAuthUI(currentUser);
    initNightMode();
  } catch (error) {
    console.error(error);
  }
}

onAuthStateChanged(auth, (user) => {
  updateAuthUI(user);
});

initializeComponents();
