import { db, getCollectionName } from "./firebase-config.js";
import {
  collection, getDocs, query, orderBy
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import "./lightbox.js";

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createLeaderCard(person) {
  const card = createElement("article", "leader-card");

  if (person.photoUrl) {
    const image = createElement("img", "leader-card__photo");
    image.src = person.photoUrl;
    image.alt = `Portrét: ${person.name || ""}`;
    image.loading = "lazy";
    image.style.cursor = "pointer";
    image.title = "Kliknutím zobrazíte fotku";
    image.dataset.previewImg = person.photoUrl;
    image.dataset.previewAlt = `Portrét: ${person.name || ""}`;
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

async function renderLeadership() {
  const container = document.querySelector("#vedeni-seznam");
  if (!container) return;

  container.replaceChildren(createElement("p", "data-status", "Načítám vedoucí…"));

  try {
    const q = query(collection(db, getCollectionName("vedeni")), orderBy("order", "asc"));
    const snapshot = await getDocs(q);

    const leaders = snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((person) => !person.hide);

    if (leaders.length > 0) {
      const grid = createElement("div", "leadership-grid");
      leaders.forEach((person) => grid.append(createLeaderCard(person)));
      container.replaceChildren(grid);
      return;
    }

    container.replaceChildren(createElement("p", "data-status", "Zatím zde nejsou žádní vedoucí."));
  } catch (err) {
    console.error("Nepodařilo se načíst vedení:", err);
    container.replaceChildren(
      createElement("p", "data-status is-error", "Seznam vedoucích se nepodařilo načíst. Zkuste to prosím později.")
    );
  }
}

renderLeadership();
