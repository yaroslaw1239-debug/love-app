// === РЕГИСТРАЦИЯ SERVICE WORKER ДЛЯ РАБОТЫ БЕЗ ИНТЕРНЕТА ===
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// === СОСТОЯНИЕ И ДИСТАНЦИОННЫЙ КОНФИГ ===
const DEFAULT_CONFIG = {
  version: 3,
  title: 'ХОЛОД // ICE + ROSE',
  subtitle: 'Нажми Play, чтобы запустить холод',
  badgeText: 'BASS · 159 BPM',
  bpm: 159,
  effect: 'snow',
  audioUrl: '',
  bgUrl: '',
  remoteConfigUrl: 'https://yaroslaw1239-debug.github.io/love-app/config.json',
  oneSignalAppId: '0ae289dd-ae48-479f-8bd5-8b7c26016ef9',
  oneSignalRestKey: '',
  whisperApiKey: '',
  customBanner: '',
  customHtml: '',
  customJs: '',
  lyrics: [
    { time: 0, text: '❄️ ХОЛОД // ICE + ROSE 🌹', mode: 'spark' },
    { time: 4, text: 'И если ты растаешь, я зажгу снова пожар', mode: 'impact' },
    { time: 9, text: 'Этот мир для нас двоих нарисован в пикселях', mode: 'wave' },
    { time: 14, text: 'Под светом луны на скамейке останемся навсегда', mode: 'zoom' },
    { time: 19, text: 'Каждый удар баса бьётся в такт нашей ночи ❄️', mode: 'spark' },
    { time: 25, text: 'Загляни в ферму или собери 2048 под ритм 159 BPM ✨', mode: 'wave' }
  ]
};

let appConfig = { ...DEFAULT_CONFIG };
let customHeroImg = null;
let isPlaying = false;
let synthTimer = null;
let synthTime = 0;
let uploadedAudioFile = null;
let decodedAudioBuffer = null;

function getDefaultBadgeText(cfg = appConfig) {
  return (cfg.badgeText && String(cfg.badgeText).trim()) || `BASS · ${Number(cfg.bpm) || 159} BPM`;
}

function updateBpmBadge(cfg = appConfig) {
  const badge = document.getElementById('kinetic-badge');
  if (!badge) return;
  badge.textContent = getDefaultBadgeText(cfg);
}

function showPhoneNotificationBanner(message) {
  const cleanMsg = (message || '').trim();
  if (!cleanMsg) return;
  appConfig.customBanner = cleanMsg;
  localStorage.setItem('love_app_config', JSON.stringify(appConfig));

  const slot = document.getElementById('remote-feature-slot');
  if (slot && !appConfig.customHtml) {
    slot.innerHTML = `
      <div class="phone-notif-badge" style="background:rgba(13,20,42,0.82);backdrop-filter:blur(12px);border:1px solid rgba(244,114,182,0.55);border-radius:12px;padding:8px 12px;text-align:center;font-size:12px;font-weight:800;color:#E0F2FE;box-shadow:0 0 18px rgba(244,114,182,0.32);">
        🔔 ${cleanMsg}
      </div>`;
  }
}

// === ПОДКЛЮЧЕНИЕ СИСТЕМНЫХ PUSH-УВЕДОМЛЕНИЙ (ONESIGNAL V16) ===
let oneSignalInitialized = false;
function initOneSignal(appId) {
  if (!appId || oneSignalInitialized || !location.protocol.startsWith('http')) return;
  oneSignalInitialized = true;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async function (OneSignal) {
    try {
      await OneSignal.init({
        appId: appId,
        allowLocalhostAsSecureOrigin: true,
        notifyButton: { enable: false }
      });
      await OneSignal.Notifications.requestPermission();
      if (OneSignal.Notifications?.addEventListener) {
        OneSignal.Notifications.addEventListener('foregroundWillDisplay', (event) => {
          const body = event?.notification?.body || event?.notification?.title;
          if (body) showPhoneNotificationBanner(body);
        });
      }
    } catch (e) {
      console.warn('OneSignal init:', e);
    }
  });
}

// === ПРИМЕНЕНИЕ УДАЛЁННЫХ И ЛОКАЛЬНЫХ НАСТРОЕК ===
function applyRemoteFeatures(cfg) {
  const titleEl = document.getElementById('hero-title');
  const subEl = document.getElementById('hero-subtitle');
  const effBtn = document.getElementById('btn-effect');
  if (titleEl) titleEl.textContent = cfg.title || 'ХОЛОД // ICE + ROSE';
  if (subEl) subEl.textContent = cfg.subtitle || 'Нажми Play, чтобы запустить холод';
  if (effBtn && effectIcons[cfg.effect]) effBtn.textContent = effectIcons[cfg.effect];
  updateBpmBadge(cfg);

  if (cfg.audioUrl && audioEl.src !== cfg.audioUrl) {
    audioEl.src = cfg.audioUrl;
    hasRealAudio = true;
  }

  if (cfg.bgUrl) {
    loadCustomImage(cfg.bgUrl);
  }

  const slot = document.getElementById('remote-feature-slot');
  if (slot) {
    if (cfg.customHtml) {
      slot.innerHTML = cfg.customHtml;
    } else if (cfg.customBanner) {
      slot.innerHTML = `
        <div class="phone-notif-badge" style="background:rgba(13,20,42,0.82);backdrop-filter:blur(12px);border:1px solid rgba(244,114,182,0.55);border-radius:12px;padding:8px 12px;text-align:center;font-size:12px;font-weight:800;color:#E0F2FE;box-shadow:0 0 18px rgba(244,114,182,0.32);">
          🔔 ${cfg.customBanner}
        </div>`;
    } else {
      slot.innerHTML = '';
    }
  }

  if (cfg.customJs && cfg.customJs !== window.__lastAppliedCustomJs) {
    window.__lastAppliedCustomJs = cfg.customJs;
    try {
      new Function('appConfig', 'audioEl', cfg.customJs)(cfg, audioEl);
    } catch (err) {
      console.warn('Remote feature JS error:', err);
    }
  }
}

