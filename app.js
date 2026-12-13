/* =========================================================
   ХОЛОД // ICE × ROSE + LOVE-APP CORE
   Навигация (♥ / 2048 / 🌱), 2048, Пиксельная сцена с лавочкой и луной,
   Кен Бёрнс / 5 сцен, Кинетический текст, WebAudio FFT / Бас-тряска / RGB-глитч,
   Сердечки / Салюты / Снег, Админ-панель (PIN 1234), config.json и OneSignal
   ========================================================= */

const DEFAULT_CONFIG = {
  title: "ХОЛОД // ICE × ROSE",
  pin: "1234",
  remoteConfigUrl: "https://yaroslaw1239-debug.github.io/love-app/config.json",
  oneSignalAppId: "0ae289dd-ae48-479f-8bd5-8b7c26016ef9",
  oneSignalRestKey: "",
  photoDataUrl: null,
  photos: [],
  photoIndex: 0,
  lineAnimStyle: "auto",
  transitionStyle: "auto",
  enableSnow: true,
  enableFilter: true,
  enableHearts: true,
  enableFireworks: true,
  enableCouple: true,
  shakeStrength: 0.85,
  beatSensitivity: 0.6,
  lyrics: [
    { t: 0.0, text: "♪ Холод — shadowraze (159 BPM) ♪" },
    { t: 1.5, text: "Холод в груди, но внутри всё горит" },
    { t: 4.1, text: "Иней на стёклах, как тихий мотив" },
    { t: 6.8, text: "Снова один среди серых ночей" },
    { t: 9.5, text: "Прячу тепло от холодных теней" },
    { t: 12.2, text: "Сердце стучит в унисон с тишиной" },
    { t: 14.9, text: "Падает снег за холодной стеной" },
    { t: 17.6, text: "Свет фонарей растворяется в мгле" },
    { t: 20.3, text: "Самый родной силуэт на земле" },
    { t: 23.0, text: "Холод снаружи — огонь впереди" },
    { t: 25.7, text: "Только пожалуйста, не уходи" },
    { t: 28.4, text: "В каждом вдохе — мороз и февраль" },
    { t: 31.1, text: "В каждом касании — нежность и сталь" },
    { t: 33.8, text: "Если погаснет последний маяк" },
    { t: 36.5, text: "Я сохраню этот свет на руках" }
  ],
  feature: null
};

const STORAGE_KEY = "love_app_kholod_v1";

function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(raw);
    const merged = { ...structuredClone(DEFAULT_CONFIG), ...parsed };
    if (Array.isArray(parsed.lyrics) && parsed.lyrics.length) {
      merged.lyrics = parsed.lyrics;
    }
    if (!Array.isArray(merged.photos)) merged.photos = [];
    if (merged.photoDataUrl && !merged.photos.includes(merged.photoDataUrl)) {
      merged.photos.unshift(merged.photoDataUrl);
    }
    return merged;
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

let CFG = loadConfig();

function saveConfig() {
  try {
    CFG.photoDataUrl = CFG.photos[CFG.photoIndex] || CFG.photos[0] || null;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(CFG));
  } catch (e) {
    console.warn("LocalStorage full:", e);
  }
}

