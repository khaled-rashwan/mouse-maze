(() => {
  const canvas = document.getElementById("maze-canvas");
  const ctx = canvas.getContext("2d");

  const coinsDisplay = document.getElementById("coins-display");
  const levelDisplay = document.getElementById("level-display");
  const timerDisplay = document.getElementById("timer-display");
  const bestDisplay = document.getElementById("best-display");
  const heartIcons = Array.from(document.querySelectorAll("#hearts-display .heart"));
  const diffButtons = Array.from(document.querySelectorAll(".diff-btn"));
  const skinButtons = Array.from(document.querySelectorAll(".skin-btn"));
  const modeButtons = Array.from(document.querySelectorAll(".mode-btn"));
  const weaponButtons = Array.from(document.querySelectorAll(".weapon-btn"));
  const skinGroup = document.getElementById("skin-group");
  const weaponGroup = document.getElementById("weapon-group");
  const restartBtn = document.getElementById("restart-btn");
  const newMazeBtn = document.getElementById("new-maze-btn");
  const winOverlay = document.getElementById("win-overlay");
  const winSummary = document.getElementById("win-summary");
  const nextLevelBtn = document.getElementById("next-level-btn");
  const replayBtn = document.getElementById("replay-btn");
  const loginOverlay = document.getElementById("login-overlay");
  const loginForm = document.getElementById("login-form");
  const loginNameInput = document.getElementById("login-name");
  const loginCodeInput = document.getElementById("login-code");
  const loginError = document.getElementById("login-error");
  const playerBadge = document.getElementById("player-badge");
  const adminCmdForm = document.getElementById("admin-cmd-form");
  const adminCmdInput = document.getElementById("admin-cmd-input");

  const DIFFICULTY_SIZES = {
    easy: 9,
    medium: 14,
    hard: 20,
  };

  const SKIN_ORDER = [
    "orb",
    "fire",
    "cyber",
    "storm",
    "shadow",
    "toxic",
    "solar",
    "vampire",
    "cosmic",
  ];

  const SKIN_PRICES = {
    orb: 0,
    fire: 0,
    cyber: 0,
    storm: 50,
    shadow: 100,
    toxic: 150,
    solar: 200,
    vampire: 250,
    cosmic: 300,
  };

  const WEAPON_PRICES = {
    knife: 0,
    axe: 50,
    gun: 100,
  };

  function loadUnlockedSkins() {
    const base = new Set(["orb", "fire", "cyber"]);
    if (localStorage.getItem("mouse-maze-storm-unlocked") === "true") {
      base.add("storm");
    }
    try {
      const saved = JSON.parse(localStorage.getItem("mouse-maze-unlocked-skins") || "[]");
      for (const s of saved) {
        if (s in SKIN_PRICES) base.add(s);
      }
    } catch {}
    return base;
  }

  const state = {
    level: 1,
    difficulty: "medium",
    mode: "2d",
    skin: localStorage.getItem("mouse-maze-skin") || "orb",
    unlockedSkins: loadUnlockedSkins(),
    weapon: "knife",
    unlockedWeapons: new Set(["knife"]),
    weaponSwingUntil: 0,
    cols: 14,
    rows: 14,
    cellSize: 0,
    wallThickness: 4,
    grid: [],
    player: {
      x: 0,
      y: 0,
      radius: 10,
      angle: 0,
      speed: 260,
      hp: 3,
      invulnUntil: 0,
    },
    power: {
      activeUntil: 0,
      cooldownUntil: 0,
      cooldownDuration: 6000,
    },
    coins: 3,
    zombies: [],
    projectiles: [],
    bolts: [],
    acidPools: [],
    particles: [],
    rings: [],
    hitFlashUntil: 0,
    pointer: {
      x: 0,
      y: 0,
      active: false,
      locked: false,
    },
    goal: {
      col: 0,
      row: 0,
      x: 0,
      y: 0,
      radius: 12,
    },
    started: false,
    won: false,
    elapsed: 0,
    lastFrame: performance.now(),
  };

  function getBestKey() {
    return `mouse-maze-best-${state.difficulty}-lvl-${state.level}`;
  }

  function loadBestTime() {
    const saved = localStorage.getItem(getBestKey());
    bestDisplay.textContent = saved ? `${Number(saved).toFixed(1)}s` : "—";
  }

  function saveBestTime(seconds) {
    const key = getBestKey();
    const prev = localStorage.getItem(key);
    if (!prev || seconds < Number(prev)) {
      localStorage.setItem(key, seconds.toFixed(2));
      loadBestTime();
    }
  }

  function createGrid(cols, rows) {
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push({
          c,
          r,
          visited: false,
          walls: { top: true, right: true, bottom: true, left: true },
        });
      }
      grid.push(row);
    }
    return grid;
  }

  /**
   * Generates a perfect maze using iterative recursive backtracking
   * so every cell is reachable from the start cell.
   */
  function generateMaze(cols, rows) {
    const grid = createGrid(cols, rows);
    const stack = [];
    const start = grid[0][0];
    start.visited = true;
    stack.push(start);

    const directions = [
      { dc: 0, dr: -1, wall: "top", opposite: "bottom" },
      { dc: 1, dr: 0, wall: "right", opposite: "left" },
      { dc: 0, dr: 1, wall: "bottom", opposite: "top" },
      { dc: -1, dr: 0, wall: "left", opposite: "right" },
    ];

    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const neighbors = [];

      for (const dir of directions) {
        const nc = current.c + dir.dc;
        const nr = current.r + dir.dr;
        if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && !grid[nr][nc].visited) {
          neighbors.push({ cell: grid[nr][nc], dir });
        }
      }

      if (neighbors.length === 0) {
        stack.pop();
      } else {
        const pick = neighbors[Math.floor(Math.random() * neighbors.length)];
        current.walls[pick.dir.wall] = false;
        pick.cell.walls[pick.dir.opposite] = false;
        pick.cell.visited = true;
        stack.push(pick.cell);
      }
    }

    return grid;
  }

  function setupLevel(regenerate = true, preserveCoins = false) {
    const baseSize = DIFFICULTY_SIZES[state.difficulty];
    const size = Math.min(28, baseSize + (state.level - 1) * 2);

    state.cols = size;
    state.rows = size;
    state.cellSize = canvas.width / size;
    state.wallThickness = Math.max(2.5, Math.min(5, state.cellSize * 0.14));

    if (regenerate || state.grid.length === 0) {
      state.grid = generateMaze(state.cols, state.rows);
    }

    resetPlayer(preserveCoins);
  }

  function resetPlayer(preserveCoins = false) {
    const cs = state.cellSize;
    state.player.radius = Math.max(5, cs * 0.27);
    state.player.speed = Math.max(180, cs * 6.5);
    state.player.x = cs * 0.5;
    state.player.y = cs * 0.5;
    state.player.angle = 0;
    state.player.hp = 3;
    state.player.invulnUntil = 0;

    state.power.activeUntil = 0;
    state.power.cooldownUntil = 0;
    if (!preserveCoins) {
      state.coins = 3;
    }
    state.projectiles = [];
    state.bolts = [];
    state.acidPools = [];
    state.particles = [];
    state.rings = [];
    state.hitFlashUntil = 0;

    state.pointer.x = state.player.x;
    state.pointer.y = state.player.y;
    state.pointer.active = false;

    state.goal.col = state.cols - 1;
    state.goal.row = state.rows - 1;
    state.goal.x = (state.goal.col + 0.5) * cs;
    state.goal.y = (state.goal.row + 0.5) * cs;
    state.goal.radius = Math.max(7, cs * 0.32);

    state.started = false;
    state.won = false;
    state.elapsed = 0;

    levelDisplay.textContent = String(state.level);
    timerDisplay.textContent = "0.0s";
    winOverlay.classList.add("hidden");
    updateHeartsUI();
    updateCoinsUI();
    spawnZombies();
    loadBestTime();
  }

  function updateHeartsUI() {
    heartIcons.forEach((icon, idx) => {
      icon.classList.toggle("lost", idx >= state.player.hp);
    });
  }

  function updateCoinsUI() {
    coinsDisplay.textContent = String(state.coins);
    for (const btn of skinButtons) {
      const s = btn.dataset.skin;
      const unlocked = state.unlockedSkins.has(s);
      const price = SKIN_PRICES[s] || 0;
      btn.classList.toggle("locked", !unlocked);
      btn.classList.toggle("can-buy", !unlocked && state.coins >= price);
    }
    for (const btn of weaponButtons) {
      const w = btn.dataset.weapon;
      const unlocked = state.unlockedWeapons.has(w);
      const price = WEAPON_PRICES[w] || 0;
      btn.classList.toggle("locked", !unlocked);
      btn.classList.toggle("can-buy", !unlocked && state.coins >= price);
      btn.classList.toggle("active", state.weapon === w);
    }
  }

  function spawnZombies() {
    const cs = state.cellSize;
    const baseCount =
      state.difficulty === "easy" ? 2 : state.difficulty === "medium" ? 4 : 6;
    const count = Math.min(
      Math.floor(state.cols * state.rows * 0.12),
      baseCount + Math.floor((state.level - 1) * 0.8)
    );
    const speedMult =
      state.difficulty === "easy" ? 0.34 : state.difficulty === "medium" ? 0.42 : 0.5;

    const candidates = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        if (c + r >= 4 && !(c === state.cols - 1 && r === state.rows - 1)) {
          candidates.push({ c, r });
        }
      }
    }

    // Shuffle candidates
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }

    state.zombies = [];
    const bigCount = Math.min(candidates.length, 4 + Math.floor((state.level - 1) / 2));
    const totalToSpawn = Math.min(count + bigCount, candidates.length);
    for (let i = 0; i < totalToSpawn; i++) {
      const cell = candidates[i];
      const isBig = i < bigCount;
      const dirs = getOpenDirections(cell.c, cell.r);
      const dir = dirs[Math.floor(Math.random() * dirs.length)] || { dc: 0, dr: 0 };
      state.zombies.push({
        isBig,
        spawnCol: cell.c,
        spawnRow: cell.r,
        col: cell.c,
        row: cell.r,
        targetCol: cell.c + dir.dc,
        targetRow: cell.r + dir.dr,
        x: (cell.c + 0.5) * cs,
        y: (cell.r + 0.5) * cs,
        dirX: dir.dc,
        dirY: dir.dr,
        radius: isBig ? Math.max(7, cs * 0.36) : Math.max(4.5, cs * 0.24),
        speed: Math.max(65, state.player.speed * speedMult * (isBig ? 0.85 : 1)),
        frozenUntil: 0,
        partyUntil: 0,
        dead: false,
        wobble: Math.random() * Math.PI * 2,
      });
    }
  }

  function getOpenDirections(col, row) {
    const cell = state.grid[row]?.[col];
    if (!cell) return [];
    const dirs = [];
    if (!cell.walls.top && row > 0) dirs.push({ dc: 0, dr: -1 });
    if (!cell.walls.right && col < state.cols - 1) dirs.push({ dc: 1, dr: 0 });
    if (!cell.walls.bottom && row < state.rows - 1) dirs.push({ dc: 0, dr: 1 });
    if (!cell.walls.left && col > 0) dirs.push({ dc: -1, dr: 0 });
    return dirs;
  }

  function spawnParticles(x, y, color, count, maxSpeed = 140) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * maxSpeed;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function findNearestZombie(now) {
    let best = null;
    let bestDist = Infinity;
    for (const z of state.zombies) {
      if (z.dead) continue;
      if (state.skin === "orb" && now < z.frozenUntil) continue;
      const d = Math.hypot(z.x - state.player.x, z.y - state.player.y);
      if (d < bestDist) {
        bestDist = d;
        best = z;
      }
    }
    return best;
  }

  function handleZombieKill(z) {
    if (z.isBig) {
      z.dead = true;
      state.coins += 5;
      updateCoinsUI();
      spawnParticles(z.x, z.y, "#facc15", 22, 190);
      spawnParticles(z.x, z.y, "#ef4444", 16, 150);
    } else {
      respawnZombieAtStart(z);
    }
  }

  function respawnZombieAtStart(z) {
    const cs = state.cellSize;
    const dirs = getOpenDirections(0, 0);
    const dir = dirs[Math.floor(Math.random() * dirs.length)] || { dc: 0, dr: 0 };
    z.col = 0;
    z.row = 0;
    z.targetCol = dir.dc;
    z.targetRow = dir.dr;
    z.dirX = dir.dc;
    z.dirY = dir.dr;
    z.x = 0.5 * cs;
    z.y = 0.5 * cs;
    z.frozenUntil = 0;
    z.partyUntil = 0;
    spawnParticles(z.x, z.y, "#84cc16", 12, 90);
  }

  function activate3DWeapon(now) {
    if (!state.started) state.started = true;
    const w = state.weapon;
    const cd = w === "knife" ? 400 : w === "axe" ? 700 : 500;
    state.power.cooldownDuration = cd;
    state.power.cooldownUntil = now + cd;
    state.weaponSwingUntil = now + 220;

    const px = state.player.x;
    const py = state.player.y;
    const pa = state.player.angle;
    const cs = state.cellSize;

    if (w === "knife" || w === "axe") {
      const range = w === "knife" ? cs * 1.45 : cs * 2.1;
      const maxArc = w === "knife" ? 0.75 : 1.35;
      let hitAny = false;
      for (const z of state.zombies) {
        if (z.dead) continue;
        const dx = z.x - px;
        const dy = z.y - py;
        const d = Math.hypot(dx, dy);
        if (d > range + z.radius) continue;
        let diff = Math.atan2(dy, dx) - pa;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= maxArc) {
          spawnParticles(z.x, z.y, w === "axe" ? "#f97316" : "#e2e8f0", 16, 150);
          handleZombieKill(z);
          hitAny = true;
          if (w === "knife") break;
        }
      }
      if (hitAny) updateCoinsUI();
    } else if (w === "gun") {
      const maxRange = cs * 7;
      let bestZ = null;
      let bestDist = Infinity;
      for (const z of state.zombies) {
        if (z.dead) continue;
        const dx = z.x - px;
        const dy = z.y - py;
        const d = Math.hypot(dx, dy);
        if (d > maxRange) continue;
        let diff = Math.atan2(dy, dx) - pa;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= 0.25 && d < bestDist) {
          bestDist = d;
          bestZ = z;
        }
      }
      if (bestZ) {
        spawnParticles(bestZ.x, bestZ.y, "#facc15", 20, 170);
        handleZombieKill(bestZ);
        updateCoinsUI();
      }
    }
  }

  function activatePower(now) {
    if (state.won) return;
    if (now < state.power.cooldownUntil) return;
    if (state.mode === "3d") {
      activate3DWeapon(now);
      return;
    }
    if (state.coins <= 0) return;
    if (!state.started) {
      state.started = true;
    }

    if (state.skin === "storm") {
      // Storm: chain lightning (3 targets)
      const candidates = state.zombies.filter((z) => !z.dead);
      if (candidates.length === 0) return;

      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 2600;
      state.power.cooldownUntil = now + state.power.cooldownDuration;

      const chain = [];
      let curX = state.player.x;
      let curY = state.player.y;
      const hitSet = new Set();

      for (let k = 0; k < 3; k++) {
        let best = null;
        let bestD = Infinity;
        for (const z of candidates) {
          if (hitSet.has(z)) continue;
          const d = Math.hypot(z.x - curX, z.y - curY);
          if (d < bestD) {
            bestD = d;
            best = z;
          }
        }
        if (!best) break;
        hitSet.add(best);
        chain.push({ fromX: curX, fromY: curY, toX: best.x, toY: best.y, z: best });
        curX = best.x;
        curY = best.y;
      }

      for (const seg of chain) {
        const pts = [{ x: seg.fromX, y: seg.fromY }];
        const steps = 4;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          pts.push({
            x: seg.fromX + (seg.toX - seg.fromX) * t + (Math.random() - 0.5) * 18,
            y: seg.fromY + (seg.toY - seg.fromY) * t + (Math.random() - 0.5) * 18,
          });
        }
        pts.push({ x: seg.toX, y: seg.toY });
        state.bolts.push({
          points: pts,
          life: 0.28,
          maxLife: 0.28,
          color: "#fef08a",
        });

        spawnParticles(seg.toX, seg.toY, "#facc15", 16, 170);
        spawnParticles(seg.toX, seg.toY, "#38bdf8", 10, 120);
        handleZombieKill(seg.z);
      }
      updateCoinsUI();
    } else if (state.skin === "cosmic") {
      // Cosmic Prism: Time-freeze + 3s invuln + 8-target Meteor Storm
      const candidates = state.zombies.filter((z) => !z.dead);
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 3500;
      state.power.cooldownUntil = now + state.power.cooldownDuration;
      state.player.invulnUntil = Math.max(state.player.invulnUntil, now + 3000);

      state.rings.push({
        x: state.player.x,
        y: state.player.y,
        r: state.player.radius,
        maxR: state.cellSize * 4.5,
        color: "#f472b6",
        life: 0.55,
        maxLife: 0.55,
      });

      for (const z of candidates) {
        z.frozenUntil = Math.max(z.frozenUntil, now + 3000);
      }

      const sorted = [...candidates].sort(
        (a, b) =>
          Math.hypot(a.x - state.player.x, a.y - state.player.y) -
          Math.hypot(b.x - state.player.x, b.y - state.player.y)
      );
      const targets = sorted.slice(0, 8);
      const prismColors = ["#f472b6", "#facc15", "#4ade80", "#38bdf8", "#a855f7"];

      for (const z of targets) {
        state.bolts.push({
          points: [
            { x: z.x + (Math.random() - 0.5) * 40, y: z.y - state.cellSize * 3 },
            { x: z.x, y: z.y },
          ],
          life: 0.35,
          maxLife: 0.35,
          color: prismColors[Math.floor(Math.random() * prismColors.length)],
        });
        state.rings.push({
          x: z.x,
          y: z.y,
          r: 4,
          maxR: state.cellSize * 1.4,
          color: "#a855f7",
          life: 0.35,
          maxLife: 0.35,
        });
        for (const c of prismColors) spawnParticles(z.x, z.y, c, 5, 160);
        handleZombieKill(z);
      }
      updateCoinsUI();
    } else if (state.skin === "shadow") {
      // Shadow Phantom: 4s ghost cloak + speed boost + touch-assassinate
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 4800;
      state.power.activeUntil = now + 4000;
      state.power.cooldownUntil = now + 4800;
      state.rings.push({
        x: state.player.x,
        y: state.player.y,
        r: state.player.radius,
        maxR: state.cellSize * 2.2,
        color: "#8b5cf6",
        life: 0.45,
        maxLife: 0.45,
      });
      spawnParticles(state.player.x, state.player.y, "#8b5cf6", 22, 160);
    } else if (state.skin === "toxic") {
      // Toxic Slime: massive 7s acid pool + 4 homing toxic blobs
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 4500;
      state.power.cooldownUntil = now + 4500;
      state.acidPools.push({
        x: state.player.x,
        y: state.player.y,
        radius: state.cellSize * 3.0,
        life: 7,
        maxLife: 7,
      });
      spawnParticles(state.player.x, state.player.y, "#4ade80", 22, 140);

      const candidates = state.zombies
        .filter((z) => !z.dead)
        .sort(
          (a, b) =>
            Math.hypot(a.x - state.player.x, a.y - state.player.y) -
            Math.hypot(b.x - state.player.x, b.y - state.player.y)
        )
        .slice(0, 4);
      for (const target of candidates) {
        const dx = target.x - state.player.x;
        const dy = target.y - state.player.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const speed = 380;
        state.projectiles.push({
          x: state.player.x,
          y: state.player.y,
          vx: (dx / dist) * speed,
          vy: (dy / dist) * speed,
          speed,
          radius: Math.max(5, state.player.radius * 0.6),
          type: "toxic",
          color: "#4ade80",
          target,
        });
      }
    } else if (state.skin === "solar") {
      // Solar Nova: heals 2 hearts + freezes all zombies 5s + incinerates nearby zombies
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 6000;
      state.power.cooldownUntil = now + 6000;
      if (state.player.hp < 3) {
        state.player.hp = Math.min(3, state.player.hp + 2);
        updateHeartsUI();
      }
      state.rings.push({
        x: state.player.x,
        y: state.player.y,
        r: state.player.radius,
        maxR: canvas.width * 0.9,
        color: "#fde047",
        life: 0.6,
        maxLife: 0.6,
      });
      spawnParticles(state.player.x, state.player.y, "#fef08a", 30, 220);
      const blastRadius = state.cellSize * 5;
      for (const z of state.zombies) {
        if (z.dead) continue;
        const d = Math.hypot(z.x - state.player.x, z.y - state.player.y);
        if (d <= blastRadius) {
          spawnParticles(z.x, z.y, "#f97316", 16, 150);
          handleZombieKill(z);
        } else if (proj.type === "toxic") {
          spawnParticles(t.x, t.y, "#4ade80", 20, 160);
          spawnParticles(t.x, t.y, "#a3e635", 10, 110);
          state.acidPools.push({
            x: t.x,
            y: t.y,
            radius: state.cellSize * 1.5,
            life: 4.5,
            maxLife: 4.5,
          });
          handleZombieKill(t);
        } else {
          z.frozenUntil = Math.max(z.frozenUntil, now + 5000);
          spawnParticles(z.x, z.y, "#fde047", 8, 90);
        }
      }
    } else if (state.skin === "vampire") {
      // Vampire Lord: Blood Bat Swarm (up to 4 homing bats) + 1.5s blood-shield
      const candidates = state.zombies
        .filter((z) => !z.dead)
        .sort(
          (a, b) =>
            Math.hypot(a.x - state.player.x, a.y - state.player.y) -
            Math.hypot(b.x - state.player.x, b.y - state.player.y)
        )
        .slice(0, 4);
      if (candidates.length === 0) return;

      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 3000;
      state.power.cooldownUntil = now + state.power.cooldownDuration;
      state.player.invulnUntil = Math.max(state.player.invulnUntil, now + 1500);

      for (const target of candidates) {
        const dx = target.x - state.player.x;
        const dy = target.y - state.player.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const speed = 480;
        state.projectiles.push({
          x: state.player.x,
          y: state.player.y,
          vx: (dx / dist) * speed,
          vy: (dy / dist) * speed,
          speed,
          radius: Math.max(4.5, state.player.radius * 0.58),
          type: "vampire",
          color: "#dc2626",
          target,
        });
      }
      spawnParticles(state.player.x, state.player.y, "#ef4444", 16, 140);
    } else if (state.skin === "fire" || state.skin === "orb") {
      const target = findNearestZombie(now);
      if (!target) return;

      state.coins -= 1;
      updateCoinsUI();

      const pType = state.skin === "fire" ? "fire" : "ice";
      state.power.cooldownDuration = 2200;
      state.power.cooldownUntil = now + state.power.cooldownDuration;

      const dx = target.x - state.player.x;
      const dy = target.y - state.player.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const speed = 460;

      state.projectiles.push({
        x: state.player.x,
        y: state.player.y,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        speed,
        radius: Math.max(4, state.player.radius * 0.55),
        type: pType,
        color: pType === "fire" ? "#f97316" : "#38bdf8",
        target,
      });
      spawnParticles(
        state.player.x,
        state.player.y,
        pType === "fire" ? "#fb923c" : "#7dd3fc",
        10,
        110
      );
    } else {
      // Cyber Bot (purple/pink): opens a party circle; ALL zombies dance & don't kill for 2s
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 5500;
      state.power.cooldownUntil = now + 5500;
      state.rings.push({
        x: state.player.x,
        y: state.player.y,
        r: state.player.radius,
        maxR: canvas.width * 0.85,
        color: "#ec4899",
        life: 0.55,
        maxLife: 0.55,
      });
      const partyColors = ["#ec4899", "#a855f7", "#facc15", "#22d3ee"];
      for (const c of partyColors) {
        spawnParticles(state.player.x, state.player.y, c, 7, 170);
      }
      for (const z of state.zombies) {
        if (z.dead) continue;
        z.partyUntil = now + 2000;
        for (const c of partyColors) {
          spawnParticles(z.x, z.y, c, 4, 90);
        }
      }
    }
  }

  /**
   * Resolves circle collision against the walls of nearby maze cells
   * along a single axis so the player slides smoothly along walls.
   */
  function resolveCollisions() {
    const cs = state.cellSize;
    const r = state.player.radius;
    const halfWall = state.wallThickness * 0.5;
    const pad = r + halfWall;

    const minCol = Math.max(0, Math.floor((state.player.x - pad) / cs));
    const maxCol = Math.min(state.cols - 1, Math.floor((state.player.x + pad) / cs));
    const minRow = Math.max(0, Math.floor((state.player.y - pad) / cs));
    const maxRow = Math.min(state.rows - 1, Math.floor((state.player.y + pad) / cs));

    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        const cell = state.grid[row][col];
        const x0 = col * cs;
        const y0 = row * cs;
        const x1 = x0 + cs;
        const y1 = y0 + cs;

        if (cell.walls.top) {
          pushCircleOutOfSegment(x0, y0, x1, y0, pad);
        }
        if (cell.walls.bottom) {
          pushCircleOutOfSegment(x0, y1, x1, y1, pad);
        }
        if (cell.walls.left) {
          pushCircleOutOfSegment(x0, y0, x0, y1, pad);
        }
        if (cell.walls.right) {
          pushCircleOutOfSegment(x1, y0, x1, y1, pad);
        }
      }
    }

    // Keep inside canvas bounds
    state.player.x = Math.max(pad, Math.min(canvas.width - pad, state.player.x));
    state.player.y = Math.max(pad, Math.min(canvas.height - pad, state.player.y));
  }

  function pushCircleOutOfSegment(ax, ay, bx, by, minDist) {
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq === 0) return;

    const t = Math.max(
      0,
      Math.min(1, ((state.player.x - ax) * abx + (state.player.y - ay) * aby) / abLenSq)
    );
    const closestX = ax + t * abx;
    const closestY = ay + t * aby;

    const dx = state.player.x - closestX;
    const dy = state.player.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const overlap = minDist - dist;
        state.player.x += (dx / dist) * overlap;
        state.player.y += (dy / dist) * overlap;
      } else {
        state.player.y += minDist;
      }
    }
  }

  const keysPressed = new Set();
  function handleKeyDown3D(e) {
    keysPressed.add(e.code);
    if (e.key) keysPressed.add(e.key.toLowerCase());
    if (
      state.mode === "3d" &&
      state.loggedIn &&
      document.activeElement !== adminCmdInput &&
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "KeyI", "KeyJ", "KeyK", "KeyL"].includes(e.code)
    ) {
      e.preventDefault();
    }
  }
  function handleKeyUp3D(e) {
    keysPressed.delete(e.code);
    if (e.key) keysPressed.delete(e.key.toLowerCase());
  }
  document.addEventListener("keydown", handleKeyDown3D, { capture: true });
  document.addEventListener("keyup", handleKeyUp3D, { capture: true });
  window.addEventListener("blur", () => keysPressed.clear());

  function movePlayer(dt, now) {
    if (state.mode === "3d") {
      if (state.won) return;
      let fwd = 0;
      let strafe = 0;
      if (keysPressed.has("ArrowUp") || keysPressed.has("KeyW") || keysPressed.has("w") || keysPressed.has("KeyI") || keysPressed.has("i")) fwd += 1;
      if (keysPressed.has("ArrowDown") || keysPressed.has("KeyS") || keysPressed.has("s") || keysPressed.has("KeyK") || keysPressed.has("k")) fwd -= 1;
      if (keysPressed.has("ArrowLeft") || keysPressed.has("KeyA") || keysPressed.has("a") || keysPressed.has("KeyJ") || keysPressed.has("j")) strafe -= 1;
      if (keysPressed.has("ArrowRight") || keysPressed.has("KeyD") || keysPressed.has("d") || keysPressed.has("KeyL") || keysPressed.has("l")) strafe += 1;

      if (fwd !== 0 || strafe !== 0) {
        if (!state.started) state.started = true;
        const len = Math.hypot(fwd, strafe);
        const nf = fwd / len;
        const ns = strafe / len;
        const moveDist = state.player.speed * 0.72 * dt;
        const cos = Math.cos(state.player.angle);
        const sin = Math.sin(state.player.angle);
        const vx = (cos * nf - sin * ns) * moveDist;
        const vy = (sin * nf + cos * ns) * moveDist;
        const maxSubStep = Math.max(2, state.player.radius * 0.45);
        const steps = Math.max(1, Math.ceil(moveDist / maxSubStep));
        const stepX = vx / steps;
        const stepY = vy / steps;
        for (let i = 0; i < steps; i++) {
          state.player.x += stepX;
          resolveCollisions();
          state.player.y += stepY;
          resolveCollisions();
        }
        checkWin();
      }
      return;
    }

    if (state.won || !state.pointer.active) return;

    const dx = state.pointer.x - state.player.x;
    const dy = state.pointer.y - state.player.y;
    const dist = Math.hypot(dx, dy);

    if (dist >= 1.5) {
      if (!state.started) {
        state.started = true;
      }

      state.player.angle = Math.atan2(dy, dx);

      const speedBoost =
        state.skin === "shadow" && now < state.power.activeUntil ? 1.55 : 1;
      const maxStep = state.pointer.locked
        ? dist
        : state.player.speed * speedBoost * dt;
      const moveDist = Math.min(dist, maxStep);
      const vx = (dx / dist) * moveDist;
      const vy = (dy / dist) * moveDist;

      // Sub-step movement so fast frames never tunnel through thin walls
      const maxSubStep = Math.max(2, state.player.radius * 0.45);
      const steps = Math.max(1, Math.ceil(moveDist / maxSubStep));
      const stepX = vx / steps;
      const stepY = vy / steps;

      for (let i = 0; i < steps; i++) {
        state.player.x += stepX;
        resolveCollisions();
        state.player.y += stepY;
        resolveCollisions();
      }
    }

    // Keep the locked virtual cursor inside the track with the character
    if (state.pointer.locked) {
      state.pointer.x = state.player.x;
      state.pointer.y = state.player.y;
    }

    const goalDist = Math.hypot(
      state.player.x - state.goal.x,
      state.player.y - state.goal.y
    );
    if (goalDist <= state.player.radius + state.goal.radius * 0.7) {
      handleWin();
    }
  }

  function checkWin() {
    if (state.won || !state.goal) return;
    const goalDist = Math.hypot(
      state.player.x - state.goal.x,
      state.player.y - state.goal.y
    );
    if (goalDist <= state.player.radius + state.goal.radius * 0.7) {
      handleWin();
    }
  }

  function updateZombies(dt, now) {
    if (state.won) return;
    const cs = state.cellSize;

    for (const z of state.zombies) {
      if (z.dead || now < z.frozenUntil) continue;

      if (now < z.partyUntil) {
        // Party mode: zombies dance in place and cannot hurt the player
        if (Math.random() < 0.12) {
          const partyColors = ["#ec4899", "#a855f7", "#facc15", "#22d3ee"];
          spawnParticles(
            z.x,
            z.y,
            partyColors[Math.floor(Math.random() * partyColors.length)],
            2,
            70
          );
        }
        continue;
      }

      const tx = (z.targetCol + 0.5) * cs;
      const ty = (z.targetRow + 0.5) * cs;
      const dx = tx - z.x;
      const dy = ty - z.y;
      const dist = Math.hypot(dx, dy);
      const step = z.speed * dt;

      if (dist <= step) {
        z.x = tx;
        z.y = ty;
        z.col = z.targetCol;
        z.row = z.targetRow;

        const dirs = getOpenDirections(z.col, z.row);
        const nonReverse = dirs.filter(
          (d) => !(d.dc === -z.dirX && d.dr === -z.dirY)
        );
        const choices = nonReverse.length > 0 ? nonReverse : dirs;
        if (choices.length > 0) {
          let pick = choices[Math.floor(Math.random() * choices.length)];

          // When the player is moving and nearby, 55% chance to steer toward player
          if (state.started && choices.length > 1 && Math.random() < 0.55) {
            const pCol = Math.floor(state.player.x / cs);
            const pRow = Math.floor(state.player.y / cs);
            const distToPlayer = Math.abs(pCol - z.col) + Math.abs(pRow - z.row);
            if (distToPlayer <= 7) {
              choices.sort((a, b) => {
                const da = Math.abs(z.col + a.dc - pCol) + Math.abs(z.row + a.dr - pRow);
                const db = Math.abs(z.col + b.dc - pCol) + Math.abs(z.row + b.dr - pRow);
                return da - db;
              });
              pick = choices[0];
            }
          }

          z.dirX = pick.dc;
          z.dirY = pick.dr;
          z.targetCol = z.col + pick.dc;
          z.targetRow = z.row + pick.dr;
        }
      } else {
        z.x += (dx / dist) * step;
        z.y += (dy / dist) * step;
      }

      // Check collision with player only after player starts moving
      if (!state.started) continue;
      const pDist = Math.hypot(z.x - state.player.x, z.y - state.player.y);
      if (pDist < z.radius + state.player.radius * 0.85) {
        const phased = state.skin === "shadow" && now < state.power.activeUntil;
        if (phased) {
          spawnParticles(z.x, z.y, "#8b5cf6", 18, 160);
          handleZombieKill(z);
        } else if (now >= state.player.invulnUntil) {
          const dmg = z.isBig ? 2 : 1;
          state.player.hp = Math.max(0, state.player.hp - dmg);
          state.player.invulnUntil = now + 1500;
          state.hitFlashUntil = now + 260;
          updateHeartsUI();
          spawnParticles(state.player.x, state.player.y, "#ef4444", z.isBig ? 26 : 16, 160);
          if (state.player.hp <= 0) {
            resetPlayer();
            return;
          }
        }
      }
    }
  }

  function updateEffects(dt, now) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const proj = state.projectiles[i];
      const t = proj.target;
      if (!t || t.dead) {
        state.projectiles.splice(i, 1);
        continue;
      }

      const dx = t.x - proj.x;
      const dy = t.y - proj.y;
      const dist = Math.hypot(dx, dy);
      const step = proj.speed * dt;

      if (dist <= t.radius + proj.radius || dist <= step) {
        if (proj.type === "fire") {
          spawnParticles(t.x, t.y, "#f97316", 20, 170);
          spawnParticles(t.x, t.y, "#facc15", 12, 120);
          handleZombieKill(t);
        } else if (proj.type === "vampire") {
          spawnParticles(t.x, t.y, "#dc2626", 20, 170);
          spawnParticles(t.x, t.y, "#fda4af", 10, 110);
          handleZombieKill(t);
          if (state.player.hp < 3) {
            state.player.hp += 1;
            updateHeartsUI();
          }
        } else if (proj.type === "toxic") {
          spawnParticles(t.x, t.y, "#4ade80", 20, 160);
          spawnParticles(t.x, t.y, "#a3e635", 10, 110);
          state.acidPools.push({
            x: t.x,
            y: t.y,
            radius: state.cellSize * 1.5,
            life: 4.5,
            maxLife: 4.5,
          });
          handleZombieKill(t);
        } else {
          t.frozenUntil = now + 5000;
          spawnParticles(t.x, t.y, "#38bdf8", 16, 130);
          spawnParticles(t.x, t.y, "#e0f2fe", 8, 90);
        }
        state.projectiles.splice(i, 1);
      } else {
        proj.x += (dx / dist) * step;
        proj.y += (dy / dist) * step;
        if (Math.random() < 0.6) {
          spawnParticles(proj.x, proj.y, proj.color, 1, 35);
        }
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const ring = state.rings[i];
      ring.life -= dt;
      if (ring.life <= 0) state.rings.splice(i, 1);
    }
    for (let i = state.bolts.length - 1; i >= 0; i--) {
      state.bolts[i].life -= dt;
      if (state.bolts[i].life <= 0) state.bolts.splice(i, 1);
    }
    for (let i = state.acidPools.length - 1; i >= 0; i--) {
      const pool = state.acidPools[i];
      pool.life -= dt;
      if (pool.life <= 0) {
        state.acidPools.splice(i, 1);
        continue;
      }
      for (const z of state.zombies) {
        if (z.dead) continue;
        if (Math.hypot(z.x - pool.x, z.y - pool.y) <= pool.radius) {
          spawnParticles(z.x, z.y, "#4ade80", 14, 130);
          handleZombieKill(z);
        }
      }
    }
  }

  function handleWin() {
    state.won = true;
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
    state.coins += 11;
    updateCoinsUI();
    saveBestTime(state.elapsed);
    winSummary.textContent = `Level ${state.level} cleared in ${state.elapsed.toFixed(1)}s (+11 coins)`;
    winOverlay.classList.remove("hidden");
  }

  function raycastMaze(ox, oy, angle, maxDist) {
    const cs = state.cellSize;
    const stepSize = Math.max(4, cs * 0.14);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let dist = 0;
    let prevCol = Math.floor(ox / cs);
    let prevRow = Math.floor(oy / cs);

    while (dist < maxDist) {
      dist += stepSize;
      const rx = ox + cos * dist;
      const ry = oy + sin * dist;
      const col = Math.floor(rx / cs);
      const row = Math.floor(ry / cs);

      if (col < 0 || row < 0 || col >= state.cols || row >= state.rows) {
        return { dist, hitSide: 0 };
      }

      if (col !== prevCol || row !== prevRow) {
        const cell = state.grid[prevRow]?.[prevCol];
        if (cell) {
          if (col > prevCol && cell.walls.right) return { dist, hitSide: 1 };
          if (col < prevCol && cell.walls.left) return { dist, hitSide: 1 };
          if (row > prevRow && cell.walls.bottom) return { dist, hitSide: 2 };
          if (row < prevRow && cell.walls.top) return { dist, hitSide: 2 };
        }
        prevCol = col;
        prevRow = row;
      }
    }
    return { dist: maxDist, hitSide: 0 };
  }

  function draw3D(now) {
    const w = canvas.width;
    const h = canvas.height;
    const cs = state.cellSize;
    const px = state.player.x;
    const py = state.player.y;
    const pa = state.player.angle;

    // Ceiling & floor
    const ceilGrad = ctx.createLinearGradient(0, 0, 0, h * 0.5);
    ceilGrad.addColorStop(0, "#020617");
    ceilGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = ceilGrad;
    ctx.fillRect(0, 0, w, h * 0.5);

    const floorGrad = ctx.createLinearGradient(0, h * 0.5, 0, h);
    floorGrad.addColorStop(0, "#ca8a04");
    floorGrad.addColorStop(1, "#facc15");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, h * 0.5, w, h * 0.5);

    // Raycast walls
    const fov = Math.PI / 2.7;
    const numRays = 80;
    const sliceW = w / numRays;
    const maxDist = cs * Math.max(state.cols, state.rows) * 1.1;
    const zBuffer = new Float32Array(numRays);

    for (let i = 0; i < numRays; i++) {
      const rayAngle = pa - fov / 2 + (i / numRays) * fov;
      const hit = raycastMaze(px, py, rayAngle, maxDist);
      const correctedDist = Math.max(4, hit.dist * Math.cos(rayAngle - pa));
      zBuffer[i] = correctedDist;

      const wallH = Math.min(h * 1.4, (cs * h * 0.95) / correctedDist);
      const shade = Math.max(0.22, 1 - correctedDist / (cs * 9));
      const sideMult = hit.hitSide === 1 ? 0.78 : 1.0;
      const v = Math.floor(185 * shade * sideMult);

      const wallTop = (h - wallH) / 2;
      ctx.fillStyle = `rgb(${v},${v},${v + 8})`;
      ctx.fillRect(i * sliceW, wallTop, sliceW + 1, wallH);

      // Crisp top & bottom wall trim so corridors and corners are super clear
      ctx.fillStyle = `rgba(15, 23, 42, ${0.55 * shade})`;
      ctx.fillRect(i * sliceW, wallTop, sliceW + 1, 2);
      ctx.fillRect(i * sliceW, wallTop + wallH - 2, sliceW + 1, 2);
    }

    // 3D Zombie billboards
    const sprites = state.zombies
      .filter((z) => !z.dead)
      .map((z) => {
        const dx = z.x - px;
        const dy = z.y - py;
        const dist = Math.hypot(dx, dy);
        let ang = Math.atan2(dy, dx) - pa;
        while (ang > Math.PI) ang -= Math.PI * 2;
        while (ang < -Math.PI) ang += Math.PI * 2;
        return { z, dist, ang };
      })
      .filter((s) => Math.abs(s.ang) < fov * 0.75 && s.dist > 4)
      .sort((a, b) => b.dist - a.dist);

    for (const s of sprites) {
      const screenX = (0.5 + s.ang / fov) * w;
      const rayIdx = Math.min(numRays - 1, Math.max(0, Math.floor((screenX / w) * numRays)));
      if (s.dist > zBuffer[rayIdx]) continue;

      // Perspective-correct size, feet planted on the floor line
      const perpDist = Math.max(cs * 0.3, s.dist * Math.cos(s.ang));
      const wallH = Math.min(h * 1.4, (cs * h * 0.95) / perpDist);
      const big = s.z.isBig;
      const zh = wallH * (big ? 0.86 : 0.66);
      const zw = zh * (big ? 0.5 : 0.42);
      const feetY = h * 0.5 + wallH * 0.5;
      const topY = feetY - zh;
      const fog = Math.max(0.3, 1 - s.dist / (cs * 9));
      const frozen = now < s.z.frozenUntil;
      const k = (r, g, b) =>
        `rgb(${Math.floor(r * fog)},${Math.floor(g * fog)},${Math.floor(b * fog)})`;

      const phase = now * 0.009 + s.z.wobble;
      const stride = frozen ? 0 : Math.sin(phase);
      const bob = frozen ? 0 : Math.abs(Math.sin(phase)) * zh * 0.018;
      const sway = frozen ? 0 : Math.sin(phase * 0.5) * zw * 0.05;
      const cx = screenX + sway;

      ctx.save();

      // Soft shadow on the floor
      ctx.fillStyle = `rgba(0, 0, 0, ${0.42 * fog})`;
      ctx.beginPath();
      ctx.ellipse(screenX, feetY, zw * 0.62, zh * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs (torn trousers) with walking swing
      const legW = zw * 0.2;
      const legTop = topY + zh * 0.6 - bob;
      for (const side of [-1, 1]) {
        const lift = side * stride > 0 ? zh * 0.02 * Math.abs(stride) : 0;
        const lx = cx + side * zw * 0.15 + side * stride * zw * 0.06;
        ctx.fillStyle = frozen ? k(30, 80, 120) : big ? k(30, 24, 20) : k(38, 52, 72);
        ctx.fillRect(lx - legW / 2, legTop, legW, feetY - legTop - lift);
        // shoe
        ctx.fillStyle = k(20, 16, 14);
        ctx.fillRect(lx - legW * 0.65, feetY - zh * 0.04 - lift, legW * 1.3, zh * 0.04);
      }

      // Torso (tattered shirt)
      const torsoTop = topY + zh * 0.25 - bob;
      const torsoH = zh * 0.38;
      const torsoW = zw * (big ? 0.78 : 0.64);
      ctx.fillStyle = frozen ? k(30, 90, 140) : big ? k(110, 24, 24) : k(88, 92, 100);
      ctx.fillRect(cx - torsoW / 2, torsoTop, torsoW, torsoH);
      // jagged torn hem
      ctx.beginPath();
      const teeth = 5;
      ctx.moveTo(cx - torsoW / 2, torsoTop + torsoH);
      for (let t = 0; t < teeth; t++) {
        const x0 = cx - torsoW / 2 + (torsoW / teeth) * t;
        ctx.lineTo(x0 + torsoW / teeth / 2, torsoTop + torsoH + zh * (0.03 + (t % 2) * 0.03));
        ctx.lineTo(x0 + torsoW / teeth, torsoTop + torsoH);
      }
      ctx.closePath();
      ctx.fill();
      // blood stains
      if (!frozen) {
        ctx.fillStyle = `rgba(120, 10, 10, ${0.65 * fog})`;
        ctx.beginPath();
        ctx.ellipse(cx - torsoW * 0.15, torsoTop + torsoH * 0.55, torsoW * 0.2, torsoH * 0.22, 0.4, 0, Math.PI * 2);
        ctx.ellipse(cx + torsoW * 0.22, torsoTop + torsoH * 0.25, torsoW * 0.1, torsoH * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Arms reaching out toward the player
      const armW = Math.max(2, zw * 0.17);
      ctx.lineCap = "round";
      ctx.lineWidth = armW;
      ctx.strokeStyle = frozen ? k(60, 150, 200) : big ? k(80, 120, 30) : k(120, 150, 60);
      for (const side of [-1, 1]) {
        const reach = stride * side * zh * 0.025;
        const shoulderX = cx + side * torsoW * 0.5;
        const shoulderY = torsoTop + torsoH * 0.12;
        const handX = cx + side * zw * 0.46;
        const handY = torsoTop + torsoH * 0.62 + reach;
        ctx.beginPath();
        ctx.moveTo(shoulderX, shoulderY);
        ctx.lineTo(handX, handY);
        ctx.stroke();
        // clawed hand
        ctx.fillStyle = frozen ? k(120, 200, 240) : k(140, 170, 70);
        ctx.beginPath();
        ctx.arc(handX, handY, armW * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Head with rotting skin gradient
      const headR = zw * (big ? 0.34 : 0.3);
      const headY = topY + zh * 0.13 - bob;
      const skinGrad = ctx.createRadialGradient(
        cx - headR * 0.3, headY - headR * 0.3, headR * 0.15,
        cx, headY, headR * 1.1
      );
      if (frozen) {
        skinGrad.addColorStop(0, k(190, 235, 255));
        skinGrad.addColorStop(1, k(60, 130, 190));
      } else {
        skinGrad.addColorStop(0, k(170, 200, 100));
        skinGrad.addColorStop(1, k(70, 100, 40));
      }
      ctx.fillStyle = skinGrad;
      ctx.beginPath();
      ctx.ellipse(cx, headY, headR, headR * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      // patchy hair
      ctx.fillStyle = k(28, 22, 16);
      ctx.beginPath();
      ctx.ellipse(cx - headR * 0.35, headY - headR * 0.95, headR * 0.5, headR * 0.22, -0.3, 0, Math.PI * 2);
      ctx.ellipse(cx + headR * 0.5, headY - headR * 0.85, headR * 0.35, headR * 0.18, 0.4, 0, Math.PI * 2);
      ctx.fill();
      // stitched scar
      ctx.strokeStyle = k(70, 10, 10);
      ctx.lineWidth = Math.max(1, headR * 0.09);
      ctx.beginPath();
      ctx.moveTo(cx + headR * 0.1, headY - headR * 0.7);
      ctx.lineTo(cx + headR * 0.55, headY - headR * 0.25);
      ctx.stroke();
      // sunken eye sockets
      const eyeY = headY - headR * 0.12;
      const eyeDX = headR * 0.42;
      ctx.fillStyle = k(18, 26, 8);
      ctx.beginPath();
      ctx.ellipse(cx - eyeDX, eyeY, headR * 0.28, headR * 0.24, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + eyeDX, eyeY, headR * 0.28, headR * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      // glowing eyes
      ctx.fillStyle = frozen ? "#e0f2fe" : big ? "#ff2a2a" : "#ef4444";
      ctx.shadowColor = frozen ? "#7dd3fc" : "#ff0000";
      ctx.shadowBlur = Math.min(12, headR * 0.6);
      ctx.beginPath();
      ctx.arc(cx - eyeDX, eyeY, Math.max(1.2, headR * 0.12), 0, Math.PI * 2);
      ctx.arc(cx + eyeDX, eyeY, Math.max(1.2, headR * 0.12), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // gaping mouth with teeth
      const mouthY = headY + headR * 0.55;
      ctx.fillStyle = k(40, 5, 5);
      ctx.beginPath();
      ctx.ellipse(cx, mouthY, headR * 0.38, headR * 0.2 + Math.abs(stride) * headR * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = k(220, 215, 190);
      for (let t = -2; t <= 2; t++) {
        ctx.fillRect(cx + t * headR * 0.14 - headR * 0.04, mouthY - headR * 0.18, headR * 0.08, headR * 0.1);
      }

      // Boss aura for big zombies
      if (big && !frozen) {
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + 0.2 * Math.sin(now * 0.008)})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - zw * 0.58, topY - zh * 0.02, zw * 1.16, zh * 1.04);
      }

      ctx.restore();
    }

    // First-person weapon HUD
    const swing = now < state.weaponSwingUntil ? Math.sin(((state.weaponSwingUntil - now) / 220) * Math.PI) * 28 : 0;
    ctx.save();
    ctx.font = "64px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const weaponIcon = state.weapon === "axe" ? "🪓" : state.weapon === "gun" ? "🔫" : "🔪";
    ctx.translate(w - 110 - swing * 0.6, h - 80 + swing * 0.4);
    ctx.rotate(-swing * 0.02);
    ctx.fillText(weaponIcon, 0, 0);
    ctx.restore();

    // Top-right Mini-Map
    const mapSize = 140;
    const mapPad = 14;
    const mapX = w - mapSize - mapPad;
    const mapY = mapPad;
    const cellM = mapSize / Math.max(state.cols, state.rows);

    ctx.save();
    ctx.fillStyle = "rgba(2, 6, 23, 0.82)";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
    ctx.lineWidth = 2;
    ctx.fillRect(mapX, mapY, mapSize, mapSize);
    ctx.strokeRect(mapX, mapY, mapSize, mapSize);

    // Mini-map walls
    ctx.strokeStyle = "rgba(148, 163, 184, 0.75)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        const cx = mapX + c * cellM;
        const cy = mapY + r * cellM;
        if (cell.walls.top) { ctx.moveTo(cx, cy); ctx.lineTo(cx + cellM, cy); }
        if (cell.walls.right) { ctx.moveTo(cx + cellM, cy); ctx.lineTo(cx + cellM, cy + cellM); }
        if (cell.walls.bottom) { ctx.moveTo(cx, cy + cellM); ctx.lineTo(cx + cellM, cy + cellM); }
        if (cell.walls.left) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + cellM); }
      }
    }
    ctx.stroke();

    // Mini-map exit
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(mapX + (state.cols - 0.8) * cellM, mapY + (state.rows - 0.8) * cellM, cellM * 0.6, cellM * 0.6);

    // Mini-map zombies
    for (const z of state.zombies) {
      if (z.dead) continue;
      ctx.fillStyle = z.isBig ? "#ef4444" : "#84cc16";
      ctx.beginPath();
      ctx.arc(mapX + (z.x / cs) * cellM, mapY + (z.y / cs) * cellM, z.isBig ? 3.2 : 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mini-map player + direction
    const mpx = mapX + (px / cs) * cellM;
    const mpy = mapY + (py / cs) * cellM;
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(mpx, mpy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mpx, mpy);
    ctx.lineTo(mpx + Math.cos(pa) * 9, mpy + Math.sin(pa) * 9);
    ctx.stroke();
    ctx.restore();

    // Controls hint
    ctx.fillStyle = "rgba(226, 232, 240, 0.75)";
    ctx.font = "12px sans-serif";
    ctx.fillText("WASD / Arrows: Walk & Turn  •  Space / Click: Attack", 14, h - 14);
  }

  function draw(now) {
    if (state.mode === "3d") {
      draw3D(now);
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const cs = state.cellSize;

    // Subtle stone tile floor
    for (let row = 0; row < state.rows; row++) {
      for (let col = 0; col < state.cols; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? "#0d1526" : "#0b1120";
        ctx.fillRect(col * cs, row * cs, cs, cs);
      }
    }

    // Start pad
    ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
    ctx.fillRect(2, 2, cs - 4, cs - 4);

    // Animated swirling Goal Portal
    const pulse = 1 + Math.sin(now * 0.005) * 0.1;
    const goalGrad = ctx.createRadialGradient(
      state.goal.x,
      state.goal.y,
      2,
      state.goal.x,
      state.goal.y,
      state.goal.radius * 1.55 * pulse
    );
    goalGrad.addColorStop(0, "#86efac");
    goalGrad.addColorStop(0.5, "rgba(34, 197, 94, 0.65)");
    goalGrad.addColorStop(1, "rgba(34, 197, 94, 0)");
    ctx.fillStyle = goalGrad;
    ctx.beginPath();
    ctx.arc(state.goal.x, state.goal.y, state.goal.radius * 1.55 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(state.goal.x, state.goal.y);
    ctx.rotate(now * 0.003);
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, state.goal.radius * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(state.goal.x, state.goal.y, state.goal.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Maze walls with subtle 3D shadow
    ctx.lineCap = "round";
    const drawWallsPath = () => {
      ctx.beginPath();
      for (let row = 0; row < state.rows; row++) {
        for (let col = 0; col < state.cols; col++) {
          const cell = state.grid[row][col];
          const x0 = col * cs;
          const y0 = row * cs;
          const x1 = x0 + cs;
          const y1 = y0 + cs;

          if (cell.walls.top) {
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y0);
          }
          if (cell.walls.left) {
            ctx.moveTo(x0, y0);
            ctx.lineTo(x0, y1);
          }
          if (row === state.rows - 1 && cell.walls.bottom) {
            ctx.moveTo(x0, y1);
            ctx.lineTo(x1, y1);
          }
          if (col === state.cols - 1 && cell.walls.right) {
            ctx.moveTo(x1, y0);
            ctx.lineTo(x1, y1);
          }
        }
      }
    };

    ctx.save();
    ctx.translate(0, 2);
    ctx.strokeStyle = "rgba(2, 6, 23, 0.7)";
    ctx.lineWidth = state.wallThickness + 1.5;
    drawWallsPath();
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = state.wallThickness;
    drawWallsPath();
    ctx.stroke();

    // Acid pools (Toxic Slime)
    for (const pool of state.acidPools) {
      const alpha = Math.min(1, pool.life / 1.2) * 0.45;
      ctx.save();
      ctx.fillStyle = `rgba(74, 222, 128, ${alpha})`;
      ctx.strokeStyle = `rgba(134, 239, 172, ${alpha * 1.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pool.x, pool.y, pool.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Expanding power rings
    for (const ring of state.rings) {
      const t = 1 - ring.life / ring.maxLife;
      const curR = ring.r + (ring.maxR - ring.r) * t;
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Zombies
    for (const z of state.zombies) {
      if (z.dead) continue;
      const frozen = now < z.frozenUntil;
      const partying = now < z.partyUntil;
      const angle = partying
        ? now * 0.015 + z.wobble
        : Math.atan2(z.dirY, z.dirX);
      const stride = frozen ? 0 : Math.sin(now * 0.012 + z.wobble);
      const wobble = partying ? 0 : stride * 0.16;
      const bounceY = partying ? Math.abs(Math.sin(now * 0.018 + z.wobble)) * -4 : 0;

      ctx.save();
      ctx.translate(z.x, z.y + bounceY);

      // Realistic drop shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.ellipse(0, z.radius * 0.42, z.radius * 0.95, z.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(angle + wobble);

      // Big Zombie pulsing crimson boss aura
      if (z.isBig && !frozen) {
        const pulse = 1.22 + Math.sin(now * 0.008 + z.wobble) * 0.08;
        ctx.strokeStyle = "rgba(239, 68, 68, 0.65)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, z.radius * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Tattered jacket/shoulders
      ctx.fillStyle = frozen
        ? "#0369a1"
        : partying
          ? "#a855f7"
          : z.isBig
            ? "#450a0a"
            : "#292524";
      ctx.beginPath();
      ctx.ellipse(-z.radius * 0.15, 0, z.radius * 0.68, z.radius * 1.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bloodstain / tattered tear on jacket
      if (!frozen && !partying) {
        ctx.fillStyle = z.isBig ? "rgba(220, 38, 38, 0.55)" : "rgba(153, 27, 27, 0.45)";
        ctx.beginPath();
        ctx.arc(-z.radius * 0.2, z.radius * 0.35, z.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outstretched zombie arms & clawed hands
      ctx.strokeStyle = frozen ? "#7dd3fc" : z.isBig ? "#365314" : "#4d7c0f";
      ctx.lineWidth = Math.max(2, z.radius * 0.32);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -z.radius * 0.72);
      ctx.lineTo(z.radius * (1.12 + stride * 0.2), -z.radius * 0.44);
      ctx.moveTo(0, z.radius * 0.72);
      ctx.lineTo(z.radius * (1.12 - stride * 0.2), z.radius * 0.44);
      ctx.stroke();

      // Zombie head with pale decaying skin tone
      ctx.fillStyle = frozen ? "#38bdf8" : z.isBig ? "#65a30d" : "#84cc16";
      ctx.beginPath();
      ctx.arc(z.radius * 0.08, 0, z.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = frozen ? "#0284c7" : "#1a2e05";
      ctx.lineWidth = Math.max(1, z.radius * 0.08);
      ctx.stroke();

      // Stitched wound / scar on head
      ctx.strokeStyle = frozen ? "#0284c7" : "#450a0a";
      ctx.lineWidth = Math.max(1.2, z.radius * 0.13);
      ctx.beginPath();
      ctx.moveTo(-z.radius * 0.38, -z.radius * 0.32);
      ctx.lineTo(z.radius * 0.06, -z.radius * 0.1);
      ctx.stroke();

      // Sunken dark eye sockets
      ctx.fillStyle = frozen ? "#0c4a6e" : "#1a2e05";
      const socketR = Math.max(2, z.radius * 0.28);
      ctx.beginPath();
      ctx.arc(z.radius * 0.46, -z.radius * 0.26, socketR, 0, Math.PI * 2);
      ctx.arc(z.radius * 0.46, z.radius * 0.26, socketR, 0, Math.PI * 2);
      ctx.fill();

      // Glowing pupils
      ctx.fillStyle = frozen ? "#e0f2fe" : partying ? "#facc15" : z.isBig ? "#ff1f1f" : "#ef4444";
      const eyeR = Math.max(1.2, z.radius * 0.16);
      ctx.beginPath();
      ctx.arc(z.radius * 0.5, -z.radius * 0.26, eyeR, 0, Math.PI * 2);
      ctx.arc(z.radius * 0.5, z.radius * 0.26, eyeR, 0, Math.PI * 2);
      ctx.fill();

      // Party cone hat when dancing
      if (partying) {
        ctx.fillStyle = "#ec4899";
        ctx.beginPath();
        ctx.moveTo(-z.radius * 0.3, -z.radius * 0.4);
        ctx.lineTo(z.radius * 0.1, -z.radius * 1.45);
        ctx.lineTo(z.radius * 0.45, -z.radius * 0.4);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    // Target reticle for targeted skins
    if (
      state.started &&
      !state.won &&
      ["fire", "orb", "storm", "vampire", "cosmic"].includes(state.skin) &&
      state.coins > 0
    ) {
      const target = findNearestZombie(now);
      if (target) {
        const retColor =
          state.skin === "fire"
            ? "#f97316"
            : state.skin === "storm"
              ? "#facc15"
              : state.skin === "vampire"
                ? "#ef4444"
                : state.skin === "cosmic"
                  ? "#f472b6"
                  : "#38bdf8";
        ctx.save();
        ctx.translate(target.x, target.y);
        ctx.rotate(now * 0.004);
        ctx.strokeStyle = retColor;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, target.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // Projectiles (Fireball, Freeze Bolt & Vampire Blood Bolt)
    for (const proj of state.projectiles) {
      ctx.save();
      ctx.shadowColor = proj.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle =
        proj.type === "fire"
          ? "#fef08a"
          : proj.type === "vampire"
            ? "#f87171"
            : "#e0f2fe";
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Chain Lightning bolts
    for (const bolt of state.bolts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.shadowColor = bolt.color || "#facc15";
      ctx.shadowBlur = 14;
      ctx.strokeStyle = bolt.color || "#fef08a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      bolt.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Subtle pointer target line
    if (state.pointer.active && !state.won) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(state.player.x, state.player.y);
      ctx.lineTo(state.pointer.x, state.pointer.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Power cooldown ring around player (only if coins remain)
    if (state.started && !state.won && state.coins > 0) {
      const rem = Math.max(0, state.power.cooldownUntil - now);
      const frac = 1 - rem / state.power.cooldownDuration;
      if (frac < 1) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(
          state.player.x,
          state.player.y,
          state.player.radius + 5,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * frac
        );
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(state.player.x, state.player.y, state.player.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Player character (blink when invulnerable)
    const blink =
      now < state.player.invulnUntil && Math.floor(now / 90) % 2 === 0;
    if (!blink) {
      const phased = state.skin === "orb" && now < state.power.activeUntil;
      if (phased) ctx.globalAlpha = 0.55;
      drawSkin(
        ctx,
        state.skin,
        state.player.x,
        state.player.y,
        state.player.radius,
        state.player.angle,
        now
      );
      ctx.globalAlpha = 1;
    }

    // Red damage vignette flash
    if (now < state.hitFlashUntil) {
      ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function drawSkin(targetCtx, skin, cx, cy, r, angle, now) {
    targetCtx.save();
    targetCtx.translate(cx, cy);
    targetCtx.rotate(angle);

    if (skin === "fire") {
      const flicker = 1 + Math.sin(now * 0.02) * 0.12;
      targetCtx.fillStyle = "rgba(249, 115, 22, 0.45)";
      targetCtx.beginPath();
      targetCtx.moveTo(-r * 0.4, -r * 0.75);
      targetCtx.lineTo(-r * 1.45 * flicker, 0);
      targetCtx.lineTo(-r * 0.4, r * 0.75);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.shadowColor = "rgba(249, 115, 22, 0.85)";
      targetCtx.shadowBlur = 14;
      const fireGrad = targetCtx.createRadialGradient(r * 0.2, 0, 1, 0, 0, r);
      fireGrad.addColorStop(0, "#fef08a");
      fireGrad.addColorStop(0.55, "#f97316");
      fireGrad.addColorStop(1, "#dc2626");
      targetCtx.fillStyle = fireGrad;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      targetCtx.fillStyle = "#fffbeb";
      targetCtx.beginPath();
      targetCtx.arc(r * 0.42, 0, Math.max(2, r * 0.22), 0, Math.PI * 2);
      targetCtx.fill();
    } else if (skin === "cyber") {
      targetCtx.shadowColor = "rgba(192, 132, 252, 0.75)";
      targetCtx.shadowBlur = 12;
      targetCtx.fillStyle = "#9333ea";
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      targetCtx.strokeStyle = "#e9d5ff";
      targetCtx.lineWidth = Math.max(1.5, r * 0.16);
      targetCtx.stroke();

      targetCtx.fillStyle = "#0f172a";
      targetCtx.beginPath();
      targetCtx.roundRect(r * 0.1, -r * 0.48, r * 0.65, r * 0.96, r * 0.25);
      targetCtx.fill();

      targetCtx.fillStyle = "#22d3ee";
      const eyeR = Math.max(1.5, r * 0.16);
      targetCtx.beginPath();
      targetCtx.arc(r * 0.45, -r * 0.2, eyeR, 0, Math.PI * 2);
      targetCtx.arc(r * 0.45, r * 0.2, eyeR, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (skin === "storm") {
      targetCtx.shadowColor = "rgba(250, 204, 21, 0.85)";
      targetCtx.shadowBlur = 14;
      const stormGrad = targetCtx.createRadialGradient(0, 0, 1, 0, 0, r);
      stormGrad.addColorStop(0, "#fef9c3");
      stormGrad.addColorStop(0.6, "#facc15");
      stormGrad.addColorStop(1, "#0284c7");
      targetCtx.fillStyle = stormGrad;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      targetCtx.strokeStyle = "#fef08a";
      targetCtx.lineWidth = Math.max(1.4, r * 0.14);
      targetCtx.stroke();

      // Lightning bolt emblem
      targetCtx.fillStyle = "#082f49";
      targetCtx.beginPath();
      targetCtx.moveTo(r * 0.35, -r * 0.5);
      targetCtx.lineTo(-r * 0.15, 0);
      targetCtx.lineTo(r * 0.15, 0);
      targetCtx.lineTo(-r * 0.25, r * 0.55);
      targetCtx.lineTo(r * 0.48, -r * 0.05);
      targetCtx.lineTo(r * 0.12, -r * 0.05);
      targetCtx.closePath();
      targetCtx.fill();
    } else if (skin === "shadow") {
      // Ninja orb with crimson headband & glowing violet slit eyes
      targetCtx.shadowColor = "rgba(139, 92, 246, 0.8)";
      targetCtx.shadowBlur = 12;
      targetCtx.fillStyle = "#1e1b4b";
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      // Crimson ninja headband
      targetCtx.fillStyle = "#dc2626";
      targetCtx.fillRect(-r * 0.9, -r * 0.35, r * 1.15, r * 0.7);

      targetCtx.strokeStyle = "#8b5cf6";
      targetCtx.lineWidth = Math.max(1.4, r * 0.14);
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.stroke();

      targetCtx.fillStyle = "#e879f9";
      targetCtx.fillRect(r * 0.28, -r * 0.32, r * 0.28, r * 0.18);
      targetCtx.fillRect(r * 0.28, r * 0.14, r * 0.28, r * 0.18);
    } else if (skin === "toxic") {
      // Bubbling neon-green slime with acid bubbles
      targetCtx.shadowColor = "rgba(74, 222, 128, 0.75)";
      targetCtx.shadowBlur = 12;
      const toxGrad = targetCtx.createRadialGradient(-r * 0.2, -r * 0.2, 1, 0, 0, r);
      toxGrad.addColorStop(0, "#bbf7d0");
      toxGrad.addColorStop(0.6, "#22c55e");
      toxGrad.addColorStop(1, "#15803d");
      targetCtx.fillStyle = toxGrad;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      // Floating slime bubbles
      targetCtx.fillStyle = "#dcfce7";
      targetCtx.beginPath();
      targetCtx.arc(-r * 0.45, -r * 0.35, r * 0.18, 0, Math.PI * 2);
      targetCtx.arc(-r * 0.55, r * 0.32, r * 0.14, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.fillStyle = "#052e16";
      const eyeR = Math.max(1.6, r * 0.2);
      targetCtx.beginPath();
      targetCtx.arc(r * 0.38, -r * 0.24, eyeR, 0, Math.PI * 2);
      targetCtx.arc(r * 0.38, r * 0.24, eyeR, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (skin === "solar") {
      // 8-pointed golden sunburst star
      targetCtx.shadowColor = "rgba(253, 224, 71, 0.9)";
      targetCtx.shadowBlur = 14;
      targetCtx.fillStyle = "#facc15";
      targetCtx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const rad = i % 2 === 0 ? r * 1.15 : r * 0.68;
        if (i === 0) targetCtx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else targetCtx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      targetCtx.fillStyle = "#ffffff";
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (skin === "vampire") {
      // Crimson bat with pointed bat ears & white fangs
      targetCtx.shadowColor = "rgba(220, 38, 38, 0.8)";
      targetCtx.shadowBlur = 12;
      targetCtx.fillStyle = "#7f1d1d";
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      // Pointed bat ears
      targetCtx.fillStyle = "#991b1b";
      targetCtx.beginPath();
      targetCtx.moveTo(-r * 0.2, -r * 0.7);
      targetCtx.lineTo(-r * 0.75, -r * 1.25);
      targetCtx.lineTo(-r * 0.65, -r * 0.4);
      targetCtx.moveTo(-r * 0.2, r * 0.7);
      targetCtx.lineTo(-r * 0.75, r * 1.25);
      targetCtx.lineTo(-r * 0.65, r * 0.4);
      targetCtx.fill();

      // White fangs
      targetCtx.fillStyle = "#ffffff";
      targetCtx.beginPath();
      targetCtx.moveTo(r * 0.62, -r * 0.25);
      targetCtx.lineTo(r * 0.92, -r * 0.14);
      targetCtx.lineTo(r * 0.62, -r * 0.05);
      targetCtx.moveTo(r * 0.62, r * 0.25);
      targetCtx.lineTo(r * 0.92, r * 0.14);
      targetCtx.lineTo(r * 0.62, r * 0.05);
      targetCtx.fill();

      targetCtx.fillStyle = "#fca5a5";
      const eyeR = Math.max(1.5, r * 0.16);
      targetCtx.beginPath();
      targetCtx.arc(r * 0.35, -r * 0.26, eyeR, 0, Math.PI * 2);
      targetCtx.arc(r * 0.35, r * 0.26, eyeR, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (skin === "cosmic") {
      // Prismatic rainbow diamond with white star core
      targetCtx.shadowColor = "rgba(244, 114, 182, 0.85)";
      targetCtx.shadowBlur = 14;
      const cosGrad = targetCtx.createLinearGradient(-r, -r, r, r);
      cosGrad.addColorStop(0, "#f472b6");
      cosGrad.addColorStop(0.35, "#facc15");
      cosGrad.addColorStop(0.7, "#4ade80");
      cosGrad.addColorStop(1, "#38bdf8");
      targetCtx.fillStyle = cosGrad;
      targetCtx.beginPath();
      targetCtx.moveTo(r * 1.15, 0);
      targetCtx.lineTo(0, r * 0.95);
      targetCtx.lineTo(-r * 1.05, 0);
      targetCtx.lineTo(0, -r * 0.95);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      targetCtx.fillStyle = "#ffffff";
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      targetCtx.fill();
    } else {
      targetCtx.shadowColor = "rgba(56, 189, 248, 0.65)";
      targetCtx.shadowBlur = 12;
      targetCtx.fillStyle = "#38bdf8";
      targetCtx.beginPath();
      targetCtx.arc(0, 0, r, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      targetCtx.fillStyle = "#082f49";
      targetCtx.beginPath();
      targetCtx.arc(r * 0.42, 0, Math.max(2, r * 0.24), 0, Math.PI * 2);
      targetCtx.fill();
    }

    targetCtx.restore();
  }

  function renderSkinThumbnails() {
    for (const btn of skinButtons) {
      const thumb = btn.querySelector("canvas");
      if (!thumb) continue;
      const tctx = thumb.getContext("2d");
      tctx.clearRect(0, 0, thumb.width, thumb.height);
      drawSkin(tctx, btn.dataset.skin, thumb.width / 2, thumb.height / 2, 8.5, -0.35, 0);
    }
  }

  function loop(now) {
    // Always schedule the next frame first so one error can never freeze the game
    requestAnimationFrame(loop);
    try {
      const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
      state.lastFrame = now;

      if (state.started && !state.won) {
        state.elapsed += dt;
        timerDisplay.textContent = `${state.elapsed.toFixed(1)}s`;
      }

      movePlayer(dt, now);
      updateZombies(dt, now);
      updateEffects(dt, now);
      draw(now);
    } catch (err) {
      console.error("Game loop error:", err);
    }
  }

  function updatePointerFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    if (state.pointer.locked) {
      state.pointer.x += event.movementX * scaleX;
      state.pointer.y += event.movementY * scaleY;
      state.pointer.active = true;
      return;
    }

    state.pointer.x = (event.clientX - rect.left) * scaleX;
    state.pointer.y = (event.clientY - rect.top) * scaleY;
    state.pointer.active = true;
  }

  document.addEventListener("pointerlockchange", () => {
    state.pointer.locked = document.pointerLockElement === canvas;
    if (state.pointer.locked) {
      state.pointer.x = state.player.x;
      state.pointer.y = state.player.y;
      state.pointer.active = true;
    }
  });

  canvas.addEventListener("pointermove", updatePointerFromEvent);
  canvas.addEventListener("pointerdown", (e) => {
    if (!state.loggedIn) return;
    if (!state.pointer.locked && canvas.requestPointerLock) {
      canvas.requestPointerLock();
      state.pointer.x = state.player.x;
      state.pointer.y = state.player.y;
      state.pointer.active = true;
      return;
    }
    updatePointerFromEvent(e);
    activatePower(performance.now());
  });
  window.addEventListener("keydown", (e) => {
    if (!state.loggedIn) return;
    if (document.activeElement === adminCmdInput) return;
    if (e.key === "/" && state.isAdmin) {
      e.preventDefault();
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      adminCmdInput.focus();
      adminCmdInput.value = "/level ";
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      activatePower(performance.now());
      return;
    }
    const key = e.key.toLowerCase();
    if (key === "o") {
      setActiveSkin("orb");
    } else if (key === "f") {
      setActiveSkin("fire");
    } else if (key === "p") {
      setActiveSkin("cyber");
    } else if (key === "l" && state.unlockedSkins.has("storm")) {
      setActiveSkin("storm");
    }
  });

  window.addEventListener(
    "wheel",
    (e) => {
      if (!state.loggedIn) return;
      const unlocked = SKIN_ORDER.filter((s) => state.unlockedSkins.has(s));
      const idx = unlocked.indexOf(state.skin);
      const dir = e.deltaY >= 0 ? 1 : -1;
      const next = unlocked[(idx + dir + unlocked.length) % unlocked.length];
      setActiveSkin(next);
    },
    { passive: true }
  );

  canvas.addEventListener("pointerleave", () => {
    state.pointer.active = false;
  });

  function setActiveSkin(skin) {
    if (!state.unlockedSkins.has(skin)) {
      skin = "orb";
    }
    state.skin = skin;
    localStorage.setItem("mouse-maze-skin", skin);
    for (const btn of skinButtons) {
      btn.classList.toggle("active", btn.dataset.skin === skin);
    }
  }

  for (const btn of skinButtons) {
    btn.addEventListener("click", () => {
      const targetSkin = btn.dataset.skin;
      if (!state.unlockedSkins.has(targetSkin)) {
        const price = SKIN_PRICES[targetSkin] || 0;
        if (state.coins >= price) {
          state.coins -= price;
          state.unlockedSkins.add(targetSkin);
          localStorage.setItem(
            "mouse-maze-unlocked-skins",
            JSON.stringify(Array.from(state.unlockedSkins))
          );
          updateCoinsUI();
          setActiveSkin(targetSkin);
          spawnParticles(state.player.x, state.player.y, "#facc15", 24, 180);
        }
        return;
      }
      setActiveSkin(targetSkin);
    });
  }
  setActiveSkin(state.skin);
  renderSkinThumbnails();

  function setActiveDifficulty(diff) {
    state.difficulty = diff;
    for (const btn of diffButtons) {
      btn.classList.toggle("active", btn.dataset.diff === diff);
    }
  }

  for (const btn of diffButtons) {
    btn.addEventListener("click", () => {
      setActiveDifficulty(btn.dataset.diff);
      state.level = 1;
      setupLevel(true);
    });
  }
  setActiveDifficulty(state.difficulty);

  restartBtn.addEventListener("click", () => resetPlayer());
  newMazeBtn.addEventListener("click", () => setupLevel(true));

  nextLevelBtn.addEventListener("click", () => {
    state.level += 1;
    setupLevel(true, true);
    savePlayerProgress();
  });

  replayBtn.addEventListener("click", () => resetPlayer());

  const ALLOWED_NAMES = new Set([
    "bilal khalid",
    "belal khalid",
    "bilal khaled",
    "belal khaled",
  ]);
  const VALID_CODES = new Set(["1111", "2026", "1234", "belal", "bilal"]);

  function jumpToLevel(lvl) {
    const parsed = parseInt(lvl, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    state.level = parsed;
    setupLevel(true, true);
  }

  function applyUrlLevel() {
    if (!state.isAdmin) return;
    const params = new URLSearchParams(window.location.search);
    const qLevel = params.get("level");
    const hashMatch = window.location.hash.match(/^#\/?level\/(\d+)/i);
    if (qLevel) jumpToLevel(qLevel);
    else if (hashMatch) jumpToLevel(hashMatch[1]);
  }

  function getPlayerId(name, code) {
    const cleanName = String(name || "").trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_-]/g, "");
    const cleanCode = String(code || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    return `${cleanName || "player"}_${cleanCode || "nocode"}`;
  }

  function savePlayerProgress() {
    if (!state.playerId) return;
    const data = {
      level: state.level,
      coins: state.coins,
      skin: state.skin,
      unlockedSkins: Array.from(state.unlockedSkins),
      weapon: state.weapon,
      unlockedWeapons: Array.from(state.unlockedWeapons),
      updatedAt: Date.now(),
    };
    try {
      localStorage.setItem(`mouse-maze-save-${state.playerId}`, JSON.stringify(data));
    } catch {}
    if (window.mouseMazeCloud && typeof window.mouseMazeCloud.savePlayer === "function") {
      window.mouseMazeCloud.savePlayer(state.playerId, data);
    }
  }

  function waitForCloud(timeoutMs = 3000) {
    if (window.mouseMazeCloud) return Promise.resolve(window.mouseMazeCloud);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(window.mouseMazeCloud || null), timeoutMs);
      window.addEventListener("mouse-maze-cloud-ready", () => {
        clearTimeout(timer);
        resolve(window.mouseMazeCloud || null);
      }, { once: true });
    });
  }

  async function loadPlayerProgress(playerId) {
    if (!playerId) return;
    let data = null;
    const cloud = await waitForCloud();
    if (cloud && typeof cloud.loadPlayer === "function") {
      data = await cloud.loadPlayer(playerId);
    }
    if (!data) {
      try {
        const local = localStorage.getItem(`mouse-maze-save-${playerId}`);
        if (local) data = JSON.parse(local);
      } catch {}
    }
    if (!data) {
      savePlayerProgress();
      return;
    }
    if (Number.isFinite(data.level) && data.level >= 1) state.level = data.level;
    if (Number.isFinite(data.coins)) state.coins = data.coins;
    if (data.skin && data.skin in SKIN_PRICES) state.skin = data.skin;
    if (Array.isArray(data.unlockedSkins)) {
      for (const s of data.unlockedSkins) {
        if (s in SKIN_PRICES) state.unlockedSkins.add(s);
      }
    }
    if (data.weapon && data.weapon in WEAPON_PRICES) state.weapon = data.weapon;
    if (Array.isArray(data.unlockedWeapons)) {
      for (const w of data.unlockedWeapons) {
        if (w in WEAPON_PRICES) state.unlockedWeapons.add(w);
      }
    }
    setupLevel(true);
    updateCoinsUI();
  }

  function completeLogin(name, isAdmin, code = "") {
    state.loggedIn = true;
    state.isAdmin = Boolean(isAdmin);
    state.playerId = getPlayerId(name, code);
    localStorage.setItem("mouse-maze-user", name);
    localStorage.setItem("mouse-maze-code", code);
    localStorage.setItem("mouse-maze-admin", state.isAdmin ? "1" : "0");

    if (state.isAdmin) {
      for (const s of SKIN_ORDER) state.unlockedSkins.add(s);
      adminCmdForm.classList.remove("hidden");
      playerBadge.textContent = `Admin: ${name}`;
    } else {
      adminCmdForm.classList.add("hidden");
      playerBadge.textContent = name;
    }

    playerBadge.classList.remove("hidden");
    loginOverlay.classList.add("hidden");
    updateCoinsUI();
    loadPlayerProgress(state.playerId);
  }

  const savedUser = localStorage.getItem("mouse-maze-user");
  const savedCode = localStorage.getItem("mouse-maze-code") || "";
  const savedAdmin = localStorage.getItem("mouse-maze-admin") === "1";
  if (savedUser) {
    completeLogin(savedUser, savedAdmin, savedCode);
  } else {
    state.loggedIn = false;
    state.isAdmin = false;
  }

  playerBadge.addEventListener("click", () => {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
    localStorage.removeItem("mouse-maze-user");
    localStorage.removeItem("mouse-maze-code");
    localStorage.removeItem("mouse-maze-admin");
    state.loggedIn = false;
    state.isAdmin = false;
    state.playerId = null;
    adminCmdForm.classList.add("hidden");
    loginOverlay.classList.remove("hidden");
    loginNameInput.focus();
  });

  adminCmdForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.isAdmin) return;
    const raw = adminCmdInput.value.trim();
    const match = raw.match(/^\/?level\s+(\d+)$/i);
    if (match) {
      jumpToLevel(match[1]);
      adminCmdInput.value = "";
      adminCmdInput.blur();
    }
  });

  window.addEventListener("hashchange", applyUrlLevel);

  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const rawName = loginNameInput.value.trim();
    const normName = rawName.toLowerCase().replace(/\s+/g, " ");
    const code = loginCodeInput.value.trim().toLowerCase();
    if (!rawName) {
      loginError.textContent = "Please enter your name.";
      loginError.classList.remove("hidden");
      return;
    }

    const isAdmin = (ALLOWED_NAMES.has(normName) || normName === "bilal khaled") && code === "1111";
    if (isAdmin) {
      for (const s of SKIN_ORDER) state.unlockedSkins.add(s);
      for (const w of Object.keys(WEAPON_PRICES)) state.unlockedWeapons.add(w);
      saveUnlockedSkins();
      updateCoinsUI();
    }
    loginError.classList.add("hidden");
    completeLogin(rawName, isAdmin, code);
  });

  setupLevel(true);
  applyUrlLevel();
  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0 && state.mode === "3d" && state.loggedIn && !state.won) {
      activatePower(performance.now());
    }
  });

  let lastMouseX3D = null;
  canvas.addEventListener("mousemove", (e) => {
    if (state.mode !== "3d" || !state.loggedIn || state.won) return;
    if (document.pointerLockElement === canvas) {
      state.player.angle += e.movementX * 0.0003;
    } else {
      if (lastMouseX3D !== null) {
        const dx = e.clientX - lastMouseX3D;
        state.player.angle += dx * 0.0004;
      }
      lastMouseX3D = e.clientX;
    }
  });
  canvas.addEventListener("mouseleave", () => {
    lastMouseX3D = null;
  });

  const modeSnapshots = { "2d": null, "3d": null };

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      btn.blur();
      const m = btn.dataset.mode;
      if (!m || m === state.mode) return;

      // Save current mode state so 2D and 3D are completely independent
      modeSnapshots[state.mode] = {
        level: state.level,
        cols: state.cols,
        rows: state.rows,
        cellSize: state.cellSize,
        grid: state.grid,
        player: { ...state.player },
        coins: state.coins,
        zombies: state.zombies.map((z) => ({ ...z })),
        elapsed: state.elapsed,
        started: state.started,
        won: state.won,
      };

      state.mode = m;
      modeButtons.forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
      if (skinGroup) skinGroup.classList.toggle("hidden", m === "3d");
      if (weaponGroup) weaponGroup.classList.toggle("hidden", m !== "3d");

      const snap = modeSnapshots[m];
      if (snap) {
        state.level = snap.level;
        state.cols = snap.cols;
        state.rows = snap.rows;
        state.cellSize = snap.cellSize;
        state.grid = snap.grid;
        state.player = { ...snap.player };
        state.coins = snap.coins;
        state.zombies = snap.zombies.map((z) => ({ ...z }));
        state.elapsed = snap.elapsed;
        state.started = snap.started;
        state.won = snap.won;
        levelDisplay.textContent = String(state.level);
        updateHeartsUI();
        updateCoinsUI();
      } else {
        state.level = 1;
        levelDisplay.textContent = "1";
        setupLevel(true, false);
        if (m === "3d") {
          const c0 = state.grid[0]?.[0];
          if (c0 && !c0.walls.right) {
            state.player.angle = 0;
          } else if (c0 && !c0.walls.bottom) {
            state.player.angle = Math.PI / 2;
          }
        }
      }
    });
  });

  weaponButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const w = btn.dataset.weapon;
      if (!w) return;
      if (state.unlockedWeapons.has(w)) {
        state.weapon = w;
        updateCoinsUI();
        return;
      }
      const price = WEAPON_PRICES[w] || 0;
      if (state.coins >= price) {
        state.coins -= price;
        state.unlockedWeapons.add(w);
        state.weapon = w;
        updateCoinsUI();
      }
    });
  });

  requestAnimationFrame(loop);
})();