async function fetchRemoteConfig(forceApply = false) {
  let updated = false;
  if (!location.protocol.startsWith('http')) return false;

  try {
    const res = await fetch('./config.json?t=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const fileCfg = await res.json();
      appConfig = { ...appConfig, ...fileCfg };
      updated = true;
    }
  } catch {}

  const remoteUrl = (appConfig.remoteConfigUrl || DEFAULT_CONFIG.remoteConfigUrl || '').trim();
  if (remoteUrl) {
    try {
      const r = await fetch(remoteUrl + (remoteUrl.includes('?') ? '&' : '?') + 't=' + Date.now(), {
        cache: 'no-store'
      });
      if (r.ok) {
        const remote = await r.json();
        const prevVer = Number(appConfig.version || 0);
        const nextVer = Number(remote.version || 0);
        const prevSerialized = JSON.stringify(appConfig.lyrics || []);
        const nextSerialized = JSON.stringify(remote.lyrics || appConfig.lyrics || []);
        appConfig = { ...appConfig, ...remote };
        localStorage.setItem('love_app_config', JSON.stringify(appConfig));
        if (forceApply || nextVer > prevVer || prevSerialized !== nextSerialized) {
          lastLyricIdx = -1;
        }
        updated = true;
      }
    } catch {}
  }

  if (updated || forceApply) {
    applyRemoteFeatures(appConfig);
    updateKaraoke();
    if (appConfig.oneSignalAppId) {
      initOneSignal(appConfig.oneSignalAppId);
    }
  }
  return updated;
}

async function initConfig() {
  const saved = localStorage.getItem('love_app_config');
  if (saved) {
    try { appConfig = { ...appConfig, ...JSON.parse(saved) }; } catch {}
  }

  const savedBg = localStorage.getItem('love_custom_bg');
  if (savedBg && !appConfig.bgUrl) {
    loadCustomImage(savedBg);
  }

  applyRemoteFeatures(appConfig);
  await fetchRemoteConfig(false);

  // Периодическая дистанционная проверка обновлений (каждые 60 сек и при возврате в приложение)
  if (location.protocol.startsWith('http')) {
    setInterval(() => {
      if (!document.hidden) fetchRemoteConfig(false);
    }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) fetchRemoteConfig(false);
    });
  }
}

function loadCustomImage(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => { customHeroImg = img; };
  img.src = src;
}

// === НАВИГАЦИЯ ПО ВКЛАДКАМ ===
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    const target = document.getElementById(btn.dataset.target);
    target.classList.add('active');
    if (btn.dataset.target === 'tab-2048') resize2048();
    if (btn.dataset.target === 'tab-farm' && window.resizeFarm) window.resizeFarm();
  });
});

// === ВКЛАДКА 1: ХОЛОД // ICE + ROSE СЦЕНА + ЭКВАЛАЙЗЕР ===
const heroCanvas = document.getElementById('hero-canvas');
const hCtx = heroCanvas.getContext('2d');
const W = 240, H = 360;
heroCanvas.width = W;
heroCanvas.height = H;

const particles = Array.from({ length: 64 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  vx: (Math.random() - 0.5) * 0.35,
  vy: 0.25 + Math.random() * 0.55,
  size: Math.random() > 0.65 ? 2 : 1,
  phase: Math.random() * Math.PI * 2
}));

const bursts = [];
const fireworks = [];

function spawnHeartBurst(clientX, clientY) {
  const rect = heroCanvas.getBoundingClientRect();
  const px = ((clientX - rect.left) / rect.width) * W;
  const py = ((clientY - rect.top) / rect.height) * H;
  const palette = ['#f472b6', '#7dd3fc', '#ec4899', '#e0f2fe'];
  for (let i = 0; i < 12; i++) {
    const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
    const spd = 0.7 + Math.random() * 1.4;
    bursts.push({
      x: px, y: py,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 0.5,
      life: 44 + Math.random() * 20,
      color: palette[i % palette.length]
    });
  }
  spawnPixelFirework(px, py);
}

function spawnPixelFirework(px, py) {
  const colors = ['#7dd3fc', '#f472b6', '#ec4899', '#ffffff'];
  for (let i = 0; i < 18; i++) {
    const ang = (Math.PI * 2 * i) / 18;
    const spd = 0.6 + Math.random() * 1.5;
    fireworks.push({
      x: px,
      y: py,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 28 + Math.random() * 14,
      color: colors[i % colors.length]
    });
  }
}

function drawPixelRose(ctx, x, y, color) {
  const rx = Math.round(x), ry = Math.round(y);
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(rx - 2, ry - 2, 5, 4);
  ctx.fillStyle = '#ec4899';
  ctx.fillRect(rx - 1, ry - 1, 3, 2);
  ctx.fillStyle = color || '#7dd3fc';
  ctx.fillRect(rx, ry + 2, 1, 3);
  ctx.fillRect(rx - 2, ry + 3, 2, 1);
}

const audioEl = document.getElementById('bg-audio');
let audioCtx = null, analyser = null, freqData = null;
function initAnalyser() {
  if (audioCtx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    const src = audioCtx.createMediaElementSource(audioEl);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    src.connect(analyser);
    analyser.connect(audioCtx.destination);
    freqData = new Uint8Array(analyser.frequencyBinCount);
  } catch {
    analyser = null;
  }
}

let lastAutoFw = 0;

