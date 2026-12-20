// ============================================================
// SYSTEM CELLS — Dead Cells-inspired Action Roguelite Engine
// วิชาการออกแบบและเทคโนโลยี ม.1 : ระบบทางเทคโนโลยี
// ============================================================

(() => {
  const D = window.GAME_DATA;
  const SFX = window.SoundFX;
  const SB = window.SpriteBank;

  const TILE = 48;
  const GRAVITY = 1750;
  const MAX_FALL = 920;

  // Canvas setup
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  let vw = 1280, vh = 720;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', resize);
  resize();

  // Game State
  const G = {
    mode: 'title', // title | playing | paused | modal | shop | codex | gameover | victory
    biomeIdx: 0,
    biome: D.BIOMES[0],
    worldW: 2600,
    worldH: 768,
    solids: [],
    platforms: [],
    torches: [],
    chains: [],
    crates: [],
    scrolls: [],
    enemies: [],
    projectiles: [],
    particles: [],
    floats: [],
    cellsDrops: [],
    pickups: [],
    afterimages: [],
    slashArcs: [],
    shockwaves: [],
    portal: null,
    boss: null,
    camX: 0,
    camY: 0,
    shake: 0,
    hitstop: 0,
    time: 0,
    runTime: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    cells: 0,
    totalCells: 0,
    usedQIds: new Set(),
    bossQIdx: 0,
    stats: {}, // category -> { correct, total }
    missed: [],
    difficulty: 'normal',
    cellPickupStreak: 0,
    cellStreakTimer: 0,
    banner: { text: '', sub: '', color: '#38bdf8', timer: 0 }
  };

  let player = null;

  // Input state
  const keys = {};
  const justPressed = {};
  const touch = { left: false, right: false, down: false };

  function resetStats() {
    G.stats = {
      input: { correct: 0, total: 0 },
      process: { correct: 0, total: 0 },
      output: { correct: 0, total: 0 },
      feedback: { correct: 0, total: 0 },
      troubleshoot: { correct: 0, total: 0 }
    };
    G.missed = [];
  }

  function makePlayer() {
    const scarf = [];
    for (let i = 0; i < 9; i++) scarf.push({ x: 140, y: 400 });
    return {
      x: 150, y: 460, w: 30, h: 46,
      vx: 0, vy: 0,
      facing: 1,
      grounded: false,
      onWall: 0, // -1 left, 1 right
      coyote: 0,
      jumpBuf: 0,
      jumpsLeft: 2,
      dropTimer: 0,
      hp: 120,
      maxHp: 120,
      flasks: 2,
      maxFlasks: 3,
      dmgMult: 1.0,
      speedMult: 1.0,
      cdMult: 1.0,
      critBonus: 0.12,
      inputLv: 1,
      processLv: 1,
      feedbackLv: 1,
      secondaryId: 'shield',
      secCd: 0,
      secMaxCd: 0.75,
      parryTimer: 0,
      shieldActive: false,
      invuln: 0,
      dodgeTimer: 0,
      dodgeCd: 0,
      dodgeDir: 1,
      atkTimer: 0,
      atkCd: 0,
      atkStep: 0,
      atkResetTimer: 0,
      slamming: false,
      hurtTimer: 0,
      animTime: 0,
      scarf,
      scarfColor: '#f43f5e'
    };
  }

  function showBanner(text, sub = '', color = '#38bdf8', dur = 2.6) {
    G.banner = { text, sub, color, timer: dur };
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // Particles & Juice helpers
  function spawnParticles(x, y, color, count = 10, speed = 220, grav = 420, size = 4, life = 0.45) {
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const sp = rand(speed * 0.25, speed);
      G.particles.push({
        x, y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - (grav > 0 ? rand(30, 120) : 0),
        color, size: rand(size * 0.5, size * 1.3),
        grav, life: rand(life * 0.55, life * 1.2), maxLife: life
      });
    }
  }

  function addFloat(x, y, text, color = '#fff', size = 16, big = false) {
    G.floats.push({
      x: x + rand(-10, 10), y,
      vy: big ? -105 : -75,
      text, color, size: big ? size + 5 : size,
      life: big ? 0.95 : 0.72, maxLife: big ? 0.95 : 0.72
    });
  }

  function addShockwave(x, y, maxR, color, life = 0.32) {
    G.shockwaves.push({ x, y, r: 8, maxR, color, life, maxLife: life });
  }

  function dropCells(x, y, count = 4, color = '#38bdf8') {
    for (let i = 0; i < count; i++) {
      G.cellsDrops.push({
        x, y,
        vx: rand(-130, 130),
        vy: rand(-260, -110),
        color,
        life: 16
      });
    }
  }

  function dropHealOrb(x, y) {
    G.pickups.push({
      x, y, vx: rand(-60, 60), vy: -180, w: 18, h: 18, type: 'heal', bob: rand(0, 6.28)
    });
  }

  // ============================================================
  // PROCEDURAL BIOME GENERATOR
  // ============================================================
  function buildBiome(idx) {
    G.biomeIdx = idx;
    G.biome = D.BIOMES[idx];
    G.worldW = G.biome.worldWidth;
    G.worldH = 768;
    G.solids = [];
    G.platforms = [];
    G.torches = [];
    G.chains = [];
    G.crates = [];
    G.scrolls = [];
    G.enemies = [];
    G.projectiles = [];
    G.particles = [];
    G.floats = [];
    G.cellsDrops = [];
    G.pickups = [];
    G.afterimages = [];
    G.slashArcs = [];
    G.shockwaves = [];
    G.boss = null;

    const floorY = 624; // 13 * 48

    // Floor & ceiling boundaries
    G.solids.push({ x: 0, y: floorY, w: G.worldW, h: 144, isFloor: true });
    G.solids.push({ x: 0, y: 0, w: 48, h: G.worldH });
    G.solids.push({ x: G.worldW - 48, y: 0, w: 48, h: G.worldH });
    G.solids.push({ x: 0, y: 0, w: G.worldW, h: 48 });

    // Background chains
    for (let cx = 140; cx < G.worldW - 140; cx += randInt(160, 290)) {
      G.chains.push({ x: cx, len: randInt(110, 280), sway: rand(0, 6.28) });
    }

    if (G.biome.isBoss) {
      // Boss Arena: Feedback Core
      G.platforms.push({ x: 200, y: floorY - 125, w: 240, h: 18 });
      G.platforms.push({ x: G.worldW - 440, y: floorY - 125, w: 240, h: 18 });
      G.platforms.push({ x: G.worldW / 2 - 144, y: floorY - 230, w: 288, h: 18 });

      // Pillars & torches
      for (let tx = 160; tx < G.worldW - 120; tx += 220) {
        G.torches.push({ x: tx, y: floorY - 170, phase: rand(0, 6.28) });
      }
      // Crates on sides (contain emergency heals!)
      G.crates.push({ x: 110, y: floorY - 30, w: 30, h: 30, hp: 1, healGuaranteed: true });
      G.crates.push({ x: G.worldW - 140, y: floorY - 30, w: 30, h: 30, hp: 1, healGuaranteed: true });

      // Spawn Archon Core Boss
      G.boss = {
        name: 'ARCHON CORE — ผู้คุมแห่งระบบ',
        x: G.worldW - 420,
        y: floorY - 180,
        w: 92, h: 92,
        vx: 0, vy: 0,
        hp: G.difficulty === 'hard' ? 1050 : 820,
        maxHp: G.difficulty === 'hard' ? 1050 : 820,
        phase: 1,
        overloadCount: 0, // triggers at 66% (1) and 33% (2)
        shielded: false,
        stunTimer: 0,
        flash: 0,
        state: 'idle',
        stateTimer: 1.4,
        telegraphTimer: 0,
        targetX: G.worldW / 2,
        targetY: floorY - 180,
        orbitAng: 0
      };
      G.portal = null;

      player.x = 180;
      player.y = floorY - player.h - 2;
      player.vx = 0; player.vy = 0;
      player.facing = 1;
      resetScarf();
      SFX.startMusic(G.biome.musicRoot);
      SFX.bossRoar();
      showBanner('แกนกลางข้อมูลย้อนกลับ', 'BOSS: ARCHON CORE — ผู้คุมแห่งระบบ', '#e879f9', 3.4);
      return;
    }

    // Standard Biome Procedural Sections
    const secW = 520;
    const numSections = Math.floor((G.worldW - 500) / secW);
    const scrollSpots = [];

    for (let i = 0; i < numSections; i++) {
      const sx = 320 + i * secW;
      const pattern = i % 3;

      // Torches
      G.torches.push({ x: sx + 80, y: floorY - 150, phase: rand(0, 6.28) });
      G.torches.push({ x: sx + 340, y: floorY - 150, phase: rand(0, 6.28) });

      if (pattern === 0) {
        // Multi-tier catwalk
        G.platforms.push({ x: sx + 40, y: floorY - 115, w: 192, h: 18 });
        G.platforms.push({ x: sx + 260, y: floorY - 205, w: 192, h: 18 });
        if (Math.random() < 0.8) G.crates.push({ x: sx + 100, y: floorY - 145, w: 30, h: 30, hp: 1 });
        scrollSpots.push({ x: sx + 356, y: floorY - 205 });
      } else if (pattern === 1) {
        // Raised stone block + bridge platform
        const bx = sx + 130;
        G.solids.push({ x: bx, y: floorY - 96, w: 144, h: 96 });
        G.platforms.push({ x: sx + 10, y: floorY - 180, w: 144, h: 18 });
        G.platforms.push({ x: sx + 260, y: floorY - 180, w: 192, h: 18 });
        G.crates.push({ x: bx + 55, y: floorY - 126, w: 30, h: 30, hp: 1 });
        scrollSpots.push({ x: bx + 72, y: floorY - 96 });
      } else {
        // Wall-jump tower alcove
        G.solids.push({ x: sx + 210, y: floorY - 240, w: 48, h: 144 });
        G.platforms.push({ x: sx + 30, y: floorY - 125, w: 144, h: 18 });
        G.platforms.push({ x: sx + 290, y: floorY - 135, w: 192, h: 18 });
        G.platforms.push({ x: sx + 140, y: floorY - 255, w: 192, h: 18 });
        scrollSpots.push({ x: sx + 236, y: floorY - 255 });
      }

      // Ground crates
      if (Math.random() < 0.65) {
        G.crates.push({ x: sx + randInt(40, 380), y: floorY - 30, w: 30, h: 30, hp: 1 });
      }
    }

    // Place System Scroll Shrines (2 per biome)
    const chosenSpots = [];
    if (scrollSpots.length >= 2) {
      chosenSpots.push(scrollSpots[Math.min(1, scrollSpots.length - 1)]);
      chosenSpots.push(scrollSpots[scrollSpots.length - 1]);
    } else if (scrollSpots.length === 1) {
      chosenSpots.push(scrollSpots[0]);
    }
    chosenSpots.forEach((sp, i) => {
      const cat = i === 0 ? G.biome.focus : (Math.random() < 0.5 ? G.biome.focus : 'troubleshoot');
      G.scrolls.push({
        x: sp.x, y: sp.y - 54, w: 34, h: 54,
        category: cat, used: false, bob: rand(0, 6.28)
      });
    });

    // Spawn Enemies
    const typesByBiome = [
      ['input_slime', 'input_slime', 'output_drone', 'process_brute'],
      ['process_brute', 'input_slime', 'output_drone', 'feedback_wraith'],
      ['process_brute', 'output_drone', 'feedback_wraith', 'feedback_wraith']
    ];
    const pool = typesByBiome[Math.min(idx, 2)];
    const hpScale = (1 + idx * 0.34) * (G.difficulty === 'hard' ? 1.28 : 1);

    for (let i = 0; i < G.biome.enemyCount; i++) {
      const type = pool[i % pool.length];
      const ex = 480 + (i / G.biome.enemyCount) * (G.worldW - 860) + rand(-60, 60);
      const ey = type === 'output_drone' ? floorY - randInt(160, 260) : floorY - 60;
      G.enemies.push(createEnemy(type, clamp(ex, 400, G.worldW - 360), ey, hpScale));
    }

    // End Portal Gate (Runic Tech Portal)
    G.portal = {
      x: G.worldW - 190,
      y: floorY - 122,
      w: 84,
      h: 122,
      unlocked: false,
      anim: 0
    };

    // Place Player at start
    player.x = 130;
    player.y = floorY - player.h - 2;
    player.vx = 0; player.vy = 0;
    player.facing = 1;
    resetScarf();

    G.camX = 0;
    G.camY = Math.max(0, floorY - vh * 0.78);

    SFX.startMusic(G.biome.musicRoot);
    showBanner(`ด่านที่ ${idx + 1}: ${G.biome.name}`, G.biome.desc, G.biome.accent, 3.4);
  }

  function resetScarf() {
    if (!player) return;
    for (let i = 0; i < player.scarf.length; i++) {
      player.scarf[i].x = player.x + player.w / 2 - i * 4 * player.facing;
      player.scarf[i].y = player.y + 16;
    }
  }

  function createEnemy(type, x, y, hpScale) {
    if (type === 'input_slime') {
      return {
        type, name: 'บั๊กตัวป้อน', x, y, w: 34, h: 28,
        vx: 0, vy: 0, facing: -1, grounded: false,
        hp: Math.round(55 * hpScale), maxHp: Math.round(55 * hpScale),
        dmg: Math.round(12 * hpScale),
        color: '#38bdf8', cells: 4,
        state: 'patrol', timer: rand(0.6, 1.5), telegraph: 0,
        stun: 0, flash: 0, homeX: x, anim: rand(0, 6)
      };
    }
    if (type === 'process_brute') {
      return {
        type, name: 'ฟันเฟืองคลั่ง', x, y, w: 44, h: 58,
        vx: 0, vy: 0, facing: -1, grounded: false,
        hp: Math.round(115 * hpScale), maxHp: Math.round(115 * hpScale),
        dmg: Math.round(22 * hpScale),
        color: '#f59e0b', cells: 8,
        state: 'patrol', timer: rand(0.6, 1.4), telegraph: 0,
        stun: 0, flash: 0, homeX: x, anim: rand(0, 6)
      };
    }
    if (type === 'output_drone') {
      return {
        type, name: 'โดรนผลผลิตเพี้ยน', x, y, w: 34, h: 34,
        vx: 0, vy: 0, facing: -1, floating: true,
        hp: Math.round(62 * hpScale), maxHp: Math.round(62 * hpScale),
        dmg: Math.round(14 * hpScale),
        color: '#10b981', cells: 6,
        state: 'hover', timer: rand(0.9, 1.9), telegraph: 0,
        stun: 0, flash: 0, homeX: x, homeY: y, anim: rand(0, 6)
      };
    }
    // feedback_wraith
    return {
      type, name: 'เงาไร้ฟีดแบ็ก', x, y, w: 34, h: 50,
      vx: 0, vy: 0, facing: -1, grounded: false,
      hp: Math.round(80 * hpScale), maxHp: Math.round(80 * hpScale),
      dmg: Math.round(18 * hpScale),
      color: '#e879f9', cells: 7,
      state: 'patrol', timer: rand(0.8, 1.6), telegraph: 0,
      stun: 0, flash: 0, homeX: x, anim: rand(0, 6)
    };
  }

  // ============================================================
  // SOLID COLLISION HELPERS
  // ============================================================
  function moveWithSolids(ent, dt, useOneWay = false) {
    ent.x += ent.vx * dt;
    for (const s of G.solids) {
      if (rectsOverlap(ent, s)) {
        if (ent.vx > 0) { ent.x = s.x - ent.w; ent.vx = 0; ent._hitWall = 1; }
        else if (ent.vx < 0) { ent.x = s.x + s.w; ent.vx = 0; ent._hitWall = -1; }
      }
    }
    const prevBottom = ent.y + ent.h;
    ent.y += ent.vy * dt;
    ent.grounded = false;
    for (const s of G.solids) {
      if (rectsOverlap(ent, s)) {
        if (ent.vy > 0) {
          ent.y = s.y - ent.h;
          ent.vy = 0;
          ent.grounded = true;
        } else if (ent.vy < 0) {
          ent.y = s.y + s.h;
          ent.vy = 0;
        }
      }
    }
    if (useOneWay && ent.vy >= 0 && !(ent === player && player.dropTimer > 0)) {
      for (const p of G.platforms) {
        if (
          ent.x + ent.w > p.x + 2 &&
          ent.x < p.x + p.w - 2 &&
          prevBottom <= p.y + 8 &&
          ent.y + ent.h >= p.y
        ) {
          ent.y = p.y - ent.h;
          ent.vy = 0;
          ent.grounded = true;
        }
      }
    }
  }

  // ============================================================
  // PLAYER UPDATE & COMBAT
  // ============================================================
  function updatePlayer(dt) {
    const p = player;
    p.animTime += dt;
    p.invuln = Math.max(0, p.invuln - dt);
    p.dodgeCd = Math.max(0, p.dodgeCd - dt);
    p.atkCd = Math.max(0, p.atkCd - dt);
    p.atkTimer = Math.max(0, p.atkTimer - dt);
    p.atkResetTimer = Math.max(0, p.atkResetTimer - dt);
    if (p.atkResetTimer <= 0) p.atkStep = 0;
    p.secCd = Math.max(0, p.secCd - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.shieldActive = p.parryTimer > 0;
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.dropTimer = Math.max(0, p.dropTimer - dt);

    if (G.comboTimer > 0) {
      G.comboTimer -= dt;
      if (G.comboTimer <= 0) G.combo = 0;
    }

    const left = keys['KeyA'] || keys['ArrowLeft'] || touch.left;
    const right = keys['KeyD'] || keys['ArrowRight'] || touch.right;
    const down = keys['KeyS'] || keys['ArrowDown'] || touch.down;
    const moveDir = (right ? 1 : 0) - (left ? 1 : 0);

    // Scarf tint tracks biome accent
    p.scarfColor = G.biome.accent;

    // Queue Jump buffer
    if (justPressed['Space'] || justPressed['KeyW'] || justPressed['ArrowUp']) {
      if (down && p.grounded && p.y + p.h < 620) {
        p.dropTimer = 0.24;
        p.grounded = false;
        p.y += 4;
      } else {
        p.jumpBuf = 0.13;
      }
    } else {
      p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    }

    // Dodge Roll
    if ((justPressed['ShiftLeft'] || justPressed['ShiftRight'] || justPressed['KeyL'] || justPressed['KeyK']) && p.dodgeCd <= 0 && !p.slamming) {
      p.dodgeTimer = 0.24;
      p.dodgeCd = 0.56 * p.cdMult;
      p.invuln = Math.max(p.invuln, 0.30);
      p.dodgeDir = moveDir !== 0 ? moveDir : p.facing;
      p.facing = p.dodgeDir;
      p.vy = Math.min(p.vy, 0);
      SFX.dodge();
      spawnParticles(p.x + p.w / 2, p.y + p.h - 4, G.biome.accent, 6, 120, 60, 4, 0.28);
    }

    // Heal Flask
    if ((justPressed['KeyR'] || justPressed['KeyH'] || justPressed['KeyQ']) && p.flasks > 0 && p.hp < p.maxHp) {
      p.flasks--;
      const healAmt = Math.round(p.maxHp * 0.48);
      p.hp = Math.min(p.maxHp, p.hp + healAmt);
      SFX.heal();
      addFloat(p.x + p.w / 2, p.y - 10, `+${healAmt} HP`, '#34d399', 18, true);
      spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#10b981', 18, 180, -80, 5, 0.65);
      addShockwave(p.x + p.w / 2, p.y + p.h / 2, 68, '#10b981', 0.35);
    }

    // Ground Slam (Down + Attack while airborne)
    if (!p.grounded && down && (justPressed['KeyJ'] || justPressed['KeyZ']) && !p.slamming) {
      p.slamming = true;
      p.vx = 0;
      p.vy = 880;
      p.invuln = Math.max(p.invuln, 0.16);
      SFX.dodge();
    }

    // Melee 3-hit Combo
    if ((justPressed['KeyJ'] || justPressed['KeyZ'] || justPressed['MouseLeft']) && p.atkCd <= 0 && !p.slamming) {
      performMelee(moveDir);
    }

    // Secondary Weapon / Tech Skill
    if ((justPressed['KeyU'] || justPressed['KeyX'] || justPressed['MouseRight']) && p.secCd <= 0 && !p.slamming) {
      performSecondary();
    }

    // Interact with Scroll / Portal
    if (justPressed['KeyE'] || justPressed['KeyF']) {
      tryInteract();
    }

    // Horizontal Velocity
    if (p.dodgeTimer > 0) {
      p.dodgeTimer -= dt;
      p.vx = p.dodgeDir * 600 * p.speedMult;
      if (Math.random() < 0.75) {
        G.afterimages.push({ x: p.x, y: p.y, w: p.w, h: p.h, facing: p.facing, color: G.biome.accent, life: 0.2 });
      }
    } else if (p.slamming) {
      p.vx = 0;
      p.vy = 940;
      if (Math.random() < 0.85) {
        G.afterimages.push({ x: p.x, y: p.y, w: p.w, h: p.h, facing: p.facing, color: '#f59e0b', life: 0.18 });
      }
    } else {
      const targetVx = moveDir * 335 * p.speedMult;
      const accel = p.grounded ? 2600 : 1950;
      if (p.hurtTimer <= 0.08) {
        if (Math.abs(targetVx - p.vx) < accel * dt) p.vx = targetVx;
        else p.vx += Math.sign(targetVx - p.vx) * accel * dt;
        if (moveDir !== 0 && p.atkTimer <= 0.02) p.facing = moveDir;
      }
    }

    // Gravity
    if (p.dodgeTimer <= 0 && !p.slamming) {
      p.vy += GRAVITY * dt;
      // Variable jump cut
      if (p.vy < -180 && !(keys['Space'] || keys['KeyW'] || keys['ArrowUp'])) {
        p.vy += GRAVITY * 0.9 * dt;
      }
      // Wall slide slow fall
      if (!p.grounded && p.onWall !== 0 && p.vy > 160 && moveDir === p.onWall) {
        p.vy = 160;
        if (Math.random() < 0.25) {
          spawnParticles(p.onWall > 0 ? p.x + p.w : p.x, p.y + 30, '#cbd5e1', 1, 50, 40, 3, 0.25);
        }
      }
      p.vy = Math.min(p.vy, MAX_FALL);
    }

    // Jump / Wall Jump / Double Jump
    if (p.jumpBuf > 0) {
      if (p.coyote > 0) {
        p.vy = -650;
        p.grounded = false;
        p.coyote = 0;
        p.jumpBuf = 0;
        p.jumpsLeft = 1;
        SFX.jump(false);
        spawnParticles(p.x + p.w / 2, p.y + p.h, '#94a3b8', 5, 90, 40, 3, 0.25);
      } else if (p.onWall !== 0) {
        p.vy = -610;
        p.vx = -p.onWall * 390;
        p.facing = -p.onWall;
        p.onWall = 0;
        p.jumpBuf = 0;
        p.jumpsLeft = 1;
        SFX.jump(true);
        spawnParticles(p.x + p.w / 2, p.y + p.h / 2, G.biome.accent, 6, 120, 60, 4, 0.28);
      } else if (p.jumpsLeft > 0) {
        p.vy = -590;
        p.jumpsLeft--;
        p.jumpBuf = 0;
        SFX.jump(true);
        addShockwave(p.x + p.w / 2, p.y + p.h, 30, G.biome.accent, 0.22);
      }
    }

    const wasGrounded = p.grounded;
    p._hitWall = 0;
    moveWithSolids(p, dt, true);

    // Check wall adjacency for wall-slide/wall-jump
    p.onWall = 0;
    if (!p.grounded) {
      const probeL = { x: p.x - 3, y: p.y + 6, w: 3, h: p.h - 12 };
      const probeR = { x: p.x + p.w, y: p.y + 6, w: 3, h: p.h - 12 };
      for (const s of G.solids) {
        if (rectsOverlap(probeR, s)) p.onWall = 1;
        else if (rectsOverlap(probeL, s)) p.onWall = -1;
      }
    }

    // Landing effects
    if (p.grounded) {
      p.coyote = 0.11;
      p.jumpsLeft = 2;
      if (!wasGrounded) {
        if (p.slamming) {
          p.slamming = false;
          SFX.slam();
          G.shake = 12;
          G.hitstop = 0.05;
          addShockwave(p.x + p.w / 2, p.y + p.h, 130, '#f59e0b', 0.32);
          spawnParticles(p.x + p.w / 2, p.y + p.h - 4, '#f59e0b', 18, 290, 380, 5, 0.45);
          // AoE slam damage
          const box = { x: p.x - 85, y: p.y - 10, w: p.w + 170, h: p.h + 24 };
          damageInBox(box, Math.round(42 * p.dmgMult), true, 'slam');
        } else {
          SFX.land();
          spawnParticles(p.x + p.w / 2, p.y + p.h, '#64748b', 3, 70, 30, 3, 0.2);
        }
      }
    } else {
      p.coyote = Math.max(0, p.coyote - dt);
    }

    // Update flowing Dead Cells scarf
    const anchorX = p.x + p.w / 2 - p.facing * 5;
    const anchorY = p.y + 15;
    p.scarf[0].x = anchorX;
    p.scarf[0].y = anchorY;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];
      cur.x += (-p.facing * 95 + Math.sin(G.time * 9 + i) * 38) * dt;
      cur.y += (Math.cos(G.time * 7 + i * 0.8) * 32 - 12) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      const seg = 5.5;
      if (dist > seg) {
        cur.x = prev.x + (dx / dist) * seg;
        cur.y = prev.y + (dy / dist) * seg;
      }
    }
  }

  function performMelee(moveDir) {
    const p = player;
    if (moveDir !== 0) p.facing = moveDir;
    p.atkStep = (p.atkStep % 3) + 1;
    p.atkResetTimer = 0.65;
    const isFinisher = p.atkStep === 3;
    p.atkTimer = isFinisher ? 0.24 : 0.16;
    p.atkCd = (isFinisher ? 0.36 : 0.21) * p.cdMult;

    // Slight step-forward Dead Cells momentum
    p.vx = p.facing * (isFinisher ? 260 : 150);

    const reach = isFinisher ? 92 : 76;
    const box = {
      x: p.facing > 0 ? p.x + p.w - 10 : p.x - reach + 10,
      y: p.y - 8,
      w: reach,
      h: p.h + 18
    };
    const arcColor = isFinisher ? '#e879f9' : p.atkStep === 2 ? '#f59e0b' : '#38bdf8';
    G.slashArcs.push({
      x: p.x + p.w / 2 + p.facing * 20,
      y: p.y + p.h / 2,
      r: isFinisher ? 68 : 54,
      facing: p.facing,
      step: p.atkStep,
      color: arcColor,
      life: 0.17,
      maxLife: 0.17
    });

    SFX.slash(p.atkStep);
    const baseDmg = isFinisher ? 44 : p.atkStep === 2 ? 28 : 22;
    const dmg = Math.round(baseDmg * p.dmgMult);
    damageInBox(box, dmg, isFinisher, 'melee');
  }

  function performSecondary() {
    const p = player;
    const w = D.WEAPONS.find(x => x.id === p.secondaryId) || D.WEAPONS[0];
    p.secCd = w.cooldown * p.cdMult;
    p.secMaxCd = p.secCd;

    if (w.id === 'shield') {
      p.parryTimer = 0.36;
      SFX.shield();
      addShockwave(p.x + p.w / 2 + p.facing * 18, p.y + p.h / 2, 42, '#e879f9', 0.28);
    } else if (w.id === 'grenade') {
      SFX.shoot();
      G.projectiles.push({
        from: 'player', kind: 'grenade',
        x: p.x + p.w / 2, y: p.y + 10,
        vx: p.facing * 430, vy: -320,
        r: 9, color: '#f59e0b',
        dmg: Math.round(78 * p.dmgMult),
        life: 1.5, fuse: 0.9
      });
    } else if (w.id === 'bolt') {
      SFX.shoot();
      G.projectiles.push({
        from: 'player', kind: 'lance',
        x: p.x + p.w / 2 + p.facing * 20, y: p.y + 18,
        vx: p.facing * 790, vy: 0,
        r: 9, color: '#38bdf8',
        dmg: Math.round(50 * p.dmgMult),
        pierce: true, hitIds: new Set(),
        life: 1.1
      });
      spawnParticles(p.x + p.w / 2 + p.facing * 20, p.y + 18, '#38bdf8', 7, 150, 0, 4, 0.24);
    } else if (w.id === 'cleave') {
      SFX.slash(3);
      p.vx = p.facing * 360;
      G.projectiles.push({
        from: 'player', kind: 'wave',
        x: p.x + p.w / 2 + p.facing * 24, y: p.y + 10,
        vx: p.facing * 520, vy: 0,
        r: 24, color: '#10b981',
        dmg: Math.round(62 * p.dmgMult),
        pierce: true, hitIds: new Set(),
        life: 0.45
      });
    }
  }

  function damageInBox(box, baseDmg, forceCrit = false, source = 'melee') {
    let hitAny = false;

    // Break crates
    for (let i = G.crates.length - 1; i >= 0; i--) {
      const c = G.crates[i];
      if (rectsOverlap(box, c)) {
        SFX.hit(false);
        spawnParticles(c.x + 15, c.y + 15, '#92400e', 10, 200, 380, 5, 0.45);
        dropCells(c.x + 15, c.y + 10, randInt(1, 3), '#f59e0b');
        if (c.healGuaranteed || Math.random() < 0.28) dropHealOrb(c.x + 15, c.y + 8);
        G.crates.splice(i, 1);
      }
    }

    // Damage enemies
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      if (rectsOverlap(box, e)) {
        const isCrit = forceCrit || e.stun > 0 || Math.random() < player.critBonus;
        const dmg = Math.round(baseDmg * (isCrit ? 1.65 : 1) * rand(0.92, 1.08));
        hitEnemy(e, i, dmg, isCrit, Math.sign(e.x - player.x) || player.facing);
        hitAny = true;
      }
    }

    // Damage boss
    if (G.boss && rectsOverlap(box, G.boss)) {
      const isCrit = forceCrit || G.boss.stunTimer > 0 || Math.random() < player.critBonus;
      const mult = G.boss.stunTimer > 0 ? 2.0 : G.boss.shielded ? 0.15 : 1.0;
      const dmg = Math.round(baseDmg * (isCrit ? 1.5 : 1) * mult);
      hitBoss(dmg, isCrit);
      hitAny = true;
    }

    if (hitAny && forceCrit) {
      G.hitstop = Math.max(G.hitstop, 0.055);
      G.shake = Math.max(G.shake, 9);
    } else if (hitAny) {
      G.hitstop = Math.max(G.hitstop, 0.025);
      G.shake = Math.max(G.shake, 4.5);
    }
  }

  function hitEnemy(e, idx, dmg, isCrit, dir) {
    e.hp -= dmg;
    e.flash = 0.14;
    if (!e.floating) {
      e.vx = dir * (isCrit ? 260 : 170);
      e.vy = isCrit ? -190 : -110;
    }
    G.combo++;
    G.comboTimer = 3.2;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;

    SFX.hit(isCrit);
    addFloat(e.x + e.w / 2, e.y - 6, isCrit ? `CRIT ${dmg}!` : `${dmg}`, isCrit ? '#facc15' : '#ffffff', isCrit ? 19 : 15, isCrit);
    spawnParticles(e.x + e.w / 2, e.y + e.h / 2, isCrit ? '#facc15' : e.color, isCrit ? 14 : 8, isCrit ? 290 : 200, 320, 4, 0.38);

    if (e.hp <= 0) {
      SFX.kill();
      G.kills++;
      spawnParticles(e.x + e.w / 2, e.y + e.h / 2, e.color, 22, 310, 260, 5, 0.55);
      addShockwave(e.x + e.w / 2, e.y + e.h / 2, 54, e.color, 0.3);
      dropCells(e.x + e.w / 2, e.y + e.h / 2, e.cells, e.color);
      if (Math.random() < 0.16) dropHealOrb(e.x + e.w / 2, e.y + 8);
      G.enemies.splice(idx, 1);
    }
  }

  let bossDefeatTimer = null;

  function hitBoss(dmg, isCrit) {
    const b = G.boss;
    if (!b) return;
    b.hp = Math.max(0, b.hp - dmg);
    b.flash = 0.14;
    G.combo++;
    G.comboTimer = 3.2;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;

    SFX.hit(isCrit);
    addFloat(b.x + b.w / 2 + rand(-25, 25), b.y - 8, b.shielded ? `SHIELD ${dmg}` : (isCrit ? `CRIT ${dmg}!` : `${dmg}`),
      b.shielded ? '#94a3b8' : (isCrit ? '#facc15' : '#f0abfc'), isCrit ? 20 : 16, isCrit);
    spawnParticles(b.x + b.w / 2, b.y + b.h / 2, b.shielded ? '#94a3b8' : '#e879f9', isCrit ? 14 : 8, 280, 120, 5, 0.4);

    // Check Overload Phase Triggers (at 66% and 33% HP)
    const ratio = b.hp / b.maxHp;
    if (b.overloadCount === 0 && ratio <= 0.66 && b.hp > 0) {
      b.overloadCount = 1;
      b.phase = 2;
      b.shielded = true;
      SFX.bossRoar();
      openBossChallenge();
      return;
    }
    if (b.overloadCount === 1 && ratio <= 0.33 && b.hp > 0) {
      b.overloadCount = 2;
      b.phase = 3;
      b.shielded = true;
      SFX.bossRoar();
      openBossChallenge();
      return;
    }

    if (b.hp <= 0) {
      SFX.kill();
      SFX.bossRoar();
      G.kills++;
      G.shake = 22;
      spawnParticles(b.x + b.w / 2, b.y + b.h / 2, '#e879f9', 55, 420, 160, 7, 1.0);
      spawnParticles(b.x + b.w / 2, b.y + b.h / 2, '#facc15', 30, 380, 100, 6, 0.9);
      addShockwave(b.x + b.w / 2, b.y + b.h / 2, 220, '#e879f9', 0.65);
      dropCells(b.x + b.w / 2, b.y + b.h / 2, 25, '#facc15');
      G.boss = null;
      if (bossDefeatTimer) clearTimeout(bossDefeatTimer);
      bossDefeatTimer = setTimeout(() => { bossDefeatTimer = null; endRun(true); }, 1200);
    }
  }

  function hurtPlayer(dmg, fromX) {
    const p = player;
    if (p.invuln > 0) return false;

    // Parry check!
    if (p.shieldActive) {
      SFX.parry();
      G.hitstop = 0.08;
      G.shake = 10;
      addFloat(p.x + p.w / 2, p.y - 16, 'PARRY!', '#f0abfc', 22, true);
      addShockwave(p.x + p.w / 2, p.y + p.h / 2, 85, '#e879f9', 0.35);
      spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#f0abfc', 18, 280, 80, 5, 0.42);
      p.secCd = 0; // Reset shield cooldown on successful parry!
      p.invuln = 0.35;
      return 'parry';
    }

    p.hp = Math.max(0, p.hp - dmg);
    p.invuln = 0.85;
    p.hurtTimer = 0.25;
    const dir = fromX > p.x ? -1 : 1;
    p.vx = dir * 240;
    p.vy = -210;
    p.slamming = false;
    G.combo = 0;
    G.shake = 11;
    G.hitstop = 0.045;
    SFX.hurt();
    addFloat(p.x + p.w / 2, p.y - 12, `-${dmg}`, '#fb7185', 19, true);
    spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#fb7185', 14, 240, 260, 4, 0.42);

    if (p.hp <= 0) {
      endRun(false);
    }
    return true;
  }

  // ============================================================
  // ENEMY AI & BOSS AI
  // ============================================================
  function updateEnemies(dt) {
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;

    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      e.anim += dt;
      e.flash = Math.max(0, e.flash - dt);

      if (e.stun > 0) {
        e.stun -= dt;
        e.vx *= 0.86;
        if (!e.floating) {
          e.vy += GRAVITY * dt;
          moveWithSolids(e, dt, true);
        }
        continue;
      }

      const ex = e.x + e.w / 2;
      const ey = e.y + e.h / 2;
      const dx = px - ex;
      const dy = py - ey;
      const dist = Math.hypot(dx, dy);

      if (e.type === 'output_drone') {
        // Floating turret with aimed shots
        e.y = e.homeY + Math.sin(e.anim * 2.5) * 18;
        if (dist < 480) {
          e.facing = dx >= 0 ? 1 : -1;
          e.timer -= dt;
          if (e.timer <= 0.55 && e.telegraph <= 0) {
            e.telegraph = 0.55;
            SFX.telegraph();
          }
          if (e.telegraph > 0) e.telegraph -= dt;
          if (e.timer <= 0) {
            e.timer = G.difficulty === 'hard' ? 1.85 : 2.35;
            const ang = Math.atan2(dy, dx);
            G.projectiles.push({
              from: 'enemy', kind: 'orb',
              x: ex, y: ey,
              vx: Math.cos(ang) * 330,
              vy: Math.sin(ang) * 330,
              r: 8, color: '#34d399',
              dmg: e.dmg, life: 3.2
            });
            SFX.shoot();
          }
        }
        continue;
      }

      // Ground enemies
      e.vy += GRAVITY * dt;

      if (e.state === 'telegraph') {
        e.vx *= 0.8;
        e.telegraph -= dt;
        if (e.telegraph <= 0) {
          if (e.type === 'input_slime') {
            e.state = 'attack';
            e.vx = e.facing * 350;
            e.vy = -310;
            e.timer = 0.45;
          } else if (e.type === 'process_brute') {
            e.state = 'attack';
            e.vx = e.facing * 240;
            e.timer = 0.35;
            // Melee shockwave strike
            const hitBox = {
              x: e.facing > 0 ? e.x + e.w - 10 : e.x - 58,
              y: e.y - 4, w: 68, h: e.h + 10
            };
            if (rectsOverlap(hitBox, player)) {
              const res = hurtPlayer(e.dmg, ex);
              if (res === 'parry') { e.stun = 2.2; e.vx = -e.facing * 200; }
            }
            addShockwave(ex + e.facing * 40, e.y + e.h - 10, 52, '#f59e0b', 0.24);
            SFX.slam();
          } else if (e.type === 'feedback_wraith') {
            e.state = 'attack';
            e.vx = e.facing * 470;
            e.timer = 0.26;
            SFX.slash(2);
          }
        }
      } else if (e.state === 'attack') {
        e.timer -= dt;
        if (rectsOverlap(e, player)) {
          const res = hurtPlayer(e.dmg, ex);
          if (res === 'parry') { e.stun = 2.2; e.vx = -e.facing * 220; e.state = 'patrol'; }
        }
        if (e.timer <= 0) {
          e.state = 'patrol';
          e.timer = rand(0.9, 1.5);
        }
      } else {
        // Patrol / Chase
        e.timer -= dt;
        if (dist < 420 && Math.abs(dy) < 150) {
          e.facing = dx >= 0 ? 1 : -1;
          const chaseSpd = e.type === 'process_brute' ? 92 : e.type === 'feedback_wraith' ? 165 : 115;
          e.vx = e.facing * chaseSpd;

          // Wraith teleport behind player!
          if (e.type === 'feedback_wraith' && dist > 150 && dist < 380 && e.timer <= 0) {
            spawnParticles(ex, ey, '#e879f9', 10, 180, 40, 4, 0.35);
            e.x = clamp(px - player.facing * 68, 60, G.worldW - 100);
            e.y = Math.min(e.y, player.y);
            e.facing = player.x >= e.x ? 1 : -1;
            e.state = 'telegraph';
            e.telegraph = 0.48;
            e.timer = 2.4;
            SFX.telegraph();
          } else {
            const triggerDist = e.type === 'process_brute' ? 98 : e.type === 'input_slime' ? 160 : 88;
            if (dist < triggerDist && e.timer <= 0) {
              e.state = 'telegraph';
              e.telegraph = e.type === 'process_brute' ? 0.56 : 0.42;
              SFX.telegraph();
            }
          }
        } else {
          // Gentle patrol near home
          if (Math.abs(e.x - e.homeX) > 120) e.facing = e.x < e.homeX ? 1 : -1;
          e.vx = e.facing * 52;
        }
      }

      moveWithSolids(e, dt, true);
      if (e._hitWall) e.facing = -e._hitWall;
    }
  }

  function updateBoss(dt) {
    const b = G.boss;
    if (!b) return;
    b.orbitAng += dt * (1.8 + b.phase * 0.7);
    b.flash = Math.max(0, b.flash - dt);

    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;

    if (b.stunTimer > 0) {
      b.stunTimer -= dt;
      // Drop gently toward floor while stunned
      b.y += (500 - b.y) * Math.min(1, dt * 4);
      return;
    }

    b.stateTimer -= dt;
    if (b.state === 'idle') {
      // Hover menacingly near player range
      const desiredX = clamp(px + (bx > px ? 260 : -260), 160, G.worldW - 260);
      const desiredY = 390 + Math.sin(G.time * 2.2) * 55;
      b.x += (desiredX - b.x) * dt * 2.1;
      b.y += (desiredY - b.y) * dt * 2.4;

      if (b.stateTimer <= 0) {
        const roll = Math.random();
        if (roll < 0.38) {
          b.state = 'tele_bolts';
          b.telegraphTimer = 0.55;
          SFX.telegraph();
        } else if (roll < 0.7) {
          b.state = 'tele_slam';
          b.telegraphTimer = 0.65;
          b.targetX = clamp(px - b.w / 2, 120, G.worldW - 210);
          SFX.telegraph();
        } else {
          b.state = 'tele_ring';
          b.telegraphTimer = 0.7;
          SFX.telegraph();
        }
      }
    } else if (b.state === 'tele_bolts') {
      b.telegraphTimer -= dt;
      if (b.telegraphTimer <= 0) {
        const count = b.phase >= 2 ? 5 : 3;
        const baseAng = Math.atan2(py - by, px - bx);
        for (let i = 0; i < count; i++) {
          const spread = (i - (count - 1) / 2) * 0.22;
          G.projectiles.push({
            from: 'enemy', kind: 'orb',
            x: bx, y: by,
            vx: Math.cos(baseAng + spread) * (350 + b.phase * 35),
            vy: Math.sin(baseAng + spread) * (350 + b.phase * 35),
            r: 10, color: '#e879f9',
            dmg: 18, life: 3.5
          });
        }
        SFX.shoot();
        b.state = 'idle';
        b.stateTimer = Math.max(1.0, 2.0 - b.phase * 0.32);
      }
    } else if (b.state === 'tele_slam') {
      b.telegraphTimer -= dt;
      b.x += (b.targetX - b.x) * dt * 4;
      b.y += (260 - b.y) * dt * 4;
      if (b.telegraphTimer <= 0) {
        b.state = 'slamming';
        b.vy = 980;
      }
    } else if (b.state === 'slamming') {
      b.y += b.vy * dt;
      if (b.y + b.h >= 624) {
        b.y = 624 - b.h;
        SFX.slam();
        G.shake = 16;
        addShockwave(bx, 616, 175, '#e879f9', 0.42);
        spawnParticles(bx, 616, '#f0abfc', 24, 340, 280, 6, 0.5);
        // Send two ground waves left and right
        G.projectiles.push({ from: 'enemy', kind: 'groundwave', x: bx - 25, y: 604, vx: -360, vy: 0, r: 16, color: '#f43f5e', dmg: 18, life: 2.0 });
        G.projectiles.push({ from: 'enemy', kind: 'groundwave', x: bx + 25, y: 604, vx: 360, vy: 0, r: 16, color: '#f43f5e', dmg: 18, life: 2.0 });
        b.state = 'idle';
        b.stateTimer = 1.65;
      }
    } else if (b.state === 'tele_ring') {
      b.telegraphTimer -= dt;
      if (b.telegraphTimer <= 0) {
        const count = b.phase >= 3 ? 12 : 8;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + b.orbitAng;
          G.projectiles.push({
            from: 'enemy', kind: 'orb',
            x: bx, y: by,
            vx: Math.cos(ang) * 280,
            vy: Math.sin(ang) * 280,
            r: 9, color: '#f59e0b',
            dmg: 16, life: 3.5
          });
        }
        SFX.explode();
        b.state = 'idle';
        b.stateTimer = 1.9;
      }
    }

    // Contact check with player
    if (rectsOverlap({ x: b.x + 12, y: b.y + 12, w: b.w - 24, h: b.h - 24 }, player)) {
      hurtPlayer(16, bx);
    }
  }

  // ============================================================
  // PROJECTILES, PICKUPS, DROPS, PARTICLES
  // ============================================================
  function updateProjectiles(dt) {
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const pr = G.projectiles[i];
      pr.life -= dt;
      if (pr.kind === 'grenade') {
        pr.fuse -= dt;
        pr.vy += 980 * dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        for (const s of G.solids) {
          if (pr.x > s.x && pr.x < s.x + s.w && pr.y + pr.r > s.y && pr.y - pr.r < s.y + s.h) {
            pr.vy = -pr.vy * 0.48;
            pr.vx *= 0.65;
            pr.y = s.y - pr.r;
          }
        }
        if (pr.fuse <= 0 || pr.life <= 0) {
          SFX.explode();
          G.shake = 12;
          addShockwave(pr.x, pr.y, 130, '#f59e0b', 0.35);
          spawnParticles(pr.x, pr.y, '#fb923c', 24, 340, 260, 5, 0.52);
          damageInBox({ x: pr.x - 105, y: pr.y - 105, w: 210, h: 210 }, pr.dmg, true, 'grenade');
          G.projectiles.splice(i, 1);
        }
        continue;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.life <= 0 || pr.x < 20 || pr.x > G.worldW - 20 || pr.y < 20 || pr.y > G.worldH - 20) {
        G.projectiles.splice(i, 1);
        continue;
      }

      const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };

      // Solid hit (except groundwave skimming floor)
      if (pr.kind !== 'groundwave' && pr.kind !== 'wave') {
        let hitWall = false;
        for (const s of G.solids) {
          if (rectsOverlap(box, s)) { hitWall = true; break; }
        }
        if (hitWall) {
          spawnParticles(pr.x, pr.y, pr.color, 5, 110, 80, 3, 0.25);
          G.projectiles.splice(i, 1);
          continue;
        }
      }

      if (pr.from === 'enemy') {
        if (rectsOverlap(box, player)) {
          const res = hurtPlayer(pr.dmg, pr.x);
          if (res === 'parry') {
            pr.from = 'player';
            pr.vx = -pr.vx * 1.9;
            pr.vy = -pr.vy * 1.4;
            pr.dmg = Math.round(pr.dmg * 2.8 + 25);
            pr.color = '#facc15';
            pr.life = 2.5;
          } else if (res === true) {
            G.projectiles.splice(i, 1);
          }
        }
      } else {
        // Player projectile hitting enemies/boss
        let remove = false;
        for (let j = G.enemies.length - 1; j >= 0; j--) {
          const e = G.enemies[j];
          if (rectsOverlap(box, e)) {
            if (pr.pierce) {
              if (pr.hitIds.has(e)) continue;
              pr.hitIds.add(e);
            } else {
              remove = true;
            }
            hitEnemy(e, j, pr.dmg, pr.kind === 'wave', Math.sign(pr.vx) || 1);
          }
        }
        if (G.boss && rectsOverlap(box, G.boss)) {
          if (!(pr.pierce && pr.hitIds.has(G.boss))) {
            if (pr.pierce) pr.hitIds.add(G.boss);
            else remove = true;
            hitBoss(pr.dmg, pr.kind === 'wave');
          }
        }
        if (remove) G.projectiles.splice(i, 1);
      }
    }
  }

  function updateDrops(dt) {
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    G.cellStreakTimer = Math.max(0, G.cellStreakTimer - dt);
    if (G.cellStreakTimer <= 0) G.cellPickupStreak = 0;

    for (let i = G.cellsDrops.length - 1; i >= 0; i--) {
      const c = G.cellsDrops[i];
      c.life -= dt;
      const dx = px - c.x;
      const dy = py - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 175) {
        c.vx += (dx / (dist || 1)) * 1200 * dt;
        c.vy += (dy / (dist || 1)) * 1200 * dt;
      } else {
        c.vy += 650 * dt;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.y > 616) { c.y = 616; c.vy = -c.vy * 0.35; c.vx *= 0.8; }
      if (dist < 24) {
        G.cells++;
        G.totalCells++;
        SFX.cell(G.cellPickupStreak++);
        G.cellStreakTimer = 0.7;
        G.cellsDrops.splice(i, 1);
      } else if (c.life <= 0) {
        G.cellsDrops.splice(i, 1);
      }
    }

    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const pk = G.pickups[i];
      pk.bob += dt * 4;
      pk.vy += 800 * dt;
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      if (pk.y + pk.h > 624) { pk.y = 624 - pk.h; pk.vy = 0; pk.vx *= 0.7; }
      if (rectsOverlap(pk, player)) {
        const amt = Math.round(player.maxHp * 0.25);
        player.hp = Math.min(player.maxHp, player.hp + amt);
        SFX.heal();
        addFloat(player.x + player.w / 2, player.y - 10, `+${amt} HP`, '#34d399', 16, false);
        spawnParticles(pk.x + 9, pk.y + 9, '#10b981', 10, 140, -60, 4, 0.4);
        G.pickups.splice(i, 1);
      }
    }

    for (let i = G.particles.length - 1; i >= 0; i--) {
      const pt = G.particles[i];
      pt.life -= dt;
      pt.vy += pt.grav * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) G.particles.splice(i, 1);
    }
    for (let i = G.floats.length - 1; i >= 0; i--) {
      const fl = G.floats[i];
      fl.life -= dt;
      fl.y += fl.vy * dt;
      fl.vy *= 0.94;
      if (fl.life <= 0) G.floats.splice(i, 1);
    }
    for (let i = G.afterimages.length - 1; i >= 0; i--) {
      G.afterimages[i].life -= dt;
      if (G.afterimages[i].life <= 0) G.afterimages.splice(i, 1);
    }
    for (let i = G.slashArcs.length - 1; i >= 0; i--) {
      G.slashArcs[i].life -= dt;
      if (G.slashArcs[i].life <= 0) G.slashArcs.splice(i, 1);
    }
    for (let i = G.shockwaves.length - 1; i >= 0; i--) {
      const sw = G.shockwaves[i];
      sw.life -= dt;
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 11);
      if (sw.life <= 0) G.shockwaves.splice(i, 1);
    }
  }

  // ============================================================
  // INTERACTABLES & EDUCATIONAL QUIZ BRIDGE
  // ============================================================
  function tryInteract() {
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;

    for (const sc of G.scrolls) {
      if (!sc.used && Math.hypot(px - (sc.x + sc.w / 2), py - (sc.y + sc.h / 2)) < 78) {
        openQuizModal('scroll', sc.category, sc);
        return;
      }
    }

    if (G.portal && Math.hypot(px - (G.portal.x + G.portal.w / 2), py - (G.portal.y + G.portal.h / 2)) < 105) {
      if (G.portal.unlocked) {
        advanceToShop();
      } else {
        openQuizModal('gate', G.biome.focus, null);
      }
    }
  }

  function pickQuestion(category) {
    let pool = D.QUESTIONS.filter(q => q.category === category && !G.usedQIds.has(q.id));
    if (pool.length === 0) pool = D.QUESTIONS.filter(q => !G.usedQIds.has(q.id));
    if (pool.length === 0) { G.usedQIds.clear(); pool = D.QUESTIONS.filter(q => q.category === category); }
    const q = pool[Math.floor(Math.random() * pool.length)];
    G.usedQIds.add(q.id);
    return q;
  }

  function shuffleChoices(q) {
    const arr = q.choices.map((text, idx) => ({ text, isCorrect: idx === q.ans }));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function recordAnswer(q, correct) {
    if (!G.stats[q.category]) G.stats[q.category] = { correct: 0, total: 0 };
    G.stats[q.category].total++;
    if (correct) G.stats[q.category].correct++;
    else G.missed.push({ system: q.system, q: q.q, correctText: q.choices[q.ans], explain: q.explain, category: q.category });
  }

  function openQuizModal(kind, category, scrollRef) {
    G.mode = 'modal';
    SFX.scrollOpen();
    const q = pickQuestion(category);
    const meta = D.COMPONENTS[q.category] || D.COMPONENTS.input;
    const choices = shuffleChoices(q);

    const modal = document.getElementById('quizModal');
    const titleEl = document.getElementById('quizTitle');
    const tagEl = document.getElementById('quizTag');
    const sysIcon = document.getElementById('quizSysIcon');
    const sysName = document.getElementById('quizSysName');
    const diagEl = document.getElementById('quizDiagram');
    const qEl = document.getElementById('quizQuestion');
    const chEl = document.getElementById('quizChoices');
    const fbEl = document.getElementById('quizFeedback');
    const upEl = document.getElementById('quizUpgrades');

    titleEl.textContent = kind === 'gate'
      ? 'ประตูวงจรระบบ: ถอดรหัสเพื่อเปิดวาร์ป!'
      : kind === 'boss'
        ? 'ระบบโอเวอร์โหลด! ใช้ความรู้ปลดเกราะบอส!'
        : 'คัมภีร์ระบบทางเทคโนโลยี ม.1';

    tagEl.textContent = `${meta.icon} ${meta.nameTh} (${meta.nameEn})`;
    tagEl.style.color = meta.color;
    tagEl.style.borderColor = meta.color;

    sysIcon.textContent = q.icon || '⚙';
    sysName.textContent = q.system;

    diagEl.innerHTML = renderDiagramHTML(q.diagram, q.category);
    qEl.textContent = q.q;
    chEl.innerHTML = '';
    fbEl.classList.add('hidden');
    fbEl.innerHTML = '';
    upEl.classList.add('hidden');
    upEl.innerHTML = '';

    choices.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-choice-btn';
      btn.innerHTML = `<span class="choice-key">${['A', 'B', 'C', 'D'][idx]}</span><span>${ch.text}</span>`;
      btn.onclick = () => {
        if (chEl.dataset.answered === '1') return;
        chEl.dataset.answered = '1';
        const buttons = chEl.querySelectorAll('button');
        buttons.forEach((b, bi) => {
          b.disabled = true;
          if (choices[bi].isCorrect) b.classList.add('is-correct');
          else if (bi === idx && !ch.isCorrect) b.classList.add('is-wrong');
        });
        recordAnswer(q, ch.isCorrect);

        if (ch.isCorrect) {
          SFX.correct();
          fbEl.className = 'quiz-feedback ok';
          fbEl.innerHTML = `<strong>✓ ถูกต้อง!</strong> ${q.explain}`;
          if (kind === 'scroll') {
            if (scrollRef) scrollRef.used = true;
            G.cells += 10; G.totalCells += 10;
            // Show 3 Dead Cells-style Scroll Power Upgrades!
            upEl.classList.remove('hidden');
            upEl.innerHTML = `<div class="upgrade-prompt">เลือกพลังจากคัมภีร์ระบบ (Scroll of Power)</div>`;
            const grid = document.createElement('div');
            grid.className = 'upgrade-grid';
            D.SCROLL_UPGRADES.forEach(u => {
              const card = document.createElement('button');
              card.className = 'upgrade-card';
              card.style.borderColor = u.color;
              card.innerHTML = `<div class="up-icon" style="color:${u.color}">${u.icon}</div><div class="up-title">${u.title}</div><div class="up-stat">${u.stat}</div>`;
              card.onclick = () => {
                u.apply(player);
                SFX.heal();
                addFloat(player.x + player.w / 2, player.y - 20, `${u.icon} UPGRADED!`, u.color, 18, true);
                spawnParticles(player.x + player.w / 2, player.y + player.h / 2, u.color, 20, 240, -60, 5, 0.55);
                closeQuizModal();
              };
              grid.appendChild(card);
            });
            upEl.appendChild(grid);
          } else if (kind === 'gate') {
            if (G.portal) G.portal.unlocked = true;
            G.cells += 18; G.totalCells += 18;
            player.flasks = Math.min(player.maxFlasks, player.flasks + 1);
            SFX.portal();
            const cont = makeContinueBtn('เปิดประตูวาร์ปและไปต่อ →', () => {
              closeQuizModal();
              advanceToShop();
            });
            fbEl.appendChild(cont);
          }
        } else {
          SFX.wrong();
          fbEl.className = 'quiz-feedback bad';
          fbEl.innerHTML = `<strong>✗ ยังไม่ถูกต้อง</strong><br>${q.explain}`;
          if (kind === 'scroll') {
            if (scrollRef) scrollRef.used = true;
            // Small consolidation boost so game remains fun & educational
            const cont = makeContinueBtn('เข้าใจแล้ว — รับพลังพื้นฐาน +10% HP', () => {
              player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.1));
              closeQuizModal();
            });
            fbEl.appendChild(cont);
          } else if (kind === 'gate') {
            if (G.portal) G.portal.unlocked = true;
            const cont = makeContinueBtn('เรียนรู้แล้ว — เปิดประตูวาร์ป →', () => {
              closeQuizModal();
              advanceToShop();
            });
            fbEl.appendChild(cont);
          }
        }
      };
      chEl.appendChild(btn);
    });
    chEl.dataset.answered = '0';
    modal.classList.remove('hidden');
  }

  function openBossChallenge() {
    if (!G.boss) return;
    G.mode = 'modal';
    const q = D.BOSS_CHALLENGES[G.bossQIdx % D.BOSS_CHALLENGES.length];
    G.bossQIdx++;
    const meta = D.COMPONENTS[q.category] || D.COMPONENTS.feedback;
    const choices = shuffleChoices(q);

    const modal = document.getElementById('quizModal');
    document.getElementById('quizTitle').textContent = '⚠ แกนกลางโอเวอร์โหลด! (BOSS OVERLOAD)';
    const tagEl = document.getElementById('quizTag');
    tagEl.textContent = `${meta.icon} ${meta.nameTh}`;
    tagEl.style.color = meta.color;
    tagEl.style.borderColor = meta.color;
    document.getElementById('quizSysIcon').textContent = q.icon;
    document.getElementById('quizSysName').textContent = q.system;
    document.getElementById('quizDiagram').innerHTML = renderDiagramHTML(q.diagram, q.category);
    document.getElementById('quizQuestion').textContent = q.q;
    const chEl = document.getElementById('quizChoices');
    const fbEl = document.getElementById('quizFeedback');
    const upEl = document.getElementById('quizUpgrades');
    chEl.innerHTML = '';
    chEl.dataset.answered = '0';
    fbEl.classList.add('hidden');
    fbEl.innerHTML = '';
    upEl.classList.add('hidden');

    choices.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-choice-btn';
      btn.innerHTML = `<span class="choice-key">${['A', 'B', 'C', 'D'][idx]}</span><span>${ch.text}</span>`;
      btn.onclick = () => {
        if (chEl.dataset.answered === '1') return;
        chEl.dataset.answered = '1';
        chEl.querySelectorAll('button').forEach((b, bi) => {
          b.disabled = true;
          if (choices[bi].isCorrect) b.classList.add('is-correct');
          else if (bi === idx && !ch.isCorrect) b.classList.add('is-wrong');
        });
        recordAnswer(q, ch.isCorrect);

        if (ch.isCorrect) {
          SFX.correct();
          SFX.parry();
          fbEl.className = 'quiz-feedback ok';
          fbEl.innerHTML = `<strong>✓ ทำลายเกราะสำเร็จ!</strong> ${q.explain}`;
          if (G.boss) {
            G.boss.shielded = false;
            G.boss.stunTimer = 4.6;
            G.boss.hp = Math.max(1, G.boss.hp - 55);
          }
          player.hp = Math.min(player.maxHp, player.hp + 25);
          fbEl.appendChild(makeContinueBtn('โจมตีบอสตอนมึนงง! (ดาเมจ ×2)', closeQuizModal));
        } else {
          SFX.wrong();
          fbEl.className = 'quiz-feedback bad';
          fbEl.innerHTML = `<strong>✗ เกราะลดลงบางส่วน</strong><br>${q.explain}`;
          if (G.boss) {
            G.boss.shielded = false;
            G.boss.stunTimer = 1.6;
          }
          fbEl.appendChild(makeContinueBtn('กลับเข้าสู่การต่อสู้!', closeQuizModal));
        }
      };
      chEl.appendChild(btn);
    });
    modal.classList.remove('hidden');
  }

  function makeContinueBtn(label, onClick) {
    const b = document.createElement('button');
    b.className = 'btn-primary modal-next-btn';
    b.textContent = label;
    b.onclick = onClick;
    return b;
  }

  function closeQuizModal() {
    document.getElementById('quizModal').classList.add('hidden');
    if (G.mode === 'modal') G.mode = 'playing';
  }

  function renderDiagramHTML(diag, focus) {
    const box = (key, label, val, color) => {
      const isBlank = val === '?';
      return `<div class="diag-node ${isBlank ? 'is-blank' : ''}" style="border-color:${color}">
        <div class="diag-label" style="color:${color}">${label}</div>
        <div class="diag-val">${isBlank ? '??? (ค้นหาคำตอบ)' : val}</div>
      </div>`;
    };
    return `
      <div class="diag-row">
        ${box('input', 'ตัวป้อน (Input)', diag.input, '#38bdf8')}
        <div class="diag-arrow">➜</div>
        ${box('process', 'กระบวนการ (Process)', diag.process, '#f59e0b')}
        <div class="diag-arrow">➜</div>
        ${box('output', 'ผลผลิต (Output)', diag.output, '#10b981')}
      </div>
      <div class="diag-fb-row">
        <div class="diag-fb-line">↺</div>
        ${box('feedback', 'ข้อมูลย้อนกลับ (Feedback)', diag.feedback, '#e879f9')}
      </div>`;
  }

  // Collector's Shop between biomes
  function advanceToShop() {
    if (G.biomeIdx >= D.BIOMES.length - 1) {
      endRun(true);
      return;
    }
    G.mode = 'shop';
    SFX.portal();
    renderShop();
    document.getElementById('shopModal').classList.remove('hidden');
  }

  function renderShop() {
    const nextBiome = D.BIOMES[G.biomeIdx + 1];
    document.getElementById('shopCells').textContent = G.cells;
    document.getElementById('shopNextName').textContent = `${nextBiome.name} (${nextBiome.en})`;
    const grid = document.getElementById('shopItems');
    grid.innerHTML = '';

    D.SHOP_ITEMS.forEach(item => {
      const owned = item.weaponId && player.secondaryId === item.weaponId;
      const canBuy = G.cells >= item.cost && !owned;
      const btn = document.createElement('button');
      btn.className = `shop-item ${owned ? 'is-owned' : ''}`;
      btn.style.borderColor = item.color;
      btn.disabled = !canBuy;
      btn.innerHTML = `
        <div class="shop-ic" style="color:${item.color}">${item.icon}</div>
        <div class="shop-info">
          <div class="shop-name">${item.name}</div>
          <div class="shop-desc">${item.desc}</div>
        </div>
        <div class="shop-cost">${owned ? 'ติดตั้งแล้ว' : `◆ ${item.cost}`}</div>
      `;
      btn.onclick = () => {
        if (G.cells < item.cost) return;
        G.cells -= item.cost;
        if (item.id === 'heal_full') {
          player.hp = player.maxHp;
          player.flasks = Math.min(player.maxFlasks, player.flasks + 1);
          SFX.heal();
        } else if (item.id === 'max_hp') {
          player.maxHp += 40; player.hp += 40;
          SFX.correct();
        } else if (item.id === 'atk_boost') {
          player.dmgMult += 0.28; player.critBonus += 0.10;
          SFX.correct();
        } else if (item.weaponId) {
          player.secondaryId = item.weaponId;
          player.secCd = 0;
          SFX.parry();
        }
        renderShop();
      };
      grid.appendChild(btn);
    });
  }

  function enterNextBiome() {
    document.getElementById('shopModal').classList.add('hidden');
    G.mode = 'playing';
    buildBiome(G.biomeIdx + 1);
  }

  // Codex / System Guide
  function openCodex() {
    if (G.mode === 'playing') G.mode = 'codex';
    const grid = document.getElementById('codexGrid');
    grid.innerHTML = '';
    D.CODEX_SYSTEMS.forEach(s => {
      const card = document.createElement('div');
      card.className = 'codex-card';
      card.innerHTML = `
        <div class="codex-head">
          <span class="codex-ic">${s.icon}</span>
          <div>
            <div class="codex-name">${s.name}</div>
            <div class="codex-loop">${s.loopType}</div>
          </div>
        </div>
        <div class="codex-line"><b style="color:#38bdf8">ตัวป้อน:</b> ${s.input}</div>
        <div class="codex-line"><b style="color:#f59e0b">กระบวนการ:</b> ${s.process}</div>
        <div class="codex-line"><b style="color:#10b981">ผลผลิต:</b> ${s.output}</div>
        <div class="codex-line"><b style="color:#e879f9">ข้อมูลย้อนกลับ:</b> ${s.feedback}</div>
      `;
      grid.appendChild(card);
    });
    document.getElementById('codexModal').classList.remove('hidden');
  }

  function closeCodex() {
    document.getElementById('codexModal').classList.add('hidden');
    if (G.mode === 'codex') G.mode = 'playing';
  }

  // End Run Summary
  function endRun(victory) {
    G.mode = victory ? 'victory' : 'gameover';
    SFX.stopMusic();
    if (victory) SFX.correct(); else SFX.wrong();

    let totalQ = 0, totalC = 0;
    const catHTML = Object.keys(G.stats).map(k => {
      const st = G.stats[k];
      totalQ += st.total;
      totalC += st.correct;
      const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
      const m = D.COMPONENTS[k];
      return `<div class="sum-bar-row">
        <div class="sum-bar-label" style="color:${m.color}">${m.icon} ${m.nameTh}</div>
        <div class="sum-bar-track"><div class="sum-bar-fill" style="width:${st.total > 0 ? pct : 0}%;background:${m.color}"></div></div>
        <div class="sum-bar-val">${st.total > 0 ? `${st.correct}/${st.total} (${pct}%)` : '-'}</div>
      </div>`;
    }).join('');

    const acc = totalQ > 0 ? Math.round((totalC / totalQ) * 100) : 0;
    let rank = 'C';
    if (victory && acc >= 85) rank = 'S+';
    else if (victory && acc >= 65) rank = 'S';
    else if (acc >= 75) rank = 'A';
    else if (acc >= 50) rank = 'B';

    const mins = Math.floor(G.runTime / 60);
    const secs = Math.floor(G.runTime % 60);

    document.getElementById('endTitle').textContent = victory ? 'พิชิตแกนกลางระบบสำเร็จ!' : 'วงจรล่มสลาย — พ่ายแพ้';
    document.getElementById('endTitle').style.color = victory ? '#34d399' : '#fb7185';
    document.getElementById('endRank').textContent = rank;
    document.getElementById('endStats').innerHTML = `
      <div><span>ด่านที่ถึง</span><b>${G.biomeIdx + 1}/4 (${G.biome.name})</b></div>
      <div><span>ศัตรูที่กำจัด</span><b>${G.kills}</b></div>
      <div><span>เซลล์เทคโนโลยีรวม</span><b>◆ ${G.totalCells}</b></div>
      <div><span>คอมโบสูงสุด</span><b>${G.bestCombo}</b></div>
      <div><span>เวลา</span><b>${mins}:${String(secs).padStart(2, '0')}</b></div>
      <div><span>ความแม่นยำระบบ ม.1</span><b>${totalC}/${totalQ} (${acc}%)</b></div>
    `;
    document.getElementById('endMastery').innerHTML = catHTML;

    const missedEl = document.getElementById('endMissed');
    if (G.missed.length === 0) {
      missedEl.innerHTML = `<div class="missed-perfect">🎉 ยอดเยี่ยม! ไม่มีข้อที่ตอบผิดเลย!</div>`;
    } else {
      missedEl.innerHTML = G.missed.slice(0, 6).map(m => `
        <div class="missed-item">
          <div class="missed-sys">${m.system}: ${m.q}</div>
          <div class="missed-ans">คำตอบที่ถูก: <b>${m.correctText}</b> — ${m.explain}</div>
        </div>
      `).join('');
    }
    document.getElementById('endModal').classList.remove('hidden');
  }

  function startNewRun(difficulty = 'normal') {
    if (bossDefeatTimer) { clearTimeout(bossDefeatTimer); bossDefeatTimer = null; }
    SFX.unlock();
    G.difficulty = difficulty;
    G.runTime = 0;
    G.kills = 0;
    G.combo = 0;
    G.bestCombo = 0;
    G.cells = 0;
    G.totalCells = 0;
    G.usedQIds.clear();
    G.bossQIdx = 0;
    resetStats();
    player = makePlayer();
    document.getElementById('titleScreen').classList.add('hidden');
    document.getElementById('endModal').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    G.mode = 'playing';
    buildBiome(0);
  }

  // ============================================================
  // RENDERER (Crisp Dead Cells Atmospheric Pixel-Art Look)
  // ============================================================
  function render() {
    ctx.clearRect(0, 0, vw, vh);
    const biome = G.biome;
    const tiles = SB.getBiomeTiles(biome);

    // 1. Sky / Background Gradient
    const grad = ctx.createLinearGradient(0, 0, 0, vh);
    grad.addColorStop(0, biome.bgTop);
    grad.addColorStop(1, biome.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);

    // 2. Parallax Architectural Arches / Gears / Reactors
    drawParallax(biome);

    // Camera Shake offset
    const sx = G.shake > 0 ? rand(-G.shake, G.shake) : 0;
    const sy = G.shake > 0 ? rand(-G.shake, G.shake) : 0;

    ctx.save();
    ctx.translate(Math.round(-G.camX + sx), Math.round(-G.camY + sy));

    // 3. Background hanging chains
    ctx.strokeStyle = 'rgba(15,23,42,0.75)';
    ctx.lineWidth = 4;
    for (const ch of G.chains) {
      const sway = Math.sin(G.time * 1.4 + ch.sway) * 6;
      ctx.beginPath();
      for (let y = 48; y < 48 + ch.len; y += 14) {
        const px = ch.x + sway * ((y - 48) / ch.len);
        ctx.strokeRect(px - 3, y, 6, 10);
      }
    }

    // 4. Flickering Wall Torches + radial warm light
    for (const t of G.torches) {
      const flick = 0.85 + Math.sin(G.time * 11 + t.phase) * 0.15;
      const rad = 115 * flick;
      const lg = ctx.createRadialGradient(t.x, t.y, 4, t.x, t.y, rad);
      lg.addColorStop(0, biome.torch + '66');
      lg.addColorStop(0.5, biome.torch + '20');
      lg.addColorStop(1, 'transparent');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(t.x, t.y, rad, 0, Math.PI * 2);
      ctx.fill();
      // Bracket
      ctx.fillStyle = '#334155';
      ctx.fillRect(t.x - 4, t.y + 4, 8, 22);
      // Pixel flame
      ctx.fillStyle = biome.torch;
      ctx.fillRect(t.x - 6, t.y - 8 * flick, 12, 14 * flick);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(t.x - 3, t.y - 4 * flick, 6, 8 * flick);
    }

    // 5. Solid Stone Tiles (with cached pixel-art blocks)
    for (const s of G.solids) {
      if (s.x + s.w < G.camX - 64 || s.x > G.camX + vw + 64) continue;
      for (let y = s.y; y < s.y + s.h; y += TILE) {
        const isTop = y === s.y && s.y > 0;
        for (let x = s.x; x < s.x + s.w; x += TILE) {
          const v = Math.floor(SB.hash(x / TILE, y / TILE, biome.id + 5) * 3);
          const img = isTop ? tiles.top[v % 2] : tiles.solid[v % 3];
          ctx.drawImage(img, x, y);
        }
      }
    }

    // 6. One-Way Iron Grate Platforms
    for (const p of G.platforms) {
      for (let x = p.x; x < p.x + p.w; x += TILE) {
        ctx.drawImage(tiles.platform, x, p.y);
      }
    }

    // 7. Destructible Crates
    for (const c of G.crates) {
      ctx.drawImage(tiles.crate, c.x, c.y);
    }

    // 8. System Scroll Shrines
    for (const sc of G.scrolls) {
      drawScrollShrine(sc);
    }

    // 9. End Portal Gate
    if (G.portal) drawPortal(G.portal);

    // 10. Drops & Pickups
    for (const c of G.cellsDrops) {
      ctx.save();
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 6);
      ctx.lineTo(c.x + 5, c.y);
      ctx.lineTo(c.x, c.y + 6);
      ctx.lineTo(c.x - 5, c.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const pk of G.pickups) {
      const by = pk.y + Math.sin(pk.bob) * 4;
      ctx.save();
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#059669';
      ctx.fillRect(pk.x + 2, by + 2, 14, 14);
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(pk.x + 7, by + 4, 4, 10);
      ctx.fillRect(pk.x + 4, by + 7, 10, 4);
      ctx.restore();
    }

    // 11. Afterimages
    for (const ai of G.afterimages) {
      ctx.save();
      ctx.globalAlpha = (ai.life / 0.2) * 0.42;
      ctx.fillStyle = ai.color;
      ctx.fillRect(ai.x, ai.y, ai.w, ai.h);
      ctx.restore();
    }

    // 12. Enemies & Boss
    for (const e of G.enemies) drawEnemy(e);
    if (G.boss) drawBoss(G.boss);

    // 13. Player (Hooded Flame Warrior + Flowing Scarf!)
    if (player) drawPlayer(player);

    // 14. Sweeping Melee Slash Arcs
    for (const a of G.slashArcs) {
      const t = a.life / a.maxLife;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.scale(a.facing, 1);
      ctx.strokeStyle = a.color;
      ctx.globalAlpha = t;
      ctx.lineWidth = 14 * t + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (a.step === 2) ctx.arc(0, 0, a.r * 0.88, -1.25, 1.05);
      else ctx.arc(0, 0, a.r * 0.92, -1.05, 1.25);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5 * t;
      ctx.stroke();
      ctx.restore();
    }

    // 15. Projectiles
    for (const pr of G.projectiles) {
      ctx.save();
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = pr.color;
      if (pr.kind === 'lance') {
        ctx.fillRect(pr.x - 24, pr.y - 4, 48, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pr.x - 16, pr.y - 2, 32, 4);
      } else if (pr.kind === 'wave') {
        ctx.beginPath();
        ctx.arc(pr.x, pr.y + 12, pr.r, -1.1, 1.1);
        ctx.lineWidth = 10;
        ctx.strokeStyle = pr.color;
        ctx.stroke();
      } else if (pr.kind === 'groundwave') {
        ctx.fillRect(pr.x - 14, pr.y - 28, 28, 48);
        ctx.fillStyle = '#fecdd3';
        ctx.fillRect(pr.x - 6, pr.y - 22, 12, 38);
      } else {
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 16. Shockwaves & Particles
    for (const sw of G.shockwaves) {
      const t = sw.life / sw.maxLife;
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = t * 0.85;
      ctx.lineWidth = 6 * t + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const pt of G.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.restore();
    }

    // 17. Floating Damage / Feedback text
    for (const fl of G.floats) {
      const t = fl.life / fl.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.font = `800 ${fl.size}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090d16';
      ctx.fillText(fl.text, fl.x + 2, fl.y + 2);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
    }

    ctx.restore();

    // 18. Subtle atmospheric fog / vignette
    const vig = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.36, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(3,6,14,0.58)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, vw, vh);
  }

  function drawParallax(biome) {
    // Far pillars & arches
    const scrollFar = G.camX * 0.22;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let x = -(scrollFar % 280) - 100; x < vw + 280; x += 280) {
      ctx.fillRect(x, 0, 52, vh);
      ctx.beginPath();
      ctx.arc(x + 166, 170, 114, Math.PI, 0);
      ctx.lineWidth = 28;
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.stroke();
    }

    // Biome-specific parallax accents
    if (biome.key === 'process') {
      // Rotating foundry gears!
      const gxOff = G.camX * 0.35;
      for (let i = 0; i < 4; i++) {
        const gx = ((i * 420 - gxOff) % (vw + 500) + vw + 500) % (vw + 500) - 200;
        const gy = 260 + (i % 2) * 140;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(G.time * (i % 2 === 0 ? 0.35 : -0.25));
        ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
        ctx.beginPath();
        ctx.arc(0, 0, 95, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 8; k++) {
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-14, -118, 28, 30);
        }
        ctx.fillStyle = biome.bgBottom;
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (biome.key === 'output') {
      // Vertical stained-glass energy beams
      const bxOff = G.camX * 0.3;
      for (let i = 0; i < 5; i++) {
        const bx = ((i * 330 - bxOff) % (vw + 360) + vw + 360) % (vw + 360) - 100;
        ctx.fillStyle = 'rgba(16, 185, 129, 0.065)';
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 70, 0);
        ctx.lineTo(bx + 150, vh);
        ctx.lineTo(bx + 40, vh);
        ctx.closePath();
        ctx.fill();
      }
    } else if (biome.key === 'feedback') {
      // Massive pulsing background reactor ring
      ctx.save();
      ctx.translate(vw / 2, vh * 0.44);
      ctx.rotate(G.time * 0.25);
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.14)';
      ctx.lineWidth = 12;
      ctx.setLineDash([42, 22]);
      ctx.beginPath();
      ctx.arc(0, 0, 220 + Math.sin(G.time * 2) * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawScrollShrine(sc) {
    const cx = sc.x + sc.w / 2;
    const bob = Math.sin(G.time * 3.5 + sc.bob) * 6;
    const meta = D.COMPONENTS[sc.category] || D.COMPONENTS.input;

    // Pedestal
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(sc.x - 4, sc.y + sc.h - 14, sc.w + 8, 14);
    ctx.fillStyle = sc.used ? '#475569' : meta.color;
    ctx.fillRect(sc.x - 2, sc.y + sc.h - 14, sc.w + 4, 3);

    if (!sc.used) {
      // Vertical glow beam
      const lg = ctx.createLinearGradient(cx, sc.y - 90, cx, sc.y + sc.h);
      lg.addColorStop(0, 'transparent');
      lg.addColorStop(1, meta.color + '44');
      ctx.fillStyle = lg;
      ctx.fillRect(sc.x - 10, sc.y - 90, sc.w + 20, sc.h + 80);

      // Floating glowing scroll
      ctx.save();
      ctx.shadowColor = meta.color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(cx - 11, sc.y + 8 + bob, 22, 26);
      ctx.fillStyle = meta.color;
      ctx.fillRect(cx - 13, sc.y + 5 + bob, 26, 5);
      ctx.fillRect(cx - 13, sc.y + 33 + bob, 26, 5);
      ctx.restore();

      // Prompt when player is close
      const dist = Math.hypot((player.x + player.w / 2) - cx, (player.y + player.h / 2) - (sc.y + 24));
      if (dist < 90) {
        drawPromptBadge(cx, sc.y - 16 + bob, `[E] คัมภีร์${meta.nameTh}`, meta.color);
      }
    }
  }

  function drawPortal(po) {
    const cx = po.x + po.w / 2;
    const cy = po.y + po.h / 2;
    const color = po.unlocked ? '#10b981' : G.biome.accent;

    // Stone Gate Frame
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(po.x - 10, po.y - 10, po.w + 20, po.h + 10);
    ctx.fillStyle = '#334155';
    ctx.fillRect(po.x - 10, po.y - 10, 14, po.h + 10);
    ctx.fillRect(po.x + po.w - 4, po.y - 10, 14, po.h + 10);
    ctx.fillRect(po.x - 14, po.y - 16, po.w + 28, 16);

    // Swirling energy core
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 24;
    const pg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 62);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.45, color);
    pg.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const dist = Math.hypot((player.x + player.w / 2) - cx, (player.y + player.h / 2) - cy);
    if (dist < 120) {
      drawPromptBadge(cx, po.y - 34, po.unlocked ? '[E] วาร์ปสู่ด่านถัดไป' : '[E] ถอดรหัสประตูระบบ', color);
    }
  }

  function drawPromptBadge(x, y, text, color) {
    ctx.save();
    ctx.font = '700 13px "Chakra Petch", sans-serif';
    const w = ctx.measureText(text).width + 20;
    ctx.fillStyle = 'rgba(7, 11, 20, 0.9)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.fillRect(x - w / 2, y - 14, w, 26);
    ctx.strokeRect(x - w / 2, y - 14, w, 26);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 4);
    ctx.restore();
  }

  function drawPlayer(p) {
    // Flowing Scarf behind body
    ctx.save();
    ctx.strokeStyle = p.scarfColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < p.scarf.length - 1; i++) {
      ctx.lineWidth = Math.max(2, 9 - i * 0.85);
      ctx.beginPath();
      ctx.moveTo(p.scarf[i].x, p.scarf[i].y);
      ctx.lineTo(p.scarf[i + 1].x, p.scarf[i + 1].y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    if (p.invuln > 0 && Math.floor(G.time * 18) % 2 === 0 && p.dodgeTimer <= 0) {
      ctx.globalAlpha = 0.45;
    }

    ctx.translate(cx, cy);
    ctx.scale(p.facing, 1);

    // Subtle run lean
    const run = Math.abs(p.vx) > 30 && p.grounded;
    const legSwing = run ? Math.sin(p.animTime * 16) * 7 : 0;
    if (p.dodgeTimer > 0) ctx.rotate(0.45);
    else if (run) ctx.rotate(0.08);

    // Boots / Legs
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-7 + legSwing, 8, 7, 15);
    ctx.fillRect(1 - legSwing, 8, 7, 15);

    // Armored Tunic / Cloak
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-10, -8, 20, 20);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-7, -6, 14, 15);
    // Belt accent
    ctx.fillStyle = G.biome.accent;
    ctx.fillRect(-10, 6, 20, 3);

    // Glowing Headless Flame Head (Iconic Dead Cells vibe!)
    ctx.save();
    ctx.shadowColor = p.scarfColor;
    ctx.shadowBlur = 14;
    ctx.fillStyle = p.scarfColor;
    const flick = Math.sin(G.time * 18) * 2.5;
    ctx.beginPath();
    ctx.arc(0, -16, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7, -18);
    ctx.lineTo(-2, -31 + flick);
    ctx.lineTo(6, -18);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(3, -16, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Parry Shield aura
    if (p.shieldActive) {
      ctx.save();
      ctx.strokeStyle = '#e879f9';
      ctx.shadowColor = '#e879f9';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(14, 0, 26, -1.0, 1.0);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    const cx = e.x + e.w / 2;
    const cy = e.y + e.h / 2;
    const hitFlash = e.flash > 0;

    if (e.type === 'input_slime') {
      ctx.fillStyle = hitFlash ? '#fff' : '#0c4a6e';
      ctx.fillRect(e.x, e.y + 6, e.w, e.h - 6);
      ctx.fillStyle = hitFlash ? '#fff' : e.color;
      ctx.fillRect(e.x + 3, e.y + 2, e.w - 6, e.h - 10);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(e.facing > 0 ? e.x + e.w - 11 : e.x + 5, e.y + 9, 6, 5);
    } else if (e.type === 'process_brute') {
      ctx.fillStyle = hitFlash ? '#fff' : '#29150b';
      ctx.fillRect(e.x, e.y + 6, e.w, e.h - 6);
      ctx.fillStyle = hitFlash ? '#fff' : '#78350f';
      ctx.fillRect(e.x + 4, e.y + 2, e.w - 8, 22);
      // Glowing gear core
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 10, 0, Math.PI * 2);
      ctx.fill();
      // Eye slit
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(e.facing > 0 ? e.x + e.w - 16 : e.x + 6, e.y + 10, 10, 4);
    } else if (e.type === 'output_drone') {
      ctx.save();
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = hitFlash ? '#fff' : '#064e3b';
      ctx.beginPath();
      ctx.moveTo(cx, e.y);
      ctx.lineTo(e.x + e.w, cy);
      ctx.lineTo(cx, e.y + e.h);
      ctx.lineTo(e.x, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = e.telegraph > 0 ? '#facc15' : '#34d399';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // feedback_wraith
      ctx.fillStyle = hitFlash ? '#fff' : '#3b0764';
      ctx.beginPath();
      ctx.moveTo(cx, e.y);
      ctx.lineTo(e.x + e.w, e.y + 16);
      ctx.lineTo(e.x + e.w - 4, e.y + e.h);
      ctx.lineTo(e.x + 4, e.y + e.h);
      ctx.lineTo(e.x, e.y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = e.color;
      ctx.fillRect(e.facing > 0 ? cx + 2 : cx - 10, e.y + 14, 8, 4);
    }

    // Telegraph Exclamation Flash (Dead Cells signature!)
    if (e.telegraph > 0 || e.state === 'telegraph') {
      ctx.save();
      ctx.font = '900 28px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090d16';
      ctx.fillText('!', cx + 2, e.y - 12);
      ctx.fillStyle = '#facc15';
      ctx.fillText('!', cx, e.y - 14);
      ctx.restore();
    }

    // Stun stars
    if (e.stun > 0) {
      ctx.font = '700 13px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.fillText('STUN!', cx, e.y - 16);
    }

    // Enemy HP bar
    if (e.hp < e.maxHp) {
      const bw = e.w + 8;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(cx - bw / 2, e.y - 8, bw, 5);
      ctx.fillStyle = e.color;
      ctx.fillRect(cx - bw / 2, e.y - 8, bw * (e.hp / e.maxHp), 5);
    }
    ctx.restore();
  }

  function drawBoss(b) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    ctx.save();
    ctx.translate(cx, cy);

    // Outer rotating rune ring
    ctx.save();
    ctx.rotate(b.orbitAng);
    ctx.strokeStyle = b.shielded ? '#38bdf8' : b.stunTimer > 0 ? '#facc15' : '#e879f9';
    ctx.lineWidth = 6;
    ctx.setLineDash([24, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Core armored chassis
    ctx.shadowColor = b.stunTimer > 0 ? '#facc15' : '#e879f9';
    ctx.shadowBlur = 28;
    ctx.fillStyle = b.flash > 0 ? '#ffffff' : '#2e1065';
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(44, -18);
    ctx.lineTo(36, 42);
    ctx.lineTo(-36, 42);
    ctx.lineTo(-44, -18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Boss glowing eye
    ctx.fillStyle = b.stunTimer > 0 ? '#facc15' : b.telegraphTimer > 0 ? '#fb7185' : '#f0abfc';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-5, -10, 10, 20);

    // Telegraph !
    if (b.telegraphTimer > 0) {
      ctx.font = '900 38px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.fillText('!', 0, -68);
    }
    ctx.restore();
  }

  // ============================================================
  // HUD UPDATE
  // ============================================================
  function updateHUD() {
    if (!player) return;
    const hpPct = Math.max(0, (player.hp / player.maxHp) * 100);
    document.getElementById('hudHpFill').style.width = `${hpPct}%`;
    document.getElementById('hudHpText').textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    document.getElementById('hudCells').textContent = G.cells;
    document.getElementById('hudBiome').textContent = `${G.biomeIdx + 1}/4 ${G.biome.name}`;
    document.getElementById('hudFlask').textContent = player.flasks;

    const w = D.WEAPONS.find(x => x.id === player.secondaryId) || D.WEAPONS[0];
    document.getElementById('hudSecIcon').textContent = w.icon;
    document.getElementById('hudSecName').textContent = w.name;
    const cdEl = document.getElementById('hudSecCd');
    if (player.secCd > 0.05) {
      cdEl.textContent = player.secCd.toFixed(1);
      cdEl.classList.add('cooling');
    } else {
      cdEl.textContent = 'READY';
      cdEl.classList.remove('cooling');
    }

    document.getElementById('hudStatsIn').textContent = player.inputLv;
    document.getElementById('hudStatsPr').textContent = player.processLv;
    document.getElementById('hudStatsFb').textContent = player.feedbackLv;

    const comboEl = document.getElementById('hudCombo');
    if (G.combo >= 2) {
      comboEl.textContent = `${G.combo} HIT COMBO!`;
      comboEl.classList.remove('hidden');
    } else {
      comboEl.classList.add('hidden');
    }

    // Boss bar
    const bossBar = document.getElementById('bossBarWrap');
    if (G.boss) {
      bossBar.classList.remove('hidden');
      document.getElementById('bossName').textContent = G.boss.name + (G.boss.stunTimer > 0 ? ' [มึนงง ×2!]' : '');
      document.getElementById('bossHpFill').style.width = `${(G.boss.hp / G.boss.maxHp) * 100}%`;
    } else {
      bossBar.classList.add('hidden');
    }

    // Biome banner
    const ban = document.getElementById('biomeBanner');
    if (G.banner.timer > 0) {
      document.getElementById('bannerTitle').textContent = G.banner.text;
      document.getElementById('bannerTitle').style.color = G.banner.color;
      document.getElementById('bannerSub').textContent = G.banner.sub;
      ban.classList.remove('hidden');
    } else {
      ban.classList.add('hidden');
    }
  }

  // ============================================================
  // MAIN FIXED LOOP
  // ============================================================
  let lastT = performance.now();
  function loop(now) {
    const rawDt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (G.mode === 'playing') {
      G.time += rawDt;
      G.runTime += rawDt;
      if (G.banner.timer > 0) G.banner.timer -= rawDt;
      G.shake = Math.max(0, G.shake - rawDt * 34);

      if (G.hitstop > 0) {
        G.hitstop -= rawDt;
      } else {
        updatePlayer(rawDt);
        updateEnemies(rawDt);
        updateBoss(rawDt);
        updateProjectiles(rawDt);
        updateDrops(rawDt);
      }

      // Smooth Camera follow with Dead Cells look-ahead
      const targetCamX = clamp(player.x + player.w / 2 + player.facing * 90 - vw / 2, 0, Math.max(0, G.worldW - vw));
      const targetCamY = clamp(player.y + player.h / 2 - vh * 0.58, 0, Math.max(0, G.worldH - vh));
      G.camX += (targetCamX - G.camX) * Math.min(1, rawDt * 7.5);
      G.camY += (targetCamY - G.camY) * Math.min(1, rawDt * 6.0);
    } else {
      G.time += rawDt * 0.5;
      if (G.mode === 'title') {
        G.camX = Math.sin(G.time * 0.35) * 40 + 40;
        G.camY = clamp(624 - vh * 0.86, 0, Math.max(0, G.worldH - vh));
        if (player && player.scarf) {
          player.scarf[0].x = player.x + player.w / 2 - 5;
          player.scarf[0].y = player.y + 15;
          for (let i = 1; i < player.scarf.length; i++) {
            player.scarf[i].x = player.scarf[i - 1].x - 6;
            player.scarf[i].y = player.scarf[i - 1].y + Math.sin(G.time * 5 + i * 0.7) * 2.5;
          }
        }
      }
    }

    // Clear one-frame key presses
    for (const k in justPressed) delete justPressed[k];

    render();
    if (player && G.mode !== 'title') updateHUD();
    requestAnimationFrame(loop);
  }

  // ============================================================
  // INPUT & UI WIRING
  // ============================================================
  window.addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (!keys[e.code]) justPressed[e.code] = true;
    keys[e.code] = true;

    if (e.code === 'Tab') {
      if (G.mode === 'playing') openCodex();
      else if (G.mode === 'codex') closeCodex();
    }
    if (e.code === 'Escape') {
      if (G.mode === 'codex') closeCodex();
      else if (G.mode === 'playing') { G.mode = 'paused'; document.getElementById('pauseModal').classList.remove('hidden'); }
      else if (G.mode === 'paused') { G.mode = 'playing'; document.getElementById('pauseModal').classList.add('hidden'); }
    }
    if (e.code === 'KeyM') {
      const m = SFX.toggleMute();
      document.getElementById('btnMute').textContent = m ? '🔇' : '🔊';
    }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  canvas.addEventListener('mousedown', e => {
    if (G.mode !== 'playing') return;
    if (e.button === 0) justPressed['MouseLeft'] = true;
    if (e.button === 2) justPressed['MouseRight'] = true;
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // Touch buttons support
  const bindHold = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); touch[key] = true; });
    el.addEventListener('pointerup', () => touch[key] = false);
    el.addEventListener('pointercancel', () => touch[key] = false);
    el.addEventListener('pointerleave', () => touch[key] = false);
  };
  const bindTap = (id, code) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); justPressed[code] = true; keys[code] = true; });
    el.addEventListener('pointerup', () => keys[code] = false);
  };
  bindHold('tcLeft', 'left');
  bindHold('tcRight', 'right');
  bindTap('tcJump', 'Space');
  bindTap('tcAtk', 'KeyJ');
  bindTap('tcRoll', 'ShiftLeft');
  bindTap('tcSec', 'KeyU');
  bindTap('tcUse', 'KeyE');

  // Menu & Modal buttons
  document.getElementById('btnStartNormal').onclick = () => startNewRun('normal');
  document.getElementById('btnStartHard').onclick = () => startNewRun('hard');
  document.getElementById('btnOpenCodexTitle').onclick = openCodex;
  document.getElementById('btnOpenCodexHud').onclick = openCodex;
  document.getElementById('btnCloseCodex').onclick = closeCodex;
  document.getElementById('btnNextBiome').onclick = enterNextBiome;
  document.getElementById('btnResume').onclick = () => { G.mode = 'playing'; document.getElementById('pauseModal').classList.add('hidden'); };
  document.getElementById('btnRestartPause').onclick = () => { document.getElementById('pauseModal').classList.add('hidden'); startNewRun(G.difficulty); };
  document.getElementById('btnRetry').onclick = () => startNewRun(G.difficulty);
  document.getElementById('btnBackTitle').onclick = () => {
    document.getElementById('endModal').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('titleScreen').classList.remove('hidden');
    G.mode = 'title';
  };
  document.getElementById('btnMute').onclick = () => {
    const m = SFX.toggleMute();
    document.getElementById('btnMute').textContent = m ? '🔇' : '🔊';
  };

  // Start animated title backdrop
  buildBiomePreview();
  function buildBiomePreview() {
    player = makePlayer();
    G.biome = D.BIOMES[0];
    G.solids = [{ x: 0, y: 624, w: 1600, h: 144 }];
    G.torches = [{ x: 240, y: 470, phase: 0 }, { x: 640, y: 470, phase: 2 }, { x: 1040, y: 470, phase: 4 }];
    G.chains = [{ x: 180, len: 180, sway: 0 }, { x: 520, len: 240, sway: 1 }, { x: 900, len: 150, sway: 2 }];
    player.x = 340; player.y = 578; resetScarf();
  }

  requestAnimationFrame(loop);
})();
