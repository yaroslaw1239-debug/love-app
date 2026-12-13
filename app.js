// === РЕГИСТРАЦИЯ SERVICE WORKER ДЛЯ РАБОТЫ БЕЗ ИНТЕРНЕТА ===
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// === СОСТОЯНИЕ И ДИСТАНЦИОННЫЙ КОНФИГ ===
const DEFAULT_CONFIG = {
  version: 3,
  title: 'для тебя',
  subtitle: 'Нажми Play, чтобы запустить холод',
  badgeText: 'BASS · 159 BPM',
  bpm: 159,
  effect: 'snow',
  audioUrl: '',
  bgUrl: '',
  remoteConfigUrl: '',
  oneSignalAppId: '0ae289dd-ae48-479f-8bd5-8b7c26016ef9',
  oneSignalRestKey: '',
  whisperApiKey: '',
  customBanner: '',
  customHtml: '',
  customJs: '',
  lyrics: [
    { time: 1.0, text: 'И если ты растаешь, я зажгу снова пожар', mode: 'spark' },
    { time: 3.6, text: 'Случайно потеряешь — обойду весь земной шар', mode: 'impact' },
    { time: 6.2, text: 'Внезапно если будет больно, я приму любой удар', mode: 'wave' },
    { time: 8.8, text: 'Всегда держа тебя за руку, выживу в любой кошмар', mode: 'zoom' },
    { time: 11.4, text: 'С тобой снова живой и в груди горят огни', mode: 'spark' },
    { time: 14.0, text: 'И звёзды нам напомнят, почему мы не одни', mode: 'impact' },
    { time: 16.7, text: 'Мы как бушующее море, в нём с тобой мы корабли', mode: 'wave' },
    { time: 19.3, text: 'И даже в самой худшей ссоре, умоляю, не уйди', mode: 'zoom' },
    { time: 21.9, text: 'Не уходи, прошу, останься, подари немного времени', mode: 'spark' },
    { time: 24.5, text: 'Весь год идёт так холодно, но я согрею, верь в меня', mode: 'impact' },
    { time: 27.1, text: 'Прости за всё, что сказано, и правда, без сомнения', mode: 'wave' },
    { time: 29.7, text: 'Свети всё так же ярко, моё Солнце', mode: 'zoom' },
    { time: 30.7, text: 'Я люблю тебя<3', mode: 'spark' }
  ]
};


function formatBracketTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(safe / 60);
  const remSec = safe - mins * 60;
  const secStr = remSec < 10 ? `0${remSec.toFixed(1)}` : remSec.toFixed(1);
  return `[${mins}:${secStr}]`;
}

function parseBracketTime(token) {
  if (token === undefined || token === null) return null;
  const clean = String(token).trim().replace(/^\[|\]$/g, '');
  if (!clean) return null;
  if (clean.includes(':')) {
    const parts = clean.split(':');
    if (parts.length !== 2) return null;
    const mins = parseFloat(parts[0]);
    const secs = parseFloat(parts[1]);
    if (Number.isNaN(mins) || Number.isNaN(secs)) return null;
    return Number((mins * 60 + secs).toFixed(3));
  }
  const num = parseFloat(clean);
  return Number.isNaN(num) ? null : Number(num.toFixed(3));
}

function stripBracketTimestamp(line) {
  return String(line || '')
    .replace(/^\s*\[\s*\d+(?::\d+(?:\.\d+)?|\.\d+)?\s*\]\s*/, '')
    .trim();
}

let hasLocalUserEdits = false;

const MEDIA_DB_NAME = 'love_app_media_db';
const MEDIA_STORE_NAME = 'media';
const AUDIO_RECORD_KEY = 'uploaded_audio';

function openMediaDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(MEDIA_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        db.createObjectStore(MEDIA_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
  });
}

function getAudioPlayerEl() {
  if (typeof audioEl !== 'undefined' && audioEl) return audioEl;
  return document.getElementById('bg-audio');
}

function applyAudioBlobToPlayer(blob, mimeType = 'audio/mpeg') {
  const player = getAudioPlayerEl();
  if (!player || !blob) return false;
  const typedBlob = blob.type ? blob : new Blob([blob], { type: mimeType || 'audio/mpeg' });
  uploadedAudioFile = typedBlob;
  decodedAudioBuffer = null;
  if (player._lastObjectUrl) {
    try { URL.revokeObjectURL(player._lastObjectUrl); } catch {}
  }
  const objUrl = URL.createObjectURL(typedBlob);
  player._lastObjectUrl = objUrl;
  player.src = objUrl;
  try { player.load(); } catch {}
  hasRealAudio = true;
  return true;
}

async function saveUploadedAudioBlob(file) {
  if (!file) return;
  try {
    const buf = await file.arrayBuffer();
    const mime = file.type || 'audio/mpeg';
    const db = await openMediaDb();
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).put({
      buffer: buf,
      name: file.name || 'custom-track.mp3',
      type: mime,
      savedAt: Date.now()
    }, AUDIO_RECORD_KEY);
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('Save audio to IndexedDB failed:', err);
  }

  if (file.size <= 3500000) {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          localStorage.setItem('love_saved_audio_b64', String(reader.result || ''));
        } catch {}
      };
      reader.readAsDataURL(file);
    } catch {}
  } else {
    try { localStorage.removeItem('love_saved_audio_b64'); } catch {}
  }
}