function renderHero(t) {
  hCtx.imageSmoothingEnabled = false;
  const bpm = Number(appConfig.bpm) || 159;
  const beatPhase = Math.abs(Math.sin((t / 1000) * (bpm / 60) * Math.PI));

  let bass = 0;
  if (analyser && freqData && isPlaying && hasRealAudio) {
    analyser.getByteFrequencyData(freqData);
    bass = (freqData[0] + freqData[1] + freqData[2] + freqData[3]) / (4 * 255);
  } else if (isPlaying) {
    bass = 0.25 + 0.55 * beatPhase;
  }

  if (customHeroImg) {
    const scale = Math.max(W / customHeroImg.width, H / customHeroImg.height);
    const dw = customHeroImg.width * scale;
    const dh = customHeroImg.height * scale;
    hCtx.drawImage(customHeroImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    hCtx.fillStyle = 'rgba(7, 11, 24, 0.44)';
    hCtx.fillRect(0, 0, W, H);
  } else {
    hCtx.fillStyle = '#070b18';
    hCtx.fillRect(0, 0, W, H);
    hCtx.fillStyle = '#0d1633';
    hCtx.fillRect(0, 56, W, 140);

    for (let i = 0; i < 46; i++) {
      const sx = (i * 67) % W;
      const sy = (i * 31) % 165;
      hCtx.fillStyle = Math.sin(t * 0.004 + i) > 0 ? '#7dd3fc' : '#f472b6';
      hCtx.fillRect(sx, sy, 1, 1);
    }

    const moonPulse = isPlaying ? Math.round(bass * 3) : 0;
    hCtx.fillStyle = 'rgba(125, 211, 252, 0.2)';
    hCtx.fillRect(156 - moonPulse, 30 - moonPulse, 40 + moonPulse * 2, 40 + moonPulse * 2);
    hCtx.fillStyle = '#e0f2fe';
    hCtx.fillRect(160, 34, 32, 32);
    hCtx.fillStyle = '#070b18';
    hCtx.fillRect(160, 34, 4, 4);
    hCtx.fillRect(188, 34, 4, 4);
    hCtx.fillRect(160, 62, 4, 4);
    hCtx.fillRect(188, 62, 4, 4);

    hCtx.fillStyle = '#0a1229';
    hCtx.fillRect(0, 190, W, 170);
    for (let y = 194; y < 340; y += 6) {
      const w = Math.max(4, 28 - (y - 190) * 0.1 + Math.sin(t * 0.005 + y) * 4);
      hCtx.fillStyle = y % 12 === 2 ? '#7dd3fc' : '#f472b6';
      hCtx.fillRect(Math.round(176 - w / 2), y, Math.round(w), 1);
    }

    hCtx.fillStyle = '#141c2f';
    hCtx.fillRect(24, 248, 178, 14);
    hCtx.fillStyle = '#24324d';
    hCtx.fillRect(24, 246, 178, 3);
    for (let px = 38; px < 194; px += 28) {
      hCtx.fillStyle = '#0c111e';
      hCtx.fillRect(px, 262, 5, 36);
    }

    hCtx.fillStyle = '#24324d';
    hCtx.fillRect(92, 232, 46, 3);
    hCtx.fillRect(92, 238, 46, 3);

    hCtx.fillStyle = '#121c36';
    hCtx.fillRect(102, 218, 9, 18);
    hCtx.fillStyle = '#7dd3fc';
    hCtx.fillRect(103, 214, 6, 4);

    hCtx.fillStyle = '#231f4d';
    hCtx.fillRect(116, 221, 8, 15);
    hCtx.fillStyle = '#f472b6';
    hCtx.fillRect(117, 217, 6, 4);

    if (isPlaying) {
      drawPixelRose(hCtx, 113, 203 + Math.sin(t * 0.008) * 2, '#7dd3fc');
    }
  }

  if (isPlaying && bass > 0.65 && t - lastAutoFw > 700) {
    lastAutoFw = t;
    spawnPixelFirework(40 + Math.random() * 160, 45 + Math.random() * 75);
  }

  particles.forEach((p) => {
    p.x += p.vx + Math.sin(t * 0.002 + p.phase) * 0.25;
    p.y += appConfig.effect === 'fireflies' ? Math.cos(t * 0.003 + p.phase) * 0.3 : p.vy;
    if (p.y > H) { p.y = -4; p.x = Math.random() * W; }
    if (p.x < 0) p.x = W;
    if (p.x > W) p.x = 0;

    if (appConfig.effect === 'sakura') hCtx.fillStyle = '#f472b6';
    else if (appConfig.effect === 'snow') hCtx.fillStyle = '#e0f2fe';
    else hCtx.fillStyle = Math.sin(t * 0.008 + p.phase) > 0 ? '#7dd3fc' : '#f472b6';

    hCtx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  });

  for (let i = fireworks.length - 1; i >= 0; i--) {
    const f = fireworks[i];
    f.x += f.vx;
    f.y += f.vy;
    f.vy += 0.025;
    f.life--;
    hCtx.fillStyle = f.color;
    hCtx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
    if (f.life <= 0) fireworks.splice(i, 1);
  }

  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.x += b.vx;
    b.y += b.vy;
    b.vy += 0.025;
    b.life--;
    drawPixelRose(hCtx, b.x, b.y, b.color);
    if (b.life <= 0) bursts.splice(i, 1);
  }

  const bars = 24;
  const barW = 6;
  const gap = 3;
  const totalW = bars * (barW + gap);
  const startX = Math.floor((W - totalW) / 2);
  const baseY = H - 32;
  for (let i = 0; i < bars; i++) {
    let val = 0.12;
    if (analyser && freqData && isPlaying && hasRealAudio) {
      val = freqData[i % freqData.length] / 255;
    } else if (isPlaying) {
      val = 0.22 + 0.52 * Math.abs(Math.sin(t * 0.007 + i * 0.5));
    }
    const bh = Math.max(2, Math.round(val * 22));
    hCtx.fillStyle = i % 2 === 0 ? '#7dd3fc' : '#f472b6';
    hCtx.fillRect(startX + i * (barW + gap), baseY - bh, barW, bh);
  }

  updateKaraoke();
  requestAnimationFrame(renderHero);
}

const btnPlay = document.getElementById('btn-play');
const discBadge = document.getElementById('disc-badge');
const progressFill = document.getElementById('progress-fill');
const progressTrack = document.getElementById('progress-track');
const timeCurEl = document.getElementById('time-cur');
const timeDurEl = document.getElementById('time-dur');

