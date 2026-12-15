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

  if (person.name) {
    const nameEl = createElement("h3", "leader-card__name", person.name);
    nameEl.style.setProperty("--len", person.name.length);
    card.append(nameEl);
  }

  if (person.role) {
    const roleEl = createElement("p", "leader-card__role", person.role);
    roleEl.style.setProperty("--len", person.role.length);
    card.append(roleEl);
  }

  if (person.mail) {
    const p = createElement("p", "leader-card__contact leader-card__contact--mail");
    const mail = createElement("a", "", person.mail);
    mail.href = `mailto:${person.mail}`;
    p.style.setProperty("--len", person.mail.length);
    p.append(mail);
    card.append(p);
  }

  if (person.phone) {
    const p = createElement("p", "leader-card__contact leader-card__contact--phone");
    const phone = createElement("a", "", person.phone);
    phone.href = `tel:${person.phone.replace(/\s+/g, "")}`;
    p.style.setProperty("--len", person.phone.length);
    p.append(phone);
    card.append(p);
  }
  return card;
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
    if (leaders.length > 0) {
      const grid = createElement("div", "leadership-grid");
      leaders.forEach((person) => grid.append(createLeaderCard(person)));
      container.replaceChildren(grid);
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
