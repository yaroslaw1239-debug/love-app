// === РЕГИСТРАЦИЯ SERVICE WORKER ДЛЯ ВЕЧНОЙ РАБОТЫ БЕЗ ИНТЕРНЕТА ===
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// === СОСТОЯНИЕ И КОНФИГ ===
const DEFAULT_CONFIG = {
  title: 'Для тебя ❤️',
  effect: 'sakura',
  remoteConfigUrl: '',
  oneSignalAppId: '',
  oneSignalRestKey: '',
  lyrics: [
    { time: 0, text: '♪ Нажми ▶ или коснись экрана ♪' },
    { time: 4, text: 'Этот мир нарисован для нас двоих' },
    { time: 9, text: 'Под светом луны мы останемся здесь навсегда' },
    { time: 14, text: 'Каждый удар сердца бьётся в такт тебе ❤️' }
  ]
};

let appConfig = { ...DEFAULT_CONFIG };
let customHeroImg = null;
let isPlaying = false;
let synthTimer = null;
let synthTime = 0;

async function initConfig() {
  const saved = localStorage.getItem('love_app_config');
  if (saved) {
    try { appConfig = { ...appConfig, ...JSON.parse(saved) }; } catch {}
  }

  try {
    const res = await fetch('./config.json?t=' + Date.now());
    if (res.ok) {
      const fileCfg = await res.json();
      if (!saved) appConfig = { ...appConfig, ...fileCfg };
      else if (fileCfg.remoteConfigUrl) appConfig.remoteConfigUrl = fileCfg.remoteConfigUrl;
    }
  } catch {}

  if (appConfig.remoteConfigUrl) {
    try {
      const r = await fetch(appConfig.remoteConfigUrl + '?t=' + Date.now());
      if (r.ok) {
        const remote = await r.json();
        appConfig = { ...appConfig, ...remote };
        localStorage.setItem('love_app_config', JSON.stringify(appConfig));
      }
    } catch {}
  }

  const savedBg = localStorage.getItem('love_custom_bg');
  if (savedBg) {
    loadCustomImage(savedBg);
  } else {
    const img = new Image();
    img.onload = () => { customHeroImg = img; };
    img.src = 'assets/hero_bg.png';
  }

  document.getElementById('hero-title').textContent = appConfig.title;
}

function loadCustomImage(src) {
  const img = new Image();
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

// === ЭКРАН 1: 2D ПИКСЕЛЬНАЯ СЦЕНА, ЭФФЕКТЫ И КАРАОКЕ ===
const heroCanvas = document.getElementById('hero-canvas');
const hCtx = heroCanvas.getContext('2d');
const W = 240, H = 360;
heroCanvas.width = W;
heroCanvas.height = H;

const particles = Array.from({ length: 45 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  vx: (Math.random() - 0.5) * 0.4,
  vy: 0.3 + Math.random() * 0.6,
  size: Math.random() > 0.5 ? 2 : 3,
  phase: Math.random() * Math.PI * 2
}));

const bursts = [];

function spawnHeartBurst(clientX, clientY) {
  const rect = heroCanvas.getBoundingClientRect();
  const px = ((clientX - rect.left) / rect.width) * W;
  const py = ((clientY - rect.top) / rect.height) * H;
  for (let i = 0; i < 12; i++) {
    const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
    const spd = 0.8 + Math.random() * 1.5;
    bursts.push({
      x: px, y: py,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 0.5,
      life: 40 + Math.random() * 20,
      color: ['#ff4d8d', '#ff85b3', '#ffd166', '#ff2a6d'][i % 4]
    });
  }
}

function drawPixelHeart(ctx, x, y, color) {
  ctx.fillStyle = color;
  const rx = Math.round(x), ry = Math.round(y);
  ctx.fillRect(rx - 2, ry - 1, 2, 2);
  ctx.fillRect(rx + 1, ry - 1, 2, 2);
  ctx.fillRect(rx - 3, ry, 7, 2);
  ctx.fillRect(rx - 2, ry + 2, 5, 1);
  ctx.fillRect(rx - 1, ry + 3, 3, 1);
  ctx.fillRect(rx, ry + 4, 1, 1);
}