let hasRealAudio = false;
let lastLyricIdx = -1;
const KINETIC_MODES = ['impact', 'wave', 'zoom', 'spark'];

audioEl.addEventListener('canplaythrough', () => { hasRealAudio = true; });
audioEl.addEventListener('loadedmetadata', () => { if (audioEl.duration > 0) hasRealAudio = true; });
audioEl.addEventListener('error', () => { hasRealAudio = false; });

function fmtSec(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function togglePlay() {
  initAnalyser();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();

  isPlaying = !isPlaying;
  btnPlay.textContent = isPlaying ? '❚❚' : '▶';
  discBadge.classList.toggle('spinning', isPlaying);

  if (hasRealAudio && audioEl.src) {
    if (isPlaying) audioEl.play().catch(() => {});
    else audioEl.pause();
  } else {
    if (isPlaying) startFallbackSynth();
    else stopFallbackSynth();
  }
}

function startFallbackSynth() {
  stopFallbackSynth();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  const notes = [261.63, 329.63, 392.00, 493.88, 392.00, 329.63, 293.66, 349.23];
  let step = 0;
  synthTimer = setInterval(() => {
    synthTime += 0.5;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = notes[step % notes.length];
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
    step++;
  }, 500);
}

function stopFallbackSynth() {
  clearInterval(synthTimer);
}

function updateKaraoke() {
  const curTime = hasRealAudio ? audioEl.currentTime : synthTime;
  const durTime = hasRealAudio ? (audioEl.duration || 100) : 60;

  if (timeCurEl) timeCurEl.textContent = fmtSec(curTime);
  if (timeDurEl) timeDurEl.textContent = fmtSec(hasRealAudio ? audioEl.duration : 60);
  if (progressFill) progressFill.style.width = `${Math.min(100, (curTime / durTime) * 100)}%`;

  const lines = appConfig.lyrics || [];
  if (!lines.length) return;

  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (curTime >= lines[i].time) idx = i;
  }

  if (idx !== lastLyricIdx) {
    lastLyricIdx = idx;
    const prevEl = document.getElementById('lyric-prev');
    const currEl = document.getElementById('lyric-curr');
    const nextEl = document.getElementById('lyric-next');

    prevEl.textContent = lines[idx - 1] ? lines[idx - 1].text : '';
    nextEl.textContent = lines[idx + 1] ? lines[idx + 1].text : '';

    const mode = lines[idx].mode || KINETIC_MODES[idx % KINETIC_MODES.length];
    currEl.className = 'lyric-line curr';
    void currEl.offsetWidth;
    currEl.textContent = lines[idx].text;
    currEl.classList.add('anim-' + mode);
    updateBpmBadge(appConfig);
  }
}

if (progressTrack) {
  progressTrack.addEventListener('click', (e) => {
    const rect = progressTrack.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if (hasRealAudio && isFinite(audioEl.duration)) {
      audioEl.currentTime = ratio * audioEl.duration;
    } else {
      synthTime = ratio * 60;
    }
  });
}

btnPlay.addEventListener('click', (e) => {
  e.stopPropagation();
  togglePlay();
});

document.getElementById('btn-fullscreen').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

heroCanvas.addEventListener('pointerdown', (e) => {
  spawnHeartBurst(e.clientX, e.clientY);
  if (!isPlaying) togglePlay();
});

const effectsOrder = ['snow', 'sakura', 'fireflies'];
const effectIcons = { snow: '❄️', sakura: '🌹', fireflies: '✨' };
document.getElementById('btn-effect').addEventListener('click', (e) => {
  e.stopPropagation();
  const next = effectsOrder[(effectsOrder.indexOf(appConfig.effect) + 1) % effectsOrder.length];
  appConfig.effect = next;
  e.target.textContent = effectIcons[next];
  localStorage.setItem('love_app_config', JSON.stringify(appConfig));
});

// === ВКЛАДКА 2: 2048 ===
const c2048 = document.getElementById('canvas-2048');
const ctx2048 = c2048.getContext('2d');
let grid = Array.from({ length: 4 }, () => Array(4).fill(0));
let visualTiles = [];
let score2048 = 0;
let best2048 = Number(localStorage.getItem('best_2048') || 0);
document.getElementById('best-2048').textContent = best2048;

const HEART_COLORS = {
  2: '#7dd3fc',
  4: '#38bdf8',
  8: '#f472b6',
  16: '#ec4899',
  32: '#e879f9',
  64: '#c084fc',
  128: '#818cf8',
  256: '#22d3ee',
  512: '#34d399',
  1024: '#fbbf24',
  2048: '#fb7185'
};

function resize2048() {
  const wrap = document.getElementById('board-2048-wrap');
  const size = Math.min(wrap.clientWidth - 12, wrap.clientHeight - 12, 420);
  c2048.width = size;
  c2048.height = size;
}

function syncVisualTiles(mergedCoords = new Set(), spawnedCoord = null) {
  const nextTiles = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const val = grid[r][c];
      if (!val) continue;
      const key = `${r},${c}`;
      const existing = visualTiles.find((t) => t.r === r && t.c === c);
      const isMerged = mergedCoords.has(key);
      const isSpawned = spawnedCoord === key;
      nextTiles.push({
        val,
        r,
        c,
        visR: existing ? existing.visR : r,
        visC: existing ? existing.visC : c,
        scale: isSpawned ? 0.35 : isMerged ? 1.22 : existing ? existing.scale : 1,
        targetScale: 1
      });
    }
  }
  visualTiles = nextTiles;
}

function addRandomTile() {
  const empty = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (!empty.length) return null;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  grid[r][c] = Math.random() < 0.9 ? 2 : 4;
  return `${r},${c}`;
}

function reset2048() {
  grid = Array.from({ length: 4 }, () => Array(4).fill(0));
  visualTiles = [];
  score2048 = 0;
  document.getElementById('score-2048').textContent = '0';
  const s1 = addRandomTile();
  const s2 = addRandomTile();
  syncVisualTiles(new Set(), s2 || s1);
}