async function restoreSavedAudioBlob() {
  try {
    const db = await openMediaDb();
    const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
    const rec = await new Promise((res, rej) => {
      const r = tx.objectStore(MEDIA_STORE_NAME).get(AUDIO_RECORD_KEY);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    if (rec && rec.buffer) {
      const blob = new Blob([rec.buffer], { type: rec.type || 'audio/mpeg' });
      return applyAudioBlobToPlayer(blob, rec.type || 'audio/mpeg');
    }
    if (rec && rec.blob) {
      return applyAudioBlobToPlayer(rec.blob, rec.type || 'audio/mpeg');
    }
  } catch (err) {
    console.warn('Restore audio from IndexedDB failed:', err);
  }

  try {
    const b64 = localStorage.getItem('love_saved_audio_b64');
    if (b64 && b64.startsWith('data:')) {
      const res = await fetch(b64);
      const blob = await res.blob();
      return applyAudioBlobToPlayer(blob, blob.type || 'audio/mpeg');
    }
  } catch {}

  return false;
}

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
  if (titleEl) titleEl.textContent = cfg.title || 'для тебя';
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

  if (!hasLocalUserEdits || forceApply) {
    try {
      const res = await fetch('./config.json?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const fileCfg = await res.json();
        appConfig = { ...appConfig, ...fileCfg };
        updated = true;
      }
    } catch {}
  }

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
        if (!hasLocalUserEdits || forceApply || nextVer > prevVer) {
          appConfig = { ...appConfig, ...remote };
          if (forceApply || nextVer > prevVer) {
            hasLocalUserEdits = false;
            appConfig.__localEdited = false;
          }
          localStorage.setItem('love_app_config', JSON.stringify(appConfig));
          if (forceApply || nextVer > prevVer || prevSerialized !== nextSerialized) {
            lastLyricIdx = -1;
          }
          updated = true;
        }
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
    try {
      const parsedSaved = JSON.parse(saved);
      if (parsedSaved && parsedSaved.title === 'ХОЛОД // ICE + ROSE') {
        parsedSaved.title = 'для тебя';
      }
      appConfig = { ...appConfig, ...parsedSaved };
      if (parsedSaved && parsedSaved.__localEdited) {
        hasLocalUserEdits = true;
      }
    } catch {}
  }

  const savedBg = localStorage.getItem('love_custom_bg');
  if (savedBg && !appConfig.bgUrl) {
    loadCustomImage(savedBg);
  }

  const restoredAudio = await restoreSavedAudioBlob();
  if (!restoredAudio) {
    if (appConfig.audioUrl) {
      audioEl.src = appConfig.audioUrl;
      hasRealAudio = true;
    } else if (location.protocol.startsWith('http')) {
      audioEl.src = encodeURI('./shadowraze-kholod (mp3cut.net).mp3');
      hasRealAudio = true;
    }
  }

  currentPlayTime = 0;
  lastLyricIdx = -1;
  applyRemoteFeatures(appConfig);
  updateKaraoke();
  if (!hasLocalUserEdits) {
    await fetchRemoteConfig(false);
  }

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
let canvasW = window.innerWidth || 480;
let canvasH = (window.innerHeight || 720) - 60;

function resizeHeroCanvas() {
  const rect = heroCanvas.parentElement?.getBoundingClientRect();
  canvasW = Math.max(240, Math.round(rect ? rect.width : window.innerWidth));
  canvasH = Math.max(240, Math.round(rect ? rect.height : (window.innerHeight - 60)));
  heroCanvas.width = canvasW;
  heroCanvas.height = canvasH;
}
resizeHeroCanvas();
window.addEventListener('resize', resizeHeroCanvas);

const PIXEL_STARS = Array.from({ length: 34 }, (_, i) => ({
  rx: ((i * 73 + 19) % 97) / 97,
  ry: 0.05 + (((i * 41 + 11) % 34) / 100),
  phase: i * 1.17,
  big: i % 5 === 0
}));

const CITY_LIGHTS = Array.from({ length: 42 }, (_, i) => ({
  rx: ((i * 37 + 7) % 100) / 100,
  ryOffset: ((i * 19) % 11) - 5,
  phase: i * 0.9,
  color: i % 4 === 0 ? '#FDE68A' : (i % 4 === 1 ? '#F59E0B' : (i % 4 === 2 ? '#FB923C' : '#E0F2FE'))
}));

const particles = Array.from({ length: 64 }, () => ({
  x: Math.random(),
  y: Math.random(),
  vx: (Math.random() - 0.5) * 0.0014,
  vy: 0.0008 + Math.random() * 0.0018,
  size: Math.random() > 0.65 ? 2 : 1,
  phase: Math.random() * Math.PI * 2
}));

const bursts = [];
const fireworks = [];

function drawPixelMatrix(ctx, originX, originY, px, rows, palette) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(originX + c * px, originY + r * px, px, px);
    }
  }
}

