import { auth, isTesting } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { initNightMode } from "./nocni-rezim.js?v=2";
import { openModal, closeModal } from "./lightbox.js";

const FEEDBACK_EMAIL = "adam.rott@modrykruh.cz";
const FEEDBACK_ISSUES_URL = "https://github.com/adamrott0/roj_web/issues/new";
const CLOSE_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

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

function setupFeedbackModal() {
  const trigger = document.getElementById("footer-feedback-btn");
  if (!trigger || trigger.dataset.bound) return;
  trigger.dataset.bound = "true";

  let modal = null;
  let mailtoLink = null;
  let githubLink = null;
  let copyBtn = null;
  let copyResetTimer = null;

  const ensureModal = () => {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "feedback-modal";
    modal.className = "modal";
    modal.hidden = true;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "feedback-modal-title");
    modal.innerHTML = `
      <div class="confirm-modal__card feedback-modal__card">
        <div class="feedback-modal__header">
          <h3 id="feedback-modal-title">Nahlásit chybu webu</h3>
          <button type="button" class="modal__close-btn" id="feedback-modal-close" aria-label="Zavřít okno">
            ${CLOSE_ICON_SVG}
          </button>
        </div>
        <p class="feedback-modal__text">
          Našli jste na webu chybu nebo máte nápad na zlepšení? Dejte nám vědět e-mailem nebo přes GitHub Issue.
        </p>
        <p class="feedback-modal__email">
          E-mail: <strong>${FEEDBACK_EMAIL}</strong>
        </p>
        <div class="feedback-modal__actions">
          <a class="btn" id="feedback-mailto-link" href="mailto:${FEEDBACK_EMAIL}">Napsat e-mail</a>
          <button type="button" class="btn secondary" id="feedback-copy-email-btn">Zkopírovat e-mail</button>
        </div>
        <div class="feedback-modal__divider"><span>nebo</span></div>
        <a class="btn secondary feedback-modal__github" id="feedback-github-link" href="${FEEDBACK_ISSUES_URL}" target="_blank" rel="noopener noreferrer">
          Založit GitHub Issue ↗
        </a>
      </div>
    `;
    document.body.append(modal);

    mailtoLink = modal.querySelector("#feedback-mailto-link");
    githubLink = modal.querySelector("#feedback-github-link");
    copyBtn = modal.querySelector("#feedback-copy-email-btn");

    modal.querySelector("#feedback-modal-close")?.addEventListener("click", () => {
      closeModal(modal);
    });

    copyBtn?.addEventListener("click", async () => {
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(FEEDBACK_EMAIL);
          copied = true;
        }
      } catch {}

      if (!copied) {
        const helper = document.createElement("textarea");
        helper.value = FEEDBACK_EMAIL;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.append(helper);
        helper.select();
        try {
          copied = document.execCommand("copy");
        } catch {}
        helper.remove();
      }

      clearTimeout(copyResetTimer);
      copyBtn.textContent = copied ? "Zkopírováno ✓" : FEEDBACK_EMAIL;
      copyResetTimer = setTimeout(() => {
        if (copyBtn) copyBtn.textContent = "Zkopírovat e-mail";
      }, 2000);
    });

    return modal;
  };

  trigger.addEventListener("click", () => {
    const m = ensureModal();
    const pageUrl = window.location.href;
    const subject = "Chyba nebo poznámka k webu Oddíl ROJ";
    const body = `Stránka: ${pageUrl}\n\nPopis chyby nebo poznámky:\n`;
    if (mailtoLink) {
      mailtoLink.href = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }
    if (githubLink) {
      githubLink.href = `${FEEDBACK_ISSUES_URL}?title=${encodeURIComponent("Chyba / poznámka k webu")}&body=${encodeURIComponent(`Stránka: ${pageUrl}\n\nPopis:\n`)}`;
    }
    openModal(m);
  });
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
    setupFeedbackModal();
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