function drawBigPixelHeart(ctx, cx, cy, size, fill) {
  const pattern = [
    '011000110',
    '111101111',
    '111111111',
    '111111111',
    '011111110',
    '001111100',
    '000111000',
    '000010000'
  ];
  const px = Math.floor(size / 10);
  const startX = Math.round(cx - (9 * px) / 2);
  const startY = Math.round(cy - (8 * px) / 2);

  ctx.fillStyle = '#070b18';
  for (let r = 0; r < pattern.length; r++) {
    for (let c = 0; c < pattern[r].length; c++) {
      if (pattern[r][c] === '1') {
        ctx.fillRect(startX + c * px - 2, startY + r * px - 2, px + 4, px + 4);
      }
    }
  }
  ctx.fillStyle = fill;
  for (let r = 0; r < pattern.length; r++) {
    for (let c = 0; c < pattern[r].length; c++) {
      if (pattern[r][c] === '1') {
        ctx.fillRect(startX + c * px, startY + r * px, px, px);
      }
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(startX + 2 * px, startY + 1 * px, px, px);
}

function loop2048() {
  const S = c2048.width;
  if (S) {
    const pad = 10;
    const cell = (S - pad * 5) / 4;

    ctx2048.fillStyle = '#070b19';
    ctx2048.fillRect(0, 0, S, S);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = pad + c * (cell + pad);
        const y = pad + r * (cell + pad);
        ctx2048.fillStyle = '#111a33';
        ctx2048.fillRect(x, y, cell, cell);
        ctx2048.strokeStyle = 'rgba(125, 211, 252, 0.25)';
        ctx2048.lineWidth = 2;
        ctx2048.strokeRect(x, y, cell, cell);
      }
    }

    for (const tile of visualTiles) {
      tile.visR += (tile.r - tile.visR) * 0.34;
      tile.visC += (tile.c - tile.visC) * 0.34;
      tile.scale += (tile.targetScale - tile.scale) * 0.25;

      const cx = pad + tile.visC * (cell + pad) + cell / 2;
      const cy = pad + tile.visR * (cell + pad) + cell / 2;
      const color = HEART_COLORS[tile.val] || '#f472b6';

      ctx2048.save();
      ctx2048.translate(cx, cy);
      ctx2048.scale(tile.scale, tile.scale);
      drawBigPixelHeart(ctx2048, 0, 0, cell * 0.85, color);

      ctx2048.fillStyle = '#ffffff';
      ctx2048.font = `bold ${tile.val >= 1024 ? 12 : 15}px "Press Start 2P", monospace`;
      ctx2048.textAlign = 'center';
      ctx2048.textBaseline = 'middle';
      ctx2048.strokeStyle = '#070b18';
      ctx2048.lineWidth = 4;
      ctx2048.strokeText(String(tile.val), 0, 2);
      ctx2048.fillText(String(tile.val), 0, 2);
      ctx2048.restore();
    }
  }
  requestAnimationFrame(loop2048);
}

function slideRowWithMerge(row, rowIndex, isVertical, colIndex, mergedSet) {
  const nonZero = [];
  for (let i = 0; i < 4; i++) {
    if (row[i] !== 0) {
      const prevTile = visualTiles.find((t) => (isVertical ? (t.c === colIndex && t.r === i) : (t.r === rowIndex && t.c === i)));
      nonZero.push({
        val: row[i],
        visR: prevTile ? prevTile.visR : (isVertical ? i : rowIndex),
        visC: prevTile ? prevTile.visC : (isVertical ? colIndex : i)
      });
    }
  }

  const out = [];
  for (let i = 0; i < nonZero.length; i++) {
    if (i < nonZero.length - 1 && nonZero[i].val === nonZero[i + 1].val) {
      const mergedVal = nonZero[i].val * 2;
      score2048 += mergedVal;
      const targetIdx = out.length;
      const key = isVertical ? `${targetIdx},${colIndex}` : `${rowIndex},${targetIdx}`;
      mergedSet.add(key);
      out.push({ val: mergedVal, visR: nonZero[i].visR, visC: nonZero[i].visC });
      i++;
    } else {
      out.push(nonZero[i]);
    }
  }

  while (out.length < 4) out.push({ val: 0, visR: 0, visC: 0 });
  return out;
}

function move2048(dir) {
  const prev = JSON.stringify(grid);
  const mergedSet = new Set();

  if (dir === 'left') {
    for (let r = 0; r < 4; r++) {
      const res = slideRowWithMerge(grid[r], r, false, 0, mergedSet);
      grid[r] = res.map((x) => x.val);
    }
  } else if (dir === 'right') {
    for (let r = 0; r < 4; r++) {
      const rev = [...grid[r]].reverse();
      const res = slideRowWithMerge(rev, r, false, 0, new Set());
      grid[r] = res.map((x) => x.val).reverse();
      res.forEach((item, idx) => {
        const c = 3 - idx;
        if (item.val && idx < res.length - 1 && rev[idx] === rev[idx + 1]) mergedSet.add(`${r},${c}`);
      });
    }
  } else if (dir === 'up') {
    for (let c = 0; c < 4; c++) {
      const col = [grid[0][c], grid[1][c], grid[2][c], grid[3][c]];
      const res = slideRowWithMerge(col, 0, true, c, mergedSet);
      for (let r = 0; r < 4; r++) grid[r][c] = res[r].val;
    }
  } else if (dir === 'down') {
    for (let c = 0; c < 4; c++) {
      const col = [grid[3][c], grid[2][c], grid[1][c], grid[0][c]];
      const res = slideRowWithMerge(col, 0, true, c, new Set());
      for (let r = 0; r < 4; r++) grid[r][c] = res[3 - r].val;
      for (let idx = 0; idx < 3; idx++) {
        if (col[idx] !== 0 && col[idx] === col[idx + 1]) mergedSet.add(`${3 - idx},${c}`);
      }
    }
  }

  if (JSON.stringify(grid) !== prev) {
    const spawned = addRandomTile();
    syncVisualTiles(mergedSet, spawned);
    document.getElementById('score-2048').textContent = score2048;
    if (score2048 > best2048) {
      best2048 = score2048;
      localStorage.setItem('best_2048', best2048);
      document.getElementById('best-2048').textContent = best2048;
    }
    if (mergedSet.size > 0) {
      c2048.classList.add('pulse');
      setTimeout(() => c2048.classList.remove('pulse'), 120);
    }
  }
}