function drawPixelMoonAndStars(ctx, timeSec, bassEnergy) {
  const px = Math.max(3, Math.min(5, Math.round(Math.min(canvasW, canvasH) / 135)));
  const moonX = Math.round(canvasW * (canvasW < 520 ? 0.78 : 0.80));
  const moonY = Math.round(canvasH * 0.19);
  const moonPulse = 1 + bassEnergy * 0.16;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < PIXEL_STARS.length; i++) {
    const st = PIXEL_STARS[i];
    const sx = Math.round(st.rx * canvasW);
    const sy = Math.round(st.ry * canvasH);
    const twinkle = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + st.phase));
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = i % 3 === 0 ? '#FBCFE8' : '#E0F2FE';
    const sSize = st.big ? px : Math.max(2, px - 1);
    ctx.fillRect(sx, sy, sSize, sSize);
    if (st.big && twinkle > 0.78) {
      ctx.globalAlpha = twinkle * 0.45;
      ctx.fillRect(sx - sSize, sy, sSize * 3, sSize);
      ctx.fillRect(sx, sy - sSize, sSize, sSize * 3);
    }
  }

  ctx.globalAlpha = 1;
  const haloR = px * 26 * moonPulse;
  const halo = ctx.createRadialGradient(moonX, moonY, px * 4, moonX, moonY, haloR);
  halo.addColorStop(0, 'rgba(224, 242, 254, 0.34)');
  halo.addColorStop(0.45, 'rgba(125, 211, 252, 0.14)');
  halo.addColorStop(0.75, 'rgba(244, 114, 182, 0.07)');
  halo.addColorStop(1, 'rgba(6, 9, 19, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, haloR, 0, Math.PI * 2);
  ctx.fill();

  const MOON_GRID = [
    '.....LLLLL.....',
    '...LLWWWWWWL...',
    '..LWWWWWWWWWL..',
    '.LWWCCWWWWWWWL.',
    '.LWWCCWWWWWCWL.',
    'LWWWWWWWWWWCCWL',
    'LWWWWWWCCWWWWWL',
    'LWWWWWWCCWWWWWL',
    'LWWCWWWWWWWWWWL',
    'LWWCCWWWWWWWWWL',
    '.LWWWWWWWWCCWL.',
    '.LWWWWWWWWWCCL.',
    '..LWWWWWWWWWLL.',
    '...LLWWWWWWLL..',
    '.....LLLLLL....'
  ];
  const moonPalette = {
    'W': '#F8FAFC',
    'L': '#BAE6FD',
    'C': '#93C5FD'
  };
  const mStartX = Math.round(moonX - (15 * px) / 2);
  const mStartY = Math.round(moonY - (15 * px) / 2);
  drawPixelMatrix(ctx, mStartX, mStartY, px, MOON_GRID, moonPalette);

  ctx.restore();
}

