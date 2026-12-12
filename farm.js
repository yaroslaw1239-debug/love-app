(() => {
  const canvas = document.getElementById('farm-canvas');
  const ctx = canvas.getContext('2d');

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

  const WORLD_W = 1600, WORLD_H = 1200;
  const player = { x: 420, y: 420, speed: 3.4, frame: 0 };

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
    { id: 'pierre', name: 'Торговец Пьер', x: 860, y: 290, coat: '#2b59c3', hair: '#5c3822' },
    { id: 'clint', name: 'Кузнец Клинт', x: 1020, y: 290, coat: '#7a4419', hair: '#2b1d0e' },
    { id: 'girl', name: 'Любимая ❤️', x: 640, y: 640, coat: '#ff4d8d', hair: '#d97736' }
  ];

  const animals = [
    { type: '🐔', x: 250, y: 480, vx: 0.35, vy: 0.18 },
    { type: '🐄', x: 210, y: 540, vx: -0.25, vy: 0.16 },
    { type: '🐈', x: 490, y: 390, vx: 0.45, vy: -0.18 },
    { type: '🐎', x: 310, y: 360, vx: 0, vy: 0 }
  ];

  function getPlotRect(i) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    return { x: 480 + col * 52, y: 440 + row * 52, w: 46, h: 46 };
  }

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

  function performAction() {
    const tool = TOOLS[state.selectedSlot].id;

    for (const npc of npcs) {
      if (Math.hypot(player.x - npc.x, player.y - npc.y) < 75) {
        openNpcModal(npc);
        return;
      }
    }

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
  }

  document.getElementById('btn-farm-action').addEventListener('click', performAction);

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

  function drawFarmHouse(x, y, t) {
    ctx.fillStyle = 'rgba(20, 40, 15, 0.28)';
    ctx.fillRect(x + 8, y + 148, 184, 18);

    // Дымоход и дым
    ctx.fillStyle = '#6c757d';
    ctx.fillRect(x + 136, y + 8, 22, 42);
    ctx.fillStyle = '#495057';
    ctx.fillRect(x + 132, y + 4, 30, 6);
    const puffY = (t * 0.02) % 24;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x + 142, y - 8 - puffY, 10, 8);
    ctx.fillRect(x + 148, y - 16 - puffY * 1.2, 8, 8);

    // Стены
    ctx.fillStyle = '#c68642';
    ctx.fillRect(x + 16, y + 74, 168, 76);
    ctx.fillStyle = '#a86b2d';
    for (let sy = y + 82; sy < y + 146; sy += 10) {
      ctx.fillRect(x + 16, sy, 168, 2);
    }

    // Крыша
    ctx.fillStyle = '#b84a27';
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 78);
    ctx.lineTo(x + 100, y + 20);
    ctx.lineTo(x + 196, y + 78);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6e2510';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Дверь и крыльцо
    ctx.fillStyle = '#6b3e18';
    ctx.fillRect(x + 84, y + 102, 32, 48);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(x + 108, y + 124, 5, 5);
    ctx.fillStyle = '#8d5524';
    ctx.fillRect(x + 76, y + 148, 48, 8);

    // Окна
    [x + 34, x + 130].forEach((wx) => {
      ctx.fillStyle = '#4a2c11';
      ctx.fillRect(wx, y + 98, 36, 32);
      ctx.fillStyle = '#ffe680';
      ctx.fillRect(wx + 4, y + 102, 12, 10);
      ctx.fillRect(wx + 20, y + 102, 12, 10);
      ctx.fillRect(wx + 4, y + 116, 12, 10);
      ctx.fillRect(wx + 20, y + 116, 12, 10);
    });
  }

  function drawPixelTree(tr, t) {
    ctx.fillStyle = 'rgba(20, 40, 15, 0.25)';
    ctx.fillRect(tr.x - 24, tr.y + 6, 48, 12);

    ctx.fillStyle = '#6b3e18';
    ctx.fillRect(tr.x - 9, tr.y - 24, 18, 34);
    ctx.fillStyle = '#4a290e';
    ctx.fillRect(tr.x - 9, tr.y - 24, 5, 34);

    const sway = Math.round(Math.sin(t * 0.002 + tr.x) * 2);
    const mainCol = tr.type === 'sakura' ? '#ff9ebb' : '#2d7a3e';
    const hiCol = tr.type === 'sakura' ? '#ffc2d4' : '#4ca64c';
    const shCol = tr.type === 'sakura' ? '#d96b90' : '#1e542b';

    ctx.fillStyle = shCol;
    ctx.fillRect(tr.x - 36 + sway, tr.y - 68, 72, 48);
    ctx.fillStyle = mainCol;
    ctx.fillRect(tr.x - 32 + sway, tr.y - 74, 64, 46);
    ctx.fillRect(tr.x - 22 + sway, tr.y - 84, 44, 14);
    ctx.fillStyle = hiCol;
    ctx.fillRect(tr.x - 26 + sway, tr.y - 70, 22, 14);
    ctx.fillRect(tr.x - 16 + sway, tr.y - 80, 20, 8);
  }

  function drawCharacter(x, y, coat, hair, hatColor = null, bob = 0) {
    // Тень
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(x - 12, y + 6, 24, 6);
    // Ноги
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(x - 8, y - 4 + bob, 6, 10);
    ctx.fillRect(x + 2, y - 4 + bob, 6, 10);
    // Тело
    ctx.fillStyle = coat;
    ctx.fillRect(x - 11, y - 20 + bob, 22, 17);
    // Голова
    ctx.fillStyle = '#ffdbac';
    ctx.fillRect(x - 9, y - 35 + bob, 18, 15);
    // Глаза
    ctx.fillStyle = '#1a1228';
    ctx.fillRect(x - 5, y - 28 + bob, 3, 4);
    ctx.fillRect(x + 2, y - 28 + bob, 3, 4);
    // Волосы / шляпа
    ctx.fillStyle = hair;
    ctx.fillRect(x - 9, y - 37 + bob, 18, 5);
    if (hatColor) {
      ctx.fillStyle = hatColor;
      ctx.fillRect(x - 14, y - 39 + bob, 28, 4);
      ctx.fillRect(x - 9, y - 45 + bob, 18, 6);
    }
  }

  function renderFarm(t = 0) {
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
      player.frame += 0.18;
    }

    const camX = Math.max(0, Math.min(WORLD_W - canvas.width, player.x - canvas.width / 2));
    const camY = Math.max(0, Math.min(WORLD_H - canvas.height, player.y - canvas.height / 2));

    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    for (let y = 0; y < WORLD_H; y += 48) {
      for (let x = 0; x < WORLD_W; x += 48) {
        ctx.fillStyle = ((x + y) / 48) % 2 === 0 ? '#5ea832' : '#569c2c';
        ctx.fillRect(x, y, 48, 48);
        ctx.fillStyle = '#478722';
        ctx.fillRect(x + 12, y + 18, 4, 4);
        ctx.fillRect(x + 34, y + 32, 4, 4);
      }
    }

    ctx.fillStyle = '#d9a760';
    ctx.fillRect(380, 380, 520, 44);
    ctx.fillRect(860, 240, 48, 220);
    ctx.fillStyle = '#9e9589';
    ctx.fillRect(820, 220, 260, 120);

    ctx.fillStyle = '#2b7bbb';
    ctx.fillRect(0, 960, WORLD_W, 240);
    ctx.fillStyle = '#6ec1ff';
    ctx.fillRect(0, 960, WORLD_W, 10);

    drawFarmHouse(360, 175, t);

    // Ящик сбыта
    ctx.fillStyle = '#4a2810';
    ctx.fillRect(543, 328, 40, 36);
    ctx.fillStyle = '#9c5a26';
    ctx.fillRect(545, 330, 36, 32);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(559, 342, 8, 8);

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

    trees.forEach((tr) => {
      if (tr.hp > 0) drawPixelTree(tr, t);
    });

    rocks.forEach((rk) => {
      if (rk.hp <= 0) return;
      ctx.fillStyle = '#6c757d';
      ctx.fillRect(rk.x - 18, rk.y - 14, 36, 28);
      ctx.fillStyle = '#adb5bd';
      ctx.fillRect(rk.x - 14, rk.y - 10, 14, 8);
      ctx.fillStyle = '#e07a5f';
      ctx.fillRect(rk.x - 4, rk.y - 4, 8, 8);
    });

    animals.forEach((an) => {
      an.x += an.vx;
      an.y += an.vy;
      if (an.x < 170 || an.x > 460) an.vx *= -1;
      if (an.y < 380 || an.y > 580) an.vy *= -1;
      ctx.font = '26px serif';
      ctx.textAlign = 'center';
      ctx.fillText(an.type, an.x, an.y);
    });

    npcs.forEach((npc) => {
      drawCharacter(npc.x, npc.y, npc.coat, npc.hair);
      ctx.fillStyle = '#fff';
      ctx.font = '16px "VT323", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(npc.name, npc.x, npc.y - 46);
    });

    const bob = (mx || my) ? Math.sin(player.frame) * 3 : 0;
    drawCharacter(player.x, player.y, '#1d4ed8', '#eab308', '#facc15', bob);

    ctx.restore();
    requestAnimationFrame(renderFarm);
  }

  saveFarm();
  renderHotbar();
  requestAnimationFrame(renderFarm);
})();