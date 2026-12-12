(() => {
  const canvas = document.getElementById('farm-canvas');
  const ctx = canvas.getContext('2d');

  // Подгружаем настоящий 96x96 спрайт-лист из папки assets/sprites/
  const sheet = new Image();
  let sheetLoaded = false;
  sheet.onload = () => { sheetLoaded = true; };
  sheet.src = 'assets/sprites/tiles_buildings.png';

  // Состояние фермы с автосохранением в localStorage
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
  function saveFarm() {
    localStorage.setItem('sdv_farm_state', JSON.stringify(state));
    document.getElementById('sdv-gold').textContent = state.gold;
    document.getElementById('res-wood').textContent = state.wood;
    document.getElementById('res-stone').textContent = state.stone;
    document.getElementById('res-crop').textContent = state.cropsBag;
  }

  // Хотбар в стиле Stardew Valley
  const TOOLS = [
    { id: 'hoe', icon: '⛏️', name: 'Мотыга' },
    { id: 'water', icon: '🚿', name: 'Лейка' },
    { id: 'axe', icon: '🪓', name: 'Топор' },
    { id: 'pick', icon: '🔨', name: 'Кирка' },
    { id: 'seed_strawberry', icon: '🍓', name: 'Семена клубники' },
    { id: 'seed_pumpkin', icon: '🎃', name: 'Семена тыквы' },
    { id: 'seed_starfruit', icon: '⭐', name: 'Звёздный плод' },
    { id: 'hand', icon: '✋', name: 'Сбор / Общение' }
  ];

  function renderHotbar() {
    const bar = document.getElementById('sdv-hotbar');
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

  // Мир 1600x1200 (тайлы 48px, крупные объекты 96x96)
  const WORLD_W = 1600, WORLD_H = 1200;
  const player = { x: 420, y: 420, speed: 3.2, dir: 'down', frame: 0 };

  const trees = [
    { x: 160, y: 260, hp: 3, maxHp: 3, type: 'oak' },
    { x: 240, y: 680, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1150, y: 260, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1280, y: 460, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1180, y: 740, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1380, y: 820, hp: 3, maxHp: 3, type: 'oak' }
  ];

  const rocks = [
    { x: 1080, y: 620, hp: 3 },
    { x: 1220, y: 650, hp: 3 },
    { x: 1340, y: 610, hp: 3 }
  ];

  const npcs = [
    { id: 'pierre', name: 'Торговец Пьер', x: 860, y: 290, color: '#2b59c3' },
    { id: 'clint', name: 'Кузнец Клинт', x: 1020, y: 290, color: '#8d5524' },
    { id: 'girl', name: 'Любимая ❤️', x: 640, y: 640, color: '#ff4d8d' }
  ];

  const animals = [
    { type: '🐔', x: 250, y: 480, vx: 0.4, vy: 0.2 },
    { type: '🐄', x: 210, y: 540, vx: -0.3, vy: 0.2 },
    { type: '🐈', x: 490, y: 390, vx: 0.5, vy: -0.2 },
    { type: '🐎', x: 310, y: 360, vx: 0, vy: 0 }
  ];

  // Координаты грядок (сетка 6x4 возле дома)
  function getPlotRect(i) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    return { x: 480 + col * 52, y: 440 + row * 52, w: 46, h: 46 };
  }

  // Управление (джойстик + клавиатура)
  let joyX = 0, joyY = 0;
  const joyZone = document.getElementById('joy-zone');
  const joyKnob = document.getElementById('joy-knob');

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

  const keys = {};
  window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  // Действие по кнопке ✋
  function performAction() {
    const tool = TOOLS[state.selectedSlot].id;

    // 1. Проверка диалога с NPC рядом
    for (const npc of npcs) {
      if (Math.hypot(player.x - npc.x, player.y - npc.y) < 75) {
        openNpcModal(npc);
        return;
      }
    }

    // 2. Ящик сбыта (продажа урожая) у дома (x: 560, y: 350)
    if (Math.hypot(player.x - 560, player.y - 350) < 75) {
      if (state.cropsBag > 0) {
        const earned = state.cropsBag * 45;
        state.gold += earned;
        state.cropsBag = 0;
        saveFarm();
        alert(`Урожай продан за +${earned} золота! 💰`);
      } else {
        alert('Ящик сбыта пуст. Собери урожай с грядок и принеси сюда!');
      }
      return;
    }

    // 3. Взаимодействие с грядками
    for (let i = 0; i < state.plotsCount; i++) {
      const r = getPlotRect(i);
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (Math.hypot(player.x - cx, player.y - cy) < 55) {
        const p = state.plots[i];
        const ready = p.crop && (Date.now() - p.plantedAt) / 1000 >= p.growSec;

        if (ready) {
          state.cropsBag += 1;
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

    // 4. Рубка деревьев топором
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

    // 5. Добыча камня киркой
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
  }

  document.getElementById('btn-farm-action').addEventListener('click', performAction);

  // Модалка магазинов и NPC
  function openNpcModal(npc) {
    const modal = document.getElementById('sdv-modal');
    const title = document.getElementById('sdv-modal-title');
    const body = document.getElementById('sdv-modal-body');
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
    } else if (npc.id === 'clint') {
      const upgrades = [
        { label: `🌱 Расширить огород (+6 грядок, сейчас ${state.plotsCount}/24)`, cost: 200, fn: () => { state.plotsCount = Math.min(24, state.plotsCount + 6); } },
        { label: `🪓 Улучшить топор (ур. ${state.axeLevel + 1})`, cost: 250, fn: () => { state.axeLevel++; } }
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
    } else {
      body.innerHTML = `<p style="font-size:22px;line-height:1.3">«Привет! Как красиво ты обустроил нашу ферму ❤️ Подари мне ягоду или вырасти звёздный плод!»</p>`;
    }

    modal.classList.remove('hidden');
  }

  document.getElementById('sdv-modal-close').onclick = () => {
    document.getElementById('sdv-modal').classList.add('hidden');
  };

  window.resizeFarm = function () {
    const sec = document.getElementById('tab-farm');
    canvas.width = sec.clientWidth;
    canvas.height = sec.clientHeight;
  };

  function renderFarm() {
    if (!canvas.width) window.resizeFarm();
    ctx.imageSmoothingEnabled = false;

    let mx = joyX, my = joyY;
    if (keys['w'] || keys['arrowup']) my = -1;
    if (keys['s'] || keys['arrowdown']) my = 1;
    if (keys['a'] || keys['arrowleft']) mx = -1;
    if (keys['d'] || keys['arrowright']) mx = 1;

    if (mx || my) {
      player.x = Math.max(80, Math.min(WORLD_W - 80, player.x + mx * player.speed));
      player.y = Math.max(120, Math.min(WORLD_H - 80, player.y + my * player.speed));
      player.frame += 0.15;
    }

    const camX = Math.max(0, Math.min(WORLD_W - canvas.width, player.x - canvas.width / 2));
    const camY = Math.max(0, Math.min(WORLD_H - canvas.height, player.y - canvas.height / 2));

    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // Травяной покров
    for (let y = 0; y < WORLD_H; y += 48) {
      for (let x = 0; x < WORLD_W; x += 48) {
        ctx.fillStyle = ((x + y) / 48) % 2 === 0 ? '#5ea832' : '#569c2c';
        ctx.fillRect(x, y, 48, 48);
        ctx.fillStyle = '#4a8a24';
        ctx.fillRect(x + 12, y + 18, 4, 4);
        ctx.fillRect(x + 34, y + 32, 4, 4);
      }
    }

    // Тропинки и площадь Пеликан
    ctx.fillStyle = '#d9a760';
    ctx.fillRect(380, 380, 520, 44);
    ctx.fillRect(860, 240, 48, 220);
    ctx.fillStyle = '#9e9589';
    ctx.fillRect(820, 220, 260, 120);

    // Речка внизу карты
    ctx.fillStyle = '#2b7bbb';
    ctx.fillRect(0, 960, WORLD_W, 240);
    ctx.fillStyle = '#56a8e8';
    ctx.fillRect(0, 960, WORLD_W, 12);

    // Крупные объекты из спрайт-листа tiles_buildings.png
    if (sheetLoaded) {
      const sw = sheet.width / 4;
      const sh = sheet.height / 4;
      ctx.drawImage(sheet, 0, 0, sw * 1.4, sh * 1.3, 350, 150, 220, 190);
      ctx.drawImage(sheet, sw * 2.6, 0, sw * 1.3, sh * 1.3, 150, 280, 160, 150);
    } else {
      ctx.fillStyle = '#b84a27';
      ctx.fillRect(360, 170, 190, 80);
      ctx.fillStyle = '#d99b52';
      ctx.fillRect(370, 250, 170, 90);
    }

    // Ящик сбыта
    ctx.fillStyle = '#7a4419';
    ctx.fillRect(545, 330, 36, 32);

    // Грядки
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

    // Деревья
    trees.forEach((tr) => {
      if (tr.hp <= 0) return;
      if (sheetLoaded) {
        const sw = sheet.width / 4;
        const sh = sheet.height / 4;
        const sx = tr.type === 'sakura' ? sw * 1.1 : 0;
        ctx.drawImage(sheet, sx, sh * 1.35, sw * 1.1, sh * 1.3, tr.x - 48, tr.y - 76, 96, 96);
      } else {
        ctx.fillStyle = '#5c3818';
        ctx.fillRect(tr.x - 10, tr.y - 20, 20, 30);
        ctx.fillStyle = tr.type === 'sakura' ? '#ff8fab' : '#2d6a4f';
        ctx.fillRect(tr.x - 36, tr.y - 76, 72, 62);
      }
    });

    // Камни руды
    rocks.forEach((rk) => {
      if (rk.hp <= 0) return;
      ctx.fillStyle = '#6c757d';
      ctx.fillRect(rk.x - 18, rk.y - 14, 36, 28);
      ctx.fillStyle = '#e07a5f';
      ctx.fillRect(rk.x - 8, rk.y - 6, 8, 8);
    });

    // Животные
    animals.forEach((an) => {
      an.x += an.vx;
      an.y += an.vy;
      if (an.x < 170 || an.x > 460) an.vx *= -1;
      if (an.y < 380 || an.y > 580) an.vy *= -1;
      ctx.font = '26px serif';
      ctx.textAlign = 'center';
      ctx.fillText(an.type, an.x, an.y);
    });

    // NPC
    npcs.forEach((npc) => {
      ctx.fillStyle = npc.color;
      ctx.fillRect(npc.x - 12, npc.y - 24, 24, 32);
      ctx.fillStyle = '#ffdbac';
      ctx.fillRect(npc.x - 10, npc.y - 38, 20, 16);
      ctx.fillStyle = '#fff';
      ctx.font = '16px "VT323", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(npc.name, npc.x, npc.y - 44);
    });

    // Фермер (игрок)
    const bob = Math.sin(player.frame) * 3;
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(player.x - 12, player.y - 22 + bob, 24, 28);
    ctx.fillStyle = '#ffdbac';
    ctx.fillRect(player.x - 10, player.y - 38 + bob, 20, 16);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(player.x - 16, player.y - 42 + bob, 32, 6);
    ctx.fillRect(player.x - 10, player.y - 48 + bob, 20, 6);

    ctx.restore();
    requestAnimationFrame(renderFarm);
  }

  saveFarm();
  renderHotbar();
  requestAnimationFrame(renderFarm);
})();