function drawPixelCoupleScene(ctx, timeSec, bassHit) {
  const px = Math.max(3, Math.min(6, Math.round(Math.min(canvasW, canvasH) / 118)));
  const groundY = Math.round(canvasH - Math.max(138, canvasH * 0.19));
  const centerX = Math.round(canvasW * 0.5);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = 'rgba(8, 12, 26, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, canvasH);
  ctx.lineTo(0, groundY - px * 4);
  ctx.quadraticCurveTo(canvasW * 0.22, groundY - px * 11, canvasW * 0.48, groundY - px * 5);
  ctx.quadraticCurveTo(canvasW * 0.78, groundY - px * 2, canvasW, groundY - px * 7);
  ctx.lineTo(canvasW, canvasH);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < CITY_LIGHTS.length; i++) {
    const cl = CITY_LIGHTS[i];
    const lx = Math.round(cl.rx * canvasW);
    const hillCurve = Math.sin(cl.rx * Math.PI * 1.4) * px * 2.5;
    const ly = Math.round(groundY - px * 4.5 - hillCurve + cl.ryOffset * (px * 0.45));
    const blink = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 1.8 + cl.phase));
    ctx.globalAlpha = blink * 0.85;
    ctx.fillStyle = cl.color;
    ctx.fillRect(lx, ly, Math.max(2, px - 1), Math.max(2, px - 1));
  }
  ctx.globalAlpha = 1;

  const hillGrad = ctx.createLinearGradient(0, groundY - px * 2, 0, canvasH);
  hillGrad.addColorStop(0, '#0F1B33');
  hillGrad.addColorStop(0.22, '#091022');
  hillGrad.addColorStop(1, '#050812');
  ctx.fillStyle = hillGrad;
  ctx.beginPath();
  ctx.moveTo(0, canvasH);
  ctx.lineTo(0, groundY + px);
  ctx.quadraticCurveTo(centerX, groundY - px * 3, canvasW, groundY + px * 2);
  ctx.lineTo(canvasW, canvasH);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(186, 230, 253, 0.36)';
  for (let x = 0; x < canvasW; x += px) {
    const norm = (x - centerX) / Math.max(1, canvasW * 0.5);
    const ridgeY = Math.round(groundY - px * 1.2 + norm * norm * px * 2.5);
    ctx.fillRect(x, ridgeY, px, px);
  }

  const lampX = Math.round(centerX - px * 28);
  const lampBaseY = groundY;
  if (lampX > px * 4) {
    const lampGlow = ctx.createRadialGradient(
      lampX + px * 2, lampBaseY - px * 31, px * 2,
      lampX + px * 2, lampBaseY - px * 31, px * 18
    );
    lampGlow.addColorStop(0, 'rgba(253, 230, 138, 0.34)');
    lampGlow.addColorStop(0.5, 'rgba(244, 114, 182, 0.10)');
    lampGlow.addColorStop(1, 'rgba(6, 9, 19, 0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(lampX + px * 2, lampBaseY - px * 31, px * 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E293B';
    ctx.fillRect(lampX, lampBaseY - px * 30, px * 2, px * 31);
    ctx.fillStyle = '#334155';
    ctx.fillRect(lampX - px, lampBaseY - px * 2, px * 4, px * 3);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(lampX - px, lampBaseY - px * 34, px * 6, px);
    ctx.fillRect(lampX, lampBaseY - px * 35, px * 4, px);
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(lampX, lampBaseY - px * 33, px * 4, px * 3);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(lampX + px, lampBaseY - px * 32, px * 2, px);
  }

  const benchW = 38;
  const benchX = Math.round(centerX - (benchW * px) / 2);
  const benchY = Math.round(groundY - px * 15);

  ctx.fillStyle = 'rgba(2, 4, 10, 0.65)';
  ctx.fillRect(benchX + px, groundY, (benchW - 2) * px, px * 2);

  ctx.fillStyle = '#5C3A21';
  ctx.fillRect(benchX + px * 2, benchY + px * 1, (benchW - 4) * px, px * 2);
  ctx.fillRect(benchX + px * 2, benchY + px * 4, (benchW - 4) * px, px * 2);
  ctx.fillStyle = '#3E2514';
  ctx.fillRect(benchX + px * 2, benchY + px * 2, (benchW - 4) * px, px);
  ctx.fillRect(benchX + px * 2, benchY + px * 5, (benchW - 4) * px, px);

  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(benchX + px * 2, benchY, px * 6, px);
  ctx.fillRect(benchX + (benchW - 8) * px, benchY, px * 6, px);

  ctx.fillStyle = '#6B4423';
  ctx.fillRect(benchX + px, benchY + px * 8, (benchW - 2) * px, px * 2);
  ctx.fillStyle = '#3E2514';
  ctx.fillRect(benchX + px, benchY + px * 9, (benchW - 2) * px, px);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(benchX + px * 3, benchY + px * 1, px * 2, px * 14);
  ctx.fillRect(benchX, benchY + px * 6, px * 4, px);
  ctx.fillRect(benchX + px, benchY + px * 6, px, px * 4);
  ctx.fillRect(benchX + (benchW - 5) * px, benchY + px * 1, px * 2, px * 14);
  ctx.fillRect(benchX + (benchW - 4) * px, benchY + px * 6, px * 4, px);
  ctx.fillRect(benchX + (benchW - 2) * px, benchY + px * 6, px, px * 4);

  const swayY = Math.round(Math.sin(timeSec * 2.1) * 0.45) * Math.max(1, Math.floor(px * 0.25));
  const windHair = Math.sin(timeSec * 2.8) > 0.2 ? 1 : 0;

  const coupleOriginX = Math.round(centerX - 13 * px);
  const coupleOriginY = Math.round(benchY - 11 * px + swayY);

  const COUPLE_GRID = [
    '..............KKKKKK......',
    '.............KBBBBBBK.....',
    '....WWWW....KBBBBBBBBK....',
    '...WWWWWm...KBBBBBBBBK....',
    '..WWWWWWmm..KBBBBBBBBK....',
    '..WWWWWWm...KBBBBBBBBK....',
    '..SSSSSSWW..KBBBBBBBBK....',
    '..HHHHHHHh..KBBBBBBBBK....',
    '.HHHHHHHHh..KBBBBBBBBK....',
    '.HHHHHHHHH..KKBBBBBBKK....',
    '.HHSSSSSSh..KBBBBBBBBK....',
    '.HHSSSSSSh.KBBBBBBBBBBK...',
    '.HHPPPPPPBBKBBBBBBBBBBBK..',
    '.HHPPPPPPBBKBBBBBBBBBBBK..',
    '.HhppPPPPPPBBBBBBBBBBBBK..',
    '.hhppPPPPPPBBBBBBBBBBBBK..',
    '..hppPPPPPPBBBBBBBBBBBBK..',
    '...ppPPPPPPBBBBBBBBBBBBK..',
    '...ppPPPPPPBBBBBBBBBBBBK..',
    '...DDDDDDDD.DDDDDDDDDDD...',
    '...DDDDDDDD.DDDDDDDDDDD...',
    '....DD..DD...DDD...DDD....',
    '....DD..DD...DDD...DDD....',
    '...NNN..NN...NNN...NNN....'
  ];

  const couplePalette = {
    'W': '#F8FAFC',
    'S': '#E2E8F0',
    'm': '#78350F',
    'H': '#6B4423',
    'h': '#8B5E3C',
    'P': '#D88CA4',
    'p': '#F472B6',
    'B': '#141824',
    'K': '#334155',
    'D': '#0F172A',
    'N': '#1E293B'
  };

  drawPixelMatrix(ctx, coupleOriginX, coupleOriginY, px, COUPLE_GRID, couplePalette);

  ctx.fillStyle = '#6B4423';
  ctx.fillRect(coupleOriginX + (0 + windHair) * px, coupleOriginY + 13 * px, px, px * 3);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.fillRect(coupleOriginX + 21 * px, coupleOriginY + 2 * px, px, px * 4);

  const breathCycle = (timeSec * 0.45) % 1;
  if (breathCycle < 0.72) {
    const bAlpha = Math.sin((breathCycle / 0.72) * Math.PI) * 0.36;
    const bx = coupleOriginX + 11 * px + Math.round(breathCycle * px * 3);
    const by = coupleOriginY + 2 * px - Math.round(breathCycle * px * 7);
    ctx.fillStyle = `rgba(224, 242, 254, ${bAlpha.toFixed(3)})`;
    ctx.fillRect(bx, by, px, px);
    ctx.fillRect(bx + px, by - px, px, px);
  }

  if (bassHit > 0.45) {
    const hx = coupleOriginX + 10 * px;
    const hy = coupleOriginY - 3 * px - Math.round(Math.sin(timeSec * 5) * px * 0.6);
    const mp = Math.max(2, Math.floor(px * 0.65));
    const MINI_HEART = [
      '.1.1.',
      '11111',
      '11111',
      '.111.',
      '..1..'
    ];
    ctx.globalAlpha = Math.min(0.92, bassHit * 1.15);
    ctx.shadowColor = '#EC4899';
    ctx.shadowBlur = 10;
    drawPixelMatrix(ctx, hx, hy, mp, MINI_HEART, { '1': '#F472B6' });
  }

  ctx.restore();
}

