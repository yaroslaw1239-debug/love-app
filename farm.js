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
    const elGold = document.getElementById('sdv-gold');
    const elWood = document.getElementById('res-wood');
    const elStone = document.getElementById('res-stone');
    const elCrop = document.getElementById('res-crop');
    if (elGold) elGold.textContent = state.gold;
    if (elWood) elWood.textContent = state.wood;
    if (elStone) elStone.textContent = state.stone;
    if (elCrop) elCrop.textContent = state.cropsBag;
  }

  const TOOLS = [
    { id: 'hoe', icon: '⛏️', name: 'Мотыга' },
    { id: 'water', icon: '🚿', name: 'Лейка' },
    { id: 'axe', icon: '🪓', name: 'Топор' },
    { id: 'pick', icon: '🔨', name: 'Кирка' },
    { id: 'seed_strawberry', icon: '🍓', name: 'Клубника' },
    { id: 'seed_pumpkin', icon: '🎃', name: 'Тыква' },
    { id: 'seed_starfruit', icon: '⭐', name: 'Звёздный плод' },
    { id: 'hand', icon: '✋', name: 'Сбор / Диалог' }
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

  // === ВСТРОЕННАЯ ТЕКСТУРА / СПРАЙТ-ЛИСТ 128x128 ===
  const atlas128 = document.createElement('canvas');
  atlas128.width = 128;
  atlas128.height = 128;
  const aCtx = atlas128.getContext('2d');
  aCtx.imageSmoothingEnabled = false;

  // Верхняя левая четверть (0..63, 0..63) — 16-битный домик (64x64)
  function buildAtlas128() {
    aCtx.clearRect(0, 0, 128, 128);

    // Домик в (0, 0, 64, 64)
    aCtx.fillStyle = '#5c677d';
    aCtx.fillRect(44, 4, 8, 14);
    aCtx.fillStyle = '#33415c';
    aCtx.fillRect(42, 2, 12, 3);

    // Стены
    aCtx.fillStyle = '#c68642';
    aCtx.fillRect(10, 28, 44, 28);
    aCtx.strokeStyle = '#3b200c';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(10, 28, 44, 28);
    aCtx.fillStyle = '#9c5f24';
    aCtx.fillRect(12, 36, 40, 2);
    aCtx.fillRect(12, 45, 40, 2);

    // Крыша
    aCtx.fillStyle = '#c84b31';
    aCtx.beginPath();
    aCtx.moveTo(5, 30);
    aCtx.lineTo(32, 10);
    aCtx.lineTo(59, 30);
    aCtx.closePath();
    aCtx.fill();
    aCtx.stroke();

    // Дверь
    aCtx.fillStyle = '#6b3e18';
    aCtx.fillRect(27, 38, 10, 18);
    aCtx.strokeRect(27, 38, 10, 18);
    aCtx.fillStyle = '#ffd166';
    aCtx.fillRect(34, 46, 2, 2);

    // Окна
    aCtx.fillStyle = '#ffe680';
    aCtx.fillRect(15, 35, 8, 8);
    aCtx.strokeRect(15, 35, 8, 8);
    aCtx.fillRect(41, 35, 8, 8);
    aCtx.strokeRect(41, 35, 8, 8);

    // Крона дуба в (64, 0, 32, 32)
    aCtx.fillStyle = '#1e5631';
    aCtx.fillRect(68, 8, 24, 18);
    aCtx.fillStyle = '#2d8a4e';
    aCtx.fillRect(66, 5, 28, 16);
    aCtx.fillStyle = '#52b788';
    aCtx.fillRect(70, 7, 10, 6);
    aCtx.strokeStyle = '#143620';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(66, 5, 28, 21);

    // Крона сакуры в (96, 0, 32, 32)
    aCtx.fillStyle = '#c94c7e';
    aCtx.fillRect(100, 8, 24, 18);
    aCtx.fillStyle = '#ff8fab';
    aCtx.fillRect(98, 5, 28, 16);
    aCtx.fillStyle = '#ffc2d1';
    aCtx.fillRect(102, 7, 10, 6);
    aCtx.strokeStyle = '#6e1d3e';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(98, 5, 28, 21);

    // Текстурный тайл травы (64, 32, 32, 32)
    aCtx.fillStyle = '#5aa832';
    aCtx.fillRect(64, 32, 32, 32);
    aCtx.fillStyle = '#4a8f26';
    aCtx.fillRect(68, 36, 3, 3);
    aCtx.fillRect(82, 42, 4, 3);
    aCtx.fillRect(74, 54, 3, 3);
    aCtx.fillStyle = '#76c442';
    aCtx.fillRect(86, 52, 2, 2);
    aCtx.fillRect(70, 46, 2, 2);

    // Текстурный тайл тропинки/земли (96, 32, 32, 32)
    aCtx.fillStyle = '#d4a359';
    aCtx.fillRect(96, 32, 32, 32);
    aCtx.fillStyle = '#b8843c';
    aCtx.fillRect(100, 38, 4, 3);
    aCtx.fillRect(114, 46, 3, 3);
    aCtx.fillRect(106, 56, 4, 2);
  }
  buildAtlas128();

  const customImg128 = new Image();
  let hasCustom128 = false;
  customImg128.onload = () => {
    if (customImg128.width === 128 && customImg128.height === 128) {
      hasCustom128 = true;
    }
  };
  customImg128.src = 'assets/sprites/farm_128.png';

  function getSource128() {
    return hasCustom128 ? customImg128 : atlas128;
  }

  const WORLD_W = 1400, WORLD_H = 1100;
  const player = { x: 420, y: 420, speed: 3.6, frame: 0 };
  const cam = { x: 0, y: 0 };

  const trees = [
    { x: 160, y: 260, hp: 3, maxHp: 3, type: 'oak' },
    { x: 220, y: 680, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1060, y: 260, hp: 3, maxHp: 3, type: 'oak' },
    { x: 1180, y: 470, hp: 3, maxHp: 3, type: 'sakura' },
    { x: 1120, y: 740, hp: 3, maxHp: 3, type: 'oak' }
  ];

  const rocks = [
    { x: 980, y: 610, hp: 3 },
    { x: 1100, y: 640, hp: 3 },
    { x: 1200, y: 600, hp: 3 }
  ];

  const npcs = [
    { id: 'pierre', name: 'Пьер', x: 820, y: 290, coat: '#2b59c3', hair: '#5c3822' },
    { id: 'clint', name: 'Клинт', x: 960, y: 290, coat: '#7a4419', hair: '#2b1d0e' },
    { id: 'girl', name: 'Любимая ❤️', x: 620, y: 620, coat: '#ff4d8d', hair: '#d97736' }
  ];

  const animals = [
    { type: '🐔', x: 250, y: 480, vx: 0.35, vy: 0.16 },
    { type: '🐄', x: 210, y: 540, vx: -0.22, vy: 0.14 },
    { type: '🐈', x: 470, y: 390, vx: 0.4, vy: -0.16 }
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

  function performAction() {
    const tool = TOOLS[state.selectedSlot].id;

    for (const npc of npcs) {
      if (Math.hypot(player.x - npc.x, player.y - npc.y) < 75) {
        openNpcModal(npc);
        return;
      }
    }

    if (Math.hypot(player.x - 555, player.y - 345) < 75) {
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

  const btnAction = document.getElementById('btn-farm-action');
  if (btnAction) btnAction.addEventListener('click', performAction);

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
    } else if (npc.id === 'clint') {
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
    } else {
      body.innerHTML = `<p style="font-size:20px;line-height:1.3">«Привет! Как красиво ты обустроил нашу ферму ❤️ Подари мне ягоду или вырасти звёздный плод!»</p>`;
    }

    modal.classList.remove('hidden');
  }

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

  function drawHouseFrom128(x, y, t) {
    const src = getSource128();
    ctx.fillStyle = 'rgba(15, 30, 10, 0.3)';
    ctx.fillRect(x + 12, y + 142, 168, 16);

    ctx.drawImage(src, 0, 0, 64, 64, x, y, 192, 160);

    const puffY = (t * 0.022) % 24;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x + 132, y - 6 - puffY, 10, 8);
    ctx.fillRect(x + 138, y - 15 - puffY * 1.15, 8, 8);
  }

  function drawTreeFrom128(tr, t) {
    const src = getSource128();
    ctx.fillStyle = 'rgba(15, 30, 10, 0.28)';
    ctx.fillRect(tr.x - 24, tr.y + 6, 48, 12);

    ctx.fillStyle = '#5c3414';
    ctx.fillRect(tr.x - 9, tr.y - 24, 18, 34);
    ctx.strokeStyle = '#2d1808';
    ctx.lineWidth = 2;
    ctx.strokeRect(tr.x - 9, tr.y - 24, 18, 34);

    const sway = Math.round(Math.sin(t * 0.002 + tr.x) * 2);
    const sx = tr.type === 'sakura' ? 96 : 64;
    ctx.drawImage(src, sx, 0, 32, 32, tr.x - 38 + sway, tr.y - 82, 76, 66);
  }

  function drawCharacter(x, y, coat, hair, hatColor = null, bob = 0) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(x - 12, y + 6, 24, 6);

    ctx.fillStyle = '#263248';
    ctx.fillRect(x - 8, y - 4 + bob, 6, 10);
    ctx.fillRect(x + 2, y - 4 + bob, 6, 10);

    ctx.fillStyle = coat;
    ctx.fillRect(x - 11, y - 20 + bob, 22, 17);
    ctx.strokeStyle = '#181020';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 11, y - 20 + bob, 22, 17);

    ctx.fillStyle = '#ffdbac';
    ctx.fillRect(x - 9, y - 35 + bob, 18, 15);
    ctx.strokeRect(x - 9, y - 35 + bob, 18, 15);

    ctx.fillStyle = '#140c1c';
    ctx.fillRect(x - 5, y - 28 + bob, 3, 4);
    ctx.fillRect(x + 2, y - 28 + bob, 3, 4);

    ctx.fillStyle = hair;
    ctx.fillRect(x - 9, y - 37 + bob, 18, 5);

    if (hatColor) {
      ctx.fillStyle = hatColor;
      ctx.fillRect(x - 14, y - 39 + bob, 28, 4);
      ctx.fillRect(x - 9, y - 45 + bob, 18, 6);
      ctx.strokeRect(x - 14, y - 39 + bob, 28, 4);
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
      player.x = Math.max(80, Math.min(WORLD_W - 80, player.x + mx * player.speed));
      player.y = Math.max(130, Math.min(WORLD_H - 80, player.y + my * player.speed));
      player.frame += 0.2;
    }

    const targetCamX = Math.max(0, Math.min(Math.max(0, WORLD_W - canvas.width), player.x - canvas.width / 2));
    const targetCamY = Math.max(0, Math.min(Math.max(0, WORLD_H - canvas.height), player.y - canvas.height / 2));
    cam.x += (targetCamX - cam.x) * 0.16;
    cam.y += (targetCamY - cam.y) * 0.16;

    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    const src = getSource128();
    for (let y = 0; y < WORLD_H; y += 64) {
      for (let x = 0; x < WORLD_W; x += 64) {
        ctx.drawImage(src, 64, 32, 32, 32, x, y, 64, 64);
      }
    }

    // Тропинки из текстуры 128x128
    for (let x = 384; x < 896; x += 48) {
      ctx.drawImage(src, 96, 32, 32, 32, x, 384, 48, 48);
    }
    for (let y = 240; y < 440; y += 48) {
      ctx.drawImage(src, 96, 32, 32, 32, 840, y, 48, 48);
    }

    // Площадь торговцев
    ctx.fillStyle = '#9e9589';
    ctx.fillRect(790, 215, 240, 115);
    ctx.strokeStyle = '#5c554c';
    ctx.lineWidth = 3;
    ctx.strokeRect(790, 215, 240, 115);

    // Речка внизу
    ctx.fillStyle = '#2b7bbb';
    ctx.fillRect(0, 900, WORLD_W, 200);
    ctx.fillStyle = '#72c6ff';
    ctx.fillRect(0, 900, WORLD_W, 8);

    // Домик и ящик сбыта
    drawHouseFrom128(355, 175, t);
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
      if (tr.hp > 0) drawTreeFrom128(tr, t);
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
      if (an.x < 170 || an.x > 450) an.vx *= -1;
      if (an.y < 380 || an.y > 570) an.vy *= -1;
      ctx.font = '26px serif';
      ctx.textAlign = 'center';
      ctx.fillText(an.type, an.x, an.y);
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

    ctx.restore();
    requestAnimationFrame(renderFarm);
  }

  saveFarm();
  renderHotbar();
  requestAnimationFrame(renderFarm);
})();