async function syncRemoteConfig() {
  if (!CFG.remoteConfigUrl) return;
  try {
    const sep = CFG.remoteConfigUrl.includes("?") ? "&" : "?";
    const res = await fetch(`${CFG.remoteConfigUrl}${sep}ts=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const remote = await res.json();
    if (!remote || typeof remote !== "object") return;

    const localPin = CFG.pin;
    const localOsKey = CFG.oneSignalRestKey;
    const localPhotos = CFG.photos;

    CFG = {
      ...CFG,
      ...remote,
      pin: remote.pin || localPin,
      oneSignalRestKey: remote.oneSignalRestKey || localOsKey,
      photos: Array.isArray(remote.photos) && remote.photos.length ? remote.photos : localPhotos,
      lyrics: Array.isArray(remote.lyrics) && remote.lyrics.length ? remote.lyrics : CFG.lyrics
    };
    saveConfig();
    applyConfigToUI();
    renderRemoteFeature();
  } catch {
    // Офлайн или нет config.json — работаем с локальными настройками
  }
}

function renderRemoteFeature() {
  const slot = document.getElementById("remote-feature-slot");
  if (!slot) return;
  slot.innerHTML = "";
  const feat = CFG.feature;
  if (!feat || !feat.enabled) return;

  const card = document.createElement("div");
  card.style.cssText = `
    background: rgba(10, 17, 34, 0.82);
    border: 1px solid var(--border-pink);
    border-radius: 14px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
  `;
  const txt = document.createElement("div");
  txt.innerHTML = `
    <div style="font-size:12px;font-weight:900;color:var(--pink);">${escapeHtml(feat.title || "Специально для тебя")}</div>
    <div style="font-size:11px;color:var(--ice-soft);margin-top:2px;">${escapeHtml(feat.subtitle || "")}</div>
  `;
  card.appendChild(txt);

  if (feat.url) {
    const a = document.createElement("a");
    a.href = feat.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = feat.buttonText || "Открыть";
    a.style.cssText = `
      background: linear-gradient(135deg, var(--ice), var(--pink));
      color: #04060E;
      font-weight: 800;
      font-size: 11px;
      padding: 7px 11px;
      border-radius: 9px;
      text-decoration: none;
      flex-shrink: 0;
    `;
    card.appendChild(a);
  }
  slot.appendChild(card);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
}

/* =========================================================
   НАВИГАЦИЯ МЕЖДУ ВКЛАДКАМИ
   ========================================================= */
const navBtns = document.querySelectorAll(".nav-btn");
const screens = document.querySelectorAll(".screen");

function switchTab(targetId) {
  screens.forEach((s) => s.classList.toggle("active", s.id === targetId));
  navBtns.forEach((b) => b.classList.toggle("active", b.dataset.target === targetId));
  if (targetId === "tab-2048") {
    resize2048();
    draw2048();
  } else if (targetId === "tab-farm") {
    if (window.FarmGame && window.FarmGame.onShow) window.FarmGame.onShow();
  } else if (targetId === "tab-heart") {
    resizeHeroCanvas();
  }
}

navBtns.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.target));
});

/* =========================================================
   ИГРА 2048 (С ПЛАВНОЙ АНИМАЦИЕЙ И НЕОН-СТИЛЕМ)
   ========================================================= */
const canvas2048 = document.getElementById("canvas-2048");
const ctx2048 = canvas2048.getContext("2d");
const scoreEl = document.getElementById("score-2048");
const bestEl = document.getElementById("best-2048");
const btnReset2048 = document.getElementById("btn-reset-2048");

const TILE_COLORS = {
  0: ["#0F172A", "#E2E8F0"],
  2: ["#172554", "#E0F2FE"],
  4: ["#1E1B4B", "#C7D2FE"],
  8: ["#312E81", "#FBCFE8"],
  16: ["#4C1D95", "#F9A8D4"],
  32: ["#701A75", "#FDE047"],
  64: ["#831843", "#FFFFFF"],
  128: ["#0E7490", "#FFFFFF"],
  256: ["#6D28D9", "#FFFFFF"],
  512: ["#BE185D", "#FFFFFF"],
  1024: ["#0369A1", "#FEF08A"],
  2048: ["#EC4899", "#FFFFFF"]
};

let grid2048 = [];
let score2048 = 0;
let best2048 = Number(localStorage.getItem("best_2048_kholod") || 0);
let animTiles2048 = [];
let last2048Frame = 0;
bestEl.textContent = best2048;

function resize2048() {
  const wrap = document.getElementById("board-2048-wrap");
  if (!wrap) return;
  const size = Math.max(240, Math.min(wrap.clientWidth - 16, wrap.clientHeight - 16, 400));
  const dpr = window.devicePixelRatio || 1;
  canvas2048.style.width = size + "px";
  canvas2048.style.height = size + "px";
  canvas2048.width = Math.floor(size * dpr);
  canvas2048.height = Math.floor(size * dpr);
  ctx2048.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function init2048() {
  grid2048 = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  score2048 = 0;
  animTiles2048 = [];
  scoreEl.textContent = 0;
  spawnTile2048(true);
  spawnTile2048(true);
  draw2048();
}

function spawnTile2048(isSpawn = false) {
  const empty = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid2048[r][c] === 0) empty.push([r, c]);
    }
  }
  if (!empty.length) return;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const val = Math.random() < 0.88 ? 2 : 4;
  grid2048[r][c] = val;
  if (isSpawn) {
    animTiles2048.push({
      val,
      fromR: r,
      fromC: c,
      toR: r,
      toC: c,
      t: 0,
      pop: true
    });
  }
}

function slideLine(line, rowIndex, dir) {
  const nonZero = line.filter((v) => v !== 0);
  const res = [];
  const moves = [];
  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i] * 2;
      res.push(merged);
      score2048 += merged;
      moves.push({ val: merged, pop: true, toIndex: res.length - 1 });
      i += 2;
    } else {
      res.push(nonZero[i]);
      moves.push({ val: nonZero[i], pop: false, toIndex: res.length - 1 });
      i += 1;
    }
  }
  while (res.length < 4) res.push(0);
  return { res, moves, rowIndex, dir };
}

function move2048(dir) {
  const prev = JSON.stringify(grid2048);
  animTiles2048 = [];

  if (dir === "left" || dir === "right") {
    for (let r = 0; r < 4; r++) {
      const row = dir === "left" ? [...grid2048[r]] : [...grid2048[r]].reverse();
      const { res, moves } = slideLine(row, r, dir);
      const finalRow = dir === "left" ? res : res.reverse();
      grid2048[r] = finalRow;
      moves.forEach((m) => {
        const toC = dir === "left" ? m.toIndex : 3 - m.toIndex;
        animTiles2048.push({
          val: m.val,
          fromR: r,
          fromC: toC,
          toR: r,
          toC,
          t: 0.25,
          pop: m.pop
        });
      });
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [0, 1, 2, 3].map((r) => grid2048[r][c]);
      const ordered = dir === "up" ? col : [...col].reverse();
      const { res, moves } = slideLine(ordered, c, dir);
      const finalCol = dir === "up" ? res : res.reverse();
      for (let r = 0; r < 4; r++) grid2048[r][c] = finalCol[r];
      moves.forEach((m) => {
        const toR = dir === "up" ? m.toIndex : 3 - m.toIndex;
        animTiles2048.push({
          val: m.val,
          fromR: toR,
          fromC: c,
          toR,
          toC: c,
          t: 0.25,
          pop: m.pop
        });
      });
    }
  }

  if (JSON.stringify(grid2048) !== prev) {
    spawnTile2048(true);
    scoreEl.textContent = score2048;
    if (score2048 > best2048) {
      best2048 = score2048;
      bestEl.textContent = best2048;
      localStorage.setItem("best_2048_kholod", best2048);
    }
    canvas2048.classList.remove("pulse");
    void canvas2048.offsetWidth;
    canvas2048.classList.add("pulse");
  }
  draw2048();
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw2048(now = performance.now()) {
  const dt = Math.min(0.05, (now - (last2048Frame || now)) / 1000);
  last2048Frame = now;

  const size = parseFloat(canvas2048.style.width) || 340;
  const pad = Math.round(size * 0.035);
  const gap = Math.round(size * 0.028);
  const cell = (size - pad * 2 - gap * 3) / 4;

  ctx2048.clearRect(0, 0, size, size);
  ctx2048.fillStyle = "#080E1F";
  roundRectPath(ctx2048, 0, 0, size, size, 16);
  ctx2048.fill();

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const x = pad + c * (cell + gap);
      const y = pad + r * (cell + gap);
      const val = grid2048[r][c];
      const [bg, fg] = TILE_COLORS[val] || ["#EC4899", "#FFFFFF"];

      ctx2048.fillStyle = val === 0 ? "rgba(15, 23, 42, 0.85)" : bg;
      roundRectPath(ctx2048, x, y, cell, cell, 10);
      ctx2048.fill();

      ctx2048.strokeStyle = val === 0 ? "rgba(125,211,252,0.12)" : "rgba(244,114,182,0.45)";
      ctx2048.lineWidth = 1.5;
      ctx2048.stroke();

      if (val !== 0) {
        let scale = 1;
        const match = animTiles2048.find((t) => t.toR === r && t.toC === c);
        if (match && match.pop && match.t < 1) {
          match.t = Math.min(1, match.t + dt * 7);
          scale = 0.72 + 0.28 * Math.sin((match.t * Math.PI) / 2);
        }

        ctx2048.save();
        ctx2048.translate(x + cell / 2, y + cell / 2);
        ctx2048.scale(scale, scale);
        ctx2048.fillStyle = fg;
        const fontPx = val >= 1024 ? Math.round(cell * 0.27) : val >= 128 ? Math.round(cell * 0.32) : Math.round(cell * 0.4);
        ctx2048.font = `900 ${fontPx}px 'Montserrat', sans-serif`;
        ctx2048.textAlign = "center";
        ctx2048.textBaseline = "middle";
        ctx2048.fillText(String(val), 0, 1);
        ctx2048.restore();
      }
    }
  }
}

let sX = 0, sY = 0;
const boardWrap2048 = document.getElementById("board-2048-wrap");
boardWrap2048.addEventListener("touchstart", (e) => {
  sX = e.touches[0].clientX;
  sY = e.touches[0].clientY;
}, { passive: true });
boardWrap2048.addEventListener("touchend", (e) => {
  const dx = e.changedTouches[0].clientX - sX;
  const dy = e.changedTouches[0].clientY - sY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) move2048(dx > 0 ? "right" : "left");
  else move2048(dy > 0 ? "down" : "up");
}, { passive: true });

window.addEventListener("keydown", (e) => {
  if (!document.getElementById("tab-2048").classList.contains("active")) return;
  if (e.key === "ArrowLeft" || e.key === "a") move2048("left");
  if (e.key === "ArrowRight" || e.key === "d") move2048("right");
  if (e.key === "ArrowUp" || e.key === "w") move2048("up");
  if (e.key === "ArrowDown" || e.key === "s") move2048("down");
});
btnReset2048.addEventListener("click", init2048);

/* =========================================================
   ГЛАВНЫЙ ЭКРАН: ХОЛОД // ICE × ROSE + WEBAUDIO FFT + СЦЕНЫ
   ========================================================= */
const heroCanvas = document.getElementById("hero-canvas");
const hctx = heroCanvas.getContext("2d");
const audioEl = document.getElementById("bg-audio");
const btnPlay = document.getElementById("btn-play");
const btnEffect = document.getElementById("btn-effect");
const btnSceneFx = document.getElementById("btn-scene-fx");
const btnBurstFx = document.getElementById("btn-burst-fx");
const heroTitleEl = document.getElementById("hero-title");
const heroSubEl = document.getElementById("hero-subtitle");
const discBadgeEl = document.getElementById("disc-badge");
const kineticBadgeEl = document.getElementById("kinetic-badge");
const karaokeBoxEl = document.getElementById("karaoke-box");
const lyricSubtagEl = document.getElementById("lyric-subtag");
const lyricWrapEl = document.getElementById("lyric-wrap");
const lyricCurrEl = document.getElementById("lyric-curr");
const lyricNextEl = document.getElementById("lyric-next");
const timeCurEl = document.getElementById("time-cur");
const timeDurEl = document.getElementById("time-dur");
const progressTrack = document.getElementById("progress-track");
const progressFill = document.getElementById("progress-fill");
const heroTopEl = document.getElementById("hero-top");
const heroPlayerBarEl = document.getElementById("hero-player-bar");

let heroW = 0, heroH = 0, heroDpr = 1;
let isPlaying = false;
let effectMode = 0; // 0: Снежинки + Искры, 1: Лёд + Розовые лепестки, 2: Космос / Неон
let sceneIndex = 0;
let sceneTransition = 0;
let transitionKind = "glitch";
let lastBeatTime = 0;
let lastLyricIdx = -1;
let lineAnimCursor = 0;
let uiFadeTimer = null;

// Web Audio API (FFT + бас + пульсация в 159 BPM когда нет аудиопотока)
let audioCtx = null;
let analyser = null;
let freqData = null;
let audioSourceConnected = false;

let bassEnergy = 0;
let midEnergy = 0;
let trebleEnergy = 0;
let beatPulse = 0;
let shakeX = 0;
let shakeY = 0;
let rgbGlitchIntensity = 0;

// Фото Кен Бёрнс
const photoCache = new Map();
let kbPanX = 0.5, kbPanY = 0.5, kbZoom = 1.06, kbDirX = 1, kbDirY = 0.6;

function getActivePhotoImg() {
  const url = CFG.photos[CFG.photoIndex] || CFG.photoDataUrl;
  if (!url) return null;
  if (photoCache.has(url)) {
    const img = photoCache.get(url);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }
  const img = new Image();
  img.onload = () => {
    kbPanX = 0.35 + Math.random() * 0.3;
    kbPanY = 0.35 + Math.random() * 0.3;
  };
  img.src = url;
  photoCache.set(url, img);
  return null;
}

const SCENES = [
  { name: "Ледяная туманность", skyTop: "#03050C", skyMid: "#0B152B", skyBot: "#1B1230", glowA: "#7DD3FC", glowB: "#EC4899" },
  { name: "Розовый мороз", skyTop: "#06040E", skyMid: "#1E0F2B", skyBot: "#361239", glowA: "#F472B6", glowB: "#7DD3FC" },
  { name: "Полночный иней", skyTop: "#020611", skyMid: "#091B33", skyBot: "#12294A", glowA: "#38BDF8", glowB: "#A855F7" },
  { name: "Неоновый рассвет", skyTop: "#050510", skyMid: "#171438", skyBot: "#2D1338", glowA: "#818CF8", glowB: "#F472B6" },
  { name: "Хрустальная бездна", skyTop: "#030712", skyMid: "#0C2136", skyBot: "#1E1638", glowA: "#67E8F9", glowB: "#EC4899" }
];

const STARS = Array.from({ length: 120 }, () => ({
  x: Math.random(),
  y: Math.random() * 0.65,
  r: 0.7 + Math.random() * 1.9,
  tw: Math.random() * Math.PI * 2,
  sp: 1.4 + Math.random() * 2.8,
  pink: Math.random() < 0.25
}));

const PARTICLES = Array.from({ length: 78 }, () => ({
  x: Math.random(),
  y: Math.random(),
  vx: (Math.random() - 0.5) * 0.04,
  vy: 0.04 + Math.random() * 0.09,
  size: 2 + Math.random() * 4.5,
  phase: Math.random() * Math.PI * 2,
  type: Math.random() < 0.35 ? "petal" : "snow"
}));

const HEARTS = [];
const FIREWORKS = [];
const SHOCKWAVES = [];

function resizeHeroCanvas() {
  const rect = heroCanvas.getBoundingClientRect();
  heroW = Math.max(300, rect.width || window.innerWidth);
  heroH = Math.max(300, rect.height || (window.innerHeight - 60));
  heroDpr = Math.min(window.devicePixelRatio || 1, 2);
  heroCanvas.width = Math.floor(heroW * heroDpr);
  heroCanvas.height = Math.floor(heroH * heroDpr);
  hctx.setTransform(heroDpr, 0, 0, heroDpr, 0, 0);
}

window.addEventListener("resize", () => {
  resizeHeroCanvas();
  resize2048();
  draw2048();
});

function setupWebAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      freqData = new Uint8Array(analyser.frequencyBinCount);
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    if (!audioSourceConnected && audioEl && audioEl.src) {
      const src = audioCtx.createMediaElementSource(audioEl);
      src.connect(analyser);
      analyser.connect(audioCtx.destination);
      audioSourceConnected = true;
    }
  } catch {
    // Fallback на синтетический 159 BPM ритм
  }
}

function updateAudioAnalysis(t, dt) {
  let rawBass = 0, rawMid = 0, rawTreble = 0;

  if (analyser && freqData && isPlaying) {
    analyser.getByteFrequencyData(freqData);
    for (let i = 1; i < 10; i++) rawBass += freqData[i];
    rawBass = rawBass / (9 * 255);

    for (let i = 10; i < 48; i++) rawMid += freqData[i];
    rawMid = rawMid / (38 * 255);

    for (let i = 48; i < 110; i++) rawTreble += freqData[i];
    rawTreble = rawTreble / (62 * 255);
  }

  // Если трек не загружен / тишина в анализе — мягкий пульс в темпе 159 BPM (2.65 ударов/сек)
  if (rawBass < 0.04 && isPlaying) {
    const bpmPhase = ((t * 159) / 60) % 1;
    const kick = Math.pow(Math.max(0, 1 - bpmPhase * 3.2), 2.2);
    rawBass = 0.28 + kick * 0.58;
    rawMid = 0.25 + 0.15 * Math.sin(t * 5.3);
    rawTreble = 0.2 + 0.15 * Math.cos(t * 8.1);
  } else if (!isPlaying) {
    rawBass = 0.06 + 0.04 * Math.sin(t * 2.1);
    rawMid = 0.04;
    rawTreble = 0.04;
  }

  bassEnergy += (rawBass - bassEnergy) * Math.min(1, dt * 16);
  midEnergy += (rawMid - midEnergy) * Math.min(1, dt * 12);
  trebleEnergy += (rawTreble - trebleEnergy) * Math.min(1, dt * 14);

  const thresh = 0.42 + (1 - CFG.beatSensitivity) * 0.35;
  if (isPlaying && bassEnergy > thresh && t - lastBeatTime > 0.24) {
    lastBeatTime = t;
    beatPulse = Math.min(1.4, 0.55 + bassEnergy * 0.85);
    kineticBadgeEl.classList.remove("beat-flash");
    void kineticBadgeEl.offsetWidth;
    kineticBadgeEl.classList.add("beat-flash");

    if (CFG.enableFireworks && Math.random() < 0.36) {
      spawnFirework(
        heroW * (0.2 + Math.random() * 0.6),
        heroH * (0.14 + Math.random() * 0.24),
        Math.random() < 0.5 ? "#7DD3FC" : "#F472B6"
      );
    }
    if (CFG.enableHearts && bassEnergy > 0.68 && Math.random() < 0.42) {
      spawnHeart(heroW * (0.25 + Math.random() * 0.5), heroH * 0.68, 1);
    }
  }

  beatPulse = Math.max(0, beatPulse - dt * 3.4);

  const shakeAmp = (CFG.shakeStrength || 0) * Math.max(0, bassEnergy - 0.32) * 14;
  shakeX = (Math.random() - 0.5) * 2 * shakeAmp;
  shakeY = (Math.random() - 0.5) * 2 * shakeAmp;
  rgbGlitchIntensity = Math.max(0, (bassEnergy - 0.62) * 2.2);
}

/* =========================================================
   ЭФФЕКТЫ: СЕРДЕЧКИ, САЛЮТЫ, ШОКВЕЙВЫ
   ========================================================= */
function spawnHeart(x, y, count = 1) {
  if (!CFG.enableHearts) return;
  for (let i = 0; i < count; i++) {
    HEARTS.push({
      x: x + (Math.random() - 0.5) * 24,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 1.8,
      vy: -(1.4 + Math.random() * 2.4),
      size: 11 + Math.random() * 14,
      rot: (Math.random() - 0.5) * 0.5,
      vRot: (Math.random() - 0.5) * 0.04,
      alpha: 1,
      color: Math.random() < 0.68 ? "#F472B6" : "#7DD3FC"
    });
  }
}

function spawnFirework(x, y, color = "#F472B6") {
  if (!CFG.enableFireworks) return;
  SHOCKWAVES.push({ x, y, r: 4, maxR: 62 + Math.random() * 34, alpha: 0.85, color });
  const n = 22;
  for (let i = 0; i < n; i++) {
    const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.2;
    const spd = 1.6 + Math.random() * 3.6;
    FIREWORKS.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 1,
      decay: 0.017 + Math.random() * 0.014,
      color: i % 3 === 0 ? "#7DD3FC" : color
    });
  }
}

function drawHeartShape(ctx, x, y, size, rot, alpha, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  const s = size * 0.055;
  ctx.beginPath();
  ctx.moveTo(0, s * 6);
  ctx.bezierCurveTo(-s * 12, -s * 4, -s * 12, -s * 14, 0, -s * 6);
  ctx.bezierCurveTo(s * 12, -s * 14, s * 12, -s * 4, 0, s * 6);
  ctx.fill();
  ctx.restore();
}

/* =========================================================
   ПИКСЕЛЬНАЯ СЦЕНА НОЧНОЙ ЛАВОЧКИ И ЛУНЫ (ИЗ KHOLOD_MONTAGE)
   ========================================================= */
function drawPixelBenchAndMoon(ctx, w, h, t) {
  const p = Math.max(2, Math.round(Math.min(w, h) / 145));
  const groundY = Math.round(h * 0.74);

  // Пиксельная луна с ледяным гало
  const moonX = Math.round(w * 0.78);
  const moonY = Math.round(h * 0.19);
  const moonR = p * 7;

  const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.3, moonX, moonY, moonR * 3.2);
  halo.addColorStop(0, "rgba(224, 242, 254, 0.36)");
  halo.addColorStop(0.5, "rgba(125, 211, 252, 0.12)");
  halo.addColorStop(1, "rgba(125, 211, 252, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 3.2, 0, Math.PI * 2);
  ctx.fill();

  for (let dy = -moonR; dy <= moonR; dy += p) {
    for (let dx = -moonR; dx <= moonR; dx += p) {
      const dist = Math.hypot(dx, dy);
      if (dist <= moonR) {
        const crater = (Math.abs(dx - p * 2) < p * 1.5 && Math.abs(dy + p) < p * 1.5) ||
                       (Math.abs(dx + p * 2) < p && Math.abs(dy - p * 2) < p);
        ctx.fillStyle = crater ? "#BAE6FD" : "#F8FAFC";
        ctx.fillRect(moonX + dx, moonY + dy, p, p);
      }
    }
  }

  // Силуэты дальних деревьев / хвойников на горизонте
  ctx.fillStyle = "#060B18";
  const treeCount = Math.ceil(w / (p * 14));
  for (let i = 0; i <= treeCount; i++) {
    const tx = i * p * 14;
    const th = p * (9 + ((i * 7) % 6));
    ctx.fillRect(tx, groundY - th, p * 4, th);
    ctx.fillRect(tx - p * 3, groundY - th + p * 2, p * 10, p * 5);
    ctx.fillRect(tx - p * 2, groundY - th + p * 6, p * 8, p * 4);
  }

  // Снежный покров земли
  ctx.fillStyle = "#0B162C";
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.fillStyle = "#93C5FD";
  ctx.fillRect(0, groundY, w, p * 2);
  ctx.fillStyle = "rgba(224, 242, 254, 0.25)";
  for (let x = 0; x < w; x += p * 9) {
    ctx.fillRect(x, groundY + p * 3, p * 5, p);
  }

  // Парковая скамейка по центру
  const benchW = p * 24;
  const benchX = Math.round(w * 0.5 - benchW / 2);
  const benchY = groundY - p * 5;

  // Ножки скамейки
  ctx.fillStyle = "#090D16";
  ctx.fillRect(benchX + p * 2, benchY, p * 2, p * 5);
  ctx.fillRect(benchX + benchW - p * 4, benchY, p * 2, p * 5);
  // Спинка
  ctx.fillStyle = "#475569";
  ctx.fillRect(benchX, benchY - p * 6, benchW, p * 2);
  ctx.fillRect(benchX, benchY - p * 3, benchW, p * 2);
  // Сиденье с лёгким инеем сверху
  ctx.fillStyle = "#64748B";
  ctx.fillRect(benchX - p, benchY - p, benchW + p * 2, p * 2);
  ctx.fillStyle = "#E0F2FE";
  ctx.fillRect(benchX - p, benchY - p, benchW + p * 2, Math.max(1, Math.floor(p * 0.6)));

  // Пиксельная пара на скамейке (включается в настройках)
  if (CFG.enableCouple) {
    const sway = Math.round(Math.sin(t * 2.2) * (p * 0.4));
    const px1 = benchX + p * 6;
    const py1 = benchY - p * 7;

    // Персонаж 1 (куртка / неоновый шарф)
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(px1, py1 + p * 2, p * 4, p * 4);
    ctx.fillStyle = "#38BDF8";
    ctx.fillRect(px1 + p, py1 + p * 2, p * 2, p);
    ctx.fillStyle = "#FDE68A";
    ctx.fillRect(px1 + p, py1, p * 2, p * 2);

    // Персонаж 2 (розовый акцент)
    const px2 = benchX + p * 12 + sway;
    const py2 = benchY - p * 7;
    ctx.fillStyle = "#831843";
    ctx.fillRect(px2, py2 + p * 2, p * 4, p * 4);
    ctx.fillStyle = "#F472B6";
    ctx.fillRect(px2 + p, py2 + p * 2, p * 2, p);
    ctx.fillStyle = "#FDE68A";
    ctx.fillRect(px2 + p, py2, p * 2, p * 2);

    // Пульсирующее пиксельное сердечко над парой
    const beatScale = 1 + beatPulse * 0.25;
    const hx = Math.round(benchX + benchW * 0.5);
    const hy = Math.round(benchY - p * 11 - Math.sin(t * 3) * p);
    const hs = Math.max(2, Math.round(p * 0.85 * beatScale));
    ctx.fillStyle = "#F472B6";
    ctx.fillRect(hx - hs * 2, hy - hs, hs * 2, hs * 2);
    ctx.fillRect(hx, hy - hs, hs * 2, hs * 2);
    ctx.fillRect(hx - hs * 2, hy, hs * 4, hs * 2);
    ctx.fillRect(hx - hs, hy + hs * 2, hs * 2, hs);
  }
}

/* =========================================================
   ОТРИСОВКА ГЛАВНОГО ЭКРАНА (ХОЛОД // ICE × ROSE)
   ========================================================= */
let lastHeroFrame = 0;

function drawHeroFrame(now = performance.now()) {
  if (!document.getElementById("tab-heart").classList.contains("active")) {
    requestAnimationFrame(drawHeroFrame);
    return;
  }

  const dt = Math.min(0.05, (now - (lastHeroFrame || now)) / 1000);
  lastHeroFrame = now;

  const t = audioEl && !audioEl.paused ? audioEl.currentTime : now / 1000;
  updateAudioAnalysis(t, dt);
  updateKaraoke(t);
  updateProgressUI();

  if (sceneTransition > 0) {
    sceneTransition = Math.max(0, sceneTransition - dt * 2.2);
  }

  const sc = SCENES[sceneIndex % SCENES.length];

  hctx.save();
  const zoomScale = 1 + beatPulse * 0.032 * (CFG.shakeStrength || 0);
  hctx.translate(heroW / 2 + shakeX, heroH / 2 + shakeY);
  hctx.scale(zoomScale, zoomScale);
  hctx.translate(-heroW / 2, -heroH / 2);

  // 1. Фон: пользовательское фото с эффектом Кена Бёрнса или процедурная сцена
  const photoImg = getActivePhotoImg();
  if (photoImg) {
    kbPanX += kbDirX * dt * 0.025;
    kbPanY += kbDirY * dt * 0.018;
    if (kbPanX > 0.72 || kbPanX < 0.28) kbDirX *= -1;
    if (kbPanY > 0.72 || kbPanY < 0.28) kbDirY *= -1;
    kbZoom = 1.06 + 0.05 * Math.sin(t * 0.45) + beatPulse * 0.02;

    const imgAspect = photoImg.naturalWidth / photoImg.naturalHeight;
    const boxAspect = heroW / heroH;
    let drawW, drawH;
    if (imgAspect > boxAspect) {
      drawH = heroH * kbZoom;
      drawW = drawH * imgAspect;
    } else {
      drawW = heroW * kbZoom;
      drawH = drawW / imgAspect;
    }
    const ox = (heroW - drawW) * kbPanX;
    const oy = (heroH - drawH) * kbPanY;
    hctx.drawImage(photoImg, ox, oy, drawW, drawH);

    hctx.fillStyle = "rgba(4, 6, 14, 0.42)";
    hctx.fillRect(0, 0, heroW, heroH);
  } else {
    const grad = hctx.createLinearGradient(0, 0, 0, heroH);
    grad.addColorStop(0, sc.skyTop);
    grad.addColorStop(0.55, sc.skyMid);
    grad.addColorStop(1, sc.skyBot);
    hctx.fillStyle = grad;
    hctx.fillRect(0, 0, heroW, heroH);

    // Аврора / ледяные и розовые свечения
    const aura1 = hctx.createRadialGradient(
      heroW * (0.28 + Math.sin(t * 0.4) * 0.08),
      heroH * 0.28,
      10,
      heroW * 0.3,
      heroH * 0.3,
      heroW * (0.52 + bassEnergy * 0.15)
    );
    aura1.addColorStop(0, "rgba(125, 211, 252, 0.24)");
    aura1.addColorStop(1, "rgba(125, 211, 252, 0)");
    hctx.fillStyle = aura1;
    hctx.fillRect(0, 0, heroW, heroH);

    const aura2 = hctx.createRadialGradient(
      heroW * (0.72 + Math.cos(t * 0.35) * 0.08),
      heroH * 0.36,
      10,
      heroW * 0.7,
      heroH * 0.36,
      heroW * (0.48 + midEnergy * 0.14)
    );
    aura2.addColorStop(0, "rgba(244, 114, 182, 0.22)");
    aura2.addColorStop(1, "rgba(244, 114, 182, 0)");
    hctx.fillStyle = aura2;
    hctx.fillRect(0, 0, heroW, heroH);
  }

  // 2. Звёзды
  for (const st of STARS) {
    const alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * st.sp + st.tw));
    hctx.fillStyle = st.pink
      ? `rgba(244, 114, 182, ${alpha.toFixed(2)})`
      : `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
    hctx.fillRect(st.x * heroW, st.y * heroH, st.r, st.r);
  }

  // 3. Пиксельная лавочка, луна и пара
  drawPixelBenchAndMoon(hctx, heroW, heroH, t);

  // 4. Спектр частот в нижней части сцены
  const bars = 36;
  const barAreaW = Math.min(heroW * 0.86, 460);
  const startX = (heroW - barAreaW) / 2;
  const baseY = heroH - 58;
  const slotW = barAreaW / bars;
  for (let i = 0; i < bars; i++) {
    let amp = 0.08;
    if (analyser && freqData && isPlaying) {
      const binIdx = Math.min(freqData.length - 1, Math.floor((i / bars) * 90));
      amp = freqData[binIdx] / 255;
    } else if (isPlaying) {
      const wave = 0.5 + 0.5 * Math.sin(t * 6.5 + i * 0.42);
      amp = (0.18 + wave * 0.55) * (0.65 + bassEnergy * 0.6);
    } else {
      amp = 0.06 + 0.04 * Math.sin(t * 2 + i * 0.3);
    }
    const bh = Math.max(3, amp * (42 + beatPulse * 14));
    hctx.fillStyle = i % 2 === 0 ? "rgba(125, 211, 252, 0.52)" : "rgba(244, 114, 182, 0.58)";
    hctx.fillRect(startX + i * slotW + 1, baseY - bh, Math.max(2, slotW - 3), bh);
  }

  // 5. Снег и лепестки
  if (CFG.enableSnow) {
    for (const pt of PARTICLES) {
      const fallSpeed = effectMode === 1 ? 0.07 : 0.12;
      pt.y += (pt.vy + fallSpeed * (0.6 + bassEnergy)) * dt;
      pt.x += (pt.vx + Math.sin(t * 1.6 + pt.phase) * 0.035) * dt;
      if (pt.y > 1.05) {
        pt.y = -0.05;
        pt.x = Math.random();
      }
      if (pt.x > 1.05) pt.x = -0.05;
      if (pt.x < -0.05) pt.x = 1.05;

      const px = pt.x * heroW;
      const py = pt.y * heroH;
      if (effectMode === 1 || pt.type === "petal") {
        hctx.fillStyle = "rgba(244, 114, 182, 0.72)";
        hctx.beginPath();
        hctx.ellipse(px, py, pt.size * 0.85, pt.size * 0.45, t + pt.phase, 0, Math.PI * 2);
        hctx.fill();
      } else {
        hctx.fillStyle = effectMode === 2
          ? "rgba(125, 211, 252, 0.85)"
          : "rgba(248, 250, 252, 0.82)";
        hctx.fillRect(px, py, pt.size * 0.75, pt.size * 0.75);
      }
    }
  }

  // 6. Шоквейвы и салюты
  for (let i = SHOCKWAVES.length - 1; i >= 0; i--) {
    const sw = SHOCKWAVES[i];
    sw.r += dt * 140;
    sw.alpha -= dt * 1.6;
    if (sw.alpha <= 0 || sw.r >= sw.maxR) {
      SHOCKWAVES.splice(i, 1);
      continue;
    }
    hctx.save();
    hctx.strokeStyle = sw.color;
    hctx.globalAlpha = Math.max(0, sw.alpha);
    hctx.lineWidth = 2;
    hctx.beginPath();
    hctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    hctx.stroke();
    hctx.restore();
  }

  for (let i = FIREWORKS.length - 1; i >= 0; i--) {
    const fw = FIREWORKS[i];
    fw.x += fw.vx;
    fw.y += fw.vy;
    fw.vy += 0.05;
    fw.life -= fw.decay;
    if (fw.life <= 0) {
      FIREWORKS.splice(i, 1);
      continue;
    }
    hctx.save();
    hctx.globalAlpha = Math.max(0, fw.life);
    hctx.fillStyle = fw.color;
    hctx.shadowColor = fw.color;
    hctx.shadowBlur = 8;
    hctx.fillRect(fw.x, fw.y, 3.5, 3.5);
    hctx.restore();
  }

  // 7. Летающие сердечки
  for (let i = HEARTS.length - 1; i >= 0; i--) {
    const hr = HEARTS[i];
    hr.x += hr.vx + Math.sin(t * 3 + i) * 0.4;
    hr.y += hr.vy;
    hr.rot += hr.vRot;
    hr.alpha -= 0.011;
    if (hr.alpha <= 0 || hr.y < -30) {
      HEARTS.splice(i, 1);
      continue;
    }
    drawHeartShape(hctx, hr.x, hr.y, hr.size, hr.rot, hr.alpha, hr.color);
  }

  // 8. Холод-розовый цветовой фильтр
  if (CFG.enableFilter) {
    const tint = hctx.createLinearGradient(0, 0, heroW, heroH);
    tint.addColorStop(0, "rgba(125, 211, 252, 0.09)");
    tint.addColorStop(0.5, "rgba(129, 140, 248, 0.05)");
    tint.addColorStop(1, "rgba(236, 72, 153, 0.11)");
    hctx.fillStyle = tint;
    hctx.fillRect(0, 0, heroW, heroH);
  }

  // 9. Переход сцен и RGB-глитч на сильном басе
  if (sceneTransition > 0) {
    if (transitionKind === "flash") {
      hctx.fillStyle = `rgba(224, 242, 254, ${(sceneTransition * 0.55).toFixed(2)})`;
      hctx.fillRect(0, 0, heroW, heroH);
    } else if (transitionKind === "glitch") {
      for (let k = 0; k < 6; k++) {
        const sy = Math.random() * heroH;
        const sh = 4 + Math.random() * 14;
        const shift = (Math.random() - 0.5) * 28 * sceneTransition;
        hctx.fillStyle = k % 2 === 0 ? "rgba(125,211,252,0.28)" : "rgba(236,72,153,0.28)";
        hctx.fillRect(shift, sy, heroW, sh);
      }
    }
  }

  if (rgbGlitchIntensity > 0.15) {
    hctx.fillStyle = `rgba(236, 72, 153, ${Math.min(0.16, rgbGlitchIntensity * 0.08).toFixed(3)})`;
    hctx.fillRect(4 * rgbGlitchIntensity, 0, heroW, heroH);
    hctx.fillStyle = `rgba(125, 211, 252, ${Math.min(0.16, rgbGlitchIntensity * 0.08).toFixed(3)})`;
    hctx.fillRect(-4 * rgbGlitchIntensity, 0, heroW, heroH);
  }

  hctx.restore();
  requestAnimationFrame(drawHeroFrame);
}

/* =========================================================
   СИНХРОНИЗАЦИЯ ТЕКСТА ПЕСНИ И КИНЕТИЧЕСКИЕ АНИМАЦИИ
   ========================================================= */
function getLineAnimationClass() {
  const mode = CFG.lineAnimStyle || "auto";
  if (mode !== "auto") return `anim-${mode}`;
  const list = ["anim-glitch", "anim-frost", "anim-neon", "cascade"];
  const picked = list[lineAnimCursor % list.length];
  lineAnimCursor++;
  return picked;
}

function renderLyricLine(text, nextText, isInitial = false) {
  lyricCurrEl.className = "lyric-line curr";
  lyricCurrEl.innerHTML = "";

  const anim = isInitial ? "anim-frost" : getLineAnimationClass();
  if (anim === "cascade") {
    const words = text.split(/\s+/).filter(Boolean);
    words.forEach((w, idx) => {
      const span = document.createElement("span");
      span.className = "lyric-word";
      span.textContent = w + (idx < words.length - 1 ? " " : "");
      span.style.animationDelay = `${Math.min(0.32, idx * 0.055)}s`;
      lyricCurrEl.appendChild(span);
    });
  } else {
    lyricCurrEl.textContent = text;
    void lyricCurrEl.offsetWidth;
    lyricCurrEl.classList.add(anim);
  }

  lyricNextEl.textContent = nextText || "";
}

function updateKaraoke(t) {
  const lyrics = Array.isArray(CFG.lyrics) && CFG.lyrics.length ? CFG.lyrics : DEFAULT_CONFIG.lyrics;
  let activeIdx = 0;
  for (let i = 0; i < lyrics.length; i++) {
    if (t >= lyrics[i].t) activeIdx = i;
    else break;
  }
  if (activeIdx !== lastLyricIdx) {
    lastLyricIdx = activeIdx;
    const curr = lyrics[activeIdx];
    const next = lyrics[activeIdx + 1];
    renderLyricLine(curr ? curr.text : "", next ? next.text : "", false);
  }

  const lyScale = 1 + beatPulse * 0.06 * (CFG.shakeStrength || 0);
  const lyShift = Math.sin(t * 2.4) * 3;
  lyricWrapEl.style.transform = `translateY(${lyShift.toFixed(1)}px) scale(${lyScale.toFixed(3)})`;
}

function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function updateProgressUI() {
  const dur = audioEl && isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : 39;
  const cur = audioEl && !audioEl.paused ? audioEl.currentTime : ((performance.now() / 1000) % dur);
  timeCurEl.textContent = fmtTime(isPlaying ? cur : (audioEl.currentTime || 0));
  timeDurEl.textContent = fmtTime(dur);
  const ratio = Math.min(1, Math.max(0, (isPlaying ? cur : (audioEl.currentTime || 0)) / dur));
  progressFill.style.width = `${(ratio * 100).toFixed(1)}%`;
}

progressTrack.addEventListener("click", (e) => {
  const rect = progressTrack.getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  const dur = audioEl && isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : 39;
  if (audioEl) {
    audioEl.currentTime = ratio * dur;
  }
  lastLyricIdx = -1;
  updateProgressUI();
});

async function togglePlay() {
  setupWebAudio();
  if (!isPlaying) {
    isPlaying = true;
    btnPlay.textContent = "❚❚";
    discBadgeEl.classList.add("spinning");
    if (audioEl && audioEl.src) {
      try {
        await audioEl.play();
      } catch {
        // Если локальный mp3 не найден — визуал и тайминги всё равно работают
      }
    }
    resetUiAutoFade();
  } else {
    isPlaying = false;
    btnPlay.textContent = "▶";
    discBadgeEl.classList.remove("spinning");
    if (audioEl) audioEl.pause();
    heroTopEl.classList.remove("faded");
    heroPlayerBarEl.classList.remove("faded");
  }
}

function resetUiAutoFade() {
  clearTimeout(uiFadeTimer);
  heroTopEl.classList.remove("faded");
  heroPlayerBarEl.classList.remove("faded");
  if (isPlaying) {
    uiFadeTimer = setTimeout(() => {
      if (isPlaying) {
        heroTopEl.classList.add("faded");
        heroPlayerBarEl.classList.add("faded");
      }
    }, 3600);
  }
}

btnPlay.addEventListener("click", togglePlay);

btnEffect.addEventListener("click", () => {
  effectMode = (effectMode + 1) % 3;
  const icons = ["❄️", "🌸", "✨"];
  btnEffect.textContent = icons[effectMode];
  spawnHeart(heroW * 0.5, heroH * 0.45, 5);
  resetUiAutoFade();
});

btnSceneFx.addEventListener("click", () => {
  if (CFG.photos.length > 1) {
    CFG.photoIndex = (CFG.photoIndex + 1) % CFG.photos.length;
    saveConfig();
  } else {
    sceneIndex = (sceneIndex + 1) % SCENES.length;
  }
  transitionKind = CFG.transitionStyle === "auto"
    ? ["glitch", "zoom", "flash"][sceneIndex % 3]
    : CFG.transitionStyle;
  sceneTransition = 1;
  applyConfigToUI();
  spawnFirework(heroW * 0.5, heroH * 0.3, "#7DD3FC");
  resetUiAutoFade();
});

btnBurstFx.addEventListener("click", () => {
  spawnHeart(heroW * 0.5, heroH * 0.5, 9);
  spawnFirework(heroW * 0.35, heroH * 0.28, "#F472B6");
  spawnFirework(heroW * 0.65, heroH * 0.28, "#7DD3FC");
  lyricCurrEl.classList.remove("anim-quick-glitch");
  void lyricCurrEl.offsetWidth;
  lyricCurrEl.classList.add("anim-quick-glitch");
  resetUiAutoFade();
});

heroCanvas.addEventListener("pointerdown", (e) => {
  const rect = heroCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  spawnHeart(x, y, 4);
  if (Math.random() < 0.35) spawnFirework(x, y - 20, "#F472B6");
  resetUiAutoFade();
});

/* =========================================================
   СКРЫТЫЙ РЕДАКТОР (4 ТАПА ПО ЗАГОЛОВКУ, PIN 1234)
   ========================================================= */
let titleTaps = 0;
let tapTimer = null;

const adminModal = document.getElementById("admin-modal");
const adminClose = document.getElementById("admin-close");
const adminLock = document.getElementById("admin-lock");
const adminPanel = document.getElementById("admin-panel");
const adminPin = document.getElementById("admin-pin");
const adminUnlock = document.getElementById("admin-unlock");

const admTitle = document.getElementById("adm-title");
const admPhoto = document.getElementById("adm-photo");
const admLineAnim = document.getElementById("adm-line-anim");
const admTransStyle = document.getElementById("adm-trans-style");
const admToggleSnow = document.getElementById("adm-toggle-snow");
const admToggleFilter = document.getElementById("adm-toggle-filter");
const admToggleHearts = document.getElementById("adm-toggle-hearts");
const admToggleFireworks = document.getElementById("adm-toggle-fireworks");
const admToggleCouple = document.getElementById("adm-toggle-couple");
const admShake = document.getElementById("adm-shake");
const admShakeVal = document.getElementById("adm-shake-val");
const admBeatSens = document.getElementById("adm-beat-sens");
const admBeatVal = document.getElementById("adm-beat-val");
const admAudio = document.getElementById("adm-audio");
const admWhisperKey = document.getElementById("adm-whisper-key");
const admAutoTranscribe = document.getElementById("adm-auto-transcribe");
const admAutoBeat = document.getElementById("adm-auto-beat");
const admSyncStatus = document.getElementById("adm-sync-status");
const admLyrics = document.getElementById("adm-lyrics");
const admRemoteUrl = document.getElementById("adm-remote-url");
const admOsAppId = document.getElementById("adm-os-appid");
const admOsKey = document.getElementById("adm-os-key");
const admEnablePush = document.getElementById("adm-enable-push");
const admPushText = document.getElementById("adm-push-text");
const admSendPush = document.getElementById("adm-send-push");
const admSave = document.getElementById("adm-save");
const admExportJson = document.getElementById("adm-export-json");

let uploadedAudioFile = null;

function openAdminModal() {
  adminModal.classList.remove("hidden");
  adminLock.classList.remove("hidden");
  adminPanel.classList.add("hidden");
  adminPin.value = "";
  setTimeout(() => adminPin.focus(), 80);
}

heroTitleEl.addEventListener("click", () => {
  titleTaps++;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => { titleTaps = 0; }, 900);
  if (titleTaps >= 4) {
    titleTaps = 0;
    openAdminModal();
  }
});