function spawnHeartBurst(clientX, clientY) {
  const rect = heroCanvas.getBoundingClientRect();
  const px = (clientX - rect.left) / Math.max(1, rect.width);
  const py = (clientY - rect.top) / Math.max(1, rect.height);
  const palette = ['#f472b6', '#7dd3fc', '#ec4899', '#e0f2fe'];
  for (let i = 0; i < 12; i++) {
    const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
    const spd = 0.002 + Math.random() * 0.004;
    bursts.push({
      x: px, y: py,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 0.0015,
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
    const spd = 0.002 + Math.random() * 0.0045;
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
  const rx = Math.round(x * canvasW), ry = Math.round(y * canvasH);
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(rx - 3, ry - 3, 6, 5);
  ctx.fillStyle = '#ec4899';
  ctx.fillRect(rx - 1, ry - 1, 3, 2);
  ctx.fillStyle = color || '#7dd3fc';
  ctx.fillRect(rx, ry + 2, 2, 4);
  ctx.fillRect(rx - 3, ry + 4, 3, 2);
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
  if (!canvasW || !canvasH) resizeHeroCanvas();
  hCtx.imageSmoothingEnabled = false;
  const timeSec = t / 1000;
  const bpm = Number(appConfig.bpm) || 159;
  const beatPhase = Math.abs(Math.sin(timeSec * (bpm / 60) * Math.PI));

  let bass = 0;
  if (analyser && freqData && isPlaying && hasRealAudio) {
    analyser.getByteFrequencyData(freqData);
    bass = (freqData[0] + freqData[1] + freqData[2] + freqData[3]) / (4 * 255);
  } else if (isPlaying) {
    bass = 0.25 + 0.55 * beatPhase;
  }

  if (customHeroImg) {
    const scale = Math.max(canvasW / customHeroImg.width, canvasH / customHeroImg.height);
    const dw = customHeroImg.width * scale;
    const dh = customHeroImg.height * scale;
    hCtx.drawImage(customHeroImg, (canvasW - dw) / 2, (canvasH - dh) / 2, dw, dh);
    hCtx.fillStyle = 'rgba(7, 11, 24, 0.44)';
    hCtx.fillRect(0, 0, canvasW, canvasH);
  } else {
    const skyGrad = hCtx.createLinearGradient(0, 0, 0, canvasH);
    skyGrad.addColorStop(0, '#050814');
    skyGrad.addColorStop(0.55, '#0c1530');
    skyGrad.addColorStop(1, '#070b18');
    hCtx.fillStyle = skyGrad;
    hCtx.fillRect(0, 0, canvasW, canvasH);

    drawPixelMoonAndStars(hCtx, timeSec, bass);
    drawPixelCoupleScene(hCtx, timeSec, bass);
  }

  if (isPlaying && bass > 0.45) {
    const flashAlpha = Math.min(0.18, (bass - 0.45) * 0.34);
    const beatFlashGrad = hCtx.createRadialGradient(
      canvasW * 0.5, canvasH * 0.42, canvasW * 0.05,
      canvasW * 0.5, canvasH * 0.42, Math.max(canvasW, canvasH) * 0.72
    );
    beatFlashGrad.addColorStop(0, `rgba(244, 114, 182, ${(flashAlpha * 0.7).toFixed(3)})`);
    beatFlashGrad.addColorStop(0.55, `rgba(125, 211, 252, ${(flashAlpha * 0.45).toFixed(3)})`);
    beatFlashGrad.addColorStop(1, 'rgba(6, 9, 19, 0)');
    hCtx.fillStyle = beatFlashGrad;
    hCtx.fillRect(0, 0, canvasW, canvasH);
  }

  const heroTabEl = document.getElementById('tab-hero');
  if (heroTabEl) {
    heroTabEl.classList.toggle('beat-pulse', Boolean(isPlaying && bass > 0.52));
    heroTabEl.classList.toggle('beat-glitch', Boolean(isPlaying && bass > 0.72));
  }

  if (isPlaying && bass > 0.58 && t - lastAutoFw > 550) {
    lastAutoFw = t;
    spawnPixelFirework(0.15 + Math.random() * 0.7, 0.14 + Math.random() * 0.32);
    spawnHeartBurst(canvasW * (0.2 + Math.random() * 0.6), canvasH * (0.35 + Math.random() * 0.35));
  }

  particles.forEach((p) => {
    p.x += p.vx + Math.sin(t * 0.002 + p.phase) * 0.0008;
    p.y += appConfig.effect === 'fireflies' ? Math.cos(t * 0.003 + p.phase) * 0.0009 : p.vy;
    if (p.y > 1) { p.y = -0.02; p.x = Math.random(); }
    if (p.x < 0) p.x = 1;
    if (p.x > 1) p.x = 0;

    if (appConfig.effect === 'sakura') hCtx.fillStyle = '#f472b6';
    else if (appConfig.effect === 'snow') hCtx.fillStyle = '#e0f2fe';
    else hCtx.fillStyle = Math.sin(t * 0.008 + p.phase) > 0 ? '#7dd3fc' : '#f472b6';

    hCtx.fillRect(Math.round(p.x * canvasW), Math.round(p.y * canvasH), p.size * 2, p.size * 2);
  });

  for (let i = fireworks.length - 1; i >= 0; i--) {
    const f = fireworks[i];
    f.x += f.vx;
    f.y += f.vy;
    f.vy += 0.00008;
    f.life--;
    hCtx.fillStyle = f.color;
    hCtx.fillRect(Math.round(f.x * canvasW), Math.round(f.y * canvasH), 3, 3);
    if (f.life <= 0) fireworks.splice(i, 1);
  }

  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.x += b.vx;
    b.y += b.vy;
    b.vy += 0.00008;
    b.life--;
    drawPixelRose(hCtx, b.x, b.y, b.color);
    if (b.life <= 0) bursts.splice(i, 1);
  }

  const bars = 28;
  const barW = Math.max(4, Math.floor(Math.min(canvasW * 0.72, 420) / (bars * 1.4)));
  const gap = Math.max(2, Math.floor(barW * 0.4));
  const totalW = bars * (barW + gap);
  const startX = Math.floor((canvasW - totalW) / 2);
  const baseY = canvasH - 64;
  for (let i = 0; i < bars; i++) {
    let val = 0.12;
    if (analyser && freqData && isPlaying && hasRealAudio) {
      val = freqData[i % freqData.length] / 255;
    } else if (isPlaying) {
      val = 0.22 + 0.52 * Math.abs(Math.sin(t * 0.007 + i * 0.5));
    }
    const bh = Math.max(3, Math.round(val * 34));
    hCtx.fillStyle = i % 2 === 0 ? '#7dd3fc' : '#f472b6';
    hCtx.fillRect(startX + i * (barW + gap), baseY - bh, barW, bh);
  }

  updateKaraoke();
  requestAnimationFrame(renderHero);
}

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
  document.getElementById('adm-lyrics').value = lyricsArr.map((l) => `${formatBracketTime(l.time)} ${l.text}`).join('\n');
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
    .map((l) => stripBracketTimestamp(l))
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
    lyricsBox.value = starts.map((t, idx) => `${formatBracketTime(t)} Строка ${idx + 1}`).join('\n');
    setSyncStatus(`⚡ Найдено ${starts.length} точек вступления. Впиши текст в поле выше!`);
    return;
  }

  const aligned = rawLines.map((line, i) => {
    const t = starts[i] !== undefined ? starts[i] : Number((starts[starts.length - 1] + (i - starts.length + 1) * 3.0).toFixed(2));
    return `${formatBracketTime(t)} ${line}`;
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
      lyricsBox.value = `${formatBracketTime(0)} ${clean}`;
      if (plainBox) plainBox.value = clean;
    } else {
      const timed = segments.map((s) => `${formatBracketTime(s.start)} ${s.text.trim()}`);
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
  hasLocalUserEdits = true;
  appConfig.__localEdited = true;
  localStorage.setItem('love_app_config', JSON.stringify(appConfig));
  await saveUploadedAudioBlob(file);

  try {
    await transcribeAudioFile(file);
    saveEditorConfig();
    setSyncStatus('✅ Трек и тайминги применены! Закрой редактор и нажми Play.');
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
    const m = line.match(/^\s*\[\s*(\d+(?::\d+(?:\.\d+)?|\.\d+)?)\s*\]\s*(.+)$/);
    if (m) {
      const parsedSec = parseBracketTime(m[1]);
      parsed.push({
        time: parsedSec !== null ? parsedSec : 0,
        text: m[2].trim(),
        mode: KINETIC_MODES[i % KINETIC_MODES.length]
      });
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
    document.getElementById('adm-lyrics').value = parsed.map((l) => `${formatBracketTime(l.time)} ${l.text}`).join('\n');
    document.getElementById('adm-song-plain').value = parsed.map((l) => l.text).join('\n');
  }

  hasLocalUserEdits = true;
  appConfig.__localEdited = true;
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


// === ПЛЕЕР, КАРАОКЕ, ПРОГРЕСС-БАР И ПЕРЕКЛЮЧАТЕЛЬ ЭФФЕКТОВ ===
const KINETIC_MODES = ['spark', 'impact', 'wave', 'zoom'];
const effectIcons = {
  snow: '❄️',
  sakura: '🌸',
  fireflies: '✨'
};
const effectOrder = ['snow', 'sakura', 'fireflies'];

let hasRealAudio = false;
let lastLyricIdx = -1;
let synthBeatInterval = null;
let currentPlayTime = 0;
let lastTickMs = 0;

function formatTimeSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function playSynthBeatStep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } catch {}
}

function startSynthLoop() {
  stopSynthLoop();
  const bpm = Number(appConfig.bpm) || 159;
  const stepMs = Math.max(180, Math.round((60 / bpm) * 1000 * 2));
  synthBeatInterval = setInterval(() => {
    if (isPlaying && !hasRealAudio) {
      playSynthBeatStep();
    }
  }, stepMs);
}

function stopSynthLoop() {
  if (synthBeatInterval) {
    clearInterval(synthBeatInterval);
    synthBeatInterval = null;
  }
}

function setPlayButtonVisual(playing) {
  const btnPlay = document.getElementById('btn-play');
  if (!btnPlay) return;
  btnPlay.textContent = playing ? '⏸' : '▶';
  btnPlay.classList.toggle('playing', playing);
}

let lyricTickerTimer = null;

function startLyricTicker() {
  stopLyricTicker();
  lastTickMs = performance.now();
  lyricTickerTimer = setInterval(() => {
    if (isPlaying) updateKaraoke();
  }, 120);
}

function stopLyricTicker() {
  if (lyricTickerTimer) {
    clearInterval(lyricTickerTimer);
    lyricTickerTimer = null;
  }
}

async function togglePlay() {
  initAnalyser();
  if (audioCtx && audioCtx.state === 'suspended') {
    try { await audioCtx.resume(); } catch {}
  }

  if (!isPlaying) {
    isPlaying = true;
    lastTickMs = performance.now();
    lastLyricIdx = -1;
    setPlayButtonVisual(true);
    startLyricTicker();
    updateKaraoke();

    if (hasRealAudio && audioEl.src) {
      try {
        await audioEl.play();
      } catch (err) {
        console.warn('Audio play fallback to synth:', err);
        startSynthLoop();
      }
    } else {
      startSynthLoop();
    }
  } else {
    isPlaying = false;
    setPlayButtonVisual(false);
    stopSynthLoop();
    stopLyricTicker();
    if (!audioEl.paused) {
      audioEl.pause();
    }
  }
}

const btnPlayEl = document.getElementById('btn-play');
if (btnPlayEl) {
  btnPlayEl.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePlay();
  });
}

