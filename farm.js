(() => {
  const canvas = document.getElementById('farm-canvas');
  const ctx = canvas.getContext('2d');

  // === ЗАГРУЗКА И ОЧИСТКА ФОНА ТАЙЛСЕТА ===
  const rawTileset = new Image();
  let cleanSheet = null;
  let tilesetLoaded = false;

  function buildTransparentSheet(img) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    octx.drawImage(img, 0, 0);

    const imgData = octx.getImageData(0, 0, w, h);
    const d = imgData.data;

    const idx0 = (10 * w + Math.floor(w * 0.5)) * 4;
    const bgR = d[idx0], bgG = d[idx0 + 1], bgB = d[idx0 + 2];

    for (let i = 0; i < d.length; i += 4) {
      const dr = Math.abs(d[i] - bgR);
      const dg = Math.abs(d[i + 1] - bgG);
      const db = Math.abs(d[i + 2] - bgB);
      if (dr < 26 && dg < 26 && db < 26) {
        d[i + 3] = 0;
      }
    }

    // Очистка нижнего левого угла от водяного знака
    for (let y = Math.floor(h * 0.92); y < h; y++) {
      for (let x = 0; x < Math.floor(w * 0.14); x++) {
        d[(y * w + x) * 4 + 3] = 0;
      }
    }

    octx.putImageData(imgData, 0, 0);
    cleanSheet = off;
    tilesetLoaded = true;
    buildWorldGround();
  }

  rawTileset.src = 'tileset.jpg';
  rawTileset.onload = () => buildTransparentSheet(rawTileset);
  rawTileset.onerror = () => {
    const fb = new Image();
    fb.src = 'tileset.png';
    fb.onload = () => buildTransparentSheet(fb);
  };

  function drawSpriteRel(targetCtx, rx, ry, rw, rh, dx, dy, dw, dh) {
    if (!tilesetLoaded || !cleanSheet) return false;
    const sw = cleanSheet.width;
    const sh = cleanSheet.height;
    targetCtx.drawImage(
      cleanSheet,
      Math.round(rx * sw),
      Math.round(ry * sh),
      Math.round(rw * sw),
      Math.round(rh * sh),
      Math.round(dx),
      Math.round(dy),
      Math.round(dw),
      Math.round(dh)
    );
    return true;
  }

  // === СЮЖЕТ И СОСТОЯНИЕ ИГРЫ ===
  const STORY_CHAPTERS = [
    {
      id: 1,
      title: 'Глава I. Первые ростки',
      goalText: 'Собери 3 урожая или продай урожай в ящике сбыта',
      check: (s) => s.stats.harvested >= 3 || s.stats.sold >= 1,
      rewardGold: 120,
      rewardSeed: 'strawberry'
    },
    {
      id: 2,
      title: 'Глава II. Шёпот леса',
      goalText: 'Найди и открой хотя бы 1 тайную лавку в лесу или у реки',
      check: (s) => s.foundStalls.length >= 2,
      rewardGold: 180,
      rewardSeed: 'pumpkin'
    },
    {
      id: 3,
      title: 'Глава III. Осколки долины',
      goalText: 'Добудь 12 дерева или 10 камня и открой 3-ю лавку',
      check: (s) => (s.wood >= 12 || s.stone >= 10) && s.foundStalls.length >= 3,
      rewardGold: 260,
      rewardSeed: 'starfruit'
    },
    {
      id: 4,
      title: 'Глава IV. Сердце долины',
      goalText: 'Найди все тайные лавки на карте и дойди до реки',
      check: (s) => s.foundStalls.length >= 4 && s.stats.visitedRiver,
      rewardGold: 500,
      rewardSeed: 'starfruit'
    }
  ];

  const defaultState = {
    gold: 500,
    wood: 0,
    stone: 0,
    cropsBag: 0,
    seeds: { strawberry: 4, pumpkin: 2, starfruit: 1 },
    selectedSlot: 0,
    wateringLevel: 1,
    axeLevel: 1,
    plotsCount: 18,
    chapterIndex: 0,
    foundStalls: ['home_stall'],
    upgradedStalls: [],
    stats: { harvested: 0, sold: 0, visitedRiver: false },
    plots: Array.from({ length: 24 }, (_, i) => ({
      id: i,
      tilled: i < 12,
      watered: i % 2 === 0,
      crop: i < 6 ? 'strawberry' : i < 10 ? 'pumpkin' : null,
      plantedAt: Date.now() - 25000,
      growSec: 20
    }))
  };

  let state = JSON.parse(localStorage.getItem('sdv_farm_state') || 'null') || defaultState;
  state.foundStalls = Array.isArray(state.foundStalls) ? state.foundStalls : ['home_stall'];
  state.upgradedStalls = Array.isArray(state.upgradedStalls) ? state.upgradedStalls : [];
  state.stats = Object.assign({ harvested: 0, sold: 0, visitedRiver: false }, state.stats || {});
  if (typeof state.chapterIndex !== 'number') state.chapterIndex = 0;

  function saveFarm() {
    localStorage.setItem('sdv_farm_state', JSON.stringify(state));
    const elGold = document.getElementById('sdv-gold');
    const elWood = document.getElementById('res-wood');
    const elStone = document.getElementById('res-stone');
    const elCrop = document.getElementById('res-crop');
    if (elGold) elGold.textContent = state.gold;
    if (elWood) elWood.textContent = state.wood;
    if (elStone) elStone.textContent = state.stone;
    if (elCrop) elCrop.textContent = state.cropsBag;
    checkStoryProgress();
  }

  let toastTimer = null;
  function showToast(msg) {
    let el = document.getElementById('farm-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'farm-toast';
      el.style.cssText = [
        'position:fixed', 'top:64px', 'left:50%', 'transform:translateX(-50%)',
        'background:rgba(28,17,38,0.95)', 'color:#ffe8a3', 'border:2px solid #9c5a26',
        'border-radius:8px', 'padding:8px 14px', 'font-family:"VT323",monospace',
        'font-size:19px', 'z-index:90', 'max-width:90vw', 'text-align:center',
        'box-shadow:0 6px 18px rgba(0,0,0,0.45)', 'pointer-events:none'
      ].join(';');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3200);
  }

  function checkStoryProgress() {
    const ch = STORY_CHAPTERS[state.chapterIndex];
    if (!ch) return;
    if (ch.check(state)) {
      state.gold += ch.rewardGold;
      state.seeds[ch.rewardSeed] = (state.seeds[ch.rewardSeed] || 0) + 2;
      state.chapterIndex += 1;
      localStorage.setItem('sdv_farm_state', JSON.stringify(state));
      renderHotbar();
      const next = STORY_CHAPTERS[state.chapterIndex];
      showToast(
        next
          ? `✨ ${ch.title} пройдена! +${ch.rewardGold}g и семена. Цель: ${next.goalText}`
          : `🏆 Все главы долины пройдены! +${ch.rewardGold}g`
      );
    }
  }

  const TOOLS = [
    { id: 'hoe', icon: '⛏️', name: 'Мотыга' },
    { id: 'water', icon: '🚿', name: 'Лейка' },
    { id: 'axe', icon: '🪓', name: 'Топор' },
    { id: 'pick', icon: '🔨', name: 'Кирка' },
    { id: 'seed_strawberry', icon: '🍓', name: 'Клубника' },
    { id: 'seed_pumpkin', icon: '🎃', name: 'Тыква' },
    { id: 'seed_starfruit', icon: '⭐', name: 'Звёздный плод' },
    { id: 'hand', icon: '✋', name: 'Действие / Журнал' }
  ];

  function renderHotbar() {
    const bar = document.getElementById('sdv-hotbar');
    if (!bar) return;
    bar.innerHTML = '';
    TOOLS.forEach((t, idx) => {
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot' + (state.selectedSlot === idx ? ' active' : '');
      let count = '';
      if (t.id === 'seed_strawberry') count = state.seeds.strawberry;
      if (t.id === 'seed_pumpkin') count = state.seeds.pumpkin;
      if (t.id === 'seed_starfruit') count = state.seeds.starfruit;
      slot.innerHTML = `${t.icon}${count !== '' ? `<small>${count}</small>` : ''}`;
      slot.onclick = () => { state.selectedSlot = idx; renderHotbar(); };
      bar.appendChild(slot);
    });
  }

  // === ПРЕДГЕНЕРИРОВАННАЯ ЗЕМЛЯ, РЕКА, ТРОПИНКИ И ПИРС ===
  const WORLD_W = 1600, WORLD_H = 1200;
  const RIVER_LEFT_W = 225;
  const PIER_RECT = { x: 55, y: 635, w: 185, h: 190 };

  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = WORLD_W;
  groundCanvas.height = WORLD_H;
  const gCtx = groundCanvas.getContext('2d');
  gCtx.imageSmoothingEnabled = false;

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function isRoadAt(x, y) {
    if (y >= 372 && y <= 416 && x >= 445 && x <= 1060) return true;
    if (x >= 820 && x <= 864 && y >= 285 && y <= 416) return true;
    if (x >= 475 && x <= 518 && y >= 372 && y <= 755) return true;
    if (y >= 715 && y <= 755 && x >= 235 && x <= 518) return true;
    const waveX = 1040 + Math.sin(y * 0.013) * 45;
    if (y >= 380 && y <= 790 && Math.abs(x - waveX) < 20) return true;
    return false;
  }

  function buildWorldGround() {
    gCtx.clearRect(0, 0, WORLD_W, WORLD_H);

    for (let y = 0; y < WORLD_H; y += 4) {
      for (let x = RIVER_LEFT_W - 16; x < WORLD_W; x += 4) {
        const n = hash2(x * 0.25, y * 0.25);
        const zone = hash2(Math.floor(x / 64), Math.floor(y / 64));
        if (zone > 0.72) {
          gCtx.fillStyle = n > 0.55 ? '#6ab52d' : '#529420';
        } else {
          gCtx.fillStyle = n > 0.62 ? '#73bf32' : n > 0.24 ? '#5ca126' : '#47821b';
        }
        gCtx.fillRect(x, y, 4, 4);

        if (n > 0.92) {
          gCtx.fillStyle = '#2d5c10';
          gCtx.fillRect(x + 1, y - 2, 2, 4);
        }
      }
    }

    for (let y = 140; y < WORLD_H - 60; y += 4) {
      for (let x = RIVER_LEFT_W; x < WORLD_W - 40; x += 4) {
        if (isRoadAt(x, y)) {
          const isEdge =
            !isRoadAt(x - 4, y) || !isRoadAt(x + 4, y) ||
            !isRoadAt(x, y - 4) || !isRoadAt(x, y + 4);
          if (isEdge) {
            gCtx.fillStyle = '#523618';
            gCtx.fillRect(x, y, 4, 4);
          } else {
            const n = hash2(x * 0.5, y * 0.5);
            gCtx.fillStyle = n > 0.68 ? '#e3b86b' : n > 0.26 ? '#cfa052' : '#b5833a';
            gCtx.fillRect(x, y, 4, 4);
          }
        }
      }
    }

    for (let y = 0; y < WORLD_H; y += 4) {
      const bankShift = Math.round(Math.sin(y * 0.022) * 14 + Math.cos(y * 0.05) * 6);
      const bankX = RIVER_LEFT_W + bankShift;

      for (let x = 0; x < bankX; x += 4) {
        const n = hash2(x * 0.3, y * 0.3);
        gCtx.fillStyle = n > 0.6 ? '#469ad1' : n > 0.22 ? '#3482b8' : '#286b9c';
        gCtx.fillRect(x, y, 4, 4);
      }
      gCtx.fillStyle = '#85d6f7';
      gCtx.fillRect(bankX - 10, y, 10, 4);
      gCtx.fillStyle = '#cfa35d';
      gCtx.fillRect(bankX, y, 12, 4);
      gCtx.fillStyle = '#4a3014';
      gCtx.fillRect(bankX + 12, y, 4, 4);
    }

    for (let ry = 80; ry < WORLD_H - 80; ry += 68) {
      if (ry > PIER_RECT.y - 25 && ry < PIER_RECT.y + PIER_RECT.h + 25) continue;
      const bx = RIVER_LEFT_W + Math.round(Math.sin(ry * 0.022) * 14) - 18;
      gCtx.fillStyle = '#2d6a32';
      gCtx.fillRect(bx, ry - 10, 3, 14);
      gCtx.fillRect(bx + 5, ry - 7, 3, 11);
      gCtx.fillStyle = '#6b3e19';
      gCtx.fillRect(bx - 1, ry - 13, 5, 5);
    }

    if (!drawSpriteRel(gCtx, 0.128, 0.255, 0.100, 0.230, PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h)) {
      gCtx.fillStyle = '#9c5d2b';
      gCtx.fillRect(PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h);
    }
  }
  buildWorldGround();

  // === ОБЪЕКТЫ СЦЕНЫ ===
  const player = { x: 560, y: 400, speed: 3.8 };
  const cam = { x: 0, y: 0 };

  // Густой лес вокруг всей долины (34 дерева, отсортированные по Y для правильного перекрытия!)
  const trees = [
    // Верхняя лесная кромка
    { x: 285, y: 145, hp: 3, maxHp: 3, type: 'green' },
    { x: 375, y: 135, hp: 3, maxHp: 3, type: 'gold' },
    { x: 480, y: 115, hp: 3, maxHp: 3, type: 'green' },
    { x: 640, y: 110, hp: 3, maxHp: 3, type: 'gold' },
    { x: 760, y: 125, hp: 3, maxHp: 3, type: 'green' },
    { x: 900, y: 115, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1060, y: 115, hp: 3, maxHp: 3, type: 'green' },
    { x: 1195, y: 155, hp: 3, maxHp: 3, type: 'green' },
    { x: 1315, y: 145, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1435, y: 195, hp: 3, maxHp: 3, type: 'green' },
    { x: 1515, y: 270, hp: 3, maxHp: 3, type: 'gold' },

    // Левый берег и западная роща
    { x: 280, y: 275, hp: 3, maxHp: 3, type: 'gold' },
    { x: 385, y: 230, hp: 3, maxHp: 3, type: 'green' },
    { x: 275, y: 420, hp: 3, maxHp: 3, type: 'green' },
    { x: 295, y: 565, hp: 3, maxHp: 3, type: 'gold' },
    { x: 395, y: 625, hp: 3, maxHp: 3, type: 'green' },
    { x: 280, y: 865, hp: 3, maxHp: 3, type: 'gold' },
    { x: 380, y: 925, hp: 3, maxHp: 3, type: 'green' },
    { x: 475, y: 880, hp: 3, maxHp: 3, type: 'gold' },

    // Центральные и южные рощи
    { x: 870, y: 585, hp: 3, maxHp: 3, type: 'green' },
    { x: 615, y: 855, hp: 3, maxHp: 3, type: 'green' },
    { x: 755, y: 910, hp: 3, maxHp: 3, type: 'gold' },
    { x: 925, y: 875, hp: 3, maxHp: 3, type: 'green' },
    { x: 1085, y: 915, hp: 3, maxHp: 3, type: 'gold' },

    // Восточный густой лес
    { x: 1275, y: 315, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1475, y: 410, hp: 3, maxHp: 3, type: 'green' },
    { x: 1365, y: 485, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1505, y: 575, hp: 3, maxHp: 3, type: 'green' },
    { x: 1425, y: 710, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1225, y: 785, hp: 3, maxHp: 3, type: 'green' },
    { x: 1345, y: 845, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1485, y: 885, hp: 3, maxHp: 3, type: 'green' },
    { x: 1265, y: 985, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1420, y: 1030, hp: 3, maxHp: 3, type: 'green' }
  ].sort((a, b) => a.y - b.y);

  const propsDeco = [
    { x: 350, y: 345, kind: 'bush' }, { x: 465, y: 355, kind: 'bush' },
    { x: 360, y: 485, kind: 'bush' }, { x: 455, y: 735, kind: 'flower' },
    { x: 645, y: 745, kind: 'bush' }, { x: 855, y: 735, kind: 'flower' },
    { x: 1035, y: 645, kind: 'bush' }, { x: 1195, y: 575, kind: 'flower' },
    { x: 1275, y: 415, kind: 'bush' }, { x: 915, y: 465, kind: 'flower' },
    { x: 525, y: 445, kind: 'bush' }, { x: 815, y: 445, kind: 'bush' },
    { x: 935, y: 215, kind: 'stump' }, { x: 1175, y: 395, kind: 'log' },
    { x: 715, y: 785, kind: 'stump' }, { x: 1145, y: 835, kind: 'bush' },
    { x: 535, y: 795, kind: 'flower' }, { x: 1315, y: 375, kind: 'flower' }
  ];

  const rocks = [
    { x: 1060, y: 600, hp: 3 },
    { x: 1150, y: 630, hp: 3 },
    { x: 1240, y: 590, hp: 3 },
    { x: 1110, y: 680, hp: 3 },
    { x: 1195, y: 710, hp: 3 }
  ];

  const stalls = [
    { id: 'home_stall', name: 'Лавка у дома', zone: 'Усадьба', x: 842, y: 275, awning: '#d9483b' },
    { id: 'forest_stall', name: 'Лесная лавка', zone: 'Глубокий лес', x: 345, y: 790, awning: '#2d8a4e' },
    { id: 'river_stall', name: 'Речная лавка', zone: 'Причал', x: 285, y: 675, awning: '#2b7bbb' },
    { id: 'ruin_stall', name: 'Каменная лавка', zone: 'У скал', x: 1320, y: 650, awning: '#9d4edd' }
  ];

  const npcs = [
    { id: 'pierre', name: 'Пьер', x: 842, y: 325 },
    { id: 'clint', name: 'Клинт', x: 1070, y: 555 }
  ];

  const animals = [
    { kind: 'chicken', x: 380, y: 470, vx: 0.35, vy: 0.14 },
    { kind: 'cow', x: 350, y: 535, vx: 0.22, vy: 0.11 },
    { kind: 'cat', x: 560, y: 375, vx: -0.38, vy: 0.15 }
  ];

  // Живые частицы: лепестки, осенние листья, зелёная пыльца и светлячки
  const particles = Array.from({ length: 58 }, (_, i) => ({
    x: 240 + ((i * 197) % (WORLD_W - 260)),
    y: 80 + ((i * 163) % (WORLD_H - 120)),
    vx: 0.25 + (i % 5) * 0.08,
    vy: 0.18 + (i % 4) * 0.07,
    phase: i * 0.85,
    kind: i % 4 // 0: лепесток, 1: золотой лист, 2: зелёный лист, 3: светлячок/пыльца
  }));

  function getPlotRect(i) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    return { x: 558 + col * 38, y: 482 + row * 36, w: 34, h: 32 };
  }

  function isInRiverWater(x, y) {
    const onPier =
      x >= PIER_RECT.x && x <= PIER_RECT.x + PIER_RECT.w &&
      y >= PIER_RECT.y && y <= PIER_RECT.y + PIER_RECT.h;
    return x < RIVER_LEFT_W - 8 && !onPier;
  }

  // === УПРАВЛЕНИЕ ===
  let joyX = 0, joyY = 0;
  const joyZone = document.getElementById('joy-zone');
  const joyKnob = document.getElementById('joy-knob');

  if (joyZone && joyKnob) {
    joyZone.addEventListener('touchmove', (e) => {
      const rect = joyZone.getBoundingClientRect();
      const dx = e.touches[0].clientX - (rect.left + rect.width / 2);
      const dy = e.touches[0].clientY - (rect.top + rect.height / 2);
      const dist = Math.min(36, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      joyX = (Math.cos(ang) * dist) / 36;
      joyY = (Math.sin(ang) * dist) / 36;
      joyKnob.style.transform = `translate(${joyX * 26}px, ${joyY * 26}px)`;
    }, { passive: true });

    joyZone.addEventListener('touchend', () => {
      joyX = 0; joyY = 0;
      joyKnob.style.transform = 'translate(0, 0)';
    });
  }

  const keys = {};
  window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  function openJournalModal() {
    const modal = document.getElementById('sdv-modal');
    const title = document.getElementById('sdv-modal-title');
    const body = document.getElementById('sdv-modal-body');
    if (!modal || !title || !body) return;

    const ch = STORY_CHAPTERS[state.chapterIndex];
    title.textContent = '📖 Журнал долины';
    body.innerHTML = `
      <div style="font-size:19px;line-height:1.35;margin-bottom:10px">
        <div><b>${ch ? ch.title : '🏆 Все главы пройдены!'}</b></div>
        <div style="color:#ffd166">${ch ? ch.goalText : 'Ты исследовал долину и открыл все лавки!'}</div>
      </div>
      <div style="font-size:18px;line-height:1.35">
        <div>🏪 Найдено лавок: <b>${state.foundStalls.length} / ${stalls.length}</b></div>
        <div>🌾 Собрано урожая: <b>${state.stats.harvested}</b> | Продано: <b>${state.stats.sold}</b></div>
      </div>
    `;
    modal.classList.remove('hidden');
  }

  function openStallModal(stall) {
    if (!state.foundStalls.includes(stall.id)) {
      state.foundStalls.push(stall.id);
      state.gold += 50;
      saveFarm();
      showToast(`🗺️ Найдена лавка: «${stall.name}» (${stall.zone})! +50g`);
    }

    const modal = document.getElementById('sdv-modal');
    const title = document.getElementById('sdv-modal-title');
    const body = document.getElementById('sdv-modal-body');
    if (!modal || !title || !body) return;

    const isUpgraded = state.upgradedStalls.includes(stall.id);
    title.textContent = `${stall.name} (${stall.zone})`;
    body.innerHTML = '';

    const itemsByStall = {
      home_stall: [
        { label: '🍓 Семена клубники (×3)', cost: 60, fn: () => { state.seeds.strawberry += 3; } },
        { label: '🎃 Семена тыквы (×2)', cost: 80, fn: () => { state.seeds.pumpkin += 2; } }
      ],
      forest_stall: [
        { label: '🌿 Лесной набор семян (×4 клубники)', cost: 70, fn: () => { state.seeds.strawberry += 4; } },
        { label: '⭐ Редкий звёздный плод (×1)', cost: 140, fn: () => { state.seeds.starfruit += 1; } }
      ],
      river_stall: [
        { label: '💧 Улучшить лейку (ур. ' + (state.wateringLevel + 1) + ')', cost: 150, fn: () => { state.wateringLevel++; } },
        { label: '⭐ Звёздный плод (×2)', cost: 240, fn: () => { state.seeds.starfruit += 2; } }
      ],
      ruin_stall: [
        { label: '🪓 Улучшить топор (ур. ' + (state.axeLevel + 1) + ')', cost: 200, fn: () => { state.axeLevel++; } },
        { label: '🌱 Расширить огород (+6 грядок)', cost: 190, fn: () => { state.plotsCount = Math.min(24, state.plotsCount + 6); } }
      ]
    };

    const list = itemsByStall[stall.id] || itemsByStall.home_stall;
    list.forEach((it) => {
      const row = document.createElement('div');
      row.className = 'shop-item';
      row.innerHTML = `<span>${it.label}</span><button>${it.cost}g</button>`;
      row.querySelector('button').onclick = () => {
        if (state.gold >= it.cost) {
          state.gold -= it.cost;
          it.fn();
          saveFarm();
          renderHotbar();
          openStallModal(stall);
        } else {
          showToast('Не хватает золота');
        }
      };
      body.appendChild(row);
    });

    const upRow = document.createElement('div');
    upRow.className = 'shop-item';
    upRow.innerHTML = isUpgraded
      ? `<span>🏮 Лавка благоустроена (+бонус продаж)</span><b>OK</b>`
      : `<span>🏮 Благоустроить лавку (+10g к продаже)</span><button>120g</button>`;
    if (!isUpgraded) {
      upRow.querySelector('button').onclick = () => {
        if (state.gold >= 120) {
          state.gold -= 120;
          state.upgradedStalls.push(stall.id);
          saveFarm();
          openStallModal(stall);
        } else {
          showToast('Не хватает золота');
        }
      };
    }
    body.appendChild(upRow);

    modal.classList.remove('hidden');
  }

  function openNpcModal(npc) {
    const modal = document.getElementById('sdv-modal');
    const title = document.getElementById('sdv-modal-title');
    const body = document.getElementById('sdv-modal-body');
    if (!modal || !title || !body) return;
    title.textContent = npc.name;
    body.innerHTML = '';

    if (npc.id === 'pierre') {
      const items = [
        { label: '🍓 Семена клубники (×3)', cost: 60, fn: () => { state.seeds.strawberry += 3; } },
        { label: '🎃 Семена тыквы (×2)', cost: 80, fn: () => { state.seeds.pumpkin += 2; } },
        { label: '⭐ Звёздный плод (×1)', cost: 150, fn: () => { state.seeds.starfruit += 1; } }
      ];
      items.forEach((it) => {
        const row = document.createElement('div');
        row.className = 'shop-item';
        row.innerHTML = `<span>${it.label}</span><button>${it.cost}g</button>`;
        row.querySelector('button').onclick = () => {
          if (state.gold >= it.cost) {
            state.gold -= it.cost;
            it.fn();
            saveFarm();
            renderHotbar();
          }
        };
        body.appendChild(row);
      });
    } else {
      const upgrades = [
        { label: `🌱 Грядки (${state.plotsCount}/24)`, cost: 200, fn: () => { state.plotsCount = Math.min(24, state.plotsCount + 6); } },
        { label: `🪓 Топор ур. ${state.axeLevel + 1}`, cost: 250, fn: () => { state.axeLevel++; } }
      ];
      upgrades.forEach((up) => {
        const row = document.createElement('div');
        row.className = 'shop-item';
        row.innerHTML = `<span>${up.label}</span><button>${up.cost}g</button>`;
        row.querySelector('button').onclick = () => {
          if (state.gold >= up.cost) {
            state.gold -= up.cost;
            up.fn();
            saveFarm();
            openNpcModal(npc);
          }
        };
        body.appendChild(row);
      });
    }

    modal.classList.remove('hidden');
  }

  function performAction() {
    const tool = TOOLS[state.selectedSlot].id;

    for (const st of stalls) {
      if (Math.hypot(player.x - st.x, player.y - st.y) < 78) {
        openStallModal(st);
        return;
      }
    }

    for (const npc of npcs) {
      if (Math.hypot(player.x - npc.x, player.y - npc.y) < 70) {
        openNpcModal(npc);
        return;
      }
    }

    if (Math.hypot(player.x - 680, player.y - 355) < 75) {
      if (state.cropsBag > 0) {
        const bonus = state.upgradedStalls.length * 10;
        const earned = state.cropsBag * (45 + bonus);
        state.gold += earned;
        state.stats.sold += state.cropsBag;
        state.cropsBag = 0;
        saveFarm();
        showToast(`💰 Урожай продан за +${earned} золота!`);
      } else {
        showToast('Ящик сбыта пуст. Собери урожай с грядок!');
      }
      return;
    }

    for (let i = 0; i < state.plotsCount; i++) {
      const r = getPlotRect(i);
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (Math.hypot(player.x - cx, player.y - cy) < 55) {
        const p = state.plots[i];
        const ready = p.crop && (Date.now() - p.plantedAt) / 1000 >= p.growSec;

        if (ready) {
          state.cropsBag += 1;
          state.stats.harvested += 1;
          p.crop = null;
          p.watered = false;
          saveFarm();
          return;
        }
        if (tool === 'hoe') p.tilled = true;
        if (tool === 'water' && p.tilled) p.watered = true;
        if (tool.startsWith('seed_') && p.tilled && !p.crop) {
          const sKey = tool.replace('seed_', '');
          if (state.seeds[sKey] > 0) {
            state.seeds[sKey]--;
            p.crop = sKey;
            p.plantedAt = Date.now();
            p.growSec = sKey === 'starfruit' ? 35 : 20;
            renderHotbar();
          }
        }
        saveFarm();
        return;
      }
    }

    if (tool === 'axe') {
      for (const tr of trees) {
        if (tr.hp > 0 && Math.hypot(player.x - tr.x, player.y - tr.y) < 85) {
          tr.hp -= state.axeLevel;
          if (tr.hp <= 0) {
            state.wood += 6;
            setTimeout(() => { tr.hp = tr.maxHp; }, 25000);
          }
          saveFarm();
          return;
        }
      }
    }

    if (tool === 'pick') {
      for (const rk of rocks) {
        if (rk.hp > 0 && Math.hypot(player.x - rk.x, player.y - rk.y) < 75) {
          rk.hp--;
          if (rk.hp <= 0) {
            state.stone += 5;
            setTimeout(() => { rk.hp = 3; }, 25000);
          }
          saveFarm();
          return;
        }
      }
    }

    if (tool === 'hand') {
      openJournalModal();
    }
  }

  const btnAction = document.getElementById('btn-farm-action');
  if (btnAction) btnAction.addEventListener('click', performAction);

  const btnCloseModal = document.getElementById('sdv-modal-close');
  if (btnCloseModal) {
    btnCloseModal.onclick = () => {
      document.getElementById('sdv-modal').classList.add('hidden');
    };
  }

  window.resizeFarm = function () {
    const sec = document.getElementById('tab-farm');
    if (!sec) return;
    canvas.width = sec.clientWidth || window.innerWidth;
    canvas.height = sec.clientHeight || window.innerHeight;
  };

  // === ОТРИСОВКА ЭЛЕМЕНТОВ ===
  function drawWhiteFencesAroundGarden() {
    ctx.fillStyle = '#eef4f2';
    ctx.strokeStyle = '#33403c';
    ctx.lineWidth = 1.5;

    ctx.fillRect(542, 463, 76, 4);
    ctx.strokeRect(542, 463, 76, 4);
    ctx.fillRect(722, 463, 76, 4);
    ctx.strokeRect(722, 463, 76, 4);
    ctx.fillRect(542, 603, 256, 4);
    ctx.strokeRect(542, 603, 256, 4);

    for (let x = 544; x <= 796; x += 14) {
      if (x > 618 && x < 722) continue;
      ctx.fillRect(x, 456, 5, 18);
      ctx.strokeRect(x, 456, 5, 18);
    }
    for (let x = 544; x <= 796; x += 14) {
      ctx.fillRect(x, 596, 5, 18);
      ctx.strokeRect(x, 596, 5, 18);
    }
    for (let y = 468; y <= 604; y += 16) {
      ctx.fillRect(542, y, 5, 14);
      ctx.strokeRect(542, y, 5, 14);
      ctx.fillRect(793, y, 5, 14);
      ctx.strokeRect(793, y, 5, 14);
    }
  }

  function drawStallPretty(st) {
    const discovered = state.foundStalls.includes(st.id);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(st.x - 36, st.y + 12, 72, 8);

    ctx.fillStyle = '#5c3114';
    ctx.fillRect(st.x - 32, st.y - 26, 5, 38);
    ctx.fillRect(st.x + 27, st.y - 26, 5, 38);

    ctx.fillStyle = '#9c5a26';
    ctx.fillRect(st.x - 34, st.y - 6, 68, 18);
    ctx.strokeStyle = '#241205';
    ctx.lineWidth = 2;
    ctx.strokeRect(st.x - 34, st.y - 6, 68, 18);

    ctx.fillStyle = '#e63946';
    ctx.fillRect(st.x - 24, st.y - 12, 12, 6);
    ctx.fillStyle = '#f4a261';
    ctx.fillRect(st.x - 6, st.y - 12, 12, 6);
    ctx.fillStyle = '#52b788';
    ctx.fillRect(st.x + 12, st.y - 12, 12, 6);

    ctx.fillStyle = discovered ? st.awning : '#5b5466';
    ctx.fillRect(st.x - 38, st.y - 36, 76, 16);
    ctx.strokeRect(st.x - 38, st.y - 36, 76, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let sx = st.x - 28; sx < st.x + 30; sx += 20) {
      ctx.fillRect(sx, st.y - 36, 8, 16);
    }

    ctx.fillStyle = discovered ? '#ffe8a3' : '#dcd4eb';
    ctx.font = '16px "VT323", monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#150c20';
    ctx.lineWidth = 3;
    const label = discovered ? st.name : `❓ Лавка (${st.zone})`;
    ctx.strokeText(label, st.x, st.y - 43);
    ctx.fillText(label, st.x, st.y - 43);
  }

  function renderFarm(t = 0) {
    if (!canvas.width || !canvas.height) window.resizeFarm();
    ctx.imageSmoothingEnabled = false;

    let mx = joyX, my = joyY;
    if (keys['w'] || keys['arrowup']) my = -1;
    if (keys['s'] || keys['arrowdown']) my = 1;
    if (keys['a'] || keys['arrowleft']) mx = -1;
    if (keys['d'] || keys['arrowright']) mx = 1;

    const moving = Math.abs(mx) > 0.05 || Math.abs(my) > 0.05;
    if (moving) {
      const nextX = Math.max(46, Math.min(WORLD_W - 80, player.x + mx * player.speed));
      const nextY = Math.max(130, Math.min(WORLD_H - 70, player.y + my * player.speed));
      if (!isInRiverWater(nextX, player.y)) player.x = nextX;
      if (!isInRiverWater(player.x, nextY)) player.y = nextY;

      if (player.x <= RIVER_LEFT_W + 30 && !state.stats.visitedRiver) {
        state.stats.visitedRiver = true;
        saveFarm();
        showToast('🌊 Ты вышел к реке и пирсу долины!');
      }
    }

    const targetCamX = Math.max(0, Math.min(Math.max(0, WORLD_W - canvas.width), player.x - canvas.width / 2));
    const targetCamY = Math.max(0, Math.min(Math.max(0, WORLD_H - canvas.height), player.y - canvas.height / 2));
    cam.x += (targetCamX - cam.x) * 0.16;
    cam.y += (targetCamY - cam.y) * 0.16;

    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    // 1. Фон: трава, тропинки, река, камыши и пирс
    ctx.drawImage(groundCanvas, 0, 0);

    // Анимированные блики на реке
    const wave = Math.sin(t * 0.003) * 8;
    ctx.fillStyle = 'rgba(235, 250, 255, 0.35)';
    for (let wy = 75; wy < WORLD_H - 60; wy += 90) {
      ctx.fillRect(50 + wave, wy, 40, 3);
      ctx.fillRect(110 - wave, wy + 42, 34, 3);
    }

    // 2. Дом, теплица и живой дымок из трубы
    if (!drawSpriteRel(ctx, 0.025, 0.520, 0.255, 0.415, 455, 165, 225, 195)) {
      ctx.fillStyle = '#8f5529';
      ctx.fillRect(470, 215, 180, 120);
    }
    const smokeOff = (t * 0.025) % 28;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(604 + Math.sin(t * 0.004) * 4, 160 - smokeOff, 10, 8);
    ctx.fillRect(612 + Math.cos(t * 0.004) * 5, 148 - smokeOff * 1.2, 8, 8);

    if (!drawSpriteRel(ctx, 0.315, 0.520, 0.205, 0.415, 965, 175, 185, 205)) {
      ctx.fillStyle = '#4c7c96';
      ctx.fillRect(965, 175, 160, 180);
    }

    // Деревянный ящик сбыта из тайлсета
    if (!drawSpriteRel(ctx, 0.495, 0.675, 0.032, 0.065, 662, 336, 38, 42)) {
      ctx.fillStyle = '#9c5a26';
      ctx.fillRect(663, 338, 36, 36);
    }

    // 3. Грядки и точные спрайты культур
    for (let i = 0; i < state.plotsCount; i++) {
      const r = getPlotRect(i);
      const p = state.plots[i];
      if (p.tilled && tilesetLoaded) {
        drawSpriteRel(ctx, 0.238, 0.118, 0.037, 0.067, r.x, r.y, r.w, r.h);
        if (p.watered) {
          ctx.fillStyle = 'rgba(35, 18, 6, 0.32)';
          ctx.fillRect(r.x, r.y, r.w, r.h);
        }
      } else {
        ctx.fillStyle = 'rgba(58, 105, 28, 0.45)';
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }

      if (p.crop) {
        const progress = Math.min(1, (Date.now() - p.plantedAt) / 1000 / p.growSec);
        if (progress < 0.45) {
          // Росток из верхнего ряда (y: 0.045..0.105)
          drawSpriteRel(ctx, 0.542, 0.045, 0.038, 0.062, r.x + 2, r.y - 4, r.w - 4, r.h);
        } else if (p.crop === 'strawberry') {
          // Спелая клубника (2-й ряд: x: 0.580, y: 0.115..0.180)
          drawSpriteRel(ctx, 0.580, 0.115, 0.042, 0.065, r.x + 1, r.y - 5, r.w - 2, r.h + 2);
        } else if (p.crop === 'pumpkin') {
          // Спелая тыква (3-й ряд: x: 0.580, y: 0.188..0.252)
          drawSpriteRel(ctx, 0.580, 0.188, 0.042, 0.064, r.x + 1, r.y - 5, r.w - 2, r.h + 2);
        } else {
          // Звёздный плод (4-й ряд: x: 0.580, y: 0.262..0.325)
          drawSpriteRel(ctx, 0.580, 0.262, 0.042, 0.063, r.x + 1, r.y - 5, r.w - 2, r.h + 2);
        }
      }
    }

    // Пугало и белый штакетник вокруг огорода
    drawSpriteRel(ctx, 0.712, 0.075, 0.056, 0.170, 650, 488, 40, 68);
    drawWhiteFencesAroundGarden();

    // 4. Кусты, цветы, пни, брёвна и камни из тайлсета (с лёгким покачиванием на ветру)
    propsDeco.forEach((b) => {
      const sway = Math.round(Math.sin(t * 0.0028 + b.x) * 1.5);
      if (b.kind === 'bush') {
        drawSpriteRel(ctx, 0.775, 0.395, 0.080, 0.125, b.x - 22 + sway, b.y - 22, 44, 44);
      } else if (b.kind === 'flower') {
        drawSpriteRel(ctx, 0.182, 0.025, 0.032, 0.065, b.x - 14 + sway, b.y - 16, 28, 32);
      } else if (b.kind === 'stump') {
        drawSpriteRel(ctx, 0.905, 0.395, 0.055, 0.070, b.x - 18, b.y - 16, 36, 32);
      } else if (b.kind === 'log') {
        drawSpriteRel(ctx, 0.855, 0.495, 0.052, 0.065, b.x - 18, b.y - 14, 36, 28);
      }
    });

    rocks.forEach((rk) => {
      if (rk.hp <= 0) return;
      drawSpriteRel(ctx, 0.905, 0.515, 0.050, 0.070, rk.x - 18, rk.y - 16, 36, 32);
    });

    // 5. Лавки
    stalls.forEach(drawStallPretty);

    // 6. Животные, NPC и игрок
    animals.forEach((an) => {
      an.x += an.vx;
      an.y += an.vy;
      if (an.x < 310 || an.x > 515) an.vx *= -1;
      if (an.y < 365 || an.y > 580) an.vy *= -1;
      if (an.kind === 'chicken') {
        drawSpriteRel(ctx, 0.552, 0.855, 0.048, 0.080, an.x - 18, an.y - 20, 36, 36);
      } else if (an.kind === 'cow') {
        drawSpriteRel(ctx, 0.612, 0.848, 0.086, 0.088, an.x - 34, an.y - 24, 68, 44);
      } else if (an.kind === 'cat') {
        drawSpriteRel(ctx, 0.712, 0.855, 0.056, 0.080, an.x - 20, an.y - 20, 40, 36);
      }
    });

    npcs.forEach((npc) => {
      drawSpriteRel(ctx, 0.785, 0.835, 0.040, 0.115, npc.x - 18, npc.y - 44, 36, 54);
      ctx.fillStyle = '#fff';
      ctx.font = '16px "VT323", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#140c1c';
      ctx.lineWidth = 3;
      ctx.strokeText(npc.name, npc.x, npc.y - 48);
      ctx.fillText(npc.name, npc.x, npc.y - 48);
    });

    drawSpriteRel(ctx, 0.838, 0.835, 0.038, 0.115, player.x - 18, player.y - 44, 36, 54);

    // 7. Густые деревья (расширенная рамка без обрезки кроны по краям!)
    trees.forEach((tr) => {
      if (tr.hp <= 0) return;
      ctx.fillStyle = 'rgba(10, 22, 6, 0.30)';
      ctx.fillRect(tr.x - 30, tr.y + 8, 60, 12);

      if (tr.type === 'gold') {
        drawSpriteRel(ctx, 0.870, 0.035, 0.118, 0.345, tr.x - 54, tr.y - 132, 108, 156);
      } else {
        drawSpriteRel(ctx, 0.768, 0.035, 0.112, 0.345, tr.x - 52, tr.y - 132, 104, 156);
      }
    });

    // 8. Живые частицы в воздухе (лепестки, листья, пыльца и светлячки)
    for (const p of particles) {
      p.x += p.vx + Math.sin(t * 0.0025 + p.phase) * 0.45;
      p.y += p.vy + Math.cos(t * 0.002 + p.phase) * 0.15;
      if (p.x > WORLD_W - 30) p.x = RIVER_LEFT_W + 25;
      if (p.y > WORLD_H - 30) p.y = 70;

      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (p.kind === 0) {
        // Розовый лепесток
        ctx.fillStyle = '#ff9ebb';
        ctx.fillRect(px, py, 4, 3);
      } else if (p.kind === 1) {
        // Осенний золотой листок
        ctx.fillStyle = '#f4a261';
        ctx.fillRect(px, py, 4, 4);
      } else if (p.kind === 2) {
        // Зелёный листок
        ctx.fillStyle = '#80ed99';
        ctx.fillRect(px, py, 3, 4);
      } else {
        // Светящаяся пыльца / светлячок
        const alpha = 0.45 + Math.sin(t * 0.006 + p.phase) * 0.45;
        ctx.fillStyle = `rgba(255, 245, 157, ${alpha.toFixed(2)})`;
        ctx.fillRect(px, py, 3, 3);
      }
    }

    ctx.restore();
    requestAnimationFrame(renderFarm);
  }

  saveFarm();
  renderHotbar();
  requestAnimationFrame(renderFarm);
})();