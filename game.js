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
    skin: localStorage.getItem("mouse-maze-skin") || "orb",
    unlockedSkins: loadUnlockedSkins(),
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
    const totalToSpawn = Math.min(count + 2, candidates.length);
    for (let i = 0; i < totalToSpawn; i++) {
      const cell = candidates[i];
      const isBig = i < 2;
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

  function activatePower(now) {
    if (state.won) return;
    if (now < state.power.cooldownUntil) return;
    if (state.coins <= 0) return;
    if (!state.started) {
      state.started = true;
    }

    if (state.skin === "storm" || state.skin === "cosmic") {
      // Storm (3 targets) or Cosmic Prism (5 targets + 2s invuln)
      const isCosmic = state.skin === "cosmic";
      const candidates = state.zombies.filter((z) => !z.dead);
      if (candidates.length === 0) return;

      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = isCosmic ? 3200 : 2600;
      state.power.cooldownUntil = now + state.power.cooldownDuration;
      if (isCosmic) {
        state.player.invulnUntil = Math.max(state.player.invulnUntil, now + 2000);
        state.rings.push({
          x: state.player.x,
          y: state.player.y,
          r: state.player.radius,
          maxR: state.cellSize * 3.5,
          color: "#f472b6",
          life: 0.45,
          maxLife: 0.45,
        });
      }

      const chain = [];
      let curX = state.player.x;
      let curY = state.player.y;
      const hitSet = new Set();
      const maxTargets = isCosmic ? 5 : 3;

      for (let k = 0; k < maxTargets; k++) {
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

      const prismColors = ["#f472b6", "#facc15", "#4ade80", "#38bdf8", "#a855f7"];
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
          color: isCosmic ? "#f472b6" : "#fef08a",
        });

        if (isCosmic) {
          for (const c of prismColors) spawnParticles(seg.toX, seg.toY, c, 4, 150);
        } else {
          spawnParticles(seg.toX, seg.toY, "#facc15", 16, 170);
          spawnParticles(seg.toX, seg.toY, "#38bdf8", 10, 120);
        }
        handleZombieKill(seg.z);
      }
      updateCoinsUI();
    } else if (state.skin === "shadow") {
      // Shadow Phantom: 3s ghost cloak + 55% speed boost
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 5000;
      state.power.activeUntil = now + 3000;
      state.power.cooldownUntil = now + 5000;
      state.rings.push({
        x: state.player.x,
        y: state.player.y,
        r: state.player.radius,
        maxR: state.cellSize * 1.8,
        color: "#8b5cf6",
        life: 0.4,
        maxLife: 0.4,
      });
      spawnParticles(state.player.x, state.player.y, "#8b5cf6", 18, 140);
    } else if (state.skin === "toxic") {
      // Toxic Slime: drops a 5s acid pool that melts zombies
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 4500;
      state.power.cooldownUntil = now + 4500;
      state.acidPools.push({
        x: state.player.x,
        y: state.player.y,
        radius: state.cellSize * 1.8,
        life: 5,
        maxLife: 5,
      });
      spawnParticles(state.player.x, state.player.y, "#4ade80", 16, 120);
    } else if (state.skin === "solar") {
      // Solar Nova: blinds/freezes all zombies for 4s + heals 1 heart
      state.coins -= 1;
      updateCoinsUI();
      state.power.cooldownDuration = 6500;
      state.power.cooldownUntil = now + 6500;
      if (state.player.hp < 3) {
        state.player.hp += 1;
        updateHeartsUI();
      }
      state.rings.push({
        x: state.player.x,
        y: state.player.y,
        r: state.player.radius,
        maxR: canvas.width * 0.85,
        color: "#fde047",
        life: 0.55,
        maxLife: 0.55,
      });
      spawnParticles(state.player.x, state.player.y, "#fef08a", 24, 200);
      for (const z of state.zombies) {
        if (z.dead) continue;
        z.frozenUntil = Math.max(z.frozenUntil, now + 4000);
        spawnParticles(z.x, z.y, "#fde047", 8, 90);
      }
    } else if (state.skin === "fire" || state.skin === "orb" || state.skin === "vampire") {
      const target = findNearestZombie(now);
      if (!target) return;

      state.coins -= 1;
      updateCoinsUI();

      const pType =
        state.skin === "fire" ? "fire" : state.skin === "vampire" ? "vampire" : "ice";
      state.power.cooldownDuration = pType === "vampire" ? 3000 : 2200;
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
        color: pType === "fire" ? "#f97316" : pType === "vampire" ? "#dc2626" : "#38bdf8",
        target,
      });
      spawnParticles(
        state.player.x,
        state.player.y,
        pType === "fire" ? "#fb923c" : pType === "vampire" ? "#ef4444" : "#7dd3fc",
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

  function movePlayer(dt, now) {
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
          z.frozenUntil = now + 1500;
          spawnParticles(z.x, z.y, "#8b5cf6", 10, 110);
        } else if (now >= state.player.invulnUntil) {
          state.player.hp -= 1;
          state.player.invulnUntil = now + 1500;
          state.hitFlashUntil = now + 260;
          updateHeartsUI();
          spawnParticles(state.player.x, state.player.y, "#ef4444", 16, 150);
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

  function draw(now) {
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
      ctx.rotate(angle + wobble);

      // Big Zombie boss aura
      if (z.isBig && !frozen) {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, z.radius * 1.25, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Tattered jacket/shoulders
      ctx.fillStyle = frozen
        ? "#0369a1"
        : partying
          ? "#a855f7"
          : z.isBig
            ? "#7f1d1d"
            : "#3f2e21";
      ctx.beginPath();
      ctx.ellipse(-z.radius * 0.15, 0, z.radius * 0.65, z.radius * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // Swinging zombie arms
      ctx.strokeStyle = frozen ? "#7dd3fc" : z.isBig ? "#4d7c0f" : "#65a30d";
      ctx.lineWidth = Math.max(2, z.radius * 0.34);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -z.radius * 0.72);
      ctx.lineTo(z.radius * (1.1 + stride * 0.2), -z.radius * 0.45);
      ctx.moveTo(0, z.radius * 0.72);
      ctx.lineTo(z.radius * (1.1 - stride * 0.2), z.radius * 0.45);
      ctx.stroke();

      // Zombie head
      ctx.fillStyle = frozen ? "#38bdf8" : "#84cc16";
      ctx.beginPath();
      ctx.arc(z.radius * 0.08, 0, z.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();

      // Dark scar/patch on head
      ctx.strokeStyle = frozen ? "#0284c7" : "#365314";
      ctx.lineWidth = Math.max(1.2, z.radius * 0.14);
      ctx.beginPath();
      ctx.moveTo(-z.radius * 0.35, -z.radius * 0.3);
      ctx.lineTo(z.radius * 0.05, -z.radius * 0.1);
      ctx.stroke();

      // Glowing eyes
      ctx.fillStyle = frozen ? "#e0f2fe" : partying ? "#facc15" : "#ef4444";
      const eyeR = Math.max(1.4, z.radius * 0.2);
      ctx.beginPath();
      ctx.arc(z.radius * 0.48, -z.radius * 0.26, eyeR, 0, Math.PI * 2);
      ctx.arc(z.radius * 0.48, z.radius * 0.26, eyeR, 0, Math.PI * 2);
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
    requestAnimationFrame(loop);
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
    const params = new URLSearchParams(window.location.search);
    const qLevel = params.get("level");
    const hashMatch = window.location.hash.match(/^#\/?level\/(\d+)/i);
    if (qLevel) jumpToLevel(qLevel);
    else if (hashMatch) jumpToLevel(hashMatch[1]);
  }

  function completeLogin(name, isAdmin) {
    state.loggedIn = true;
    state.isAdmin = Boolean(isAdmin);
    localStorage.setItem("mouse-maze-user", name);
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
  }

  const savedUser = localStorage.getItem("mouse-maze-user");
  const savedAdmin = localStorage.getItem("mouse-maze-admin") === "1";
  if (savedUser) {
    completeLogin(savedUser, savedAdmin);
  } else {
    state.loggedIn = false;
    state.isAdmin = false;
  }

  playerBadge.addEventListener("click", () => {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
    localStorage.removeItem("mouse-maze-user");
    localStorage.removeItem("mouse-maze-admin");
    state.loggedIn = false;
    state.isAdmin = false;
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
    const isAdmin = ALLOWED_NAMES.has(normName) && code === "1111";

    if (isAdmin || ALLOWED_NAMES.has(normName) || (rawName && VALID_CODES.has(code))) {
      loginError.classList.add("hidden");
      completeLogin(rawName || "Bilal Khalid", isAdmin);
    } else {
      loginError.textContent = "Enter Bilal Khalid or a valid access code.";
      loginError.classList.remove("hidden");
    }
  });

  setupLevel(true);
  applyUrlLevel();
  requestAnimationFrame(loop);
})();
