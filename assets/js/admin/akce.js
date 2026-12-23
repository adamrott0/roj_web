import { db, getCollectionName } from "../firebase-config.js";
import {
  collection, doc, getDocs, addDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  escapeHtml, normalizeSearchText, normalizeDigits, matchesContactQuery,
  formatDateRange, formatTimestamp, formatPhoneNumber, getTodayIso,
  getSchoolYear, getUniqueSchoolYears, diffCalendarDays, formatDaysRemaining,
  isValidHttpUrl, hasValidCoords, buildMapyUrl
} from "../utils.js";
import { openModal, closeModal } from "../lightbox.js";
import { createAdminLocationPicker } from "../mapa.js";
import { state, getAdminDisplayName, getAdminDisplayFullName } from "./stav.js";
import { confirmAction, openItemDetailModal } from "./dialogy.js";
import { uploadFlyer, safeDeleteStorageFile } from "./obrazky.js";
import { logAction } from "./historie.js";

/**
 * Sekce Akce (CRUD, nahrávání lístečků, mobilní karty a detail).
 */

let editingEvent = null;
const eventFilters = {
  period: "all",
  flyer: "all",
  visibility: "all",
  location: "all",
  album: "all",
  schoolYear: "all",
  search: ""
};

let eventsList = null;
let countAkce = null;
let missingFlyersSummaryEl = null;
let filterPeriodBtns = [];
let filterFlyerBtns = [];
let filterVisibilityBtns = [];
let filterLocationBtns = [];
let filterAlbumBtns = [];
let filterSchoolYearSelect = null;
let filterSearchInput = null;
let filterSummaryEl = null;
let filterResetBtn = null;
let eventModal = null;
let eventForm = null;
let eventModalTitle = null;
let eventSubmitBtn = null;
let eventFormStatus = null;

let evNameInput = null;
let evDateStartInput = null;
let evDateEndInput = null;
let evMailInput = null;
let evPhoneInput = null;
let evLocationNameInput = null;
let evAlbumUrlInput = null;
let locationPicker = null;
let evFlyerInput = null;
let currentFlyerBox = null;
let currentFlyerLink = null;
let evRemoveFlyerCheckbox = null;
let evHideCheckbox = null;

export async function loadEvents() {
  if (!eventsList) return;
  eventsList.textContent = "Načítám akce…";
  try {
    const q = query(collection(db, getCollectionName("akce")), orderBy("dateStart", "desc"));
    const snapshot = await getDocs(q);
    state.cachedEvents = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (countAkce) countAkce.textContent = state.cachedEvents.length;
    renderEvents();
  } catch (err) {
    console.error(err);
    eventsList.textContent = "Chyba při načítání akcí: " + err.message;
  }
}

function isEventFilterActive() {
  return (
    eventFilters.period !== "all" ||
    eventFilters.flyer !== "all" ||
    eventFilters.visibility !== "all" ||
    eventFilters.location !== "all" ||
    eventFilters.album !== "all" ||
    eventFilters.schoolYear !== "all" ||
    eventFilters.search !== ""
  );
}

function syncEventSchoolYearOptions() {
  if (!filterSchoolYearSelect) return;
  const years = new Set(getUniqueSchoolYears(state.cachedEvents));
  if (eventFilters.schoolYear !== "all") {
    years.add(eventFilters.schoolYear);
  }
  const sortedYears = Array.from(years).sort((a, b) => b.localeCompare(a));

  const defaultOpt = document.createElement("option");
  defaultOpt.value = "all";
  defaultOpt.textContent = "Všechny školní roky";

  const options = [
    defaultOpt,
    ...sortedYears.map((sy) => {
      const opt = document.createElement("option");
      opt.value = sy;
      opt.textContent = `Školní rok ${sy}`;
      return opt;
    })
  ];

  filterSchoolYearSelect.replaceChildren(...options);
  filterSchoolYearSelect.value = eventFilters.schoolYear;
}

