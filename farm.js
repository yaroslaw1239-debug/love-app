(() => {
  const canvas = document.getElementById('farm-canvas');
  const ctx = canvas.getContext('2d');

  // === ЗАГРУЗКА ТАЙЛСЕТА ===
  const tileset = new Image();
  let tilesetLoaded = false;

  tileset.src = 'tileset.jpg';
  tileset.onload = () => { tilesetLoaded = true; };
  tileset.onerror = () => {
    // Резервная проверка tileset.png
    const fallback = new Image();
    fallback.src = 'tileset.png';
    fallback.onload = () => {
      tileset = fallback;
      tilesetLoaded = true;
    };
  };

  // === ИГРОВОЕ СОСТОЯНИЕ ===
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
      plantedAt: Date.now() - 15000,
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

  // === ПАРАМЕТРЫ МИРА И ОБЪЕКТОВ ===
  const WORLD_W = 1600, WORLD_H = 1200;
  const RIVER_LEFT_W = 240;
  const PIER_RECT = { x: 45, y: 640, w: 195, h: 180 };

  const player = { x: 560, y: 400, speed: 3.8, frame: 0, dir: 0 };
  const cam = { x: 0, y: 0 };

  const trees = [
    { x: 285, y: 190, hp: 3, maxHp: 3, type: 'green' },
    { x: 385, y: 175, hp: 3, maxHp: 3, type: 'gold' },
    { x: 285, y: 350, hp: 3, maxHp: 3, type: 'gold' },
    { x: 300, y: 520, hp: 3, maxHp: 3, type: 'green' },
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

  const bushes = [
    { x: 350, y: 345, kind: 'bush' }, { x: 465, y: 355, kind: 'bush' },
    { x: 360, y: 485, kind: 'bush' }, { x: 455, y: 735, kind: 'flower' },
    { x: 645, y: 745, kind: 'bush' }, { x: 855, y: 735, kind: 'flower' },
    { x: 1035, y: 645, kind: 'bush' }, { x: 1195, y: 575, kind: 'flower' },
    { x: 1275, y: 415, kind: 'bush' }, { x: 915, y: 465, kind: 'flower' }
  ];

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
    { kind: 'chicken', x: 380, y: 470, vx: 0.35, vy: 0.14, step: 0 },
    { kind: 'cow', x: 350, y: 535, vx: 0.22, vy: 0.11, step: 0 },
    { kind: 'cat', x: 560, y: 375, vx: -0.38, vy: 0.15, step: 0 }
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

  function getPlotRect(i) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    return { x: 558 + col * 38, y: 482 + row * 36, w: 32, h: 30 };
  }

  function isInRiverWater(x, y) {
    const onPier =
      x >= PIER_RECT.x && x <= PIER_RECT.x + PIER_RECT.w &&
      y >= PIER_RECT.y && y <= PIER_RECT.y + PIER_RECT.h;
    return x < RIVER_LEFT_W && !onPier;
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

  // === МОДАЛКИ И КВЕСТЫ ===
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
        <div>🎨 Тайлсет загружен: <b>${tilesetLoaded ? 'Да ( tileset.jpg )' : 'Загрузка...'}</b></div>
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

  // === ОТРИСОВКА С ТАЙЛСЕТОМ ИЗ image ===
  function drawGroundAndRiver(t) {
    if (tilesetLoaded) {
      // 1. Отрисовка травы и берега реки слева
      for (let y = 0; y < WORLD_H; y += 96) {
        for (let x = 0; x < WORLD_W; x += 96) {
          if (x < RIVER_LEFT_W) {
            ctx.drawImage(tileset, 0, 0, 192, 192, x, y, 96, 96);
          } else {
            ctx.drawImage(tileset, 28, 28, 96, 96, x, y, 96, 96);
          }
        }
      }

      // 2. Дощатый причал
      ctx.drawImage(tileset, 136, 280, 100, 160, PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h);

      // 3. Тропинка из тайлсета
      for (let x = 450; x <= 1000; x += 64) {
        ctx.drawImage(tileset, 380, 280, 96, 96, x, 370, 64, 48);
      }
    } else {
      // Запасной фоллбек
      ctx.fillStyle = '#3a8ec4';
      ctx.fillRect(0, 0, RIVER_LEFT_W, WORLD_H);
      ctx.fillStyle = '#68b030';
      ctx.fillRect(RIVER_LEFT_W, 0, WORLD_W - RIVER_LEFT_W, WORLD_H);
      ctx.fillStyle = '#9c5d2b';
      ctx.fillRect(PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h);
    }
  }

  function drawHouse(x, y) {
    if (tilesetLoaded) {
      ctx.drawImage(tileset, 16, 520, 270, 220, x, y, 220, 180);
    } else {
      ctx.fillStyle = '#8f5529';
      ctx.fillRect(x + 16, y + 50, 180, 120);
      ctx.fillStyle = '#274952';
      ctx.fillRect(x + 10, y, 192, 56);
    }
  }

  function drawGreenhouse(x, y) {
    if (tilesetLoaded) {
      ctx.drawImage(tileset, 320, 520, 175, 230, x, y, 170, 200);
    } else {
      ctx.fillStyle = '#4c7c96';
      ctx.fillRect(x, y, 160, 180);
    }
  }

  function drawTree(tr) {
    if (tr.hp <= 0) return;
    if (tilesetLoaded) {
      if (tr.type === 'gold') {
        ctx.drawImage(tileset, 885, 54, 95, 150, tr.x - 44, tr.y - 120, 90, 140);
      } else {
        ctx.drawImage(tileset, 785, 54, 95, 150, tr.x - 44, tr.y - 120, 90, 140);
      }
    } else {
      ctx.fillStyle = '#5c3114';
      ctx.fillRect(tr.x - 10, tr.y - 32, 20, 40);
      ctx.fillStyle = tr.type === 'gold' ? '#d47c1e' : '#2e8740';
      ctx.fillRect(tr.x - 36, tr.y - 88, 72, 60);
    }
  }

  function drawCrop(p, r) {
    if (!p.crop) return;
    const progress = Math.min(1, (Date.now() - p.plantedAt) / 1000 / p.growSec);
    if (tilesetLoaded) {
      const sx = progress < 0.4 ? 505 : progress < 0.75 ? 555 : 605;
      const sy = p.crop === 'strawberry' ? 125 : p.crop === 'pumpkin' ? 220 : 310;
      ctx.drawImage(tileset, sx, sy, 35, 40, r.x, r.y - 6, r.w, r.h + 6);
    } else {
      ctx.font = progress >= 1 ? '22px serif' : '14px serif';
      ctx.textAlign = 'center';
      const icon = progress < 1 ? '🌱' : p.crop === 'strawberry' ? '🍓' : p.crop === 'pumpkin' ? '🎃' : '⭐';
      ctx.fillText(icon, r.x + r.w / 2, r.y + r.h / 2 + 8);
    }
  }

  function drawScarecrow(x, y) {
    if (tilesetLoaded) {
      ctx.drawImage(tileset, 720, 125, 36, 60, x - 18, y - 40, 36, 60);
    } else {
      ctx.fillStyle = '#8c5222';
      ctx.fillRect(x - 2, y - 20, 4, 30);
      ctx.fillStyle = '#e9c46a';
      ctx.fillRect(x - 6, y - 25, 12, 8);
    }
  }

  function drawAnimal(an) {
    if (tilesetLoaded) {
      if (an.kind === 'chicken') {
        ctx.drawImage(tileset, 555, 875, 45, 45, an.x - 20, an.y - 20, 36, 36);
      } else if (an.kind === 'cow') {
        ctx.drawImage(tileset, 615, 870, 80, 50, an.x - 36, an.y - 22, 68, 44);
      } else if (an.kind === 'cat') {
        ctx.drawImage(tileset, 715, 875, 50, 45, an.x - 22, an.y - 20, 40, 36);
      }
    } else {
      ctx.fillStyle = an.kind === 'cow' ? '#f8f9fa' : '#ffd166';
      ctx.fillRect(an.x - 12, an.y - 12, 24, 20);
    }
  }

  function drawPlayer() {
    if (tilesetLoaded) {
      ctx.drawImage(tileset, 792, 868, 32, 50, player.x - 18, player.y - 42, 36, 52);
    } else {
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(player.x - 12, player.y - 30, 24, 30);
    }
  }

  function drawWhiteFence(fp) {
    if (tilesetLoaded) {
      ctx.drawImage(tileset, 525, 455, 24, 24, fp.x, fp.y, 28, 28);
    } else {
      ctx.fillStyle = '#eef4f2';
      ctx.fillRect(fp.x + 8, fp.y, 8, 22);
    }
  }

  // === ГЛАВНЫЙ ЦИКЛ ===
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

    drawGroundAndRiver(t);

    drawHouse(455, 175);
    drawGreenhouse(965, 185);

    // Ящик сбыта
    ctx.fillStyle = '#241205';
    ctx.fillRect(661, 336, 44, 40);
    ctx.fillStyle = '#9c5a26';
    ctx.fillRect(663, 338, 40, 36);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(679, 352, 8, 8);

    // Грядки
    for (let i = 0; i < state.plotsCount; i++) {
      const r = getPlotRect(i);
      const p = state.plots[i];
      ctx.fillStyle = p.watered ? '#5c3818' : p.tilled ? '#8c5828' : '#4a8525';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#3b220d';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      drawCrop(p, r);
    }
    drawScarecrow(670, 535);

    whiteFences.forEach(drawWhiteFence);

    bushes.forEach((b) => {
      if (tilesetLoaded) {
        const sx = b.kind === 'bush' ? 785 : 820;
        ctx.drawImage(tileset, sx, 385, 32, 32, b.x - 16, b.y - 16, 32, 32);
      } else {
        ctx.fillStyle = '#2e8740';
        ctx.fillRect(b.x - 12, b.y - 12, 24, 24);
      }
    });

    stalls.forEach((st) => {
      const discovered = state.foundStalls.includes(st.id);
      ctx.fillStyle = '#8c5222';
      ctx.fillRect(st.x - 32, st.y - 12, 64, 24);
      ctx.fillStyle = discovered ? st.awning : '#5a5366';
      ctx.fillRect(st.x - 36, st.y - 35, 72, 23);
      ctx.strokeStyle = '#261205';
      ctx.lineWidth = 2;
      ctx.strokeRect(st.x - 36, st.y - 35, 72, 23);

      ctx.fillStyle = discovered ? '#ffe8a3' : '#dcd4eb';
      ctx.font = '16px "VT323", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#150c20';
      ctx.lineWidth = 3;
      const label = discovered ? st.name : `❓ Лавка (${st.zone})`;
      ctx.strokeText(label, st.x, st.y - 42);
      ctx.fillText(label, st.x, st.y - 42);
    });

    rocks.forEach((rk) => {
      if (rk.hp <= 0) return;
      if (tilesetLoaded) {
        ctx.drawImage(tileset, 905, 385, 32, 32, rk.x - 16, rk.y - 16, 32, 32);
      } else {
        ctx.fillStyle = '#6c757d';
        ctx.fillRect(rk.x - 16, rk.y - 16, 32, 32);
      }
    });

    animals.forEach((an) => {
      an.x += an.vx;
      an.y += an.vy;
      if (an.x < 310 || an.x > 515) an.vx *= -1;
      if (an.y < 365 || an.y > 580) an.vy *= -1;
      drawAnimal(an);
    });

    npcs.forEach((npc) => {
      if (tilesetLoaded) {
        ctx.drawImage(tileset, 840, 868, 32, 50, npc.x - 18, npc.y - 42, 36, 52);
      } else {
        ctx.fillStyle = npc.coat;
        ctx.fillRect(npc.x - 12, npc.y - 28, 24, 28);
      }
      ctx.fillStyle = '#fff';
      ctx.font = '16px "VT323", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#140c1c';
      ctx.lineWidth = 3;
      ctx.strokeText(npc.name, npc.x, npc.y - 44);
      ctx.fillText(npc.name, npc.x, npc.y - 44);
    });

    drawPlayer();
    trees.forEach(drawTree);

    ctx.restore();
    requestAnimationFrame(renderFarm);
  }

  saveFarm();
  renderHotbar();
  requestAnimationFrame(renderFarm);
})();