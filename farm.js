(() => {
  const canvas = document.getElementById('farm-canvas');
  const ctx = canvas.getContext('2d');

  const FARM_EXTENSIONS = {
    hooks: [],
    register(fn) {
      if (typeof fn === 'function') this.hooks.push(fn);
    },
    run(phase, payload) {
      for (const fn of this.hooks) {
        try { fn(phase, payload, api); } catch (_) {}
      }
    }
  };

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
    stats: {
      harvested: 0,
      sold: 0,
      visitedRiver: false
    },
    plots: Array.from({ length: 24 }, (_, i) => ({
      id: i,
      tilled: i < 12,
      watered: i % 2 === 0,
      crop: i < 8 ? 'strawberry' : i < 12 ? 'pumpkin' : null,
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
        'position:fixed',
        'top:64px',
        'left:50%',
        'transform:translateX(-50%)',
        'background:rgba(28,17,38,0.95)',
        'color:#ffe8a3',
        'border:2px solid #9c5a26',
        'border-radius:8px',
        'padding:8px 14px',
        'font-family:"VT323",monospace',
        'font-size:19px',
        'z-index:90',
        'max-width:90vw',
        'text-align:center',
        'box-shadow:0 6px 18px rgba(0,0,0,0.45)',
        'pointer-events:none'
      ].join(';');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.style.display = 'none';
    }, 3200);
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
      FARM_EXTENSIONS.run('chapter_complete', { completed: ch, next });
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
      slot.onclick = () => {
        state.selectedSlot = idx;
        renderHotbar();
      };
      bar.appendChild(slot);
    });
  }

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  // === МНОГОСЛОЙНАЯ АРХИТЕКТУРА КАРТЫ (СЛОИ 0..4) ===
  const WORLD_W = 1600, WORLD_H = 1200;
  const RIVER_LEFT_W = 240;
  const PIER_RECT = { x: 35, y: 650, w: 210, h: 190 };

  // Слой 0: предгенерированная земля, тропинки и река
  const layer0Ground = document.createElement('canvas');
  layer0Ground.width = WORLD_W;
  layer0Ground.height = WORLD_H;
  const l0 = layer0Ground.getContext('2d');
  l0.imageSmoothingEnabled = false;

  // Слой 1: причал, опоры, тени и ограждения
  const layer1Structures = document.createElement('canvas');
  layer1Structures.width = WORLD_W;
  layer1Structures.height = WORLD_H;
  const l1 = layer1Structures.getContext('2d');
  l1.imageSmoothingEnabled = false;

  // Слой 4: верхние пышные кроны деревьев поверх сцены
  const layer4Canopies = document.createElement('canvas');
  layer4Canopies.width = WORLD_W;
  layer4Canopies.height = WORLD_H;
  const l4 = layer4Canopies.getContext('2d');
  l4.imageSmoothingEnabled = false;

  function isPathAt(pxX, pxY) {
    if (pxY >= 376 && pxY <= 416 && pxX >= 450 && pxX <= 1120) return true;
    if (pxX >= 830 && pxX <= 870 && pxY >= 250 && pxY <= 680) return true;
    if (pxY >= 725 && pxY <= 765 && pxX >= 235 && pxX <= 580) return true;
    const waveX = 1045 + Math.sin(pxY * 0.012) * 55;
    if (pxY >= 380 && pxY <= 860 && Math.abs(pxX - waveX) < 22) return true;
    return false;
  }

  function paintCanopyLayer(targetCtx, cx, cy, palette) {
    const puffs = [
      { dx: -26, dy: 6, r: 22, col: palette.dark },
      { dx: 26, dy: 6, r: 22, col: palette.dark },
      { dx: 0, dy: 10, r: 24, col: palette.dark },
      { dx: -24, dy: -12, r: 23, col: palette.mid },
      { dx: 22, dy: -10, r: 23, col: palette.mid },
      { dx: 0, dy: -18, r: 26, col: palette.light },
      { dx: -12, dy: -22, r: 11, col: palette.hi },
      { dx: 12, dy: -16, r: 9, col: palette.hi }
    ];

    // Тёмный пиксельный контур вокруг кластеров кроны
    for (const p of puffs) {
      targetCtx.fillStyle = palette.outline;
      targetCtx.beginPath();
      targetCtx.arc(cx + p.dx, cy + p.dy, p.r + 3, 0, Math.PI * 2);
      targetCtx.fill();
    }
    // Заливка объёмных кластеров кроны
    for (const p of puffs) {
      targetCtx.fillStyle = p.col;
      targetCtx.beginPath();
      targetCtx.arc(cx + p.dx, cy + p.dy, p.r, 0, Math.PI * 2);
      targetCtx.fill();
    }
  }

  const trees = [
    { x: 295, y: 210, hp: 3, maxHp: 3, type: 'green' },
    { x: 385, y: 185, hp: 3, maxHp: 3, type: 'gold' },
    { x: 285, y: 365, hp: 3, maxHp: 3, type: 'gold' },
    { x: 305, y: 520, hp: 3, maxHp: 3, type: 'green' },
    { x: 395, y: 645, hp: 3, maxHp: 3, type: 'green' },
    { x: 280, y: 890, hp: 3, maxHp: 3, type: 'gold' },
    { x: 455, y: 895, hp: 3, maxHp: 3, type: 'green' },
    { x: 1185, y: 215, hp: 3, maxHp: 3, type: 'green' },
    { x: 1315, y: 205, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1435, y: 275, hp: 3, maxHp: 3, type: 'green' },
    { x: 1385, y: 545, hp: 3, maxHp: 3, type: 'gold' },
    { x: 1225, y: 785, hp: 3, maxHp: 3, type: 'green' },
    { x: 1385, y: 825, hp: 3, maxHp: 3, type: 'gold' },
    { x: 965, y: 865, hp: 3, maxHp: 3, type: 'green' }
  ];

  const whiteFences = [
    { x: 540, y: 465 }, { x: 572, y: 465 }, { x: 604, y: 465 },
    { x: 700, y: 465 }, { x: 732, y: 465 }, { x: 764, y: 465 },
    { x: 540, y: 595 }, { x: 572, y: 595 }, { x: 604, y: 595 },
    { x: 636, y: 595 }, { x: 668, y: 595 }, { x: 700, y: 595 },
    { x: 732, y: 595 }, { x: 764, y: 595 },
    { x: 540, y: 497 }, { x: 540, y: 529 }, { x: 540, y: 561 },
    { x: 796, y: 497 }, { x: 796, y: 529 }, { x: 796, y: 561 }
  ];

  function buildMultiLayers() {
    // --- СЛОЙ 0: Земля, дорожки, река ---
    l0.clearRect(0, 0, WORLD_W, WORLD_H);
    for (let y = 0; y < WORLD_H; y += 4) {
      for (let x = RIVER_LEFT_W; x < WORLD_W; x += 4) {
        const r = hash2(x * 0.25, y * 0.25);
        const patch = hash2(Math.floor(x / 52), Math.floor(y / 52));
        if (patch > 0.72) {
          l0.fillStyle = r > 0.55 ? '#6db82f' : '#559922';
        } else {
          l0.fillStyle = r > 0.62 ? '#76c435' : r > 0.25 ? '#5ea629' : '#47851c';
        }
        l0.fillRect(x, y, 4, 4);

        if (r > 0.91) {
          l0.fillStyle = '#2d5c10';
          l0.fillRect(x + 1, y - 2, 2, 4);
        }
      }
    }

    for (let y = 160; y < WORLD_H - 80; y += 4) {
      for (let x = RIVER_LEFT_W; x < WORLD_W - 60; x += 4) {
        if (isPathAt(x, y)) {
          const edge = !isPathAt(x - 4, y) || !isPathAt(x + 4, y) || !isPathAt(x, y - 4) || !isPathAt(x, y + 4);
          if (edge) {
            l0.fillStyle = '#473017';
            l0.fillRect(x, y, 4, 4);
          } else {
            const n = hash2(x * 0.5, y * 0.5);
            l0.fillStyle = n > 0.65 ? '#e3b96f' : n > 0.25 ? '#d1a256' : '#b5843c';
            l0.fillRect(x, y, 4, 4);
          }
        }
      }
    }

    for (let y = 0; y < WORLD_H; y += 4) {
      for (let x = 0; x < RIVER_LEFT_W; x += 4) {
        const n = hash2(x * 0.3, y * 0.3);
        l0.fillStyle = n > 0.6 ? '#469ad1' : n > 0.2 ? '#3482b8' : '#286b9c';
        l0.fillRect(x, y, 4, 4);
      }
    }
    l0.fillStyle = '#7cd1f5';
    l0.fillRect(RIVER_LEFT_W - 14, 0, 14, WORLD_H);
    l0.fillStyle = '#c49d5e';
    l0.fillRect(RIVER_LEFT_W, 0, 12, WORLD_H);
    l0.fillStyle = '#3d2812';
    l0.fillRect(RIVER_LEFT_W + 12, 0, 3, WORLD_H);

    // --- СЛОЙ 1: Пирс, сваи, тени деревьев и белые заборчики ---
    l1.clearRect(0, 0, WORLD_W, WORLD_H);
    l1.fillStyle = '#241205';
    l1.fillRect(PIER_RECT.x - 3, PIER_RECT.y - 3, PIER_RECT.w + 6, PIER_RECT.h + 6);
    l1.fillStyle = '#8f5224';
    l1.fillRect(PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h);

    for (let pxLine = PIER_RECT.x + 6; pxLine < PIER_RECT.x + PIER_RECT.w - 6; pxLine += 14) {
      l1.fillStyle = '#a86532';
      l1.fillRect(pxLine, PIER_RECT.y + 4, 10, PIER_RECT.h - 8);
      l1.fillStyle = '#c47b43';
      l1.fillRect(pxLine + 1, PIER_RECT.y + 5, 3, PIER_RECT.h - 10);
      l1.fillStyle = '#4a2910';
      l1.fillRect(pxLine + 10, PIER_RECT.y + 4, 4, PIER_RECT.h - 8);
    }

    const posts = [
      [PIER_RECT.x + 12, PIER_RECT.y + 8],
      [PIER_RECT.x + 12, PIER_RECT.y + PIER_RECT.h - 18],
      [PIER_RECT.x + 110, PIER_RECT.y + 8],
      [PIER_RECT.x + 110, PIER_RECT.y + PIER_RECT.h - 18]
    ];
    for (const [sx, sy] of posts) {
      l1.fillStyle = '#241205';
      l1.fillRect(sx - 2, sy - 2, 14, 18);
      l1.fillStyle = '#b5713c';
      l1.fillRect(sx, sy, 10, 14);
    }

    // Скамейка, ящики и фонарь на пирсе
    l1.fillStyle = '#241205';
    l1.fillRect(PIER_RECT.x + 88, PIER_RECT.y + 118, 66, 22);
    l1.fillStyle = '#734018';
    l1.fillRect(PIER_RECT.x + 90, PIER_RECT.y + 120, 62, 18);
    l1.fillStyle = '#9c5b28';
    l1.fillRect(PIER_RECT.x + 92, PIER_RECT.y + 122, 58, 5);

    l1.fillStyle = '#241205';
    l1.fillRect(PIER_RECT.x + 150, PIER_RECT.y + 72, 32, 34);
    l1.fillStyle = '#a3602b';
    l1.fillRect(PIER_RECT.x + 152, PIER_RECT.y + 74, 28, 30);
    l1.strokeStyle = '#3d210b';
    l1.lineWidth = 2;
    l1.strokeRect(PIER_RECT.x + 152, PIER_RECT.y + 74, 28, 30);

    l1.fillStyle = '#262b33';
    l1.fillRect(PIER_RECT.x + 178, PIER_RECT.y + 24, 6, 46);
    l1.fillStyle = '#ffe066';
    l1.fillRect(PIER_RECT.x + 175, PIER_RECT.y + 16, 12, 10);

    // Стволы и тени деревьев
    for (const tr of trees) {
      l1.fillStyle = 'rgba(12, 24, 8, 0.34)';
      l1.beginPath();
      l1.ellipse(tr.x + 4, tr.y + 10, 34, 12, 0, 0, Math.PI * 2);
      l1.fill();

      l1.fillStyle = '#241105';
      l1.fillRect(tr.x - 11, tr.y - 34, 22, 46);
      l1.fillStyle = '#5c3114';
      l1.fillRect(tr.x - 9, tr.y - 32, 18, 42);
      l1.fillStyle = '#824b22';
      l1.fillRect(tr.x - 6, tr.y - 30, 5, 36);
    }

    // Белые заборчики
    for (const fp of whiteFences) {
      l1.fillStyle = 'rgba(12, 24, 8, 0.24)';
      l1.fillRect(fp.x - 4, fp.y + 8, 10, 4);
      l1.fillStyle = '#eef4f2';
      l1.fillRect(fp.x - 4, fp.y - 12, 8, 22);
      l1.strokeStyle = '#3b4a45';
      l1.lineWidth = 1.5;
      l1.strokeRect(fp.x - 4, fp.y - 12, 8, 22);
      l1.fillStyle = '#ffffff';
      l1.fillRect(fp.x - 16, fp.y - 6, 32, 4);
      l1.strokeRect(fp.x - 16, fp.y - 6, 32, 4);
    }

    // --- СЛОЙ 4: Пышные верхние кроны деревьев ---
    l4.clearRect(0, 0, WORLD_W, WORLD_H);
    for (const tr of trees) {
      if (tr.type === 'gold') {
        paintCanopyLayer(l4, tr.x, tr.y - 56, {
          outline: '#361805',
          dark: '#944510',
          mid: '#cf7419',
          light: '#eda928',
          hi: '#ffe07d'
        });
      } else {
        paintCanopyLayer(l4, tr.x, tr.y - 56, {
          outline: '#0c2111',
          dark: '#184a23',
          mid: '#2a7d3a',
          light: '#44ab50',
          hi: '#8ce384'
        });
      }
    }
  }
  buildMultiLayers();

  // === СПРАЙТ-АТЛАС ДЛЯ ДОМИКА, КУСТОВ И ЦВЕТОВ ===
  const atlas128 = document.createElement('canvas');
  atlas128.width = 128;
  atlas128.height = 128;
  const aCtx = atlas128.getContext('2d');
  aCtx.imageSmoothingEnabled = false;

  function px(x, y, w, h, color) {
    aCtx.fillStyle = color;
    aCtx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function buildPropsAtlas128() {
    aCtx.clearRect(0, 0, 128, 128);

    // Домик с тёмной крышей (0..63, 0..63)
    px(46, 3, 9, 13, '#7a7267');
    px(44, 1, 13, 3, '#3b4654');

    aCtx.fillStyle = '#25454e';
    aCtx.beginPath();
    aCtx.moveTo(4, 28);
    aCtx.lineTo(32, 9);
    aCtx.lineTo(60, 28);
    aCtx.closePath();
    aCtx.fill();
    aCtx.strokeStyle = '#121b1e';
    aCtx.lineWidth = 2;
    aCtx.stroke();

    for (let ry = 14; ry <= 25; ry += 4) {
      px(13, ry, 38, 2, '#365e68');
      for (let rx = 14; rx < 50; rx += 5) {
        px(rx, ry, 2, 1, '#588c96');
      }
    }
    px(10, 28, 44, 3, '#5c3317');

    px(11, 31, 42, 27, '#8f5529');
    aCtx.strokeStyle = '#211106';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(11, 31, 42, 27);

    for (let by = 33; by <= 55; by += 5) {
      px(12, by, 40, 1, '#663a19');
    }

    px(28, 40, 10, 18, '#211106');
    px(29, 41, 8, 17, '#2f7a78');
    px(31, 43, 4, 6, '#439e9b');
    px(35, 49, 2, 2, '#ffd166');

    [15, 41].forEach((wx) => {
      px(wx, 36, 9, 9, '#ffdf6b');
      aCtx.strokeStyle = '#381e0c';
      aCtx.lineWidth = 1.5;
      aCtx.strokeRect(wx, 36, 9, 9);
      px(wx + 4, 36, 1, 9, '#381e0c');
      px(wx, 40, 9, 1, '#381e0c');
    });

    // Куст с ягодами/цветами (0..31, 64..95)
    px(5, 76, 22, 10, '#123319');
    px(4, 71, 12, 10, '#20612e');
    px(16, 71, 12, 10, '#20612e');
    px(7, 67, 18, 9, '#389448');
    px(9, 68, 7, 4, '#69c475');
    px(9, 73, 3, 3, '#ff4d79');
    px(19, 75, 3, 3, '#ffbe0b');

    // Полевые цветы (32..63, 64..95)
    px(46, 75, 3, 11, '#24662f');
    px(38, 68, 7, 6, '#ff5e8e');
    px(40, 70, 2, 2, '#fff3b0');
    px(50, 69, 7, 6, '#ffbe0b');
    px(52, 71, 2, 2, '#ffffff');
    px(44, 63, 7, 6, '#a8dadc');
  }
  buildPropsAtlas128();

  // === ОБЪЕКТЫ СЛОЯ 2–3 ===
  const player = { x: 640, y: 420, speed: 3.7, frame: 0 };
  const cam = { x: 0, y: 0 };

  const bushes = [
    { x: 350, y: 345 }, { x: 465, y: 355 }, { x: 360, y: 485 },
    { x: 455, y: 735 }, { x: 645, y: 745 }, { x: 855, y: 735 },
    { x: 1035, y: 645 }, { x: 1195, y: 575 }, { x: 1275, y: 415 },
    { x: 915, y: 465 }, { x: 315, y: 755 }, { x: 785, y: 865 },
    { x: 520, y: 440 }, { x: 820, y: 440 }, { x: 820, y: 620 }
  ];

  const flowerClusters = [
    { x: 335, y: 420 }, { x: 470, y: 430 }, { x: 475, y: 560 },
    { x: 355, y: 575 }, { x: 565, y: 675 }, { x: 735, y: 685 },
    { x: 915, y: 615 }, { x: 1085, y: 535 }, { x: 1245, y: 485 },
    { x: 1135, y: 715 }, { x: 615, y: 835 }, { x: 845, y: 795 },
    { x: 495, y: 635 }, { x: 760, y: 635 }
  ];

  const grassTufts = Array.from({ length: 70 }, (_, i) => ({
    x: 270 + ((i * 191) % (WORLD_W - 340)),
    y: 165 + ((i * 157) % (WORLD_H - 250))
  }));

  const ambientParticles = Array.from({ length: 26 }, (_, i) => ({
    x: 260 + ((i * 173) % (WORLD_W - 290)),
    y: 140 + ((i * 137) % (WORLD_H - 240)),
    vx: 0.24 + (i % 4) * 0.07,
    vy: 0.2 + (i % 3) * 0.06,
    phase: i * 0.9,
    isPetal: i % 2 === 0
  }));

  const rocks = [
    { x: 1060, y: 600, hp: 3 },
    { x: 1150, y: 630, hp: 3 },
    { x: 1240, y: 590, hp: 3 },
    { x: 1110, y: 680, hp: 3 }
  ];

  const stalls = [
    { id: 'home_stall', name: 'Лавка у дома', zone: 'Усадьба', x: 840, y: 280, awning: '#d9483b' },
    { id: 'forest_stall', name: 'Лесная лавка', zone: 'Глубокий лес', x: 330, y: 790, awning: '#2d8a4e' },
    { id: 'river_stall', name: 'Речная лавка', zone: 'Причал', x: 280, y: 690, awning: '#2b7bbb' },
    { id: 'ruin_stall', name: 'Каменная лавка', zone: 'У скал', x: 1320, y: 650, awning: '#9d4edd' }
  ];

  const npcs = [
    { id: 'pierre', name: 'Пьер', x: 840, y: 326, coat: '#2b59c3', hair: '#5c3822' },
    { id: 'clint', name: 'Клинт', x: 1070, y: 555, coat: '#7a4419', hair: '#2b1d0e' }
  ];

  const animals = [
    { kind: 'chicken', x: 390, y: 470, vx: 0.32, vy: 0.14, step: 0 },
    { kind: 'cow', x: 350, y: 535, vx: 0.22, vy: 0.11, step: 0 },
    { kind: 'cat', x: 560, y: 375, vx: -0.38, vy: 0.15, step: 0 }
  ];

  function getPlotRect(i) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    return { x: 558 + col * 38, y: 482 + row * 36, w: 32, h: 30 };
  }

  function isInRiverWater(x, y) {
    const onPier =
      x >= PIER_RECT.x &&
      x <= PIER_RECT.x + PIER_RECT.w &&
      y >= PIER_RECT.y &&
      y <= PIER_RECT.y + PIER_RECT.h;
    return x < RIVER_LEFT_W && !onPier;
  }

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
            buildMultiLayers();
            setTimeout(() => { tr.hp = tr.maxHp; buildMultiLayers(); }, 25000);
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

  function drawScarecrow(x, y) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x - 10, y + 10, 20, 5);
    ctx.fillStyle = '#261406';
    ctx.fillRect(x - 3, y - 19, 6, 32);
    ctx.fillStyle = '#8c5222';
    ctx.fillRect(x - 2, y - 18, 4, 30);
    ctx.fillRect(x - 13, y - 11, 26, 4);
    ctx.fillStyle = '#4f7a4d';
    ctx.fillRect(x - 9, y - 12, 18, 13);
    ctx.fillStyle = '#e9c46a';
    ctx.fillRect(x - 6, y - 23, 12, 10);
    ctx.fillStyle = '#3b3d54';
    ctx.fillRect(x - 11, y - 26, 22, 3);
    ctx.fillRect(x - 6, y - 31, 12, 5);
  }

  function drawGreenhouseRight(x, y) {
    ctx.fillStyle = 'rgba(12, 24, 8, 0.36)';
    ctx.fillRect(x + 10, y + 152, 210, 16);

    ctx.fillStyle = '#b57b45';
    ctx.fillRect(x + 16, y + 66, 196, 88);
    ctx.strokeStyle = '#241205';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 16, y + 66, 196, 88);

    ctx.fillStyle = '#9ad1e6';
    ctx.fillRect(x + 28, y + 78, 128, 56);
    ctx.strokeRect(x + 28, y + 78, 128, 56);

    for (const sy of [96, 114]) {
      ctx.fillStyle = '#8c5222';
      ctx.fillRect(x + 34, y + sy, 116, 4);
      for (let pxR = x + 38; pxR < x + 144; pxR += 16) {
        ctx.fillStyle = '#2d7a3e';
        ctx.fillRect(pxR, y + sy - 8, 10, 8);
        ctx.fillStyle = '#57b863';
        ctx.fillRect(pxR + 2, y + sy - 10, 6, 4);
      }
    }

    ctx.fillStyle = '#6e3d16';
    ctx.fillRect(x + 168, y + 92, 30, 62);
    ctx.strokeRect(x + 168, y + 92, 30, 62);

    ctx.fillStyle = '#4c7c96';
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 68);
    ctx.lineTo(x + 114, y + 6);
    ctx.lineTo(x + 224, y + 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9ccbe0';
    for (let sx = x + 36; sx < x + 190; sx += 24) {
      ctx.fillRect(sx, y + 24, 8, 36);
    }

    ctx.fillStyle = '#9e5d28';
    ctx.fillRect(x + 14, y + 126, 20, 20);
    ctx.fillRect(x + 184, y + 132, 24, 22);
    ctx.strokeRect(x + 14, y + 126, 20, 20);
    ctx.strokeRect(x + 184, y + 132, 24, 22);
  }

  function drawPixelAnimal(an) {
    const dir = an.vx >= 0 ? 1 : -1;
    const legLift = Math.round(Math.sin(an.step) * 2);
    const x = Math.round(an.x);
    const y = Math.round(an.y);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);

    if (an.kind === 'chicken') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(-9, 6, 18, 5);
      ctx.fillStyle = '#e09f3e';
      ctx.fillRect(-5, 2 + legLift, 2, 5);
      ctx.fillRect(3, 2 - legLift, 2, 5);
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(-9, -8, 17, 11);
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-9, -8, 17, 11);
      ctx.fillRect(3, -15, 8, 8);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(5, -18, 4, 3);
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(11, -12, 4, 3);
      ctx.fillStyle = '#1d110a';
      ctx.fillRect(8, -13, 2, 2);
    } else if (an.kind === 'cow') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-16, 8, 32, 6);
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(-12, 2 + legLift, 4, 8);
      ctx.fillRect(-5, 2 - legLift, 4, 8);
      ctx.fillRect(5, 2 + legLift, 4, 8);
      ctx.fillRect(11, 2 - legLift, 4, 8);
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(-15, -13, 28, 16);
      ctx.strokeStyle = '#1f1815';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-15, -13, 28, 16);
      ctx.fillStyle = '#2b2623';
      ctx.fillRect(-10, -10, 8, 6);
      ctx.fillRect(2, -7, 7, 5);
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(11, -17, 10, 11);
      ctx.strokeRect(11, -17, 10, 11);
      ctx.fillStyle = '#e9c46a';
      ctx.fillRect(12, -20, 3, 3);
      ctx.fillRect(18, -20, 3, 3);
      ctx.fillStyle = '#1b1412';
      ctx.fillRect(17, -14, 2, 2);
    } else if (an.kind === 'cat') {
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.fillRect(-8, 6, 16, 4);
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(-13, -7 + legLift, 5, 3);
      ctx.fillRect(-15, -11 + legLift, 3, 5);
      ctx.fillRect(-8, -5, 15, 10);
      ctx.strokeStyle = '#26170d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-8, -5, 15, 10);
      ctx.fillRect(2, -13, 9, 8);
      ctx.strokeRect(2, -13, 9, 8);
      ctx.fillRect(3, -16, 3, 3);
      ctx.fillRect(8, -16, 3, 3);
      ctx.fillStyle = '#1a0f0a';
      ctx.fillRect(7, -11, 2, 2);
    }

    ctx.restore();
  }

  function drawGrassTuft(g, t) {
    const sway = Math.round(Math.sin(t * 0.0028 + g.x) * 1.5);
    ctx.fillStyle = '#2d5c10';
    ctx.fillRect(g.x - 4, g.y - 4, 2, 7);
    ctx.fillRect(g.x + 3, g.y - 3, 2, 6);
    ctx.fillStyle = '#82d448';
    ctx.fillRect(g.x - 1 + sway, g.y - 7, 2, 9);
    ctx.fillRect(g.x + 1 + sway, g.y - 5, 2, 7);
  }

  function drawHouseFromAtlas128(x, y, t) {
    ctx.fillStyle = 'rgba(12, 24, 8, 0.36)';
    ctx.fillRect(x + 14, y + 150, 174, 16);

    ctx.drawImage(atlas128, 0, 0, 64, 64, x, y, 200, 168);

    const puffY = (t * 0.022) % 24;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillRect(x + 140, y - 4 - puffY, 10, 8);
    ctx.fillRect(x + 147, y - 13 - puffY * 1.15, 8, 8);
  }

  function drawBushFromAtlas128(b, t) {
    const sway = Math.round(Math.sin(t * 0.0025 + b.x) * 1.5);
    ctx.fillStyle = 'rgba(12, 24, 8, 0.28)';
    ctx.fillRect(b.x - 18, b.y + 8, 36, 8);
    ctx.drawImage(atlas128, 0, 64, 32, 32, b.x - 20 + sway, b.y - 22, 40, 40);
  }

  function drawFlowersFromAtlas128(fl, t) {
    const sway = Math.round(Math.sin(t * 0.003 + fl.y) * 1.5);
    ctx.drawImage(atlas128, 32, 64, 32, 32, fl.x - 16 + sway, fl.y - 18, 34, 34);
  }

  function drawStall(st) {
    const discovered = state.foundStalls.includes(st.id);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(st.x - 34, st.y + 12, 68, 10);

    ctx.fillStyle = '#8c5222';
    ctx.fillRect(st.x - 32, st.y - 12, 64, 24);
    ctx.fillStyle = '#633714';
    ctx.fillRect(st.x - 28, st.y - 2, 56, 4);
    ctx.strokeStyle = '#261205';
    ctx.lineWidth = 2;
    ctx.strokeRect(st.x - 32, st.y - 12, 64, 24);

    ctx.fillStyle = discovered ? st.awning : '#5a5366';
    ctx.fillRect(st.x - 36, st.y - 35, 72, 23);
    ctx.strokeRect(st.x - 36, st.y - 35, 72, 23);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(st.x - 24, st.y - 35, 10, 23);
    ctx.fillRect(st.x, st.y - 35, 10, 23);
    ctx.fillRect(st.x + 20, st.y - 35, 10, 23);

    ctx.fillStyle = discovered ? '#ffe8a3' : '#dcd4eb';
    ctx.font = '16px "VT323", monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#150c20';
    ctx.lineWidth = 3;
    const label = discovered ? st.name : `❓ Лавка (${st.zone})`;
    ctx.strokeText(label, st.x, st.y - 42);
    ctx.fillText(label, st.x, st.y - 42);
  }

  function drawCharacter(x, y, coat, hair, hatColor = null, bob = 0) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(x - 12, y + 6, 24, 6);

    ctx.fillStyle = '#232e42';
    ctx.fillRect(x - 8, y - 4 + bob, 6, 10);
    ctx.fillRect(x + 2, y - 4 + bob, 6, 10);

    ctx.fillStyle = coat;
    ctx.fillRect(x - 11, y - 20 + bob, 22, 17);
    ctx.strokeStyle = '#140b1a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 11, y - 20 + bob, 22, 17);

    ctx.fillStyle = '#ffdbac';
    ctx.fillRect(x - 9, y - 35 + bob, 18, 15);
    ctx.strokeRect(x - 9, y - 35 + bob, 18, 15);

    ctx.fillStyle = '#110917';
    ctx.fillRect(x - 5, y - 28 + bob, 3, 4);
    ctx.fillRect(x + 2, y - 28 + bob, 3, 4);

    ctx.fillStyle = hair;
    ctx.fillRect(x - 9, y - 37 + bob, 18, 5);

    if (hatColor) {
      ctx.fillStyle = hatColor;
      ctx.fillRect(x - 15, y - 39 + bob, 30, 4);
      ctx.fillRect(x - 9, y - 45 + bob, 18, 6);
      ctx.strokeRect(x - 15, y - 39 + bob, 30, 4);
    }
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
      player.frame += 0.2;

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

    // Слой 0: Земля, дорожки и река
    ctx.drawImage(layer0Ground, 0, 0);

    // Блики на воде
    const wave = Math.sin(t * 0.003) * 10;
    ctx.fillStyle = 'rgba(235, 250, 255, 0.38)';
    for (let wy = 70; wy < WORLD_H - 60; wy += 95) {
      ctx.fillRect(55 + wave, wy, 44, 4);
      ctx.fillRect(115 - wave, wy + 42, 36, 4);
    }

    // Слой 1: Причал, тени деревьев и белые заборчики
    ctx.drawImage(layer1Structures, 0, 0);

    // Слой 2: Растительность, грядки, пугало, постройки и лавки
    grassTufts.forEach((g) => drawGrassTuft(g, t));
    drawHouseFromAtlas128(455, 175, t);
    drawGreenhouseRight(965, 185);

    ctx.fillStyle = '#241205';
    ctx.fillRect(661, 336, 44, 40);
    ctx.fillStyle = '#9c5a26';
    ctx.fillRect(663, 338, 40, 36);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(679, 352, 8, 8);

    for (let i = 0; i < state.plotsCount; i++) {
      const r = getPlotRect(i);
      const p = state.plots[i];
      ctx.fillStyle = p.watered ? '#5c3818' : p.tilled ? '#8c5828' : '#4a8525';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#3b220d';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      if (p.crop) {
        const progress = Math.min(1, (Date.now() - p.plantedAt) / 1000 / p.growSec);
        ctx.font = progress >= 1 ? '21px serif' : '14px serif';
        ctx.textAlign = 'center';
        const icon = progress < 1 ? '🌱' : p.crop === 'strawberry' ? '🍓' : p.crop === 'pumpkin' ? '🎃' : '⭐';
        ctx.fillText(icon, r.x + r.w / 2, r.y + r.h / 2 + 6);
      }
    }
    drawScarecrow(670, 535);

    flowerClusters.forEach((fl) => drawFlowersFromAtlas128(fl, t));
    bushes.forEach((b) => drawBushFromAtlas128(b, t));
    stalls.forEach((st) => drawStall(st));

    rocks.forEach((rk) => {
      if (rk.hp <= 0) return;
      ctx.fillStyle = '#6c757d';
      ctx.fillRect(rk.x - 18, rk.y - 14, 36, 28);
      ctx.strokeStyle = '#2b3035';
      ctx.lineWidth = 2;
      ctx.strokeRect(rk.x - 18, rk.y - 14, 36, 28);
      ctx.fillStyle = '#e07a5f';
      ctx.fillRect(rk.x - 4, rk.y - 4, 8, 8);
    });

    // Слой 3: Животные, NPC и игрок
    animals.forEach((an) => {
      an.x += an.vx;
      an.y += an.vy;
      an.step += 0.14;
      if (an.x < 310 || an.x > 515) an.vx *= -1;
      if (an.y < 365 || an.y > 580) an.vy *= -1;
      drawPixelAnimal(an);
    });

    npcs.forEach((npc) => {
      drawCharacter(npc.x, npc.y, npc.coat, npc.hair);
      ctx.fillStyle = '#fff';
      ctx.font = '16px "VT323", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#140c1c';
      ctx.lineWidth = 3;
      ctx.strokeText(npc.name, npc.x, npc.y - 44);
      ctx.fillText(npc.name, npc.x, npc.y - 44);
    });

    const bob = moving ? Math.sin(player.frame) * 3 : 0;
    drawCharacter(player.x, player.y, '#1d4ed8', '#eab308', '#facc15', bob);

    // Слой 4: Верхние пышные кроны деревьев и летающие лепестки/листья
    ctx.drawImage(layer4Canopies, 0, 0);

    for (const p of ambientParticles) {
      p.x += p.vx + Math.sin(t * 0.002 + p.phase) * 0.35;
      p.y += p.vy;
      if (p.x > WORLD_W - 40) p.x = RIVER_LEFT_W + 30;
      if (p.y > WORLD_H - 40) p.y = 140;
      ctx.fillStyle = p.isPetal ? '#ff9ebb' : '#65c957';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 3);
    }

    FARM_EXTENSIONS.run('render', { ctx, t, player, cam, state });

    ctx.restore();
    requestAnimationFrame(renderFarm);
  }

  const api = {
    getState: () => state,
    save: saveFarm,
    toast: showToast,
    openJournal: openJournalModal
  };

  saveFarm();
  renderHotbar();
  requestAnimationFrame(renderFarm);
})();