adminClose.addEventListener("click", () => adminModal.classList.add("hidden"));

function fillAdminForm() {
  admTitle.value = CFG.title || DEFAULT_CONFIG.title;
  admLineAnim.value = CFG.lineAnimStyle || "auto";
  admTransStyle.value = CFG.transitionStyle || "auto";
  admToggleSnow.checked = CFG.enableSnow !== false;
  admToggleFilter.checked = CFG.enableFilter !== false;
  admToggleHearts.checked = CFG.enableHearts !== false;
  admToggleFireworks.checked = CFG.enableFireworks !== false;
  admToggleCouple.checked = CFG.enableCouple !== false;

  const shPct = Math.round((CFG.shakeStrength ?? 0.85) * 100);
  admShake.value = shPct;
  admShakeVal.textContent = shPct + "%";

  const btPct = Math.round((CFG.beatSensitivity ?? 0.6) * 100);
  admBeatSens.value = btPct;
  admBeatVal.textContent = btPct + "%";

  admLyrics.value = (CFG.lyrics || [])
    .map((item) => `[${Number(item.t || 0).toFixed(2)}] ${item.text}`)
    .join("
");

  admRemoteUrl.value = CFG.remoteConfigUrl || "";
  admOsAppId.value = CFG.oneSignalAppId || "";
  admOsKey.value = CFG.oneSignalRestKey || "";
}

adminUnlock.addEventListener("click", () => {
  if (adminPin.value.trim() === (CFG.pin || "1234")) {
    adminLock.classList.add("hidden");
    adminPanel.classList.remove("hidden");
    fillAdminForm();
  } else {
    alert("Неверный PIN");
  }
});

admShake.addEventListener("input", () => {
  admShakeVal.textContent = admShake.value + "%";
});
admBeatSens.addEventListener("input", () => {
  admBeatVal.textContent = admBeatSens.value + "%";
});

admPhoto.addEventListener("change", (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  const loaded = [];
  let done = 0;
  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      loaded.push(ev.target.result);
      done++;
      if (done === files.length) {
        CFG.photos = loaded;
        CFG.photoIndex = 0;
        CFG.photoDataUrl = loaded[0];
        saveConfig();
        applyConfigToUI();
        admSyncStatus.textContent = `Загружено фото (${loaded.length}) — предпросмотр активен`;
      }
    };
    reader.readAsDataURL(file);
  });
});