let touchStartX = 0, touchStartY = 0;
const wrap2048 = document.getElementById('board-2048-wrap');
wrap2048.addEventListener('touchstart', (e) => {
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });

wrap2048.addEventListener('touchend', (e) => {
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) move2048(dx > 0 ? 'right' : 'left');
  else move2048(dy > 0 ? 'down' : 'up');
}, { passive: true });

window.addEventListener('keydown', (e) => {
  if (!document.getElementById('tab-2048').classList.contains('active')) return;
  if (e.key === 'ArrowLeft') move2048('left');
  if (e.key === 'ArrowRight') move2048('right');
  if (e.key === 'ArrowUp') move2048('up');
  if (e.key === 'ArrowDown') move2048('down');
});

document.getElementById('btn-reset-2048').addEventListener('click', () => {
  reset2048();
});

resize2048();
reset2048();
requestAnimationFrame(loop2048);

// === РЕДАКТОР (4 ТАПА ПО ЗАГОЛОВКУ ИЛИ КНОПКЕ) ===
function openEditorModal() {
  document.getElementById('admin-modal').classList.remove('hidden');
  document.getElementById('admin-pin').focus();
}

let titleTaps = 0, titleTimer = null;
const heroTitleEl = document.getElementById('hero-title');
if (heroTitleEl) {
  heroTitleEl.addEventListener('click', (e) => {
    e.stopPropagation();
    titleTaps++;
    clearTimeout(titleTimer);
    titleTimer = setTimeout(() => { titleTaps = 0; }, 1400);
    if (titleTaps >= 4) {
      titleTaps = 0;
      openEditorModal();
    }
  });
}

const btnEditorOpen = document.getElementById('btn-editor-open');
if (btnEditorOpen) {
  btnEditorOpen.addEventListener('click', (e) => {
    e.stopPropagation();
    openEditorModal();
  });
}

document.getElementById('admin-close').addEventListener('click', () => {
  document.getElementById('admin-modal').classList.add('hidden');
});

function populateEditorFields() {
  document.getElementById('adm-title').value = appConfig.title || '';
  document.getElementById('adm-subtitle').value = appConfig.subtitle || '';
  document.getElementById('adm-badge-text').value = getDefaultBadgeText(appConfig);
  document.getElementById('adm-bpm').value = appConfig.bpm || 159;
  document.getElementById('adm-effect').value = appConfig.effect || 'snow';
  document.getElementById('adm-remote-url').value = appConfig.remoteConfigUrl || '';
  document.getElementById('adm-os-appid').value = appConfig.oneSignalAppId || '';
  document.getElementById('adm-os-key').value = appConfig.oneSignalRestKey || '';
  document.getElementById('adm-whisper-key').value = appConfig.whisperApiKey || '';
  document.getElementById('adm-push-text').value = appConfig.customBanner || '';

  const lyricsArr = appConfig.lyrics || [];
  document.getElementById('adm-song-plain').value = lyricsArr.map((l) => l.text).join('\n');
  document.getElementById('adm-lyrics').value = lyricsArr.map((l) => `[${l.time}] ${l.text}`).join('\n');
}

document.getElementById('admin-unlock').addEventListener('click', () => {
  if (document.getElementById('admin-pin').value === '1234') {
    document.getElementById('admin-lock').classList.add('hidden');
    document.getElementById('admin-panel').classList.remove('hidden');
    populateEditorFields();
  } else {
    alert('Неверный PIN');
  }
});

document.getElementById('adm-photo').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    localStorage.setItem('love_custom_bg', reader.result);
    loadCustomImage(reader.result);
  };
  reader.readAsDataURL(file);
});

function setSyncStatus(msg, isError = false) {
  const el = document.getElementById('adm-sync-status');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#fca5a5' : '#86efac';
}

async function ensureDecodedAudio(file) {
  if (decodedAudioBuffer && decodedAudioBuffer._sourceFile === file) {
    return decodedAudioBuffer;
  }
  const arrayBuf = await file.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  const audioBuf = await ctx.decodeAudioData(arrayBuf);
  audioBuf._sourceFile = file;
  decodedAudioBuffer = audioBuf;
  await ctx.close().catch(() => {});
  return audioBuf;
}

async function detectVocalPhrasesFromFile(file, desiredCount = 0) {
  const audioBuf = await ensureDecodedAudio(file);
  const data = audioBuf.getChannelData(0);
  const sr = audioBuf.sampleRate;
  const duration = audioBuf.duration || (data.length / sr);
  const stepSec = 0.1;
  const winSize = Math.max(1, Math.floor(sr * stepSec));
  const energies = [];

  for (let i = 0; i < data.length; i += winSize) {
    let sum = 0;
    const end = Math.min(i + winSize, data.length);
    for (let j = i; j < end; j++) sum += data[j] * data[j];
    energies.push(Math.sqrt(sum / (end - i)));
  }

  const sorted = [...energies].sort((a, b) => a - b);
  const noiseFloor = sorted[Math.floor(sorted.length * 0.35)] || 0.005;
  const peak = sorted[Math.floor(sorted.length * 0.96)] || noiseFloor * 3;
  const threshold = Math.max(noiseFloor * 1.45, noiseFloor + (peak - noiseFloor) * 0.22);

  const starts = [];
  let inPhrase = false;
  let lastStart = -10;
  const minGap = desiredCount > 1 ? Math.max(1.2, Math.min(3.5, (duration * 0.85) / desiredCount)) : 2.0;

  for (let i = 0; i < energies.length; i++) {
    const t = Number((i * stepSec).toFixed(2));
    if (energies[i] > threshold && !inPhrase) {
      if (t - lastStart >= minGap) {
        starts.push(t);
        lastStart = t;
      }
      inPhrase = true;
    } else if (energies[i] < threshold * 0.65) {
      inPhrase = false;
    }
  }

  if (!starts.length) starts.push(0);

  if (desiredCount > 0 && starts.length < desiredCount) {
    const last = starts[starts.length - 1];
    const rem = Math.max(1.8, (duration - last) / (desiredCount - starts.length + 1));
    while (starts.length < desiredCount) {
      const nextT = Number((starts[starts.length - 1] + rem).toFixed(2));
      starts.push(Math.min(Math.max(0, duration - 0.5), nextT));
    }
  }

  return starts;
}

