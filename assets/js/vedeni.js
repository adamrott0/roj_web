import { db, getCollectionName } from "./firebase-config.js";
import {
  collection, getDocs, query, orderBy
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { createElement, isOfflineError } from "./utils.js";
import "./lightbox.js";

function createLeaderCard(person) {
  const card = createElement("article", "leader-card");

  if (person.photoUrl) {
    const photoAlt = person.name ? `Fotka ${person.name}` : "Fotka vedoucího";
    const image = createElement("img", "leader-card__photo");
    image.src = person.photoUrl;
    image.alt = photoAlt;
    image.loading = "lazy";
    image.style.cursor = "pointer";
    image.title = "Kliknutím zobrazíte fotku";
    image.dataset.previewImg = person.photoUrl;
    image.dataset.previewAlt = photoAlt;
    card.append(image);
  } else {
    const placeholder = createElement("div", "leader-card__photo");
    placeholder.setAttribute("aria-hidden", "true");
    card.append(placeholder);
  }

  const nameText = person.name || "";
  const nameEl = createElement("h3", "leader-card__name", nameText);
  if (nameText) {
    nameEl.style.setProperty("--len", nameText.length);
  } else {
    nameEl.setAttribute("aria-hidden", "true");
  }
  card.append(nameEl);

  const roleText = person.role || "";
  const roleEl = createElement("p", "leader-card__role", roleText);
  if (roleText) {
    roleEl.style.setProperty("--len", roleText.length);
  } else {
    roleEl.setAttribute("aria-hidden", "true");
  }
  card.append(roleEl);

  const contacts = [];
  if (person.mail) contacts.push({ type: "mail", value: person.mail });
  if (person.phone) contacts.push({ type: "phone", value: person.phone });

  contacts.forEach((contact, idx) => {
    const p = createElement("p", `leader-card__contact leader-card__contact--${contact.type}`);
    p.dataset.slot = String(idx + 1);
    const link = createElement("a", "", contact.value);
    link.href = contact.type === "mail"
      ? `mailto:${contact.value}`
      : `tel:${contact.value.replace(/\s+/g, "")}`;
    p.style.setProperty("--len", contact.value.length);
    p.append(link);
    card.append(p);
  });
  return card;
}

let leadershipResizeObserver = null;

function fitLeaderGridTexts(grid) {
  if (!grid) return;
  const targets = grid.querySelectorAll(".leader-card__name, .leader-card__role, .leader-card__contact");
  targets.forEach((el) => {
    el.style.fontSize = "";
  });
  targets.forEach((el) => {
    const content = el.firstElementChild || el;
    const text = (content.textContent || "").trim();
    if (!text || el.clientWidth <= 0) return;
    if (el.scrollWidth > el.clientWidth + 1) {
      const currentPx = parseFloat(window.getComputedStyle(el).fontSize) || 14;
      const fittedPx = Math.max(9, Math.floor(currentPx * (el.clientWidth / el.scrollWidth) * 0.98 * 10) / 10);
      el.style.fontSize = `${fittedPx}px`;
    }
  });
}

let retryLeadershipOnOnline = false;

async function renderLeadership() {
  const container = document.querySelector("#vedeni-seznam");
  if (!container) return;

  container.replaceChildren(createElement("p", "data-status", "Načítám vedoucí…"));

  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("client is offline");
    }
    const q = query(collection(db, getCollectionName("vedeni")), orderBy("order", "asc"));
    const snapshot = await getDocs(q);

    const leaders = snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((person) => !person.hide);

    retryLeadershipOnOnline = false;
    if (leadershipResizeObserver) {
      leadershipResizeObserver.disconnect();
      leadershipResizeObserver = null;
    }
    if (leaders.length > 0) {
      const grid = createElement("div", "leadership-grid");
      leaders.forEach((person) => grid.append(createLeaderCard(person)));
      container.replaceChildren(grid);
      fitLeaderGridTexts(grid);
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => {
          if (grid.isConnected) fitLeaderGridTexts(grid);
        });
      }
      if (typeof ResizeObserver === "function") {
        leadershipResizeObserver = new ResizeObserver(() => fitLeaderGridTexts(grid));
        leadershipResizeObserver.observe(grid);
      }
      return;
    }

    container.replaceChildren(createElement("p", "data-status", "Seznam vedoucích je zatím prázdný."));
  } catch (err) {
    console.error("Nepodařilo se načíst vedení:", err);
    const offline = isOfflineError(err);
    retryLeadershipOnOnline = offline;
    const msg = offline
      ? "Seznam vedoucích se nepodařilo načíst – zkontrolujte prosím připojení k internetu."
      : "Seznam vedoucích se nepodařilo načíst. Zkuste to prosím později.";
    container.replaceChildren(
      createElement("p", "data-status is-error", msg)
    );
  }
}

window.addEventListener("online", () => {
  if (retryLeadershipOnOnline) renderLeadership();
});

renderLeadership();