admAudio.addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  uploadedAudioFile = file;
  const url = URL.createObjectURL(file);
  audioEl.src = url;
  setupWebAudio();
  admSyncStatus.textContent = `Трек "${file.name}" загружен. Нажми «Распознать текст + тайминги» или «Тайминги по фразам».`;
});

function parseLyricsInput(rawText) {
  const lines = rawText.split(/?
/).map((l) => l.trim()).filter(Boolean);
  const parsed = [];
  lines.forEach((line, idx) => {
    const mmss = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.+)$/);
    const sec = line.match(/^\[?(\d+(?:\.\d+)?)\]?\s*[-—|]?\s*(.+)$/);
    if (mmss) {
      const t = Number(mmss[1]) * 60 + Number(mmss[2]);
      parsed.push({ t: Number(t.toFixed(2)), text: mmss[3].trim() });
    } else if (sec && line.startsWith("[")) {
      parsed.push({ t: Number(Number(sec[1]).toFixed(2)), text: sec[2].trim() });
    } else {
      parsed.push({ t: Number((idx * 2.6).toFixed(2)), text: line });
    }
  });
  return parsed.length ? parsed : DEFAULT_CONFIG.lyrics;
}

admAutoBeat.addEventListener("click", () => {
  const rawLines = admLyrics.value
    .split(/?
/)
    .map((l) => l.replace(/^\[[^\]]+\]\s*/, "").trim())
    .filter(Boolean);
  if (!rawLines.length) return;
  const dur = isFinite(audioEl.duration) && audioEl.duration > 5 ? audioEl.duration : Math.max(30, rawLines.length * 2.6);
  const step = dur / rawLines.length;
  const synced = rawLines.map((text, i) => ({
    t: Number((i * step).toFixed(2)),
    text
  }));
  CFG.lyrics = synced;
  admLyrics.value = synced.map((x) => `[${x.t.toFixed(2)}] ${x.text}`).join("
");
  saveConfig();
  lastLyricIdx = -1;
  admSyncStatus.textContent = `Распределено ${synced.length} строк по длительности ${dur.toFixed(1)}с.`;
});