function renderHero(t) {
  hCtx.imageSmoothingEnabled = false;

  if (customHeroImg) {
    const scale = Math.max(W / customHeroImg.width, H / customHeroImg.height);
    const dw = customHeroImg.width * scale;
    const dh = customHeroImg.height * scale;
    hCtx.drawImage(customHeroImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    hCtx.fillStyle = '#0c091d';
    hCtx.fillRect(0, 0, W, H);
    hCtx.fillStyle = '#181236';
    hCtx.fillRect(0, 60, W, 130);

    for (let i = 0; i < 36; i++) {
      const sx = (i * 67) % W;
      const sy = (i * 31) % 165;
      hCtx.fillStyle = Math.sin(t * 0.004 + i) > 0 ? '#ffffff' : '#7b6fa8';
      hCtx.fillRect(sx, sy, 1, 1);
    }

    hCtx.fillStyle = '#fff3c4';
    hCtx.fillRect(36, 36, 28, 28);
    hCtx.fillStyle = '#0c091d';
    hCtx.fillRect(36, 36, 4, 4);
    hCtx.fillRect(60, 36, 4, 4);
    hCtx.fillRect(36, 60, 4, 4);
    hCtx.fillRect(60, 60, 4, 4);

    hCtx.fillStyle = '#101935';
    hCtx.fillRect(0, 190, W, 170);
    for (let y = 194; y < 350; y += 6) {
      const w = Math.max(4, 26 - (y - 190) * 0.1 + Math.sin(t * 0.005 + y) * 4);
      hCtx.fillStyle = '#ffe999';
      hCtx.fillRect(Math.round(50 - w / 2), y, Math.round(w), 2);
    }

    hCtx.fillStyle = '#3b2314';
    hCtx.fillRect(0, 248, 175, 14);
    hCtx.fillStyle = '#5c3822';
    hCtx.fillRect(0, 246, 175, 4);
    for (let px = 14; px < 170; px += 28) {
      hCtx.fillStyle = '#24140b';
      hCtx.fillRect(px, 262, 5, 36);
    }

    hCtx.fillStyle = '#2a180d';
    hCtx.fillRect(88, 232, 46, 4);
    hCtx.fillRect(88, 238, 46, 3);
    hCtx.fillStyle = '#1a1528';
    hCtx.fillRect(98, 218, 9, 18);
    hCtx.fillRect(112, 221, 8, 15);
    hCtx.fillStyle = '#ff6b9d';
    if (isPlaying) drawPixelHeart(hCtx, 109, 206 + Math.sin(t * 0.008) * 2, '#ff4d8d');
  }

  particles.forEach((p) => {
    p.x += p.vx + Math.sin(t * 0.002 + p.phase) * 0.25;
    p.y += appConfig.effect === 'fireflies' ? Math.cos(t * 0.003 + p.phase) * 0.3 : p.vy;
    if (p.y > H) { p.y = -4; p.x = Math.random() * W; }
    if (p.x < 0) p.x = W;
    if (p.x > W) p.x = 0;

    if (appConfig.effect === 'sakura') hCtx.fillStyle = '#ff9ec4';
    else if (appConfig.effect === 'snow') hCtx.fillStyle = '#e8f4ff';
    else hCtx.fillStyle = Math.sin(t * 0.008 + p.phase) > 0 ? '#ffe066' : '#80ffdb';

    hCtx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  });

  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.x += b.vx;
    b.y += b.vy;
    b.vy += 0.03;
    b.life--;
    drawPixelHeart(hCtx, b.x, b.y, b.color);
    if (b.life <= 0) bursts.splice(i, 1);
  }

  updateKaraoke();
  requestAnimationFrame(renderHero);
}

// === АУДИО И ВСТРОЕННЫЙ СИНТЕЗАТОР ===
const audioEl = document.getElementById('bg-audio');
const btnPlay = document.getElementById('btn-play');
let hasRealAudio = false;

audioEl.addEventListener('canplaythrough', () => { hasRealAudio = true; });
audioEl.addEventListener('error', () => { hasRealAudio = false; });

function togglePlay() {
  isPlaying = !isPlaying;
  btnPlay.textContent = isPlaying ? '❚❚' : '▶';

  if (hasRealAudio) {
    if (isPlaying) audioEl.play().catch(() => {});
    else audioEl.pause();
  } else {
    if (isPlaying) startFallbackSynth();
    else stopFallbackSynth();
  }
}