const btnEffectEl = document.getElementById('btn-effect');
if (btnEffectEl) {
  btnEffectEl.addEventListener('click', (e) => {
    e.stopPropagation();
    const cur = appConfig.effect || 'snow';
    const nextIdx = (effectOrder.indexOf(cur) + 1) % effectOrder.length;
    appConfig.effect = effectOrder[nextIdx];
    btnEffectEl.textContent = effectIcons[appConfig.effect] || '❄️';
    localStorage.setItem('love_app_config', JSON.stringify(appConfig));

    // Сразу добавляем видимые частицы при переключении эффекта
    for (let i = 0; i < 24; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.0018,
        vy: appConfig.effect === 'fireflies' ? (Math.random() - 0.5) * 0.0012 : (0.001 + Math.random() * 0.002),
        size: Math.random() > 0.5 ? 2 : 1,
        phase: Math.random() * Math.PI * 2
      });
      if (particles.length > 96) particles.shift();
    }
    spawnPixelFirework(0.5, 0.35);
  });
}

const btnFullscreenEl = document.getElementById('btn-fullscreen');
if (btnFullscreenEl) {
  btnFullscreenEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });
}

if (heroCanvas) {
  heroCanvas.addEventListener('click', (e) => {
    spawnHeartBurst(e.clientX, e.clientY);
  });
}