admAutoTranscribe.addEventListener("click", async () => {
  const key = admWhisperKey.value.trim();
  if (!uploadedAudioFile) {
    admSyncStatus.textContent = "Сначала выбери .mp3 файл выше.";
    return;
  }
  if (!key) {
    admAutoBeat.click();
    admSyncStatus.textContent += " (Без ключа API выполнена раскладка по темпу трека).";
    return;
  }
  admSyncStatus.textContent = "Отправка аудио на распознавание...";
  try {
    const fd = new FormData();
    fd.append("file", uploadedAudioFile);
    fd.append("model", key.startsWith("gsk_") ? "whisper-large-v3-turbo" : "whisper-1");
    fd.append("response_format", "verbose_json");

    const endpoint = key.startsWith("gsk_")
      ? "https://api.groq.com/openai/v1/audio/transcriptions"
      : "https://api.openai.com/v1/audio/transcriptions";

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: fd
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const segs = Array.isArray(data.segments) && data.segments.length
      ? data.segments.map((s) => ({ t: Number(Number(s.start || 0).toFixed(2)), text: String(s.text || "").trim() })).filter((x) => x.text)
      : [{ t: 0, text: String(data.text || "").trim() }];

    CFG.lyrics = segs;
    admLyrics.value = segs.map((x) => `[${x.t.toFixed(2)}] ${x.text}`).join("
");
    saveConfig();
    lastLyricIdx = -1;
    admSyncStatus.textContent = `Распознано сегментов: ${segs.length}.`;
  } catch (err) {
    admSyncStatus.textContent = `Ошибка распознавания (${err.message}). Используй «Тайминги по фразам».`;
  }
});

admSave.addEventListener("click", () => {
  CFG.title = admTitle.value.trim() || DEFAULT_CONFIG.title;
  CFG.lineAnimStyle = admLineAnim.value;
  CFG.transitionStyle = admTransStyle.value;
  CFG.enableSnow = admToggleSnow.checked;
  CFG.enableFilter = admToggleFilter.checked;
  CFG.enableHearts = admToggleHearts.checked;
  CFG.enableFireworks = admToggleFireworks.checked;
  CFG.enableCouple = admToggleCouple.checked;
  CFG.shakeStrength = Number(admShake.value) / 100;
  CFG.beatSensitivity = Number(admBeatSens.value) / 100;
  CFG.lyrics = parseLyricsInput(admLyrics.value);
  CFG.remoteConfigUrl = admRemoteUrl.value.trim();
  CFG.oneSignalAppId = admOsAppId.value.trim();
  CFG.oneSignalRestKey = admOsKey.value.trim();

  saveConfig();
  applyConfigToUI();
  lastLyricIdx = -1;
  adminModal.classList.add("hidden");
});

admExportJson.addEventListener("click", () => {
  const payload = {
    title: CFG.title,
    lineAnimStyle: CFG.lineAnimStyle,
    transitionStyle: CFG.transitionStyle,
    enableSnow: CFG.enableSnow,
    enableFilter: CFG.enableFilter,
    enableHearts: CFG.enableHearts,
    enableFireworks: CFG.enableFireworks,
    enableCouple: CFG.enableCouple,
    shakeStrength: CFG.shakeStrength,
    beatSensitivity: CFG.beatSensitivity,
    lyrics: CFG.lyrics,
    feature: CFG.feature || null
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "config.json";
  a.click();
});

/* =========================================================
   ONESIGNAL PUSH-УВЕДОМЛЕНИЯ
   ========================================================= */
let oneSignalInitialized = false;

function initOneSignal() {
  if (!CFG.oneSignalAppId || oneSignalInitialized) return;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async function (OneSignal) {
    try {
      await OneSignal.init({ appId: CFG.oneSignalAppId });
      oneSignalInitialized = true;
    } catch (e) {
      console.warn("OneSignal init error:", e);
    }
  });
}

admEnablePush.addEventListener("click", async () => {
  CFG.oneSignalAppId = admOsAppId.value.trim();
  saveConfig();
  initOneSignal();
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async function (OneSignal) {
    try {
      await OneSignal.Notifications.requestPermission();
      admSyncStatus.textContent = "Разрешение на системные Push-уведомления запрошено.";
    } catch (e) {
      admSyncStatus.textContent = "Ошибка запроса Push: " + e.message;
    }
  });
});