function syncEventFilterControls(filteredCount, totalCount) {
  filterPeriodBtns.forEach((btn) => {
    const active = btn.dataset.eventPeriod === eventFilters.period;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  filterFlyerBtns.forEach((btn) => {
    const active = btn.dataset.eventFlyer === eventFilters.flyer;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  filterVisibilityBtns.forEach((btn) => {
    const active = btn.dataset.eventVisibility === eventFilters.visibility;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  filterLocationBtns.forEach((btn) => {
    const active = btn.dataset.eventLocation === eventFilters.location;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  filterAlbumBtns.forEach((btn) => {
    const active = btn.dataset.eventAlbum === eventFilters.album;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  if (filterSchoolYearSelect && filterSchoolYearSelect.value !== eventFilters.schoolYear) {
    filterSchoolYearSelect.value = eventFilters.schoolYear;
  }
  if (filterSearchInput && filterSearchInput.value !== eventFilters.search) {
    filterSearchInput.value = eventFilters.search;
  }

  const active = isEventFilterActive();
  if (filterSummaryEl) {
    if (active && totalCount > 0) {
      filterSummaryEl.textContent = `Zobrazeno ${filteredCount} z ${totalCount}`;
      filterSummaryEl.hidden = false;
    } else {
      filterSummaryEl.hidden = true;
    }
  }
  if (filterResetBtn) {
    filterResetBtn.hidden = !active;
  }
}

function matchesEventSearch(ev, searchNorm, searchDigits, searchNoSpaces) {
  if (normalizeSearchText(ev.name).includes(searchNorm)) return true;
  if (normalizeSearchText(ev.locationName).includes(searchNorm)) return true;

  const formattedRange = formatDateRange(ev.dateStart, ev.dateEnd);
  const rangeNorm = normalizeSearchText(formattedRange);
  if (rangeNorm.includes(searchNorm)) return true;
  if (searchNoSpaces && rangeNorm.replace(/\s+/g, "").includes(searchNoSpaces)) return true;
  if ((ev.dateStart || "").toLowerCase().includes(searchNorm)) return true;
  if ((ev.dateEnd || "").toLowerCase().includes(searchNorm)) return true;

  return matchesContactQuery(ev.mail, ev.phone, searchNorm, searchDigits);
}

function getMissingFlyerAlert(ev, todayIso) {
  const cfg = state.notificationConfig || {
    missingFlyerEnabled: true,
    missingFlyerDaysBefore: 10,
    missingFlyerUrgentDays: 3
  };
  if (!cfg.missingFlyerEnabled || ev.hide || ev.flyerUrl || !ev.dateStart) return null;

  const days = diffCalendarDays(todayIso, ev.dateStart);
  if (days === null || days < 0 || days > cfg.missingFlyerDaysBefore) return null;

  const when = formatDaysRemaining(days);
  if (cfg.missingFlyerUrgentDays > 0 && days <= cfg.missingFlyerUrgentDays) {
    return { level: "urgent", days, label: `Chybí lísteček! (${when})` };
  }
  return { level: "warning", days, label: `Chybí lísteček (${when})` };
}

function syncMissingFlyersCounter(todayIso) {
  if (!missingFlyersSummaryEl) return;
  let count = 0;
  for (const ev of state.cachedEvents) {
    if (getMissingFlyerAlert(ev, todayIso)) count += 1;
  }
  if (count > 0) {
    missingFlyersSummaryEl.textContent = count === 1
      ? "⚠ 1 blížící se akci chybí lísteček"
      : `⚠ ${count} blížícím se akcím chybí lísteček`;
    missingFlyersSummaryEl.hidden = false;
  } else {
    missingFlyersSummaryEl.textContent = "";
    missingFlyersSummaryEl.hidden = true;
  }
}

function buildEventExtrasHtml(ev) {
  const parts = [];
  const hasCoords = hasValidCoords(ev);
  if (hasCoords) {
    parts.push(
      `<a class="admin-meta-link" href="${escapeHtml(buildMapyUrl(ev.lat, ev.lng))}" target="_blank" rel="noopener noreferrer" title="Otevřít v Mapy.com">${escapeHtml(ev.locationName || "Poloha na mapě")} ↗</a>`
    );
  } else if (ev.locationName) {
    parts.push(
      `<span class="admin-meta-muted">${escapeHtml(ev.locationName)} (bez polohy)</span>`
    );
  }
  const safeAlbumUrl = isValidHttpUrl(ev.albumUrl);
  if (safeAlbumUrl) {
    parts.push(
      `<a class="admin-meta-link" href="${escapeHtml(safeAlbumUrl)}" target="_blank" rel="noopener noreferrer">Fotoalbum ↗</a>`
    );
  }
  return parts.join(`<span class="admin-meta-sep" aria-hidden="true">·</span>`);
}

export function renderEvents() {
  if (!eventsList) return;
  const totalCount = state.cachedEvents.length;
  const today = getTodayIso();
  syncMissingFlyersCounter(today);
  syncEventSchoolYearOptions();

  if (!totalCount) {
    syncEventFilterControls(0, 0);
    eventsList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zatím nejsou přidané žádné akce.</p>`;
    return;
  }
  const searchNorm = normalizeSearchText(eventFilters.search);
  const searchDigits = normalizeDigits(eventFilters.search);
  const searchNoSpaces = searchNorm.replace(/\s+/g, "");

  const filteredEvents = state.cachedEvents.filter((ev) => {
    const endDate = ev.dateEnd || ev.dateStart || "";
    if (eventFilters.period === "upcoming" && endDate < today) return false;
    if (eventFilters.period === "past" && endDate >= today) return false;
    if (eventFilters.flyer === "with" && !ev.flyerUrl) return false;
    if (eventFilters.flyer === "without" && ev.flyerUrl) return false;
    if (eventFilters.visibility === "visible" && ev.hide) return false;
    if (eventFilters.visibility === "hidden" && !ev.hide) return false;
    if (eventFilters.location === "with" && !hasValidCoords(ev)) return false;
    if (eventFilters.location === "without" && hasValidCoords(ev)) return false;
    if (eventFilters.album === "with" && !isValidHttpUrl(ev.albumUrl)) return false;
    if (eventFilters.album === "without" && isValidHttpUrl(ev.albumUrl)) return false;
    if (eventFilters.schoolYear !== "all" && getSchoolYear(ev.dateStart) !== eventFilters.schoolYear) return false;
    if (searchNorm && !matchesEventSearch(ev, searchNorm, searchDigits, searchNoSpaces)) return false;
    return true;
  });

  syncEventFilterControls(filteredEvents.length, totalCount);

  if (!filteredEvents.length) {
    eventsList.innerHTML = `<p class="meta" style="padding:.75rem 1rem; margin:0;">Zvoleným filtrům neodpovídá žádná akce.</p>`;
    return;
  }

  const rowsHtml = filteredEvents.map((ev) => {
    const alert = getMissingFlyerAlert(ev, today);
    const rowClass = alert ? ` class="event-row--flyer-${alert.level}"` : "";
    const thumbHtml = ev.flyerUrl
      ? `<img src="${escapeHtml(ev.flyerUrl)}" alt="" class="admin-thumb" data-preview-img="${escapeHtml(ev.flyerUrl)}" loading="lazy" title="Kliknutím zobrazíte lísteček">`
      : `<div class="admin-thumb admin-thumb--empty${alert ? ` admin-thumb--${alert.level}` : ""}" title="${escapeHtml(alert ? alert.label : "Bez lístečku")}"><span>${alert ? "!" : "–"}</span></div>`;
    const alertBadgeHtml = alert
      ? `<span class="badge-flyer-alert badge-flyer-alert--${alert.level}">${escapeHtml(alert.label)}</span>`
      : "";
    const extrasHtml = buildEventExtrasHtml(ev);

    return `
      <tr${rowClass}>
        <td style="width: 3.5rem;">
          ${thumbHtml}
        </td>
        <td>
          <div class="admin-cell-main">
            <strong>${escapeHtml(ev.name)}</strong>
            ${ev.hide ? `<span class="badge-hidden">Skryto</span>` : ""}
            ${alertBadgeHtml}
          </div>
          ${extrasHtml ? `<div class="admin-cell-sub admin-event-extras">${extrasHtml}</div>` : ""}
        </td>
        <td>
          <span class="admin-cell-main" style="white-space: nowrap;">${formatDateRange(ev.dateStart, ev.dateEnd)}</span>
        </td>
        <td>
          ${ev.mail ? `<div class="admin-cell-main"><a href="mailto:${escapeHtml(ev.mail)}">${escapeHtml(ev.mail)}</a></div>` : ""}
          ${ev.phone ? `<div class="admin-cell-sub"><a href="tel:${escapeHtml(ev.phone.replace(/\s+/g, ""))}">${escapeHtml(ev.phone)}</a></div>` : (!ev.mail ? `<span class="meta">–</span>` : "")}
        </td>
        <td class="admin-table-actions">
          <button type="button" class="btn secondary btn-sm" data-edit-event="${escapeHtml(ev.id)}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-event="${escapeHtml(ev.id)}">Smazat</button>
        </td>
        <td style="white-space: nowrap;">
          <div class="admin-cell-main" title="${escapeHtml(ev.updatedBy || "")}">${escapeHtml(getAdminDisplayName(ev.updatedBy))}</div>
          <div class="admin-cell-sub">${formatTimestamp(ev.updatedAt)}</div>
        </td>
      </tr>
    `;
  }).join("");

  const mobileCardsHtml = filteredEvents.map((ev) => {
    const alert = getMissingFlyerAlert(ev, today);
    const cardClass = alert
      ? `admin-mobile-card admin-mobile-card--flyer-${alert.level}`
      : "admin-mobile-card";
    const thumbHtml = ev.flyerUrl
      ? `<img src="${escapeHtml(ev.flyerUrl)}" alt="" class="admin-thumb" data-preview-img="${escapeHtml(ev.flyerUrl)}" loading="lazy" title="Kliknutím zobrazíte lísteček">`
      : `<div class="admin-thumb admin-thumb--empty${alert ? ` admin-thumb--${alert.level}` : ""}" title="${escapeHtml(alert ? alert.label : "Bez lístečku")}"><span>${alert ? "!" : "–"}</span></div>`;
    const alertBadgeHtml = alert
      ? `<span class="badge-flyer-alert badge-flyer-alert--${alert.level}">${escapeHtml(alert.label)}</span>`
      : "";
    const extrasHtml = buildEventExtrasHtml(ev);

    return `
      <article class="${cardClass}">
        <div class="admin-mobile-card__top">
          ${thumbHtml}
          <div class="admin-mobile-card__info">
            <div class="admin-mobile-card__title">
              ${escapeHtml(ev.name)}${ev.hide ? `<span class="badge-hidden">Skryto</span>` : ""}${alertBadgeHtml}
            </div>
            <div class="admin-mobile-card__sub">${formatDateRange(ev.dateStart, ev.dateEnd)}</div>
            ${extrasHtml ? `<div class="admin-mobile-card__sub admin-event-extras">${extrasHtml}</div>` : ""}
          </div>
        </div>
        <div class="admin-mobile-card__actions">
          <button type="button" class="btn secondary btn-sm" data-detail-event="${escapeHtml(ev.id)}">Detail</button>
          <button type="button" class="btn secondary btn-sm" data-edit-event="${escapeHtml(ev.id)}">Upravit</button>
          <button type="button" class="btn danger btn-sm" data-delete-event="${escapeHtml(ev.id)}">Smazat</button>
        </div>
      </article>
    `;
  }).join("");

  eventsList.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table admin-table--akce">
        <colgroup>
          <col style="width: 4.5rem;">
          <col>
          <col style="width: 10.5rem;">
          <col style="width: 15rem;">
          <col style="width: 9.5rem;">
          <col style="width: 9.5rem;">
        </colgroup>
        <thead>
          <tr>
            <th>Lísteček</th>
            <th>Název akce</th>
            <th>Termín</th>
            <th>Kontakt</th>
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
}

async function confirmAndDeleteEvent(ev) {
  const ok = await confirmAction(
    `Smazat akci „${ev.name}“?`,
    "Smazáním se odstraní záznam akce i nahraný lísteček. Tuto operaci nelze vrátit zpět."
  );
  if (!ok) return;
  await deleteEvent(ev);
}

function openEventDetail(ev) {
  const mediaHtml = ev.flyerUrl
    ? `<div class="admin-detail-media">
         <img src="${escapeHtml(ev.flyerUrl)}" alt="Lísteček akce" class="admin-detail-thumb" data-preview-img="${escapeHtml(ev.flyerUrl)}" title="Kliknutím zvětšíte">
       </div>`
    : "";

  const mailHtml = ev.mail
    ? `<a href="mailto:${escapeHtml(ev.mail)}">${escapeHtml(ev.mail)}</a>`
    : '<span class="meta">–</span>';
  const phoneHtml = ev.phone
    ? `<a href="tel:${escapeHtml(ev.phone.replace(/\s+/g, ""))}">${escapeHtml(ev.phone)}</a>`
    : '<span class="meta">–</span>';
  const visibilityHtml = ev.hide
    ? '<span class="badge-hidden" style="margin-left:0;">Skryto na webu</span>'
    : "Zobrazeno na webu";
  const editedByHtml = ev.updatedBy
    ? `${escapeHtml(getAdminDisplayFullName(ev.updatedBy))} · ${formatTimestamp(ev.updatedAt)}`
    : '<span class="meta">–</span>';

  const flyerAlert = getMissingFlyerAlert(ev, getTodayIso());
  const flyerStatusHtml = ev.flyerUrl
    ? "Nahrán (kliknutím na obrázek zvětšíte)"
    : flyerAlert
      ? `<span class="badge-flyer-alert badge-flyer-alert--${flyerAlert.level}" style="margin-left:0;">${escapeHtml(flyerAlert.label)}</span>`
      : "Nenahrán";

  const hasCoords = hasValidCoords(ev);
  const locationNameHtml = ev.locationName
    ? escapeHtml(ev.locationName)
    : '<span class="meta">–</span>';
  const coordsHtml = hasCoords
    ? `${ev.lat.toFixed(5)}, ${ev.lng.toFixed(5)} · <a href="${escapeHtml(buildMapyUrl(ev.lat, ev.lng))}" target="_blank" rel="noopener noreferrer">Otevřít v Mapy.com ↗</a>`
    : '<span class="meta">Nezadána</span>';
  const safeAlbumUrl = isValidHttpUrl(ev.albumUrl);
  const albumHtml = safeAlbumUrl
    ? `<a href="${escapeHtml(safeAlbumUrl)}" target="_blank" rel="noopener noreferrer">Otevřít album ↗</a>`
    : '<span class="meta">–</span>';

  const bodyHtml = `
    ${mediaHtml}
    <dl class="admin-detail-dl">
      <dt>Termín</dt>
      <dd>${formatDateRange(ev.dateStart, ev.dateEnd)}</dd>
      <dt>Viditelnost</dt>
      <dd>${visibilityHtml}</dd>
      <dt>Místo</dt>
      <dd>${locationNameHtml}</dd>
      <dt>Poloha na mapě</dt>
      <dd>${coordsHtml}</dd>
      <dt>Fotoalbum</dt>
      <dd>${albumHtml}</dd>
      <dt>E-mail</dt>
      <dd>${mailHtml}</dd>
      <dt>Telefon</dt>
      <dd>${phoneHtml}</dd>
      <dt>Lísteček</dt>
      <dd>${flyerStatusHtml}</dd>
      <dt>Poslední úprava</dt>
      <dd>${editedByHtml}</dd>
    </dl>
  `;

  openItemDetailModal({
    title: ev.name || "Detail akce",
    bodyHtml,
    onEdit: () => startEditEvent(ev),
    onDelete: () => confirmAndDeleteEvent(ev)
  });
}

function startEditEvent(ev) {
  editingEvent = ev;
  eventModalTitle.textContent = `Úprava akce: ${ev.name}`;
  eventSubmitBtn.textContent = "Uložit změny";

  evNameInput.value = ev.name || "";
  evDateStartInput.value = ev.dateStart || "";
  evDateEndInput.value = ev.dateEnd || "";
  evMailInput.value = ev.mail || "";
  if (evPhoneInput) evPhoneInput.value = ev.phone || "";
  if (evLocationNameInput) evLocationNameInput.value = ev.locationName || "";
  if (evAlbumUrlInput) evAlbumUrlInput.value = ev.albumUrl || "";
  locationPicker?.setCoords(ev.lat, ev.lng);
  locationPicker?.close();
  evFlyerInput.value = "";
  if (evRemoveFlyerCheckbox) evRemoveFlyerCheckbox.checked = false;
  if (evHideCheckbox) evHideCheckbox.checked = Boolean(ev.hide);

  if (ev.flyerUrl) {
    currentFlyerLink.href = ev.flyerUrl;
    currentFlyerLink.dataset.previewImg = ev.flyerUrl;
    currentFlyerBox.hidden = false;
  } else {
    currentFlyerBox.hidden = true;
  }

  setEventStatus("");
  openModal(eventModal);
  evNameInput?.focus();
}

function resetEventForm() {
  editingEvent = null;
  eventForm?.reset();
  eventModalTitle.textContent = "Přidat novou akci";
  eventSubmitBtn.textContent = "Uložit akci";
  currentFlyerBox.hidden = true;
  if (evHideCheckbox) evHideCheckbox.checked = false;
  locationPicker?.reset();
  setEventStatus("");
}

async function handleEventSubmit(e) {
  e.preventDefault();

  if (evDateEndInput.value && evDateEndInput.value < evDateStartInput.value) {
    setEventStatus("Datum konce akce nesmí být dřívější než datum začátku.", true);
    evDateEndInput.focus();
    return;
  }

  const rawAlbumUrl = evAlbumUrlInput ? evAlbumUrlInput.value.trim() : "";
  const validatedAlbumUrl = rawAlbumUrl ? isValidHttpUrl(rawAlbumUrl) : "";
  if (rawAlbumUrl && !validatedAlbumUrl) {
    setEventStatus("Odkaz na fotoalbum musí začínat na http:// nebo https://.", true);
    evAlbumUrlInput?.focus();
    return;
  }

  const coords = locationPicker ? locationPicker.getCoords() : null;

  setEventStatus("Ukládám…");
  eventSubmitBtn.disabled = true;

  try {
    let flyerUrl = editingEvent?.flyerUrl || "";
    let flyerPath = editingEvent?.flyerPath || "";
    const oldPath = editingEvent?.flyerPath || "";
    const newFile = evFlyerInput.files[0];

    if (newFile) {
      setEventStatus("Optimalizuji a nahrávám lísteček…");
      const uploaded = await uploadFlyer(newFile);
      flyerUrl = uploaded.url;
      flyerPath = uploaded.path;
      if (oldPath) await safeDeleteStorageFile(oldPath);
    } else if (editingEvent && evRemoveFlyerCheckbox.checked) {
      if (oldPath) await safeDeleteStorageFile(oldPath);
      flyerUrl = "";
      flyerPath = "";
    }

    const payload = {
      name: evNameInput.value.trim(),
      dateStart: evDateStartInput.value,
      dateEnd: evDateEndInput.value || "",
      mail: evMailInput.value.trim(),
      phone: evPhoneInput ? evPhoneInput.value.trim() : "",
      locationName: evLocationNameInput ? evLocationNameInput.value.trim() : "",
      lat: coords ? coords.lat : null,
      lng: coords ? coords.lng : null,
      albumUrl: validatedAlbumUrl,
      flyerUrl,
      flyerPath,
      hide: Boolean(evHideCheckbox.checked),
      updatedBy: state.currentUser.email,
      updatedAt: serverTimestamp()
    };

    if (editingEvent) {
      const changes = [];
      if ((editingEvent.name || "") !== payload.name) {
        changes.push(`Název: „${editingEvent.name || "–"}“ → „${payload.name}“`);
      }
      const oldDates = formatDateRange(editingEvent.dateStart, editingEvent.dateEnd);
      const newDates = formatDateRange(payload.dateStart, payload.dateEnd);
      if (oldDates !== newDates) {
        changes.push(`Termín: ${oldDates} → ${newDates}`);
      }
      if ((editingEvent.locationName || "") !== payload.locationName) {
        changes.push(`Místo: „${editingEvent.locationName || "–"}“ → „${payload.locationName || "–"}“`);
      }
      const oldCoordsStr = hasValidCoords(editingEvent)
        ? `${editingEvent.lat.toFixed(5)}, ${editingEvent.lng.toFixed(5)}`
        : "–";
      const newCoordsStr = coords
        ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
        : "–";
      if (oldCoordsStr !== newCoordsStr) {
        changes.push(`Poloha na mapě: ${oldCoordsStr} → ${newCoordsStr}`);
      }
      if ((editingEvent.albumUrl || "") !== payload.albumUrl) {
        changes.push(`Fotoalbum: „${editingEvent.albumUrl || "–"}“ → „${payload.albumUrl || "–"}“`);
      }
      if ((editingEvent.mail || "") !== payload.mail) {
        changes.push(`E-mail: „${editingEvent.mail || "–"}“ → „${payload.mail || "–"}“`);
      }
      if ((editingEvent.phone || "") !== payload.phone) {
        changes.push(`Telefon: „${editingEvent.phone || "–"}“ → „${payload.phone || "–"}“`);
      }
      if (newFile) {
        changes.push("Lísteček: nahrán nový obrázek");
      } else if (evRemoveFlyerCheckbox.checked && editingEvent.flyerUrl) {
        changes.push("Lísteček: odstraněn obrázek");
      }
      if (Boolean(editingEvent.hide) !== payload.hide) {
        changes.push(payload.hide ? "Viditelnost: skryto na webu" : "Viditelnost: zobrazeno na webu");
      }

      await updateDoc(doc(db, getCollectionName("akce"), editingEvent.id), payload);
      const summary = changes.length > 0 ? changes.join("; ") : "Úprava údajů akce";
      logAction("update", "akce", payload.name, summary, changes);
    } else {
      await addDoc(collection(db, getCollectionName("akce")), payload);
      logAction("create", "akce", payload.name, `Termín: ${formatDateRange(payload.dateStart, payload.dateEnd)}`, []);
    }

    closeModal(eventModal);
    resetEventForm();
    await loadEvents();
  } catch (err) {
    console.error(err);
    setEventStatus("Chyba při ukládání: " + err.message, true);
  } finally {
    eventSubmitBtn.disabled = false;
  }
}

async function deleteEvent(ev) {
  try {
    if (ev.flyerPath) await safeDeleteStorageFile(ev.flyerPath);
    await deleteDoc(doc(db, getCollectionName("akce"), ev.id));
    logAction("delete", "akce", ev.name, `Termín: ${formatDateRange(ev.dateStart, ev.dateEnd)}`, []);
    if (editingEvent?.id === ev.id) {
      closeModal(eventModal);
      resetEventForm();
    }
    await loadEvents();
  } catch (err) {
    alert("Nepodařilo se smazat akci: " + err.message);
  }
}

function setEventStatus(msg, isError = false) {
  if (!eventFormStatus) return;
  eventFormStatus.textContent = msg;
  eventFormStatus.classList.toggle("error", isError);
}

export function initEvents() {
  eventsList = document.getElementById("events-list");
  countAkce = document.getElementById("count-akce");
  missingFlyersSummaryEl = document.getElementById("missing-flyers-summary");
  filterPeriodBtns = Array.from(document.querySelectorAll("[data-event-period]"));
  filterFlyerBtns = Array.from(document.querySelectorAll("[data-event-flyer]"));
  filterVisibilityBtns = Array.from(document.querySelectorAll("[data-event-visibility]"));
  filterLocationBtns = Array.from(document.querySelectorAll("[data-event-location]"));
  filterAlbumBtns = Array.from(document.querySelectorAll("[data-event-album]"));
  filterSchoolYearSelect = document.getElementById("filter-events-school-year");
  filterSearchInput = document.getElementById("filter-events-search");
  filterSummaryEl = document.getElementById("filter-events-summary");
  filterResetBtn = document.getElementById("filter-events-reset");
  eventModal = document.getElementById("event-modal");
  eventForm = document.getElementById("event-form");
  eventModalTitle = document.getElementById("event-modal-title");
  eventSubmitBtn = document.getElementById("event-submit-btn");
  eventFormStatus = document.getElementById("event-form-status");

  evNameInput = document.getElementById("ev-name");
  evDateStartInput = document.getElementById("ev-date-start");
  evDateEndInput = document.getElementById("ev-date-end");
  evMailInput = document.getElementById("ev-mail");
  evPhoneInput = document.getElementById("ev-phone");
  evLocationNameInput = document.getElementById("ev-location-name");
  evAlbumUrlInput = document.getElementById("ev-album-url");
  locationPicker = createAdminLocationPicker({
    container: document.getElementById("ev-map-picker-host")
  });
  evFlyerInput = document.getElementById("ev-flyer");
  currentFlyerBox = document.getElementById("current-flyer-box");
  currentFlyerLink = document.getElementById("current-flyer-link");
  evRemoveFlyerCheckbox = document.getElementById("ev-remove-flyer");
  evHideCheckbox = document.getElementById("ev-hide");

  evPhoneInput?.addEventListener("input", (e) => {
    e.target.value = formatPhoneNumber(e.target.value);
  });

  filterPeriodBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.eventPeriod || "all";
      eventFilters.period = eventFilters.period === value ? "all" : value;
      renderEvents();
    });
  });

  filterFlyerBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.eventFlyer || "all";
      eventFilters.flyer = eventFilters.flyer === value ? "all" : value;
      renderEvents();
    });
  });

  filterVisibilityBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.eventVisibility || "all";
      eventFilters.visibility = eventFilters.visibility === value ? "all" : value;
      renderEvents();
    });
  });

  filterLocationBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.eventLocation || "all";
      eventFilters.location = eventFilters.location === value ? "all" : value;
      renderEvents();
    });
  });

  filterAlbumBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.eventAlbum || "all";
      eventFilters.album = eventFilters.album === value ? "all" : value;
      renderEvents();
    });
  });

  filterSchoolYearSelect?.addEventListener("change", (e) => {
    eventFilters.schoolYear = e.target.value || "all";
    renderEvents();
  });

  filterSearchInput?.addEventListener("input", (e) => {
    eventFilters.search = e.target.value;
    renderEvents();
  });

  filterResetBtn?.addEventListener("click", () => {
    eventFilters.period = "all";
    eventFilters.flyer = "all";
    eventFilters.visibility = "all";
    eventFilters.location = "all";
    eventFilters.album = "all";
    eventFilters.schoolYear = "all";
    eventFilters.search = "";
    renderEvents();
  });

  missingFlyersSummaryEl?.addEventListener("click", () => {
    eventFilters.period = "upcoming";
    eventFilters.flyer = "without";
    eventFilters.visibility = "visible";
    eventFilters.location = "all";
    eventFilters.album = "all";
    eventFilters.schoolYear = "all";
    eventFilters.search = "";
    renderEvents();
  });

  document.getElementById("open-event-modal-btn")?.addEventListener("click", () => {
    resetEventForm();
    openModal(eventModal);
    evNameInput?.focus();
  });
  document.getElementById("close-event-modal-btn")?.addEventListener("click", () => closeModal(eventModal));
  document.getElementById("event-cancel-btn")?.addEventListener("click", () => closeModal(eventModal));
  eventForm?.addEventListener("submit", handleEventSubmit);

  eventsList?.addEventListener("click", async (e) => {
    const detailBtn = e.target.closest("[data-detail-event]");
    const editBtn = e.target.closest("[data-edit-event]");
    const deleteBtn = e.target.closest("[data-delete-event]");

    if (detailBtn) {
      const ev = state.cachedEvents.find((x) => x.id === detailBtn.dataset.detailEvent);
      if (ev) openEventDetail(ev);
    } else if (editBtn) {
      const ev = state.cachedEvents.find((x) => x.id === editBtn.dataset.editEvent);
      if (ev) startEditEvent(ev);
    } else if (deleteBtn) {
      const ev = state.cachedEvents.find((x) => x.id === deleteBtn.dataset.deleteEvent);
      if (ev) await confirmAndDeleteEvent(ev);
    }
  });
}
