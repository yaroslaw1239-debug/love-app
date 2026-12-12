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
      goalText: 'Найди все тайные лавки на карте и дойди до берега реки',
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
    plotsCount: 12,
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
      tilled: i < 6,
      watered: false,
      crop: null,
      plantedAt: 0,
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

  // === 16-БИТНЫЙ АТЛАС 128x128 ===
  const atlas128 = document.createElement('canvas');
  atlas128.width = 128;
  atlas128.height = 128;
  const aCtx = atlas128.getContext('2d');
  aCtx.imageSmoothingEnabled = false;

  function px(x, y, w, h, color) {
    aCtx.fillStyle = color;
    aCtx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function paintOrganicCanopy(ox, oy, palette) {
    const puffs = [
      { dx: -11, dy: 2, w: 12, h: 10, tone: 'dark' },
      { dx: 1, dy: 2, w: 12, h: 10, tone: 'dark' },
      { dx: -13, dy: -4, w: 13, h: 11, tone: 'mid' },
      { dx: 0, dy: -4, w: 13, h: 11, tone: 'mid' },
      { dx: -8, dy: -11, w: 16, h: 10, tone: 'light' },
      { dx: -10, dy: -9, w: 6, h: 4, tone: 'hi' },
      { dx: 3, dy: -7, w: 6, h: 4, tone: 'hi' }
    ];
    for (const p of puffs) {
      px(ox + 16 + p.dx - 1, oy + 16 + p.dy - 1, p.w + 2, p.h + 2, palette.outline);
    }
    for (const p of puffs) {
      const col =
        p.tone === 'dark' ? palette.dark :
        p.tone === 'mid' ? palette.mid :
        p.tone === 'light' ? palette.light : palette.hi;
      px(ox + 16 + p.dx, oy + 16 + p.dy, p.w, p.h, col);
    }
  }

  function buildStardewAtlas128() {
    aCtx.clearRect(0, 0, 128, 128);

    // 1. Кирпичный домик с детальной крышей (0..63, 0..63)
    px(45, 3, 10, 15, '#8a3722');
    px(43, 1, 14, 3, '#3c485e');
    px(46, 5, 3, 2, '#b55136');
    px(50, 9, 3, 2, '#632313');
    px(46, 13, 3, 2, '#b55136');

    aCtx.fillStyle = '#364b68';
    aCtx.beginPath();
    aCtx.moveTo(3, 29);
    aCtx.lineTo(32, 9);
    aCtx.lineTo(61, 29);
    aCtx.closePath();
    aCtx.fill();
    aCtx.strokeStyle = '#141c28';
    aCtx.lineWidth = 2;
    aCtx.stroke();

    px(30, 8, 4, 21, '#5d7ba3');
    for (let ry = 14; ry <= 25; ry += 4) {
      px(13, ry, 38, 2, '#4a648a');
      for (let rx = 14; rx < 50; rx += 5) {
        px(rx, ry, 2, 1, '#7fa0cc');
      }
    }
    px(10, 29, 44, 3, '#4f1b10');

    px(10, 31, 44, 27, '#9e3c26');
    aCtx.strokeStyle = '#24100a';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(10, 31, 44, 27);

    for (let row = 0; row < 5; row++) {
      const by = 32 + row * 5;
      const shift = (row % 2) * 4;
      for (let col = 0; col < 5; col++) {
        const bx = 12 + shift + col * 8;
        if (bx + 6 < 53) {
          px(bx, by, 6, 4, '#2e130c');
          px(bx, by, 6, 3, (row + col) % 2 === 0 ? '#bf4e34' : '#9c3a23');
          px(bx, by, 6, 1, '#e37154');
        }
      }
    }
    for (let cy = 32; cy < 56; cy += 6) {
      px(10, cy, 4, 4, '#857b70');
      px(50, cy, 4, 4, '#857b70');
      px(10, cy, 4, 1, '#aba196');
      px(50, cy, 4, 1, '#aba196');
    }

    px(27, 40, 10, 18, '#261306');
    px(28, 41, 8, 17, '#663a18');
    px(30, 43, 4, 5, '#824b22');
    px(30, 50, 4, 6, '#824b22');
    px(34, 49, 2, 2, '#ffd166');
    px(25, 58, 14, 3, '#6e665f');
    px(24, 61, 16, 2, '#4d4641');

    [15, 40].forEach((wx) => {
      px(wx, 35, 9, 9, '#ffdf6b');
      px(wx + 1, 36, 3, 3, '#fff7c2');
      aCtx.strokeStyle = '#381e0c';
      aCtx.lineWidth = 1.5;
      aCtx.strokeRect(wx, 35, 9, 9);
      px(wx + 4, 35, 1, 9, '#381e0c');
      px(wx, 39, 9, 1, '#381e0c');
    });

    // 2. Крона дуба (64..95, 0..31)
    paintOrganicCanopy(64, 0, {
      outline: '#0d2415',
      dark: '#184729',
      mid: '#297d46',
      light: '#42ab62',
      hi: '#84e69c'
    });

    // 3. Крона сакуры (96..127, 0..31)
    paintOrganicCanopy(96, 0, {
      outline: '#471027',
      dark: '#96315b',
      mid: '#db6996',
      light: '#f799bd',
      hi: '#ffd9e8'
    });

    // 4. Тёплая трава (64..95, 32..63)
    px(64, 32, 32, 32, '#63ad34');
    px(66, 35, 4, 2, '#4c8f23');
    px(79, 38, 5, 2, '#4c8f23');
    px(69, 47, 4, 3, '#4c8f23');
    px(84, 52, 5, 2, '#4c8f23');
    px(73, 33, 2, 4, '#84d149');
    px(88, 42, 2, 4, '#84d149');
    px(67, 55, 2, 4, '#84d149');
    px(81, 47, 2, 3, '#84d149');
    px(91, 57, 2, 3, '#84d149');

    // 5. Тропинка (96..127, 32..63)
    px(96, 32, 32, 32, '#d4a459');
    px(99, 36, 5, 3, '#b5823b');
    px(113, 40, 6, 3, '#b5823b');
    px(102, 50, 5, 3, '#b5823b');
    px(116, 55, 5, 2, '#b5823b');
    px(108, 35, 2, 2, '#ebc27d');
    px(100, 45, 2, 2, '#ebc27d');
    px(112, 50, 2, 2, '#ebc27d');

    // 6. Куст с ягодами (0..31, 64..95)
    px(6, 76, 20, 10, '#14381e');
    px(4, 71, 12, 10, '#226635');
    px(16, 71, 12, 10, '#226635');
    px(7, 67, 18, 9, '#3b9953');
    px(9, 68, 7, 4, '#6cc982');
    px(9, 73, 3, 3, '#ff3b6b');
    px(19, 75, 3, 3, '#ff3b6b');
    px(15, 69, 3, 3, '#ff7597');

    // 7. Полевые цветы (32..63, 64..95)
    px(46, 75, 3, 11, '#266b34');
    px(41, 77, 2, 8, '#2f8240');
    px(51, 78, 2, 7, '#2f8240');
    px(38, 68, 7, 6, '#ff5e8e');
    px(40, 70, 2, 2, '#fff3b0');
    px(50, 69, 7, 6, '#ffbe0b');
    px(52, 71, 2, 2, '#ffffff');
    px(44, 63, 7, 6, '#c77dff');
    px(46, 65, 2, 2, '#ffe66d');
  }
  buildStardewAtlas128();

  // === МИР, РАСТИТЕЛЬНОСТЬ, СПРАЙТЫ ЖИВОТНЫХ И ЛАВКИ ===
  const WORLD_W = 1600, WORLD_H = 1200;
  const RIVER_Y = 960;
  const BRIDGE_X = 740, BRIDGE_W = 120;
  const player = { x: 420, y: 420, speed: 3.7, frame: 0 };
  const cam = { x: 0, y: 0 };

  const fencePosts = [
    { x: 444, y: 422 }, { x: 476, y: 422 }, { x: 508, y: 422 },
    { x: 668, y: 422 }, { x: 700, y: 422 }, { x: 732, y: 422 },
    { x: 444, y: 552 }, { x: 476, y: 552 }, { x: 508, y: 552 },
    { x: 540, y: 552 }, { x: 572, y: 552 }, { x: 604, y: 552 },
    { x: 636, y: 552 }, { x: 668, y: 552 }, { x: 700, y: 552 }, { x: 732, y: 552 },
    { x: 444, y: 454 }, { x: 444, y: 486 }, { x: 444, y: 518 },
    { x: 764, y: 454 }, { x: 764, y: 486 }, { x: 764, y: 518 }
  ];

  // Плотный лес и зелень вокруг полян
  const trees = [
    { x: 110, y: 180, hp: 3, maxHp: 3, type: 'oak' },
    { x: 200, y: 165, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 295, y: 185, hp: 3, maxHp: 3, type: 'oak' },
    { x: 100, y: 310, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 130, y: 460, hp: 3, maxHp: 3, type: 'oak' },
    { x: 105, y: 610, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 185, y: 685, hp: 3, maxHp: 3, type: 'oak' },
    { x: 290, y: 720, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 140, y: 855, hp: 3, maxHp: 3, type: 'oak' },
    { x: 350, y: 865, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1090, y: 190, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1200, y: 175, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1315, y: 215, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1435, y: 270, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1270, y: 365, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1395, y: 455, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1190, y: 530, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1165, y: 740, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1295, y: 795, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1440, y: 750, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 960, y: 860, hp: 3, maxHp: 3, type: 'oak' }
  ];

  const bushes = [
    { x: 155, y: 350 }, { x: 245, y: 295 }, { x: 175, y: 500 },
    { x: 265, y: 585 }, { x: 115, y: 740 }, { x: 280, y: 805 },
    { x: 430, y: 830 }, { x: 580, y: 845 }, { x: 885, y: 825 },
    { x: 1045, y: 765 }, { x: 1245, y: 695 }, { x: 1380, y: 610 },
    { x: 1110, y: 390 }, { x: 1335, y: 325 }, { x: 835, y: 465 }
  ];

  const flowerClusters = [
    { x: 315, y: 455 }, { x: 345, y: 525 }, { x: 215, y: 395 },
    { x: 230, y: 635 }, { x: 340, y: 685 }, { x: 495, y: 765 },
    { x: 635, y: 745 }, { x: 795, y: 725 }, { x: 935, y: 710 },
    { x: 1030, y: 505 }, { x: 1175, y: 315 }, { x: 1265, y: 455 },
    { x: 1355, y: 545 }, { x: 1095, y: 835 }, { x: 540, y: 635 }
  ];

  // Пучки высокой травы для более плотной зелени
  const grassTufts = Array.from({ length: 46 }, (_, i) => ({
    x: 110 + ((i * 197) % (WORLD_W - 220)),
    y: 165 + ((i * 149) % (RIVER_Y - 210))
  }));

  const ambientParticles = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 173) % WORLD_W,
    y: (i * 137) % (RIVER_Y - 60),
    vx: 0.25 + (i % 4) * 0.08,
    vy: 0.22 + (i % 3) * 0.07,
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
    { id: 'forest_stall', name: 'Лесная лавка', zone: 'Глубокий лес', x: 210, y: 780, awning: '#2d8a4e' },
    { id: 'river_stall', name: 'Речная лавка', zone: 'Берег реки', x: 670, y: 890, awning: '#2b7bbb' },
    { id: 'ruin_stall', name: 'Каменная лавка', zone: 'У скал', x: 1320, y: 650, awning: '#9d4edd' }
  ];

  const npcs = [
    { id: 'pierre', name: 'Пьер', x: 840, y: 326, coat: '#2b59c3', hair: '#5c3822' },
    { id: 'clint', name: 'Клинт', x: 1070, y: 555, coat: '#7a4419', hair: '#2b1d0e' }
  ];

  // Животные без эмодзи — отрисовываются кастомными пиксельными спрайтами
  const animals = [
    { kind: 'chicken', x: 265, y: 470, vx: 0.35, vy: 0.16, step: 0 },
    { kind: 'cow', x: 215, y: 535, vx: 0.24, vy: 0.12, step: 0 },
    { kind: 'cat', x: 470, y: 375, vx: -0.4, vy: 0.16, step: 0 }
  ];

  function getPlotRect(i) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    return { x: 460 + col * 52, y: 435 + row * 52, w: 46, h: 46 };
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

    if (Math.hypot(player.x - 555, player.y - 345) < 75) {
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

  // === КАСТОМНЫЕ ПИКСЕЛЬНЫЕ СПРАЙТЫ ЖИВОТНЫХ ===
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
      // Лапки
      ctx.fillStyle = '#e09f3e';
      ctx.fillRect(-5, 2 + legLift, 2, 5);
      ctx.fillRect(3, 2 - legLift, 2, 5);
      // Тело
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(-9, -8, 17, 11);
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-9, -8, 17, 11);
      // Голова, гребешок и клюв
      ctx.fillRect(3, -15, 8, 8);
      ctx.fillStyle = '#fffdf7';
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
      // Ноги
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(-12, 2 + legLift, 4, 8);
      ctx.fillRect(-5, 2 - legLift, 4, 8);
      ctx.fillRect(5, 2 + legLift, 4, 8);
      ctx.fillRect(11, 2 - legLift, 4, 8);
      // Туловище с пятнами
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(-15, -13, 28, 16);
      ctx.strokeStyle = '#1f1815';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-15, -13, 28, 16);
      ctx.fillStyle = '#2b2623';
      ctx.fillRect(-10, -10, 8, 6);
      ctx.fillRect(2, -7, 7, 5);
      // Голова и рожки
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
      // Хвост
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(-13, -7 + legLift, 5, 3);
      ctx.fillRect(-15, -11 + legLift, 3, 5);
      // Тело
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(-8, -5, 15, 10);
      ctx.strokeStyle = '#26170d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-8, -5, 15, 10);
      // Голова и ушки
      ctx.fillStyle = '#f4a261';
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
    ctx.fillStyle = '#3f851e';
    ctx.fillRect(g.x - 4, g.y - 3, 2, 6);
    ctx.fillRect(g.x + 3, g.y - 2, 2, 5);
    ctx.fillStyle = '#82d448';
    ctx.fillRect(g.x - 1 + sway, g.y - 6, 2, 8);
    ctx.fillRect(g.x + 1 + sway, g.y - 4, 2, 6);
  }

  function drawFencePost(fp) {
    ctx.fillStyle = 'rgba(12, 24, 8, 0.25)';
    ctx.fillRect(fp.x - 5, fp.y + 8, 12, 5);

    ctx.fillStyle = '#8f5629';
    ctx.fillRect(fp.x - 4, fp.y - 12, 8, 22);
    ctx.fillStyle = '#b5733c';
    ctx.fillRect(fp.x - 3, fp.y - 11, 3, 18);
    ctx.strokeStyle = '#291506';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(fp.x - 4, fp.y - 12, 8, 22);

    ctx.fillStyle = '#9e602e';
    ctx.fillRect(fp.x - 16, fp.y - 6, 32, 4);
    ctx.strokeRect(fp.x - 16, fp.y - 6, 32, 4);
  }

  function drawWoodenBridge() {
    const topY = RIVER_Y - 12;
    const h = 148;
    ctx.fillStyle = '#7c481e';
    ctx.fillRect(BRIDGE_X, topY, BRIDGE_W, h);
    ctx.strokeStyle = '#261305';
    ctx.lineWidth = 2;
    ctx.strokeRect(BRIDGE_X, topY, BRIDGE_W, h);

    for (let dy = topY + 6; dy < topY + h - 4; dy += 12) {
      ctx.fillStyle = '#9c5d2b';
      ctx.fillRect(BRIDGE_X + 4, dy, BRIDGE_W - 8, 7);
      ctx.fillStyle = '#bd773e';
      ctx.fillRect(BRIDGE_X + 6, dy, BRIDGE_W - 12, 2);
    }

    ctx.fillStyle = '#b06b34';
    ctx.fillRect(BRIDGE_X + 2, topY - 8, 6, h + 6);
    ctx.fillRect(BRIDGE_X + BRIDGE_W - 8, topY - 8, 6, h + 6);
    ctx.strokeRect(BRIDGE_X + 2, topY - 8, 6, h + 6);
    ctx.strokeRect(BRIDGE_X + BRIDGE_W - 8, topY - 8, 6, h + 6);
  }

  function drawHouseFromAtlas128(x, y, t) {
    ctx.fillStyle = 'rgba(12, 24, 8, 0.34)';
    ctx.fillRect(x + 14, y + 150, 174, 16);

    ctx.drawImage(atlas128, 0, 0, 64, 64, x, y, 200, 168);

    const puffY = (t * 0.022) % 24;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillRect(x + 140, y - 4 - puffY, 10, 8);
    ctx.fillRect(x + 147, y - 13 - puffY * 1.15, 8, 8);
  }

  function drawDetailedTree(tr, t) {
    ctx.fillStyle = 'rgba(12, 24, 8, 0.34)';
    ctx.fillRect(tr.x - 28, tr.y + 6, 56, 12);

    ctx.fillStyle = '#4f2a10';
    ctx.fillRect(tr.x - 10, tr.y - 34, 20, 44);
    ctx.fillRect(tr.x - 16, tr.y + 4, 32, 7);
    ctx.fillRect(tr.x - 20, tr.y - 36, 12, 6);
    ctx.fillRect(tr.x + 8, tr.y - 32, 12, 6);
    ctx.fillStyle = '#7d4920';
    ctx.fillRect(tr.x - 6, tr.y - 32, 5, 38);
    ctx.fillStyle = '#331907';
    ctx.fillRect(tr.x + 4, tr.y - 26, 3, 28);
    ctx.strokeStyle = '#1f0e04';
    ctx.lineWidth = 2;
    ctx.strokeRect(tr.x - 10, tr.y - 34, 20, 44);

    const sway = Math.round(Math.sin(t * 0.002 + tr.x) * 2);
    const sx = tr.type === 'sakura' ? 96 : 64;
    ctx.drawImage(atlas128, sx, 0, 32, 32, tr.x - 46 + sway, tr.y - 98, 92, 76);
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
      const nextX = Math.max(80, Math.min(WORLD_W - 80, player.x + mx * player.speed));
      const nextY = Math.max(130, Math.min(RIVER_Y - 12, player.y + my * player.speed));
      player.x = nextX;
      player.y = nextY;
      player.frame += 0.2;

      if (player.y >= RIVER_Y - 24 && !state.stats.visitedRiver) {
        state.stats.visitedRiver = true;
        saveFarm();
        showToast('🌊 Ты дошёл до берега реки долины!');
      }
    }

    const targetCamX = Math.max(0, Math.min(Math.max(0, WORLD_W - canvas.width), player.x - canvas.width / 2));
    const targetCamY = Math.max(0, Math.min(Math.max(0, WORLD_H - canvas.height), player.y - canvas.height / 2));
    cam.x += (targetCamX - cam.x) * 0.16;
    cam.y += (targetCamY - cam.y) * 0.16;

    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    for (let y = 0; y < RIVER_Y; y += 64) {
      for (let x = 0; x < WORLD_W; x += 64) {
        ctx.drawImage(atlas128, 64, 32, 32, 32, x, y, 64, 64);
      }
    }

    // Тропинки
    for (let x = 384; x < 896; x += 48) {
      ctx.drawImage(atlas128, 96, 32, 32, 32, x, 384, 48, 48);
    }
    for (let y = 240; y < 432; y += 48) {
      ctx.drawImage(atlas128, 96, 32, 32, 32, 840, y, 48, 48);
    }
    for (let y = 432; y < 864; y += 48) {
      ctx.drawImage(atlas128, 96, 32, 32, 32, 768, y, 48, 48);
    }
    for (let x = 240; x < 480; x += 48) {
      ctx.drawImage(atlas128, 96, 32, 32, 32, x, 768, 48, 48);
    }

    // Река, берег и мостик
    ctx.fillStyle = '#c9a66b';
    ctx.fillRect(0, RIVER_Y - 10, WORLD_W, 14);
    ctx.fillStyle = '#2b7bbb';
    ctx.fillRect(0, RIVER_Y + 4, WORLD_W, WORLD_H - RIVER_Y);
    ctx.fillStyle = '#72c6ff';
    ctx.fillRect(0, RIVER_Y + 4, WORLD_W, 7);
    const waveShift = Math.sin(t * 0.003) * 14;
    ctx.fillStyle = 'rgba(220, 245, 255, 0.45)';
    for (let wx = 120; wx < WORLD_W - 120; wx += 220) {
      ctx.fillRect(wx + waveShift, RIVER_Y + 52, 48, 4);
      ctx.fillRect(wx - waveShift + 80, RIVER_Y + 108, 36, 4);
    }
    drawWoodenBridge();

    // Пучки травы по полянам
    grassTufts.forEach((g) => drawGrassTuft(g, t));

    drawHouseFromAtlas128(355, 175, t);
    ctx.fillStyle = '#4a2810';
    ctx.fillRect(543, 328, 40, 36);
    ctx.fillStyle = '#9c5a26';
    ctx.fillRect(545, 330, 36, 32);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(559, 342, 8, 8);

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
        ctx.font = progress >= 1 ? '26px serif' : '16px serif';
        ctx.textAlign = 'center';
        const icon = progress < 1 ? '🌱' : p.crop === 'strawberry' ? '🍓' : p.crop === 'pumpkin' ? '🎃' : '⭐';
        ctx.fillText(icon, r.x + r.w / 2, r.y + r.h / 2 + 8);
      }
    }

    fencePosts.forEach((fp) => drawFencePost(fp));
    flowerClusters.forEach((fl) => drawFlowersFromAtlas128(fl, t));
    bushes.forEach((b) => drawBushFromAtlas128(b, t));
    stalls.forEach((st) => drawStall(st));

    trees.forEach((tr) => {
      if (tr.hp > 0) drawDetailedTree(tr, t);
    });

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

    animals.forEach((an) => {
      an.x += an.vx;
      an.y += an.vy;
      an.step += 0.14;
      if (an.x < 170 || an.x > 440) an.vx *= -1;
      if (an.y < 380 || an.y > 570) an.vy *= -1;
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

    for (const p of ambientParticles) {
      p.x += p.vx + Math.sin(t * 0.002 + p.phase) * 0.35;
      p.y += p.vy;
      if (p.x > WORLD_W) p.x = 40;
      if (p.y > RIVER_Y - 16) {
        p.y = 140;
        p.x = (p.x + 230) % WORLD_W;
      }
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