const progressTrackEl = document.getElementById('progress-track');
if (progressTrackEl) {
  progressTrackEl.addEventListener('click', (e) => {
    const rect = progressTrackEl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const dur = (hasRealAudio && audioEl.duration && isFinite(audioEl.duration)) ? audioEl.duration : 60;
    const targetSec = ratio * dur;
    if (hasRealAudio && audioEl.duration && isFinite(audioEl.duration)) {
      audioEl.currentTime = targetSec;
    } else {
      currentPlayTime = targetSec;
    }
    updateKaraoke();
  });
}

let lastAudioTimeSeen = -1;
let audioStallMs = 0;

function getLineTimeSec(item) {
  if (!item) return 0;
  const parsed = parseBracketTime(item.time);
  if (parsed !== null) return parsed;
  const num = Number(item.time);
  return Number.isFinite(num) ? num : 0;
}

function updateKaraoke() {
  const nowMs = performance.now();
  const dtSec = Math.min(0.5, Math.max(0, (nowMs - (lastTickMs || nowMs)) / 1000));

  if (isPlaying) {
    const audioActive = Boolean(audioEl && audioEl.src && !audioEl.paused && !audioEl.ended && audioEl.readyState >= 2);
    if (audioActive && audioEl.currentTime > 0) {
      if (Math.abs(audioEl.currentTime - lastAudioTimeSeen) < 0.002) {
        audioStallMs += (nowMs - (lastTickMs || nowMs));
      } else {
        audioStallMs = 0;
        lastAudioTimeSeen = audioEl.currentTime;
      }
      if (audioStallMs > 450) {
        currentPlayTime += dtSec;
      } else {
        currentPlayTime = audioEl.currentTime;
      }
    } else {
      currentPlayTime += dtSec;
    }
    const maxDur = (hasRealAudio && audioEl.duration && isFinite(audioEl.duration) && audioEl.duration > 1)
      ? audioEl.duration
      : 45;
    if (currentPlayTime > maxDur) {
      currentPlayTime = 0;
      lastLyricIdx = -1;
    }
  } else {
    lastAudioTimeSeen = -1;
    audioStallMs = 0;
    if (audioEl && audioEl.src && audioEl.currentTime > 0) {
      currentPlayTime = audioEl.currentTime;
    }
  }
  lastTickMs = nowMs;

  const dur = (hasRealAudio && audioEl.duration && isFinite(audioEl.duration) && audioEl.duration > 1)
    ? audioEl.duration
    : 45;
  const curEl = document.getElementById('time-cur');
  const durEl = document.getElementById('time-dur');
  const fillEl = document.getElementById('progress-fill');
  if (curEl) curEl.textContent = formatTimeSec(currentPlayTime);
  if (durEl) durEl.textContent = formatTimeSec(dur);
  if (fillEl) fillEl.style.width = `${Math.min(100, Math.max(0, (currentPlayTime / Math.max(0.1, dur)) * 100))}%`;

  const lines = Array.isArray(appConfig.lyrics) && appConfig.lyrics.length ? appConfig.lyrics : DEFAULT_CONFIG.lyrics;
  let activeIdx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (currentPlayTime >= getLineTimeSec(lines[i])) {
      activeIdx = i;
    } else {
      break;
    }
  }

  const prevEl = document.getElementById('lyric-prev');
  const currEl = document.getElementById('lyric-curr');
  const nextEl = document.getElementById('lyric-next');

  if (prevEl) prevEl.textContent = activeIdx > 0 ? lines[activeIdx - 1].text : '';
  if (currEl) {
    const nextText = lines[activeIdx] ? lines[activeIdx].text : '';
    if (currEl.textContent !== nextText) {
      currEl.textContent = nextText;
    }
    if (activeIdx !== lastLyricIdx) {
      lastLyricIdx = activeIdx;
      currEl.classList.remove('mode-spark', 'mode-impact', 'mode-wave', 'mode-zoom');
      void currEl.offsetWidth;
      const mode = lines[activeIdx]?.mode || KINETIC_MODES[activeIdx % KINETIC_MODES.length];
      currEl.classList.add(`mode-${mode}`);
    }
  }
  if (nextEl) nextEl.textContent = activeIdx + 1 < lines.length ? lines[activeIdx + 1].text : '';
}

audioEl.addEventListener('timeupdate', () => {
  if (isPlaying && audioEl && !audioEl.paused && audioEl.currentTime > 0) {
    currentPlayTime = audioEl.currentTime;
    lastAudioTimeSeen = audioEl.currentTime;
    audioStallMs = 0;
    updateKaraoke();
  }
});

audioEl.addEventListener('ended', () => {
  isPlaying = false;
  setPlayButtonVisual(false);
  stopSynthLoop();
  stopLyricTicker();
});


initConfig();
reset2048();
requestAnimationFrame(renderHero);


['adm-lyrics', 'adm-song-plain', 'adm-title', 'adm-subtitle', 'adm-badge-text', 'adm-bpm', 'adm-effect'].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('change', () => {
    try { saveEditorConfig(); } catch {}
  });
});

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const panel = document.getElementById('admin-panel');
    if (panel && !panel.classList.contains('hidden')) {
      try { saveEditorConfig(); } catch {}
    }
  });
});

window.addEventListener('beforeunload', () => {
  const panel = document.getElementById('admin-panel');
  if (panel && !panel.classList.contains('hidden')) {
    try { saveEditorConfig(); } catch {}
  }
});