admSendPush.addEventListener("click", async () => {
  const appId = admOsAppId.value.trim() || CFG.oneSignalAppId;
  const restKey = admOsKey.value.trim() || CFG.oneSignalRestKey;
  const msg = admPushText.value.trim() || "Скучаю по тебе ♥";

  if (!appId || !restKey) {
    admSyncStatus.textContent = "Укажи OneSignal App ID и REST API Key.";
    return;
  }

  CFG.oneSignalAppId = appId;
  CFG.oneSignalRestKey = restKey;
  saveConfig();

  try {
    const res = await fetch("https://api.onesignal.com/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${restKey}`
      },
      body: JSON.stringify({
        app_id: appId,
        included_segments: ["All"],
        headings: { en: CFG.title || "Для тебя ♥", ru: CFG.title || "Для тебя ♥" },
        contents: { en: msg, ru: msg }
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    admSyncStatus.textContent = "Push отправлен!";
    admPushText.value = "";
  } catch (err) {
    admSyncStatus.textContent = `Ошибка отправки Push (${err.message}).`;
  }
});

/* =========================================================
   ПРИМЕНЕНИЕ КОНФИГУРАЦИИ И СТАРТ
   ========================================================= */
function applyConfigToUI() {
  const title = CFG.title || DEFAULT_CONFIG.title;
  heroTitleEl.textContent = title;
  lyricSubtagEl.textContent = title;
  document.title = title;

  const sc = SCENES[sceneIndex % SCENES.length];
  const photoNote = CFG.photos.length ? ` • Фото ${CFG.photoIndex + 1}/${CFG.photos.length}` : "";
  heroSubEl.textContent = `Сцена ${(sceneIndex % SCENES.length) + 1}/${SCENES.length} • ${sc.name}${photoNote}`;
}

applyConfigToUI();
resizeHeroCanvas();
resize2048();
init2048();
initOneSignal();
syncRemoteConfig();

const firstLine = (CFG.lyrics && CFG.lyrics[0]) ? CFG.lyrics[0].text : "Нажми Play, чтобы запустить холод";
const secondLine = (CFG.lyrics && CFG.lyrics[1]) ? CFG.lyrics[1].text : "";
renderLyricLine(firstLine, secondLine, true);

requestAnimationFrame(drawHeroFrame);