function startFallbackSynth() {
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
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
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
  const lines = appConfig.lyrics || [];
  if (!lines.length) return;

  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (curTime >= lines[i].time) idx = i;
  }

  document.getElementById('lyric-prev').textContent = lines[idx - 1] ? lines[idx - 1].text : '';
  document.getElementById('lyric-curr').textContent = lines[idx] ? lines[idx].text : '';
  document.getElementById('lyric-next').textContent = lines[idx + 1] ? lines[idx + 1].text : '';
}

btnPlay.addEventListener('click', (e) => {
  e.stopPropagation();
  togglePlay();
});

heroCanvas.addEventListener('pointerdown', (e) => {
  spawnHeartBurst(e.clientX, e.clientY);
  if (!isPlaying) togglePlay();
});

const effectsOrder = ['sakura', 'fireflies', 'snow'];
const effectIcons = { sakura: '🌸', fireflies: '✨', snow: '❄️' };
document.getElementById('btn-effect').addEventListener('click', (e) => {
  e.stopPropagation();
  const next = effectsOrder[(effectsOrder.indexOf(appConfig.effect) + 1) % effectsOrder.length];
  appConfig.effect = next;
  e.target.textContent = effectIcons[next];
});

// === ЭКРАН 2: ПЛАВНАЯ ИГРА 2048 С РАЗНОЦВЕТНЫМИ СЕРДЕЧКАМИ ===
const c2048 = document.getElementById('canvas-2048');
const ctx2048 = c2048.getContext('2d');
let grid = Array.from({ length: 4 }, () => Array(4).fill(0));
let visualTiles = []; // { val, r, c, visR, visC, scale, targetScale }
let score2048 = 0;
let best2048 = Number(localStorage.getItem('best_2048') || 0);
document.getElementById('best-2048').textContent = best2048;

const HEART_COLORS = {
  2: '#ff9ebb',
  4: '#ff7096',
  8: '#ff9e6d',
  16: '#ff477e',
  32: '#e01e37',
  64: '#b5179e',
  128: '#7209b7',
  256: '#3a86ff',
  512: '#06d6a0',
  1024: '#ffb703',
  2048: '#ff006e'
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

  ctx.fillStyle = '#1b0d26';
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
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(startX + 2 * px, startY + 1 * px, px, px);
}

