(() => {
  const canvas = document.getElementById('farm-canvas');
  const ctx = canvas.getContext('2d');

  // === ЗАГРУЗКА И АВТО-ОЧИСТКА ФОНА ТАЙЛСЕТА ===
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

    // Берём цвет фона из верхнего угла (x=10, y=10)
    const idx0 = (10 * w + 10) * 4;
    const bgR = d[idx0], bgG = d[idx0 + 1], bgB = d[idx0 + 2];

    for (let i = 0; i < d.length; i += 4) {
      const dr = Math.abs(d[i] - bgR);
      const dg = Math.abs(d[i + 1] - bgG);
      const db = Math.abs(d[i + 2] - bgB);
      // Если пиксель совпадает с бежевым фоном листа — делаем прозрачным
      if (dr < 24 && dg < 24 && db < 24) {
        d[i + 3] = 0;
      }
    }

    // Убираем водяной знак в левом нижнем углу
    for (let y = Math.floor(h * 0.93); y < h; y++) {
      for (let x = 0; x < Math.floor(w * 0.12); x++) {
        d[(y * w + x) * 4 + 3] = 0;
      }
    }

    octx.putImageData(imgData, 0, 0);
    cleanSheet = off;
    tilesetLoaded = true;
  }

  rawTileset.src = 'tileset.jpg';
  rawTileset.onload = () => buildTransparentSheet(rawTileset);
  rawTileset.onerror = () => {
    const fb = new Image();
    fb.src = 'tileset.png';
    fb.onload = () => buildTransparentSheet(fb);
  };

  // Рисование спрайта по относительным координатам (0..1 от размера картинки)
  function drawSpriteRel(rx, ry, rw, rh, dx, dy, dw, dh) {
    if (!tilesetLoaded || !cleanSheet) return false;
    const sw = cleanSheet.width;
    const sh = cleanSheet.height;
    ctx.drawImage(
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

  // === ИГРОВОЕ СОСТОЯНИЕ И СЮЖЕТ ===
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

  // === ПАРАМЕТРЫ МИРА И ОБЪЕКТОВ ===
  const WORLD_W = 1600, WORLD_H = 1200;
  const RIVER_LEFT_W = 240;
  const PIER_RECT = { x: 48, y: 640, w: 192, h: 190 };

  const player = { x: 560, y: 410, speed: 3.8, frame: 0 };
  const cam = { x: 0, y: 0 };

  const trees = [
    { x: 285, y: 205, hp: 3, maxHp: 3, type: 'green' },
    { x: 385, y: 185, hp: 3, maxHp: 3, type: 'gold' },
    { x: 285, y: 365, hp: 3, maxHp: 3, type: 'gold' },
    { x: 300, y: 525, hp: 3, maxHp: 3, type: 'green' },
    { x: 395, y: 650, hp: 3, maxHp: 3, type: 'green' },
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
    { kind: 'chicken', x: 380, y: 470, vx: 0.35, vy: 0.14 },
    { kind: 'cow', x: 350, y: 535, vx: 0.22, vy: 0.11 },
    { kind: 'cat', x: 560, y: 375, vx: -0.38, vy: 0.15 }
  ];

  function getPlotRect(i) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    return { x: 558 + col * 38, y: 482 + row * 36, w: 34, h: 32 };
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
        <div>🎨 Тайлсет очищен от фона: <b>${tilesetLoaded ? 'Да' : 'Загрузка...'}</b></div>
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

  // === ОТРИСОВКА С ТОЧНЫМИ ОТНОСИТЕЛЬНЫМИ КООРДИНАТАМИ ПОД tileset.jpg ===
  function drawGroundAndRiver(t) {
    // 1. Заполняем травой из чистого зелёного квадрата в левом верхнем углу (x: 0.02..0.10, y: 0.02..0.14)
    for (let y = 0; y < WORLD_H; y += 64) {
      for (let x = RIVER_LEFT_W; x < WORLD_W; x += 64) {
        if (!drawSpriteRel(0.02, 0.02, 0.08, 0.12, x, y, 64, 64)) {
          ctx.fillStyle = '#68b030';
          ctx.fillRect(x, y, 64, 64);
        }
      }
    }

    // 2. Река слева и береговая кромка из левого верхнего блока тайлсета (x: 0.0..0.135, y: 0.18..0.48)
    for (let y = 0; y < WORLD_H; y += 160) {
      if (!drawSpriteRel(0.0, 0.18, 0.135, 0.30, 0, y, RIVER_LEFT_W + 24, 160)) {
        ctx.fillStyle = '#3a8ec4';
        ctx.fillRect(0, y, RIVER_LEFT_W, 160);
      }
    }

    // 3. Деревянный мостик / пирс (x: 0.128..0.228, y: 0.255..0.485)
    drawSpriteRel(0.128, 0.255, 0.100, 0.230, PIER_RECT.x, PIER_RECT.y, PIER_RECT.w, PIER_RECT.h);

    // 4. Земляная тропинка (x: 0.355..0.435, y: 0.035..0.175)
    for (let x = 440; x <= 980; x += 64) {
      drawSpriteRel(0.355, 0.035, 0.080, 0.140, x, 375, 64, 48);
    }
    for (let y = 260; y <= 380; y += 48) {
      drawSpriteRel(0.355, 0.035, 0.080, 0.140, 825, y, 56, 48);
    }
    for (let x = 245; x <= 530; x += 64) {
      drawSpriteRel(0.355, 0.035, 0.080, 0.140, x, 720, 64, 48);
    }
  }

  function drawHouse(x, y) {
    // Уютный деревянный дом слева снизу на листе (x: 0.025..0.280, y: 0.520..0.935)
    if (!drawSpriteRel(0.025, 0.520, 0.255, 0.415, x, y, 225, 195)) {
      ctx.fillStyle = '#8f5529';
      ctx.fillRect(x + 16, y + 50, 180, 120);
    }
  }

  function drawGreenhouse(x, y) {
    // Теплица с полочками и ящиками (x: 0.315..0.520, y: 0.520..0.935)
    if (!drawSpriteRel(0.315, 0.520, 0.205, 0.415, x, y, 185, 205)) {
      ctx.fillStyle = '#4c7c96';
      ctx.fillRect(x, y, 160, 180);
    }
  }

  function drawTree(tr) {
    if (tr.hp <= 0) return;
    if (tr.type === 'gold') {
      // Осеннее дерево справа сверху (x: 0.875..0.975, y: 0.045..0.370)
      drawSpriteRel(0.875, 0.045, 0.100, 0.325, tr.x - 45, tr.y - 125, 90, 145);
    } else {
      // Зелёное дерево справа сверху (x: 0.775..0.872, y: 0.045..0.370)
      drawSpriteRel(0.775, 0.045, 0.097, 0.325, tr.x - 45, tr.y - 125, 90, 145);
    }
  }

  function drawCrop(p, r) {
    if (!p.crop) return;
    const progress = Math.min(1, (Date.now() - p.plantedAt) / 1000 / p.growSec);
    // Стадии роста культур в верхнем центральном блоке (x: 0.50..0.71, y: 0.11..0.34)
    const rx = progress < 0.4 ? 0.535 : progress < 0.8 ? 0.580 : 0.670;
    const ry = p.crop === 'strawberry' ? 0.118 : p.crop === 'pumpkin' ? 0.195 : 0.268;
    if (!drawSpriteRel(rx, ry, 0.036, 0.055, r.x, r.y - 6, r.w, r.h + 6)) {
      ctx.font = '18px serif';
      ctx.textAlign = 'center';
      ctx.fillText('🌱', r.x + r.w / 2, r.y + r.h / 2 + 6);
    }
  }

  function drawScarecrow(x, y) {
    // Пугало справа от культур (x: 0.712..0.768, y: 0.075..0.245)
    drawSpriteRel(0.712, 0.075, 0.056, 0.170, x - 20, y - 48, 40, 68);
  }

  function drawAnimal(an) {
    if (an.kind === 'chicken') {
      drawSpriteRel(0.552, 0.855, 0.048, 0.080, an.x - 18, an.y - 20, 36, 36);
    } else if (an.kind === 'cow') {
      drawSpriteRel(0.612, 0.848, 0.086, 0.088, an.x - 34, an.y - 24, 68, 44);
    } else if (an.kind === 'cat') {
      drawSpriteRel(0.712, 0.855, 0.056, 0.080, an.x - 20, an.y - 20, 40, 36);
    }
  }

  function drawPlayer() {
    // Персонаж в синем комбинезоне снизу справа (x: 0.838..0.876, y: 0.835..0.950)
    drawSpriteRel(0.838, 0.835, 0.038, 0.115, player.x - 18, player.y - 44, 36, 54);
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

    drawGroundAndRiver(t);
    drawHouse(455, 165);
    drawGreenhouse(965, 175);

    // Ящик сбыта
    ctx.fillStyle = '#241205';
    ctx.fillRect(661, 336, 44, 40);
    ctx.fillStyle = '#9c5a26';
    ctx.fillRect(663, 338, 40, 36);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(679, 352, 8, 8);

    // Грядки (тайл вскопанной земли из центра сверху: x: 0.238..0.275, y: 0.118..0.185)
    for (let i = 0; i < state.plotsCount; i++) {
      const r = getPlotRect(i);
      const p = state.plots[i];
      if (p.tilled && tilesetLoaded) {
        drawSpriteRel(0.238, 0.118, 0.037, 0.067, r.x, r.y, r.w, r.h);
        if (p.watered) {
          ctx.fillStyle = 'rgba(35, 18, 6, 0.35)';
          ctx.fillRect(r.x, r.y, r.w, r.h);
        }
      } else {
        ctx.fillStyle = 'rgba(58, 105, 28, 0.45)';
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }
      drawCrop(p, r);
    }
    drawScarecrow(670, 535);

    // Кусты и цветы из правого среднего блока (x: 0.775..0.855, y: 0.395..0.520)
    bushes.forEach((b) => {
      if (b.kind === 'bush') {
        drawSpriteRel(0.775, 0.395, 0.080, 0.125, b.x - 22, b.y - 22, 44, 44);
      } else {
        drawSpriteRel(0.182, 0.025, 0.032, 0.065, b.x - 14, b.y - 16, 28, 32);
      }
    });

    // Лавки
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

    // Камни из правого блока (x: 0.905..0.955, y: 0.515..0.585)
    rocks.forEach((rk) => {
      if (rk.hp <= 0) return;
      drawSpriteRel(0.905, 0.515, 0.050, 0.070, rk.x - 18, rk.y - 16, 36, 32);
    });

    // Животные
    animals.forEach((an) => {
      an.x += an.vx;
      an.y += an.vy;
      if (an.x < 310 || an.x > 515) an.vx *= -1;
      if (an.y < 365 || an.y > 580) an.vy *= -1;
      drawAnimal(an);
    });

    // NPC (x: 0.785..0.825, y: 0.835..0.950)
    npcs.forEach((npc) => {
      drawSpriteRel(0.785, 0.835, 0.040, 0.115, npc.x - 18, npc.y - 44, 36, 54);
      ctx.fillStyle = '#fff';
      ctx.font = '16px "VT323", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#140c1c';
      ctx.lineWidth = 3;
      ctx.strokeText(npc.name, npc.x, npc.y - 48);
      ctx.fillText(npc.name, npc.x, npc.y - 48);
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