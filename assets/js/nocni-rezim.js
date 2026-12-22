const STORAGE_KEY = "roj_night_mode";
const POINTER_STORAGE_KEY = "roj_night_pointer";
const CLICKS_NEEDED = 5;
const CLICK_RESET_MS = 3000;
const TOUCH_GUARD_MS = 600;
const POINTER_SAVE_INTERVAL_MS = 250;
const MAX_SPARKS = 64;
const UNIT_SEC = 0.21;
const IMG_FIRE_X = 0.49;
const IMG_FIRE_Y = 0.55;

// Morseovka pro "ROJ": R (.-.), O (---), J (.---) + pauza mezi znaky (-3) a na konci (-7)
const MORSE_SEGMENTS = [
  1, -1, 3, -1, 1, -3,
  3, -1, 3, -1, 3, -3,
  1, -1, 3, -1, 3, -1, 3, -7
];

const MORSE_TOTAL_UNITS = MORSE_SEGMENTS.reduce((sum, seg) => sum + Math.abs(seg), 0);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function readNightStorage() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeNightStorage(active) {
  try {
    if (active) {
      sessionStorage.setItem(STORAGE_KEY, "1");
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // V anonymním režimu nebo při blokovaném storage ignorujeme
  }
}

function readSavedPointer(viewW, viewH) {
  try {
    const raw = sessionStorage.getItem(POINTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Number.isFinite(parsed?.x) || !Number.isFinite(parsed?.y)) return null;
    return {
      x: clamp(parsed.x, 0, viewW),
      y: clamp(parsed.y, 0, viewH)
    };
  } catch {
    return null;
  }
}

function writeSavedPointer(x, y) {
  try {
    sessionStorage.setItem(POINTER_STORAGE_KEY, JSON.stringify({
      x: Math.round(x),
      y: Math.round(y)
    }));
  } catch {
    // Ignorujeme při blokovaném storage
  }
}

function getMorseState(clockSec) {
  const unitPos = ((clockSec / UNIT_SEC) % MORSE_TOTAL_UNITS + MORSE_TOTAL_UNITS) % MORSE_TOTAL_UNITS;
  let acc = 0;
  for (const seg of MORSE_SEGMENTS) {
    acc += Math.abs(seg);
    if (unitPos < acc) return seg > 0 ? 1 : 0;
  }
  return 0;
}

/**
 * Spočítá polohu ohně ve viewportu podle reálného vykreslení `object-fit: cover`.
 */
function getBonfireViewportPos(heroEl, heroImg, viewW, viewH) {
  if (!heroEl || !heroImg) return { visible: false, x: 0, y: 0 };

  const heroRect = heroEl.getBoundingClientRect();
  if (heroRect.width <= 0 || heroRect.height <= 0) {
    return { visible: false, x: 0, y: 0 };
  }

  const imgRect = heroImg.getBoundingClientRect();
  const natW = heroImg.naturalWidth || 1920;
  const natH = heroImg.naturalHeight || 1280;
  const scale = Math.max(imgRect.width / natW, imgRect.height / natH);
  const drawW = natW * scale;
  const drawH = natH * scale;
  const offsetX = (imgRect.width - drawW) * 0.5;
  const offsetY = (imgRect.height - drawH) * 0.5;

  const x = imgRect.left + offsetX + drawW * IMG_FIRE_X;
  const y = imgRect.top + offsetY + drawH * IMG_FIRE_Y;

  const inHero = x >= heroRect.left && x <= heroRect.right && y >= heroRect.top && y <= heroRect.bottom;
  const nearViewport = y >= -120 && y <= viewH + 120 && x >= -120 && x <= viewW + 120;

  return { visible: inHero && nearViewport, x, y };
}

function drawRadialHole(ctx, x, y, r, stops) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [offset, alpha] of stops) {
    grad.addColorStop(offset, `rgba(0, 0, 0, ${alpha})`);
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function createNightControls(onExit, onVlciBack) {
  const existingControls = document.getElementById("night-mode-controls");
  const existingExit = document.getElementById("night-mode-exit");
  const existingBack = document.getElementById("night-vlci-back");
  if (existingControls && existingExit) {
    return {
      controlsEl: existingControls,
      exitBtn: existingExit,
      vlciBackBtn: existingBack
    };
  }

  const controlsEl = document.createElement("div");
  controlsEl.id = "night-mode-controls";
  controlsEl.className = "night-mode-controls";

  let vlciBackBtn = null;
  if (typeof onVlciBack === "function") {
    vlciBackBtn = document.createElement("button");
    vlciBackBtn.type = "button";
    vlciBackBtn.id = "night-vlci-back";
    vlciBackBtn.className = "night-vlci-back";
    vlciBackBtn.hidden = true;
    vlciBackBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="m15 18-6-6 6-6"/>' +
      "</svg>" +
      "<span>Zpět</span>";
    vlciBackBtn.addEventListener("click", onVlciBack);
    controlsEl.append(vlciBackBtn);
  }

  const exitBtn = document.createElement("button");
  exitBtn.type = "button";
  exitBtn.id = "night-mode-exit";
  exitBtn.className = "night-mode-exit";
  exitBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="4"/>' +
      '<path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/>' +
      '<path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/>' +
      '<path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>' +
    "</svg>" +
    "<span>Rozsvítit</span>";
  exitBtn.addEventListener("click", onExit);
  controlsEl.append(exitBtn);

  document.body.append(controlsEl);
  return { controlsEl, exitBtn, vlciBackBtn };
}

let controllerInitialized = false;
let bindTriggerHandler = null;

/**
 * Inicializuje tajný noční režim s baterkou a interaktivním ohněm na Fotogalerii.
 */
export function initNightMode() {
  if (controllerInitialized) {
    bindTriggerHandler?.();
    return;
  }
  controllerInitialized = true;

  if (document.body.dataset.page === "admin") {
    document.documentElement.classList.remove("night-mode-preload");
    bindTriggerHandler = () => {
      const trigger = document.getElementById("footer-night-trigger");
      if (trigger) trigger.hidden = true;
    };
    bindTriggerHandler();
    return;
  }

  let trigger = null;

  const isGallery = document.body.dataset.page === "gallery";
  const isCamp = document.body.dataset.page === "camp";
  const heroEl = isGallery ? document.querySelector(".hero") : null;
  const heroImg = heroEl ? heroEl.querySelector("img") : null;

  const vlciCtaWrap = isCamp ? document.getElementById("night-vlci-cta-wrap") : null;
  const vlciOpenBtn = isCamp ? document.getElementById("night-vlci-open") : null;
  const vlciStageEl = isCamp ? document.getElementById("night-vlci-stage") : null;

  let vlciOpen = false;
  let nightVlciScene = null;
  let nightVlciLoading = false;

  function ensureVlciScene() {
    if (!isCamp || !vlciOpen || nightVlciScene || nightVlciLoading) return;
    nightVlciLoading = true;
    import("./nocni-vlci.js")
      .then((mod) => {
        nightVlciLoading = false;
        if (!active || !vlciOpen) return;
        nightVlciScene = mod.createNightVlciScene?.() || null;
        nightVlciScene?.resize();
        if (nightVlciScene) {
          nightVlciScene.render(performance.now());
          requestAnimationFrame(() => {
            if (active && vlciOpen) nightVlciScene?.resize();
          });
        }
      })
      .catch((err) => {
        nightVlciLoading = false;
        console.error("Nepodařilo se načíst noční scénu Vlčí jámy:", err);
      });
  }

  function setPageShellInert(isInert) {
    for (const sel of ['[data-component="header"]', "main", '[data-component="footer"]']) {
      const el = document.querySelector(sel);
      if (el) el.inert = isInert;
    }
  }

  let active = false;
  let clicks = 0;
  let clickResetTimer = 0;
  let nudgeTimer = 0;

  let canvas = null;
  let ctx = null;
  let controlsEl = null;
  let exitBtn = null;
  let vlciBackBtn = null;
  let rafId = 0;
  let lastFrameAt = 0;
  let timeSec = 0;

  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let fadeAlpha = 0;
  let fadeTarget = 0;

  // Poslední známá pozice kurzoru napříč přechody stránek (na Fotogalerii výchozí bod mimo oheň)
  const savedPointer = readSavedPointer(viewW, viewH);
  let hasPointer = Boolean(savedPointer);
  let lastPointerX = savedPointer ? savedPointer.x : viewW * 0.5;
  let lastPointerY = savedPointer ? savedPointer.y : (isGallery ? viewH * 0.78 : viewH * 0.45);
  let lastTouchAt = 0;
  let lastPointerSavedAt = 0;

  let targetX = lastPointerX;
  let targetY = lastPointerY;
  let beamX = lastPointerX;
  let beamY = lastPointerY;

  // Stav slavnostního ohně na Fotogalerii
  let fireHeat = 0;
  let morseClock = 0;
  let morseSmooth = 0;
  let idleFlicker = 0.5;
  let idleFlickerTarget = 0.6;
  let idleFlickerTimer = 0;
  let sparkCooldown = 0;
  let burstCooldown = 1.2 + Math.random() * 1.6;
  let burstRemaining = 0;
  let burstStepTimer = 0;
  const sparks = [];

  function syncTriggerState() {
    if (!trigger) return;
    trigger.classList.toggle("is-active", active);
    trigger.setAttribute("aria-pressed", String(active));
  }

  function clearTriggerProgress() {
    clicks = 0;
    clearTimeout(clickResetTimer);
    if (trigger) {
      trigger.style.removeProperty("--moon-step");
      trigger.classList.remove("is-nudged");
    }
  }

  function resizeCanvas() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    if (isCamp && vlciOpen) nightVlciScene?.resize();
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(viewW * dpr));
    canvas.height = Math.max(1, Math.floor(viewH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function maybeSavePointer(x, y, force = false) {
    const now = performance.now();
    if (!force && (!active || now - lastPointerSavedAt < POINTER_SAVE_INTERVAL_MS)) return;
    lastPointerSavedAt = now;
    writeSavedPointer(x, y);
  }

  function onMouseMove(event) {
    if (performance.now() - lastTouchAt < TOUCH_GUARD_MS) return;
    hasPointer = true;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    targetX = event.clientX;
    targetY = event.clientY;
    maybeSavePointer(targetX, targetY);
  }

  function onTouchPointer(event) {
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    lastTouchAt = performance.now();
    hasPointer = true;
    const tx = touch.clientX;
    const ty = Math.max(36, touch.clientY - 44);
    lastPointerX = tx;
    lastPointerY = ty;
    targetX = tx;
    targetY = ty;
    maybeSavePointer(targetX, targetY);
  }

  function onDocumentClick(event) {
    if (event.clientX === 0 && event.clientY === 0) {
      if (hasPointer) writeSavedPointer(lastPointerX, lastPointerY);
      return;
    }
    const isTouchClick = performance.now() - lastTouchAt < TOUCH_GUARD_MS;
    const cx = event.clientX;
    const cy = isTouchClick ? Math.max(36, event.clientY - 44) : event.clientY;
    hasPointer = true;
    lastPointerX = cx;
    lastPointerY = cy;
    targetX = cx;
    targetY = cy;
    maybeSavePointer(cx, cy, true);

    if (active && isGallery && !event.target?.closest("a, button, input, select, textarea, summary")) {
      triggerFirePokeBurst(event.clientX, event.clientY);
    }
  }

  function onPageHide() {
    if (hasPointer) {
      writeSavedPointer(lastPointerX, lastPointerY);
    }
  }

  function onKeyDown(event) {
    if (event.key !== "Escape" || !active) return;
    if (document.querySelector(".modal:not([hidden])")) return;
    if (isCamp && vlciOpen) {
      closeVlciScene({ restoreFocus: true });
      return;
    }
    deactivateNightMode();
  }

  function attachRuntimeListeners() {
    window.addEventListener("resize", resizeCanvas);
    document.addEventListener("touchstart", onTouchPointer, { passive: true });
    document.addEventListener("touchmove", onTouchPointer, { passive: true });
    document.addEventListener("keydown", onKeyDown);
  }

  function detachRuntimeListeners() {
    window.removeEventListener("resize", resizeCanvas);
    document.removeEventListener("touchstart", onTouchPointer);
    document.removeEventListener("touchmove", onTouchPointer);
    document.removeEventListener("keydown", onKeyDown);
  }

  function spawnSpark(fireX, fireY, isBurst = false, force = false, jitter = 26) {
    if (sparks.length >= MAX_SPARKS) {
      if (!force) return;
      sparks.shift();
    }
    const angle = Math.random() * Math.PI * 2;
    const speed = isBurst
      ? 280 + Math.random() * 260
      : 95 + Math.random() * 145;
    const life = isBurst
      ? 1.6 + Math.random() * 1.6
      : 1.4 + Math.random() * 1.4;
    const drag = isBurst ? 0.38 : 0.54;
    const jitterX = (Math.random() - 0.5) * jitter;
    const jitterY = (Math.random() - 0.5) * jitter;

    sparks.push({
      x: fireX + window.scrollX + jitterX,
      y: fireY + window.scrollY + jitterY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life,
      drag,
      lightR: isBurst ? 15 + Math.random() * 13 : 13 + Math.random() * 11,
      coreR: isBurst ? 1.4 + Math.random() * 1.0 : 1.2 + Math.random() * 0.9,
      wobbleFreq: 3.5 + Math.random() * 4.5,
      wobblePhase: Math.random() * Math.PI * 2
    });
  }

  function isMobileMenuObscuringFire() {
    return document.body.classList.contains("menu-open") || document.body.classList.contains("menu-closing");
  }

  function triggerFirePokeBurst(clickX, clickY) {
    if (!active || !isGallery || fadeTarget === 0 || isMobileMenuObscuringFire()) return;
    const firePos = getBonfireViewportPos(heroEl, heroImg, viewW, viewH);
    if (!firePos.visible) return;

    const beamR = clamp(Math.min(viewW, viewH) * 0.24, 130, 210);
    if (Math.hypot(clickX - firePos.x, clickY - firePos.y) >= beamR * 0.72) return;

    const count = 9 + Math.floor(Math.random() * 6);
    for (let i = 0; i < count; i++) {
      spawnSpark(clickX, clickY, Math.random() < 0.75, true, 10);
    }

    idleFlicker = 1;
    idleFlickerTarget = 1;
  }

  function updateSparks(dt, firePos) {
    if (firePos.visible && fireHeat > 0.25) {
      const rate = lerp(7, 15, clamp(fireHeat * (0.45 + 0.55 * morseSmooth), 0, 1));
      sparkCooldown -= dt * rate;
      while (sparkCooldown <= 0) {
        spawnSpark(firePos.x, firePos.y, false);
        sparkCooldown += 0.65 + Math.random() * 0.7;
      }
    }

    // Zapraskání ohně: série několika rychlých jisker těsně po sobě, pak pauza
    if (firePos.visible && fireHeat > 0.35) {
      if (burstRemaining > 0) {
        burstStepTimer -= dt;
        while (burstRemaining > 0 && burstStepTimer <= 0) {
          spawnSpark(firePos.x, firePos.y, true);
          burstRemaining -= 1;
          if (burstRemaining > 0) {
            burstStepTimer += 0.025 + Math.random() * 0.055;
          } else {
            burstCooldown = 2.2 + Math.random() * 2.4;
          }
        }
      } else {
        burstCooldown -= dt;
        if (burstCooldown <= 0) {
          burstRemaining = 5 + Math.floor(Math.random() * 6);
          burstStepTimer = 0;
        }
      }
    } else if (fireHeat <= 0.25) {
      burstRemaining = 0;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        sparks.splice(i, 1);
        continue;
      }

      const drag = Math.exp(-dt * s.drag);
      s.vx *= drag;
      s.vy *= drag;
      const sway = Math.sin(timeSec * s.wobbleFreq + s.wobblePhase) * 22;
      const perpX = -s.vy;
      const perpY = s.vx;
      const len = Math.hypot(perpX, perpY) || 1;

      s.x += (s.vx + (perpX / len) * sway * 0.35) * dt;
      s.y += (s.vy + (perpY / len) * sway * 0.35) * dt;
    }
  }

  function renderDarknessLayer() {
    const shift = Math.sin(timeSec * 0.37) * 0.5 + 0.5;
    const shift2 = Math.cos(timeSec * 0.23) * 0.5 + 0.5;
    const fireLift = fireHeat * 0.055;
    const alpha = (0.985 - fireLift) * fadeAlpha;
    const cloudScale = 1 - fireHeat * 0.25;

    const c1 = `rgba(${Math.round(lerp(2, 6, shift))}, ${Math.round(lerp(6, 10, shift))}, ${Math.round(lerp(5, 12, shift2))}, ${alpha})`;
    const c2 = `rgba(${Math.round(lerp(3, 7, shift2))}, ${Math.round(lerp(5, 9, shift))}, ${Math.round(lerp(13, 8, shift))}, ${alpha})`;
    const c3 = `rgba(${Math.round(lerp(5, 2, shift))}, ${Math.round(lerp(8, 6, shift2))}, ${Math.round(lerp(7, 12, shift))}, ${alpha})`;

    const bgGrad = ctx.createLinearGradient(0, 0, viewW, viewH);
    bgGrad.addColorStop(0, c1);
    bgGrad.addColorStop(0.5 + Math.sin(timeSec * 0.19) * 0.12, c2);
    bgGrad.addColorStop(1, c3);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Mírné pomalu plující vrstvy lesní noci proti plochému jednolitému stínu
    const cloud1X = viewW * (0.3 + Math.sin(timeSec * 0.17) * 0.18);
    const cloud1Y = viewH * (0.35 + Math.cos(timeSec * 0.13) * 0.16);
    const cloud1R = Math.max(viewW, viewH) * 0.65;
    const g1 = ctx.createRadialGradient(cloud1X, cloud1Y, 0, cloud1X, cloud1Y, cloud1R);
    g1.addColorStop(0, `rgba(12, 26, 19, ${0.14 * cloudScale * fadeAlpha})`);
    g1.addColorStop(1, "rgba(12, 26, 19, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, viewW, viewH);

    const cloud2X = viewW * (0.72 + Math.cos(timeSec * 0.14) * 0.16);
    const cloud2Y = viewH * (0.68 + Math.sin(timeSec * 0.11) * 0.15);
    const cloud2R = Math.max(viewW, viewH) * 0.6;
    const g2 = ctx.createRadialGradient(cloud2X, cloud2Y, 0, cloud2X, cloud2Y, cloud2R);
    g2.addColorStop(0, `rgba(8, 14, 30, ${0.16 * cloudScale * fadeAlpha})`);
    g2.addColorStop(1, "rgba(8, 14, 30, 0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  function renderFlashlightCutout(beamR) {
    const pulse =
      1 +
      Math.sin(timeSec * 2.1) * 0.032 +
      Math.sin(timeSec * 5.7) * 0.018 +
      Math.sin(timeSec * 13.1) * 0.009;
    const r = beamR * pulse;

    // 1. Hlavní stálý organický eliptický kužel (bez skokového otáčení podle myši)
    ctx.save();
    ctx.translate(beamX, beamY);
    ctx.rotate(-0.18);
    ctx.scale(1.06, 0.94);
    drawRadialHole(ctx, 0, 0, r, [
      [0, fadeAlpha],
      [0.32, 0.85 * fadeAlpha],
      [0.66, 0.4 * fadeAlpha],
      [1, 0]
    ]);
    ctx.restore();

    // 2. Druhý mírně posunutý lalok, aby okraj nebyl sterilně kruhový
    const lobeX = beamX + Math.cos(timeSec * 0.95) * 10;
    const lobeY = beamY + Math.sin(timeSec * 0.72) * 10;
    ctx.save();
    ctx.translate(lobeX, lobeY);
    ctx.rotate(-0.4 + Math.cos(timeSec * 0.55) * 0.14);
    ctx.scale(0.92, 1.08);
    drawRadialHole(ctx, 0, 0, r * 0.92, [
      [0, 0.58 * fadeAlpha],
      [0.5, 0.32 * fadeAlpha],
      [1, 0]
    ]);
    ctx.restore();

    // 3. Jasnější středový střed baterky
    drawRadialHole(ctx, beamX, beamY, r * 0.46, [
      [0, 0.96 * fadeAlpha],
      [0.55, 0.65 * fadeAlpha],
      [1, 0]
    ]);
  }

  function renderBonfireCutout(firePos, beamR) {
    if (!firePos.visible) return 0;

    const fireMaxR = clamp(Math.min(viewW, viewH) * 0.37, 200, 340);
    const idleR = lerp(24, 46, idleFlicker);
    const idleAlpha = (0.45 + 0.45 * idleFlicker) * (1 - fireHeat * 0.6) * fadeAlpha;

    // Základní malé náhodné problikávání ohně před posvícením (kulaté světlo)
    drawRadialHole(ctx, firePos.x, firePos.y, idleR, [
      [0, idleAlpha],
      [0.5, idleAlpha * 0.55],
      [1, 0]
    ]);

    if (fireHeat <= 0.01) return idleR;

    const microFlicker = 1 + Math.sin(timeSec * 14.3) * 0.025 + Math.cos(timeSec * 23.1) * 0.015;
    const activeTargetR = Math.max(fireMaxR, beamR * 1.45) * (0.56 + 0.44 * morseSmooth) * microFlicker;
    const fireR = lerp(idleR, activeTargetR, fireHeat);
    const peakAlpha = lerp(idleAlpha, (0.72 + 0.27 * morseSmooth) * fadeAlpha, fireHeat);

    // Větší organické světlo ohně prosvěcující širší okolí
    ctx.save();
    ctx.translate(firePos.x, firePos.y);
    ctx.rotate(Math.sin(timeSec * 1.6) * 0.08);
    ctx.scale(1.05, 0.96);
    drawRadialHole(ctx, 0, 0, fireR, [
      [0, peakAlpha],
      [0.35, peakAlpha * 0.84],
      [0.68, peakAlpha * 0.42],
      [1, 0]
    ]);
    ctx.restore();

    // Tancující sekundární lalok plamenů
    const flameOffX = Math.sin(timeSec * 3.8) * 14 * fireHeat;
    const flameOffY = -12 * fireHeat + Math.cos(timeSec * 4.4) * 8 * fireHeat;
    ctx.save();
    ctx.translate(firePos.x + flameOffX, firePos.y + flameOffY);
    ctx.scale(0.92, 1.12);
    drawRadialHole(ctx, 0, 0, fireR * 0.72, [
      [0, peakAlpha * 0.75],
      [0.55, peakAlpha * 0.35],
      [1, 0]
    ]);
    ctx.restore();

    return fireR;
  }

  function renderSparksCutout() {
    for (const s of sparks) {
      const vx = s.x - window.scrollX;
      const vy = s.y - window.scrollY;
      if (vx < -60 || vx > viewW + 60 || vy < -60 || vy > viewH + 60) continue;

      const lifeRatio = 1 - s.age / s.life;
      const lifeAlpha = Math.sin(clamp(lifeRatio, 0, 1) * Math.PI * 0.5);
      const sparkFlicker = 0.5 + 0.5 * Math.sin(timeSec * 19 + s.wobblePhase);
      const r = s.lightR * (0.55 + 0.45 * lifeRatio);
      const alpha = (0.4 + 0.18 * sparkFlicker) * lifeAlpha * fadeAlpha;

      drawRadialHole(ctx, vx, vy, r, [
        [0, alpha],
        [0.45, alpha * 0.36],
        [1, 0]
      ]);
    }
  }

  function renderWarmTintLayer(beamR, firePos, fireR) {
    // Jemný teplý nádech kužele baterky
    const beamTint = ctx.createRadialGradient(beamX, beamY, 0, beamX, beamY, beamR * 0.95);
    beamTint.addColorStop(0, `rgba(255, 240, 205, ${0.08 * fadeAlpha})`);
    beamTint.addColorStop(0.55, `rgba(255, 232, 185, ${0.04 * fadeAlpha})`);
    beamTint.addColorStop(1, "rgba(255, 232, 185, 0)");
    ctx.fillStyle = beamTint;
    ctx.beginPath();
    ctx.arc(beamX, beamY, beamR * 0.95, 0, Math.PI * 2);
    ctx.fill();

    // Oranžová záře ohně (klidová jiskra i rozhořená morseovka ROJ)
    if (firePos.visible) {
      const idleTintR = 38;
      const idleTintAlpha = 0.48 * idleFlicker * (1 - fireHeat * 0.65) * fadeAlpha;
      if (idleTintAlpha > 0.005) {
        const ig = ctx.createRadialGradient(firePos.x, firePos.y, 0, firePos.x, firePos.y, idleTintR);
        ig.addColorStop(0, `rgba(255, 165, 55, ${idleTintAlpha})`);
        ig.addColorStop(0.5, `rgba(255, 92, 20, ${idleTintAlpha * 0.38})`);
        ig.addColorStop(1, "rgba(255, 92, 20, 0)");
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(firePos.x, firePos.y, idleTintR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (fireHeat > 0.01 && fireR > 0) {
        const glowR = fireR * 1.15;
        const pulsePower = fireHeat * (0.48 + 0.52 * morseSmooth) * fadeAlpha;
        const fg = ctx.createRadialGradient(firePos.x, firePos.y, 0, firePos.x, firePos.y, glowR);
        fg.addColorStop(0, `rgba(255, 198, 96, ${0.28 * pulsePower})`);
        fg.addColorStop(0.38, `rgba(255, 118, 28, ${0.24 * pulsePower})`);
        fg.addColorStop(0.72, `rgba(215, 58, 12, ${0.1 * pulsePower})`);
        fg.addColorStop(1, "rgba(215, 58, 12, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(firePos.x, firePos.y, glowR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Oranžový svit a jasná žhavá jádra odlétajících jisker
    for (const s of sparks) {
      const vx = s.x - window.scrollX;
      const vy = s.y - window.scrollY;
      if (vx < -60 || vx > viewW + 60 || vy < -60 || vy > viewH + 60) continue;

      const lifeRatio = clamp(1 - s.age / s.life, 0, 1);
      const lifeAlpha = Math.sin(lifeRatio * Math.PI * 0.5);
      const haloR = s.lightR * 0.85;

      const sg = ctx.createRadialGradient(vx, vy, 0, vx, vy, haloR);
      sg.addColorStop(0, `rgba(255, 156, 48, ${0.24 * lifeAlpha * fadeAlpha})`);
      sg.addColorStop(0.5, `rgba(255, 102, 24, ${0.09 * lifeAlpha * fadeAlpha})`);
      sg.addColorStop(1, "rgba(255, 102, 24, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(vx, vy, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 234, 170, ${0.76 * lifeAlpha * fadeAlpha})`;
      ctx.beginPath();
      ctx.arc(vx, vy, s.coreR * (0.65 + 0.35 * lifeRatio), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderVlciFireCutout(stateVlci) {
    if (!stateVlci || !stateVlci.visible) return null;

    const fastFlicker =
      0.075 * Math.sin(timeSec * 7.8) +
      0.055 * Math.sin(timeSec * 14.3 + 0.9) +
      0.035 * Math.sin(timeSec * 23.1);
    const pokeBoost = stateVlci.pokeBoost || 0;
    const liveEnergy = clamp(
      stateVlci.lightIntensity + fastFlicker + (stateVlci.avgHeat - 0.55) * 0.32 + pokeBoost * 0.35,
      0.62,
      1.78
    );

    const sceneW = stateVlci.sceneW || viewW;
    const sceneH = stateVlci.sceneH || viewH;

    // 1. Rovnoměrné lehké noční šero přes CELÝ obdélník obrázku vč. všech 4 rohů
    //    (jemný fade-out na samotných okrajích obrázku dělá CSS mask-image)
    ctx.fillStyle = `rgba(0, 0, 0, ${0.72 * fadeAlpha})`;
    ctx.fillRect(stateVlci.sceneLeft, stateVlci.sceneTop, sceneW, sceneH);

    // Jemný kužel přímo kolem srpku měsíce a hvězd vpravo nahoře
    const moonR = sceneW * 0.24;
    drawRadialHole(ctx, stateVlci.moonX, stateVlci.moonY, moonR, [
      [0, 0.88 * fadeAlpha],
      [0.52, 0.42 * fadeAlpha],
      [1, 0]
    ]);

    // 2. Výrazné světlo od ohně — při rozhoření kliknutím se rozšíří a zesílí
    const fireRadius = sceneW * (0.21 + 0.10 * liveEnergy);
    const fireMidAlpha = clamp(0.68 + 0.18 * liveEnergy, 0.68, 0.96) * fadeAlpha;
    drawRadialHole(ctx, stateVlci.x, stateVlci.y, fireRadius, [
      [0, 0.99 * fadeAlpha],
      [0.36, fireMidAlpha],
      [0.7, fireMidAlpha * 0.46],
      [1, 0]
    ]);

    // 3. Lucerna v pravém přístřešku
    let lanternGlow = null;
    if (stateVlci.lantern) {
      const l = stateVlci.lantern;
      const lr = sceneW * 0.115 * (0.94 + 0.08 * l.flicker);
      drawRadialHole(ctx, l.x, l.y, lr, [
        [0, 0.94 * fadeAlpha],
        [0.45, 0.56 * fadeAlpha],
        [1, 0]
      ]);
      lanternGlow = { x: l.x, y: l.y, r: lr, flicker: l.flicker };
    }

    // 4. Oči v temném lese (plynule zesílí při vyplašení klikem a pak pozvolna zhasnou)
    let eyesGlow = null;
    if (stateVlci.eyes && stateVlci.eyes.alpha > 0.02) {
      const e = stateVlci.eyes;
      const boost = e.scaredGlow || 0;
      const er = sceneW * (0.052 + boost * 0.038);
      const ea = clamp((0.72 + boost * 0.26) * e.alpha, 0, 0.98) * fadeAlpha;
      drawRadialHole(ctx, e.x, e.y, er, [
        [0, ea],
        [0.48, ea * 0.48],
        [1, 0]
      ]);
      eyesGlow = { x: e.x, y: e.y, r: er, alpha: e.alpha, boost };
    }

    // 5. Malá světýlka svítících světlušek po celé scéně
    const fireflyGlows = [];
    if (Array.isArray(stateVlci.fireflies)) {
      for (const ff of stateVlci.fireflies) {
        const fr = sceneW * (0.028 + ff.glow * 0.018);
        const fa = clamp(0.68 * ff.glow, 0, 0.85) * fadeAlpha;
        drawRadialHole(ctx, ff.x, ff.y, fr, [
          [0, fa],
          [0.5, fa * 0.42],
          [1, 0]
        ]);
        fireflyGlows.push({ x: ff.x, y: ff.y, r: fr, glow: ff.glow });
      }
    }

    return {
      x: stateVlci.x,
      y: stateVlci.y,
      moonX: stateVlci.moonX,
      moonY: stateVlci.moonY,
      fireRadius,
      moonR,
      liveEnergy,
      lanternGlow,
      eyesGlow,
      fireflyGlows
    };
  }

  function renderVlciWarmTint(glowVlci) {
    if (!glowVlci) return;

    // Chladný, velmi jemný měsíční svit kolem srpku měsíce
    const gMoon = ctx.createRadialGradient(
      glowVlci.moonX, glowVlci.moonY, 2,
      glowVlci.moonX, glowVlci.moonY, glowVlci.moonR * 1.15
    );
    gMoon.addColorStop(0, `rgba(180, 210, 240, ${0.1 * fadeAlpha})`);
    gMoon.addColorStop(0.55, `rgba(150, 185, 225, ${0.04 * fadeAlpha})`);
    gMoon.addColorStop(1, "rgba(150, 185, 225, 0)");
    ctx.fillStyle = gMoon;
    ctx.beginPath();
    ctx.arc(glowVlci.moonX, glowVlci.moonY, glowVlci.moonR * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Výraznější teplá oranžová záře od ohně
    const glowR = glowVlci.fireRadius * 0.96;
    const warmA0 = Math.min(0.48, 0.18 + 0.16 * glowVlci.liveEnergy) * fadeAlpha;
    const warmA1 = Math.min(0.26, 0.08 + 0.09 * glowVlci.liveEnergy) * fadeAlpha;
    const gWarm = ctx.createRadialGradient(glowVlci.x, glowVlci.y, 4, glowVlci.x, glowVlci.y, glowR);
    gWarm.addColorStop(0, `rgba(255, 152, 58, ${warmA0})`);
    gWarm.addColorStop(0.36, `rgba(235, 110, 32, ${warmA1})`);
    gWarm.addColorStop(0.75, `rgba(185, 72, 18, ${warmA1 * 0.28})`);
    gWarm.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gWarm;
    ctx.beginPath();
    ctx.arc(glowVlci.x, glowVlci.y, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Teplý nádech lucerny v přístřešku
    if (glowVlci.lanternGlow) {
      const l = glowVlci.lanternGlow;
      const gl = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
      gl.addColorStop(0, `rgba(255, 198, 95, ${0.22 * l.flicker * fadeAlpha})`);
      gl.addColorStop(0.5, `rgba(255, 146, 52, ${0.09 * l.flicker * fadeAlpha})`);
      gl.addColorStop(1, "rgba(255, 146, 52, 0)");
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Zlatavý nádech očí v lese (plynulé rozsvícení a zhasnutí při leknutí)
    if (glowVlci.eyesGlow) {
      const e = glowVlci.eyesGlow;
      const ge = ctx.createRadialGradient(e.x, e.y, 1, e.x, e.y, e.r);
      ge.addColorStop(0, `rgba(255, 224, 112, ${Math.min(0.42, (0.18 + e.boost * 0.20) * e.alpha) * fadeAlpha})`);
      ge.addColorStop(0.5, `rgba(255, 186, 62, ${Math.min(0.20, (0.07 + e.boost * 0.10) * e.alpha) * fadeAlpha})`);
      ge.addColorStop(1, "rgba(255, 186, 62, 0)");
      ctx.fillStyle = ge;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jemný žlutozelený svit světlušek
    if (glowVlci.fireflyGlows.length) {
      for (const ff of glowVlci.fireflyGlows) {
        const gf = ctx.createRadialGradient(ff.x, ff.y, 0, ff.x, ff.y, ff.r);
        gf.addColorStop(0, `rgba(226, 255, 132, ${0.18 * ff.glow * fadeAlpha})`);
        gf.addColorStop(0.55, `rgba(195, 238, 92, ${0.06 * ff.glow * fadeAlpha})`);
        gf.addColorStop(1, "rgba(195, 238, 92, 0)");
        ctx.fillStyle = gf;
        ctx.beginPath();
        ctx.arc(ff.x, ff.y, ff.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function renderCanvasScene(beamR, firePos, stateVlci) {
    ctx.clearRect(0, 0, viewW, viewH);

    ctx.globalCompositeOperation = "source-over";
    renderDarknessLayer();

    ctx.globalCompositeOperation = "destination-out";
    renderFlashlightCutout(beamR);
    const fireR = isGallery ? renderBonfireCutout(firePos, beamR) : 0;
    const glowVlci = isCamp && vlciOpen ? renderVlciFireCutout(stateVlci) : null;
    if (sparks.length) renderSparksCutout();

    ctx.globalCompositeOperation = "source-over";
    renderWarmTintLayer(beamR, firePos, fireR);
    if (glowVlci) renderVlciWarmTint(glowVlci);
  }

  function frame(now) {
    if (!canvas || !ctx) return;

    const dt = lastFrameAt ? Math.min(0.05, (now - lastFrameAt) / 1000) : 0.016;
    lastFrameAt = now;
    timeSec += dt;

    // Plynulé rozsvícení / pohasnutí celého nočního režimu
    if (fadeTarget > fadeAlpha) {
      fadeAlpha = Math.min(1, fadeAlpha + dt * 2.6);
    } else if (fadeTarget < fadeAlpha) {
      fadeAlpha = Math.max(0, fadeAlpha - dt * 2.6);
    }

    if (fadeTarget === 0 && fadeAlpha <= 0.005) {
      rafId = 0;
      lastFrameAt = 0;
      sparks.length = 0;
      burstRemaining = 0;
      fireHeat = 0;
      morseSmooth = 0;
      nightVlciScene?.clear();
      canvas.remove();
      canvas = null;
      ctx = null;
      controlsEl?.remove();
      controlsEl = null;
      exitBtn = null;
      vlciBackBtn = null;
      detachRuntimeListeners();
      return;
    }

    // Setrvačnost baterky za kurzorem / prstem
    const follow = 1 - Math.exp(-dt * 12);
    beamX += (targetX - beamX) * follow;
    beamY += (targetY - beamY) * follow;

    const beamR = clamp(Math.min(viewW, viewH) * 0.24, 130, 210);
    const menuObscuresFire = isGallery && isMobileMenuObscuringFire();
    const firePos = isGallery && !menuObscuresFire
      ? getBonfireViewportPos(heroEl, heroImg, viewW, viewH)
      : { visible: false, x: 0, y: 0 };

    if (isGallery) {
      if (menuObscuresFire) {
        sparks.length = 0;
        burstRemaining = 0;
        fireHeat = 0;
        morseSmooth = 0;
      } else {
        // Rychlé náhodné problikávání klidového ohně
        idleFlickerTimer -= dt * 1000;
        if (idleFlickerTimer <= 0) {
          idleFlickerTimer = 45 + Math.random() * 85;
          idleFlickerTarget = Math.random() < 0.22 ? 0.82 + Math.random() * 0.18 : 0.15 + Math.random() * 0.55;
        }
        idleFlicker += (idleFlickerTarget - idleFlicker) * Math.min(1, dt * 18);

        // Rozsvěcení ohně baterkou a plynulé pohasnutí po odjetí
        const isLit = firePos.visible && Math.hypot(beamX - firePos.x, beamY - firePos.y) < beamR * 0.72;
        if (isLit) {
          if (fireHeat < 0.08) morseClock = 0;
          fireHeat = Math.min(1, fireHeat + dt * 2.4);
        } else {
          fireHeat = Math.max(0, fireHeat - dt * 0.65);
        }

        if (fireHeat > 0.01) {
          morseClock += dt;
          const morseTarget = getMorseState(morseClock);
          const rate = morseTarget > morseSmooth ? 18 : 10;
          morseSmooth += (morseTarget - morseSmooth) * Math.min(1, dt * rate);
        } else {
          morseSmooth = Math.max(0, morseSmooth - dt * 8);
        }

        updateSparks(dt, firePos);
      }
    }

    let stateVlci = null;
    if (isCamp && vlciOpen && nightVlciScene) {
      nightVlciScene.update(now);
      stateVlci = nightVlciScene.getLightingState(viewW, viewH);
    }

    renderCanvasScene(beamR, firePos, stateVlci);

    rafId = requestAnimationFrame(frame);
  }

  function openVlciScene() {
    if (!isCamp || !active || vlciOpen || !vlciStageEl) return;
    vlciOpen = true;
    if (vlciCtaWrap) vlciCtaWrap.hidden = true;
    vlciStageEl.hidden = false;
    vlciStageEl.setAttribute("aria-hidden", "false");
    if (vlciBackBtn) vlciBackBtn.hidden = false;
    document.body.classList.add("night-vlci-open");
    setPageShellInert(true);

    ensureVlciScene();
    if (nightVlciScene) {
      nightVlciScene.resize();
      nightVlciScene.render(performance.now());
      requestAnimationFrame(() => {
        if (active && vlciOpen) nightVlciScene?.resize();
      });
    }
  }

  function closeVlciScene({ restoreFocus = false } = {}) {
    if (!vlciOpen) return;
    vlciOpen = false;
    document.body.classList.remove("night-vlci-open");
    setPageShellInert(false);
    if (vlciBackBtn) vlciBackBtn.hidden = true;
    if (vlciStageEl) {
      vlciStageEl.hidden = true;
      vlciStageEl.setAttribute("aria-hidden", "true");
    }
    nightVlciScene?.clear();
    if (active && vlciCtaWrap) {
      vlciCtaWrap.hidden = false;
      if (restoreFocus) vlciOpenBtn?.focus();
    }
  }

  if (isCamp && vlciOpenBtn) {
    vlciOpenBtn.addEventListener("click", openVlciScene);
  }

  function activateNightMode(instant = false) {
    if (active) return;
    active = true;
    clearTriggerProgress();
    writeNightStorage(true);
    document.body.classList.add("night-mode-active");
    syncTriggerState();

    const startX = hasPointer ? lastPointerX : window.innerWidth * 0.5;
    const startY = hasPointer ? lastPointerY : (isGallery ? window.innerHeight * 0.78 : window.innerHeight * 0.45);
    targetX = startX;
    targetY = startY;
    beamX = startX;
    beamY = startY;
    writeSavedPointer(startX, startY);

    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "night-mode-canvas";
      canvas.className = "night-mode-canvas";
      canvas.setAttribute("aria-hidden", "true");
      document.body.append(canvas);
      ctx = canvas.getContext("2d");
      resizeCanvas();
      attachRuntimeListeners();
    }

    const controls = createNightControls(
      deactivateNightMode,
      isCamp ? () => closeVlciScene({ restoreFocus: true }) : null
    );
    controlsEl = controls.controlsEl;
    exitBtn = controls.exitBtn;
    vlciBackBtn = controls.vlciBackBtn;
    exitBtn?.classList.remove("is-fading");
    vlciBackBtn?.classList.remove("is-fading");
    if (vlciBackBtn) vlciBackBtn.hidden = !vlciOpen;
    if (isCamp && vlciCtaWrap && !vlciOpen) {
      vlciCtaWrap.hidden = false;
    }

    fadeTarget = 1;
    if (instant) {
      fadeAlpha = 1;
      const beamR = clamp(Math.min(viewW, viewH) * 0.24, 130, 210);
      const firePos = isGallery ? getBonfireViewportPos(heroEl, heroImg, viewW, viewH) : { visible: false, x: 0, y: 0 };
      const stateVlci = isCamp && vlciOpen && nightVlciScene ? nightVlciScene.getLightingState(viewW, viewH) : null;
      renderCanvasScene(beamR, firePos, stateVlci);
    }
    document.documentElement.classList.remove("night-mode-preload");

    if (!rafId) {
      lastFrameAt = 0;
      rafId = requestAnimationFrame(frame);
    }
  }

  function deactivateNightMode() {
    if (!active) return;
    closeVlciScene();
    if (vlciCtaWrap) vlciCtaWrap.hidden = true;
    active = false;
    clearTriggerProgress();
    writeNightStorage(false);
    document.documentElement.classList.remove("night-mode-preload");
    document.body.classList.remove("night-mode-active");
    syncTriggerState();
    fadeTarget = 0;
    exitBtn?.classList.add("is-fading");
    vlciBackBtn?.classList.add("is-fading");
  }

  function bindFooterTrigger() {
    if (isCamp && vlciOpen) nightVlciScene?.resize();
    trigger = document.getElementById("footer-night-trigger");
    if (!trigger) return;
    syncTriggerState();
    if (trigger.dataset.nightBound) return;
    trigger.dataset.nightBound = "true";

    trigger.addEventListener("click", () => {
      if (active) {
        deactivateNightMode();
        return;
      }

      clicks += 1;
      clearTimeout(clickResetTimer);
      clickResetTimer = setTimeout(clearTriggerProgress, CLICK_RESET_MS);

      if (clicks >= CLICKS_NEEDED) {
        activateNightMode(false);
        return;
      }

      trigger.style.setProperty("--moon-step", String(clicks));
      trigger.classList.remove("is-nudged");
      void trigger.offsetWidth;
      trigger.classList.add("is-nudged");
      clearTimeout(nudgeTimer);
      nudgeTimer = setTimeout(() => trigger.classList.remove("is-nudged"), 240);
    });
  }

  bindTriggerHandler = bindFooterTrigger;

  // Sledování myši i kliků i před zapnutím, aby pozice plynule přešla přes navigaci
  document.addEventListener("mousemove", onMouseMove, { passive: true });
  document.addEventListener("click", onDocumentClick, true);
  window.addEventListener("pagehide", onPageHide);

  bindFooterTrigger();

  if (readNightStorage()) {
    activateNightMode(true);
  } else {
    document.documentElement.classList.remove("night-mode-preload");
  }
}