function loop2048() {
  const S = c2048.width;
  if (S) {
    const pad = 10;
    const cell = (S - pad * 5) / 4;

    ctx2048.fillStyle = '#241735';
    ctx2048.fillRect(0, 0, S, S);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = pad + c * (cell + pad);
        const y = pad + r * (cell + pad);
        ctx2048.fillStyle = '#382552';
        ctx2048.fillRect(x, y, cell, cell);
        ctx2048.strokeStyle = '#533878';
        ctx2048.lineWidth = 3;
        ctx2048.strokeRect(x, y, cell, cell);
      }
    }

    // Плавная доводка координат и масштаба
    for (const tile of visualTiles) {
      tile.visR += (tile.r - tile.visR) * 0.34;
      tile.visC += (tile.c - tile.visC) * 0.34;
      tile.scale += (tile.targetScale - tile.scale) * 0.25;

      const cx = pad + tile.visC * (cell + pad) + cell / 2;
      const cy = pad + tile.visR * (cell + pad) + cell / 2;
      const color = HEART_COLORS[tile.val] || '#ffbe0b';

      ctx2048.save();
      ctx2048.translate(cx, cy);
      ctx2048.scale(tile.scale, tile.scale);
      drawBigPixelHeart(ctx2048, 0, 0, cell * 0.85, color);

      ctx2048.fillStyle = '#ffffff';
      ctx2048.font = `bold ${tile.val >= 1024 ? 13 : 16}px "Press Start 2P", monospace`;
      ctx2048.textAlign = 'center';
      ctx2048.textBaseline = 'middle';
      ctx2048.strokeStyle = '#14081f';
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
      res.forEach((item, c) => {
        if (item.val) {
          const match = visualTiles.find((t) => Math.round(t.visR) === item.r && Math.round(t.visC) === item.c) || item;
          match.r = r;
          match.c = c;
        }
      });
    }
  } else if (dir === 'right') {
    for (let r = 0; r < 4; r++) {
      const rev = [...grid[r]].reverse();
      const res = slideRowWithMerge(rev, r, false, 0, new Set());
      const finalRow = res.map((x) => x.val).reverse();
      grid[r] = finalRow;
      res.forEach((item, idx) => {
        const c = 3 - idx;
        if (item.val && `${r},${c}`) {
          if (idx < res.length - 1 && rev[idx] === rev[idx + 1]) mergedSet.add(`${r},${c}`);
        }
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
      for (let r = 0; r < 4; r++) {
        const val = res[3 - r].val;
        grid[r][c] = val;
      }
      for (let idx = 0; idx < 3; idx++) {
        if (col[idx] !== 0 && col[idx] === col[idx + 1]) {
          mergedSet.add(`${3 - idx},${c}`);
        }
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

// === СКРЫТЫЙ РЕДАКТОР (5 ТАПОВ ПО ЛУНЕ -> PIN 1234) ===
let moonTaps = 0, moonTimer = null;
document.getElementById('secret-moon-trigger').addEventListener('click', () => {
  moonTaps++;
  clearTimeout(moonTimer);
  moonTimer = setTimeout(() => { moonTaps = 0; }, 1800);
  if (moonTaps >= 5) {
    moonTaps = 0;
    document.getElementById('admin-modal').classList.remove('hidden');
  }
});

document.getElementById('admin-close').addEventListener('click', () => {
  document.getElementById('admin-modal').classList.add('hidden');
});

document.getElementById('admin-unlock').addEventListener('click', () => {
  if (document.getElementById('admin-pin').value === '1234') {
    document.getElementById('admin-lock').classList.add('hidden');
    document.getElementById('admin-panel').classList.remove('hidden');
    document.getElementById('adm-title').value = appConfig.title;
    document.getElementById('adm-remote-url').value = appConfig.remoteConfigUrl || '';
    document.getElementById('adm-os-appid').value = appConfig.oneSignalAppId || '';
    document.getElementById('adm-os-key').value = appConfig.oneSignalRestKey || '';
    document.getElementById('adm-lyrics').value = (appConfig.lyrics || [])
      .map((l) => `[${l.time}] ${l.text}`)
      .join('\n');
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

document.getElementById('adm-audio').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  audioEl.src = URL.createObjectURL(file);
  hasRealAudio = true;
});

document.getElementById('adm-save').addEventListener('click', () => {
  appConfig.title = document.getElementById('adm-title').value || 'Для тебя ❤️';
  appConfig.remoteConfigUrl = document.getElementById('adm-remote-url').value.trim();
  appConfig.oneSignalAppId = document.getElementById('adm-os-appid').value.trim();
  appConfig.oneSignalRestKey = document.getElementById('adm-os-key').value.trim();

  const rawLines = document.getElementById('adm-lyrics').value.split('\n');
  const parsed = [];
  rawLines.forEach((line) => {
    const m = line.match(/^\[(\d+(?:\.\d+)?)\]\s*(.+)$/);
    if (m) parsed.push({ time: Number(m[1]), text: m[2] });
  });
  if (parsed.length) appConfig.lyrics = parsed;

  localStorage.setItem('love_app_config', JSON.stringify(appConfig));
  document.getElementById('hero-title').textContent = appConfig.title;
  alert('Сохранено!');
});

document.getElementById('adm-export-json').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(appConfig, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'config.json';
  a.click();
});

document.getElementById('adm-send-push').addEventListener('click', async () => {
  const msg = document.getElementById('adm-push-text').value.trim();
  if (!msg || !appConfig.oneSignalAppId || !appConfig.oneSignalRestKey) {
    alert('Заполни текст, OneSignal App ID и REST Key!');
    return;
  }
  try {
    const res = await fetch('https://onesignal.com/api/v1/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${appConfig.oneSignalRestKey}`
      },
      body: JSON.stringify({
        app_id: appConfig.oneSignalAppId,
        included_segments: ['All'],
        headings: { en: appConfig.title, ru: appConfig.title },
        contents: { en: msg, ru: msg }
      })
    });
    if (res.ok) alert('Push-уведомление отправлено!');
    else alert('Ошибка отправки Push: ' + res.status);
  } catch (err) {
    alert('Ошибка сети: ' + err.message);
  }
});

// СТАРТ
initConfig();
reset2048();
requestAnimationFrame(renderHero);