function getRawSongLines() {
  const plainBox = document.getElementById('adm-song-plain');
  const lyricsBox = document.getElementById('adm-lyrics');
  const sourceText = (plainBox && plainBox.value.trim()) ? plainBox.value : (lyricsBox ? lyricsBox.value : '');
  return sourceText
    .split('\n')
    .map((l) => l.replace(/^\[\d+(?:\.\d+)?\]\s*/, '').trim())
    .filter(Boolean);
}

async function autoTimeLines(fileOrNull) {
  const plainBox = document.getElementById('adm-song-plain');
  const lyricsBox = document.getElementById('adm-lyrics');
  const rawLines = getRawSongLines();

  if (plainBox && !plainBox.value.trim() && rawLines.length) {
    plainBox.value = rawLines.join('\n');
  }

  let starts = [];
  if (fileOrNull) {
    starts = await detectVocalPhrasesFromFile(fileOrNull, rawLines.length);
  } else {
    const bpm = Number(document.getElementById('adm-bpm').value || appConfig.bpm || 159);
    const barSec = (60 / bpm) * 8; // каждые 2 такта по 4/4
    const count = Math.max(rawLines.length, 1);
    for (let i = 0; i < count; i++) {
      starts.push(Number((i * barSec).toFixed(2)));
    }
  }

  if (!rawLines.length) {
    lyricsBox.value = starts.map((t, idx) => `[${t.toFixed(2)}] Строка ${idx + 1}`).join('\n');
    setSyncStatus(`⚡ Найдено ${starts.length} точек вступления. Впиши текст в поле выше!`);
    return;
  }

  const aligned = rawLines.map((line, i) => {
    const t = starts[i] !== undefined ? starts[i] : Number((starts[starts.length - 1] + (i - starts.length + 1) * 3.0).toFixed(2));
    return `[${t.toFixed(2)}] ${line}`;
  });

  lyricsBox.value = aligned.join('\n');
  setSyncStatus(`⚡ Авто-тайминги проставлены для ${aligned.length} строк! Нажми «Сохранить и применить».`);
}

async function transcribeAudioFile(file) {
  const apiKey = (document.getElementById('adm-whisper-key').value || appConfig.whisperApiKey || '').trim();
  const lyricsBox = document.getElementById('adm-lyrics');
  const plainBox = document.getElementById('adm-song-plain');

  if (apiKey) {
    setSyncStatus('⏳ Распознаю слова и тайминги через Whisper...');
    const isGroq = apiKey.startsWith('gsk_');
    const url = isGroq
      ? 'https://api.groq.com/openai/v1/audio/transcriptions'
      : 'https://api.openai.com/v1/audio/transcriptions';

    const fd = new FormData();
    fd.append('file', file);
    fd.append('model', isGroq ? 'whisper-large-v3' : 'whisper-1');
    fd.append('response_format', 'verbose_json');
    fd.append('language', 'ru');

    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: fd
    });

    if (!res.ok) throw new Error('Ошибка API: ' + res.status);
    const json = await res.json();
    const segments = json.segments || [];
    if (!segments.length && json.text) {
      const clean = json.text.trim();
      lyricsBox.value = `[0.00] ${clean}`;
      if (plainBox) plainBox.value = clean;
    } else {
      const timed = segments.map((s) => `[${Number(s.start).toFixed(2)}] ${s.text.trim()}`);
      lyricsBox.value = timed.join('\n');
      if (plainBox) plainBox.value = segments.map((s) => s.text.trim()).join('\n');
    }
    setSyncStatus(`✅ Готово! Распознано строк: ${segments.length || 1}. Нажми «Сохранить и применить».`);
    return;
  }

  await autoTimeLines(file);
}

document.getElementById('adm-audio').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  uploadedAudioFile = file;
  decodedAudioBuffer = null;
  audioEl.src = URL.createObjectURL(file);
  hasRealAudio = true;

  try {
    await transcribeAudioFile(file);
  } catch (err) {
    setSyncStatus('Ошибка распознавания: ' + err.message, true);
  }
});

document.getElementById('adm-auto-transcribe').addEventListener('click', async () => {
  if (!uploadedAudioFile) {
    setSyncStatus('Сначала выбери .mp3 файл выше!', true);
    return;
  }
  try {
    await transcribeAudioFile(uploadedAudioFile);
  } catch (err) {
    setSyncStatus('Ошибка: ' + err.message, true);
  }
});

document.getElementById('adm-auto-beat').addEventListener('click', async () => {
  try {
    await autoTimeLines(uploadedAudioFile);
  } catch (err) {
    setSyncStatus('Ошибка анализа аудио: ' + err.message, true);
  }
});

document.getElementById('adm-apply-plain-text').addEventListener('click', async () => {
  try {
    await autoTimeLines(uploadedAudioFile);
  } catch (err) {
    setSyncStatus('Ошибка таймингов: ' + err.message, true);
  }
});

document.getElementById('adm-enable-push').addEventListener('click', () => {
  const appId = document.getElementById('adm-os-appid').value.trim() || appConfig.oneSignalAppId;
  if (!appId) {
    alert('Сначала вставь OneSignal App ID!');
    return;
  }
  appConfig.oneSignalAppId = appId;
  localStorage.setItem('love_app_config', JSON.stringify(appConfig));
  initOneSignal(appId);
  if (window.OneSignalDeferred) {
    window.OneSignalDeferred.push(async function (OneSignal) {
      await OneSignal.Notifications.requestPermission();
      await OneSignal.User.PushSubscription.optIn();
      alert('Подписка на системные Push активирована!');
    });
  }
});

function saveEditorConfig() {
  const bpmVal = Number(document.getElementById('adm-bpm').value) || 159;
  appConfig.title = document.getElementById('adm-title').value.trim() || appConfig.title;
  appConfig.subtitle = document.getElementById('adm-subtitle').value.trim() || appConfig.subtitle;
  appConfig.bpm = bpmVal;
  const rawBadge = document.getElementById('adm-badge-text').value.trim();
  appConfig.badgeText = rawBadge || `BASS · ${bpmVal} BPM`;
  appConfig.effect = document.getElementById('adm-effect').value || 'snow';
  appConfig.remoteConfigUrl = document.getElementById('adm-remote-url').value.trim();
  appConfig.oneSignalAppId = document.getElementById('adm-os-appid').value.trim();
  appConfig.oneSignalRestKey = document.getElementById('adm-os-key').value.trim();
  appConfig.whisperApiKey = document.getElementById('adm-whisper-key').value.trim();

  const pushMsg = document.getElementById('adm-push-text').value.trim();
  if (pushMsg) {
    appConfig.customBanner = pushMsg;
  }

  const lyricsBoxVal = document.getElementById('adm-lyrics').value;
  const plainBoxVal = document.getElementById('adm-song-plain').value;
  const rawLines = lyricsBoxVal.split('\n').filter((l) => l.trim().length > 0);
  const parsed = [];

  rawLines.forEach((line, i) => {
    const m = line.match(/^\[(\d+(?:\.\d+)?)\]\s*(.+)$/);
    if (m) {
      parsed.push({ time: Number(m[1]), text: m[2].trim(), mode: KINETIC_MODES[i % KINETIC_MODES.length] });
    } else if (line.trim()) {
      const estTime = Number((i * ((60 / bpmVal) * 8)).toFixed(2));
      parsed.push({ time: estTime, text: line.trim(), mode: KINETIC_MODES[i % KINETIC_MODES.length] });
    }
  });

  if (!parsed.length && plainBoxVal.trim()) {
    const pLines = plainBoxVal.split('\n').map((s) => s.trim()).filter(Boolean);
    pLines.forEach((txt, i) => {
      parsed.push({
        time: Number((i * ((60 / bpmVal) * 8)).toFixed(2)),
        text: txt,
        mode: KINETIC_MODES[i % KINETIC_MODES.length]
      });
    });
  }

  if (parsed.length) {
    appConfig.lyrics = parsed;
    lastLyricIdx = -1;
    document.getElementById('adm-lyrics').value = parsed.map((l) => `[${l.time}] ${l.text}`).join('\n');
    document.getElementById('adm-song-plain').value = parsed.map((l) => l.text).join('\n');
  }

  appConfig.version = Number(appConfig.version || 2) + 1;
  localStorage.setItem('love_app_config', JSON.stringify(appConfig));
  applyRemoteFeatures(appConfig);
  updateKaraoke();
  if (appConfig.oneSignalAppId) initOneSignal(appConfig.oneSignalAppId);
}

document.getElementById('adm-save').addEventListener('click', () => {
  saveEditorConfig();
  alert('Сохранено и применено!');
});

document.getElementById('adm-sync-remote').addEventListener('click', async () => {
  const urlInput = document.getElementById('adm-remote-url').value.trim();
  if (urlInput) appConfig.remoteConfigUrl = urlInput;
  const ok = await fetchRemoteConfig(true);
  if (ok) {
    populateEditorFields();
    setSyncStatus('🔄 Конфиг обновлён с сервера!');
    alert('Конфиг обновлён с сервера!');
  } else {
    setSyncStatus('⚠️ Не удалось загрузить удалённый config.json', true);
    alert('Не удалось загрузить удалённый config.json');
  }
});

document.getElementById('adm-export-json').addEventListener('click', () => {
  saveEditorConfig();
  const exportCopy = { ...appConfig, oneSignalRestKey: '', whisperApiKey: '' };
  const blob = new Blob([JSON.stringify(exportCopy, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'config.json';
  a.click();
});

document.getElementById('adm-send-push').addEventListener('click', async () => {
  const msg = document.getElementById('adm-push-text').value.trim();
  const appId = document.getElementById('adm-os-appid').value.trim() || appConfig.oneSignalAppId;
  const restKey = document.getElementById('adm-os-key').value.trim() || appConfig.oneSignalRestKey;
  if (!msg) {
    alert('Введи текст уведомления для телефона!');
    return;
  }

  // Сразу показываем уведомление в плашке приложения
  showPhoneNotificationBanner(msg);

  if (!appId || !restKey) {
    alert('Текст добавлен в плашку приложения! Для отправки в системную шторку телефона заполни OneSignal App ID и REST API Key.');
    return;
  }

  const authHeader = restKey.startsWith('os_v2_') ? `Key ${restKey}` : `Basic ${restKey}`;
  try {
    const res = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader
      },
      body: JSON.stringify({
        app_id: appId,
        target_channel: 'push',
        included_segments: ['Total Subscriptions'],
        headings: { en: appConfig.title, ru: appConfig.title },
        contents: { en: msg, ru: msg }
      })
    });
    if (res.ok) alert('Уведомление добавлено на плашку и отправлено в Push-шторку телефона!');
    else alert('Текст добавлен на плашку, но сервер Push вернул ошибку: ' + res.status);
  } catch (err) {
    alert('Текст добавлен на плашку, ошибка сети при отправке Push: ' + err.message);
  }
});

initConfig();
reset2048();
requestAnimationFrame(renderHero);
