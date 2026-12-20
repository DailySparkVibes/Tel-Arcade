
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const alienImage = new Image();
alienImage.src = "/alien.png";
const playerImage = new Image();
playerImage.src = "/player.png";

const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const startBtn = document.getElementById("start");
const playerNameEl = document.getElementById("player-name");
const scoreMessageEl = document.getElementById("score-message");
const leaderboardEl = document.getElementById("leaderboard-list");

const W = canvas.width;
const H = canvas.height;

let player, enemies, shots, enemyShots, powerUps, particles;
let score = 0;
let lives = 3;
let wave = 1;
let running = false;
let keys = { left: false, right: false, fire: false };
let lastShot = 0;
let lastEnemyShot = 0;
let lastTime = 0;
let gameOver = false;
let boss = null;
let divingEnemies = [];
let incomingWarningUntil = 0;
let nextDiveTime = 0;
let waveTimeLeft = 60;
let waveStartLives = 3;
let waveBonusAwarded = false;
let perfectWaveStreak = 0;
let bonusMessage = "";
let bonusMessageUntil = 0;
let waveMessageUntil = 0;
let rapidUntil = 0;
let tripleUntil = 0;
let shieldUntil = 0;
let invulnerableUntil = 0;
let scoreSubmitted = false;
let stars = [];

for (let i = 0; i < 90; i++) {
  stars.push({
    x: Math.random() * W,
    y: Math.random() * H,
    speed: 15 + Math.random() * 45,
    size: Math.random() * 2 + 1
  });
}

async function loadLeaderboard() {
  try {
    const response = await fetch("/api/leaderboard");
    const data = await response.json();

    if (!response.ok || !data.ok) {
      throw new Error("Leaderboard unavailable");
    }

    leaderboardEl.replaceChildren();

    if (!data.leaderboard.length) {
      leaderboardEl.textContent = "No scores yet. Be the first!";
      return;
    }

    data.leaderboard.forEach((entry, index) => {
      const row = document.createElement("div");
      row.style.display = "flex";
      row.style.justifyContent = "space-between";
      row.style.padding = "10px 0";
      row.style.borderBottom = "1px solid rgba(255,255,255,.1)";

      const name = document.createElement("span");
      name.textContent = `${index + 1}. ${entry.name}`;

      const points = document.createElement("strong");
      points.textContent = Number(entry.score).toLocaleString();

      row.append(name, points);
      leaderboardEl.append(row);
    });
  } catch {
    leaderboardEl.textContent =
      "Could not load leaderboard. Refresh to try again.";
  }
}

async function submitScore() {
  if (scoreSubmitted) return;
  scoreSubmitted = true;

  const name = playerNameEl.value.trim();

  try {
    const response = await fetch("/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, score })
    });

    const data = await response.json();

    if (!response.ok || !data.ok) {
      scoreMessageEl.textContent =
        data.message || "Score could not be saved.";
      return;
    }

    scoreMessageEl.textContent =
      `Score saved! Your personal best: ${data.personalBest.toLocaleString()}`;

    await loadLeaderboard();
  } catch {
    scoreMessageEl.textContent =
      "Could not connect to the score server.";
  }
}

function makeEnemy(x, y, type) {
  const settings = {
    normal: { hp: 1, points: 100, color: "#46e6be", speed: 1 },
    fast: { hp: 1, points: 200, color: "#f6c85f", speed: 1.7 },
    tough: { hp: 2, points: 300, color: "#ff6685", speed: 0.8 }
  };

  const s = settings[type];

  return {
    x, y,
    w: 30,
    h: 24,
    type,
    hp: s.hp,
    maxHp: s.hp,
    points: s.points,
    color: s.color,
    speed: s.speed,
    alive: true
  };
}

function spawnWave() {
  enemies = [];
  enemyShots = [];
  shots = [];
  boss = null;
waveTimeLeft = 60;
waveStartLives = lives;
waveBonusAwarded = false;
bonusMessage = "";
bonusMessageUntil = 0;
divingEnemies = [];
incomingWarningUntil = 0;
nextDiveTime = performance.now() + 5000;

  const rows = Math.min(3 + Math.floor((wave - 1) / 3), 5);
  const cols = 9;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let type = "normal";

      if (wave >= 2 && (row + col + wave) % 7 === 0) {
        type = "fast";
      }

      if (wave >= 3 && (row + col) % 9 === 0) {
        type = "tough";
      }

      enemies.push(
        makeEnemy(95 + col * 68, 65 + row * 43, type)
      );
    }
  }

  if (wave % 5 === 0) {
    boss = {
      x: W / 2 - 65,
      y: 45,
      w: 130,
      h: 55,
      hp: 20 + wave * 3,
      maxHp: 20 + wave * 3,
      direction: 1,
      lastShot: 0
    };
  }

  waveMessageUntil = performance.now() + 1700;
}

function reset() {
  player = {
    x: W / 2 - 22,
    y: H - 55,
    w: 44,
    h: 22,
    speed: 310
  };

  shots = [];
  enemyShots = [];
  powerUps = [];
  particles = [];
  score = 0;
  lives = 3;
  wave = 1;
  boss = null;

  rapidUntil = 0;
  tripleUntil = 0;
  shieldUntil = 0;
  invulnerableUntil = 0;
  scoreSubmitted = false;
  gameOver = false;

  scoreEl.textContent = "0000";
  livesEl.textContent = lives;

  spawnWave();
}

function drawShip(x, y, w, h, color) {
  if (playerImage.complete && playerImage.naturalWidth > 0) {
    ctx.drawImage(playerImage, x - 14, y - 18, w + 28, h + 18);
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(x + 8, y + 8, w - 16, h - 8);
    ctx.fillRect(x + 15, y, w - 30, h);
    ctx.fillRect(x, y + h - 5, w, 5);
  }
}
function createExplosion(x, y, color, amount = 12) {
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 180;

    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.45,
      maxLife: 0.8,
      color,
      size: 2 + Math.random() * 4
    });
  }
}

function drawEnemy(e) {
  ctx.save();

  if (e.diving) {
    ctx.shadowColor = "#ff8c42";
    ctx.shadowBlur = 16;
  } else {
    ctx.shadowBlur = 0;
  }

  if (alienImage.complete && alienImage.naturalWidth > 0) {
    ctx.drawImage(alienImage, e.x, e.y, 30, 24);
  } else {
    ctx.fillStyle = e.diving ? "#ff8c42" : e.color;
    ctx.fillRect(e.x + 5, e.y, 20, 5);
    ctx.fillRect(e.x, e.y + 5, 30, 12);
    ctx.fillRect(e.x + 4, e.y + 17, 6, 7);
    ctx.fillRect(e.x + 20, e.y + 17, 6, 7);

    ctx.fillStyle = "#080f1d";
    ctx.fillRect(e.x + 7, e.y + 8, 4, 4);
    ctx.fillRect(e.x + 19, e.y + 8, 4, 4);
  }

  ctx.restore();

  if (e.maxHp > 1) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(e.x, e.y - 6, 30, 3);
    ctx.fillStyle = "#ff6685";
    ctx.fillRect(e.x, e.y - 6, 30 * (e.hp / e.maxHp), 3);
  }
}function drawBoss() {
  if (!boss) return;

  ctx.save();
  ctx.fillStyle = "#ff6685";

  ctx.fillRect(boss.x + 30, boss.y, 70, 12);
  ctx.fillRect(boss.x + 10, boss.y + 12, 110, 24);
  ctx.fillRect(boss.x, boss.y + 25, 130, 18);
  ctx.fillRect(boss.x + 20, boss.y + 43, 20, 12);
  ctx.fillRect(boss.x + 90, boss.y + 43, 20, 12);

  ctx.fillStyle = "#f6c85f";
  ctx.fillRect(boss.x + 35, boss.y + 18, 12, 8);
  ctx.fillRect(boss.x + 83, boss.y + 18, 12, 8);

  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(180, 18, 440, 9);

  ctx.fillStyle = "#ff6685";
  ctx.fillRect(180, 18, 440 * (boss.hp / boss.maxHp), 9);

  ctx.font = "bold 11px Arial";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("BOSS HEALTH", W / 2, 13);
}

function drawPowerUps() {
  const colors = {
    rapid: "#f6c85f",
    triple: "#46e6be",
    shield: "#62a8ff",
    life: "#ff6685"
  };

  for (const p of powerUps) {
    ctx.fillStyle = colors[p.type];
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#08131e";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.fillText(
      { rapid: "R", triple: "3", shield: "S", life: "+" }[p.type],
      p.x,
      p.y + 4
    );
  }
}

function draw() {
  ctx.fillStyle = "#080f1d";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(70,230,190,.07)";

  for (let x = 0; x < W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  for (let y = 0; y < H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#ffffff";

  for (const star of stars) {
    ctx.globalAlpha = 0.35 + star.size / 4;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }

  ctx.globalAlpha = 1;

  for (const e of enemies) {
    if (e.alive) drawEnemy(e);
  }

  drawBoss();

  if (player) {
    if (performance.now() > invulnerableUntil ||
        Math.floor(performance.now() / 100) % 2 === 0) {
      drawShip(player.x, player.y, player.w, player.h, "#f6c85f");
    }

    if (performance.now() < shieldUntil) {
      ctx.strokeStyle = "#62a8ff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        player.x + player.w / 2,
        player.y + player.h / 2,
        32,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  }

  ctx.fillStyle = "#ffffff";
  for (const s of shots) {
    ctx.fillRect(s.x, s.y, 4, 13);
  }

  ctx.fillStyle = "#ff6685";
  for (const s of enemyShots) {
    ctx.fillRect(s.x, s.y, 5, 11);
  }

  drawPowerUps();

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }

  ctx.globalAlpha = 1;

  ctx.textAlign = "left";
  ctx.font = "bold 15px Arial";
  ctx.fillStyle = "#46e6be";
  ctx.fillText(`WAVE ${wave}`, 18, 27);
// Wave countdown display
ctx.textAlign = "right";
ctx.font = "bold 20px Arial";
ctx.fillStyle = waveTimeLeft <= 10 ? "#ff6685" : "#f6c85f";
ctx.fillText(
  `TIME: ${Math.ceil(waveTimeLeft)}s`,
  W - 18,
  27
);
// Display earned bonuses
if (performance.now() < bonusMessageUntil && bonusMessage) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 20px Arial";
  ctx.fillStyle = "#46e6be";
  ctx.shadowColor = "#46e6be";
  ctx.shadowBlur = 15;
  ctx.fillText(bonusMessage, W / 2, H / 2 + 115);
  ctx.restore();
}
  if (performance.now() < waveMessageUntil && running) {
    ctx.textAlign = "center";
    ctx.font = "bold 30px Arial";
    ctx.fillStyle = "#f6c85f";
    ctx.fillText(
      boss ? "BOSS INCOMING!" : `WAVE ${wave}`,
      W / 2,
      H / 2
    );
  }
if (performance.now() < incomingWarningUntil && running) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 34px Arial";
  ctx.fillStyle = "#ff6685";
  ctx.shadowColor = "#ff6685";
  ctx.shadowBlur = 18;
  ctx.fillText("⚠ INCOMING!", W / 2, H / 2 + 70);
  ctx.restore();
}

  if (!running && !gameOver) {
    ctx.fillStyle = "rgba(4,9,18,.76)";
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 30px Arial";
    ctx.fillText("READY PLAYER ONE?", W / 2, H / 2 - 8);

    ctx.font = "15px Arial";
    ctx.fillStyle = "#46e6be";
    ctx.fillText("PRESS START GAME", W / 2, H / 2 + 25);
  }

  if (gameOver) {
    ctx.fillStyle = "rgba(4,9,18,.76)";
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ff6685";
    ctx.font = "bold 38px Arial";
    ctx.fillText("GAME OVER", W / 2, H / 2 - 10);

    ctx.font = "18px Arial";
    ctx.fillStyle = "#f6c85f";
    ctx.fillText(`FINAL SCORE: ${score.toLocaleString()}`, W / 2, H / 2 + 28);
  }
}

function endGame() {
  if (gameOver) return;

  running = false;
  gameOver = true;
  draw();
  submitScore();
}

function shoot() {
  const center = player.x + player.w / 2 - 2;

  if (performance.now() < tripleUntil) {
    shots.push({ x: center, y: player.y, vx: 0 });
    shots.push({ x: center - 14, y: player.y + 5, vx: -1.8 });
    shots.push({ x: center + 14, y: player.y + 5, vx: 1.8 });
  } else {
    shots.push({ x: center, y: player.y, vx: 0 });
  }
}

function dropPowerUp(x, y) {
  if (Math.random() > 0.15) return;

  const types = ["rapid", "triple", "shield", "life"];

  powerUps.push({
    x, y,
    type: types[Math.floor(Math.random() * types.length)],
    vy: 100
  });
}

function collectPowerUp(type) {
  const now = performance.now();

  if (type === "rapid") rapidUntil = now + 9000;
  if (type === "triple") tripleUntil = now + 9000;
  if (type === "shield") shieldUntil = now + 9000;

  if (type === "life" && lives < 5) {
    lives++;
    livesEl.textContent = lives;
  }

  scoreMessageEl.textContent =
    `${type.toUpperCase()} POWER-UP ACTIVATED!`;
}

function nextWave() {
  wave++;
  spawnWave();
}

function update(dt, now) {
// Countdown timer for the current wave
waveTimeLeft = Math.max(0, waveTimeLeft - dt);
  for (const star of stars) {
    star.y += star.speed * dt;
    if (star.y > H) {
      star.y = 0;
      star.x = Math.random() * W;
    }
  }

  if (keys.left) player.x -= player.speed * dt;
  if (keys.right) player.x += player.speed * dt;

  player.x = Math.max(0, Math.min(W - player.w, player.x));

  const fireDelay = now < rapidUntil ? 115 : 300;

  if (keys.fire && now - lastShot > fireDelay) {
    shoot();
    lastShot = now;
  }
// Schedule an incoming alien attack
if (
  wave >= 4 &&
  !boss &&
  now > nextDiveTime &&
  divingEnemies.length === 0
) {
  const candidates = enemies.filter(e => e.alive);

  if (candidates.length) {
    const attacker = candidates[
      Math.floor(Math.random() * candidates.length)
    ];

    attacker.diving = true;
    attacker.diveX = player.x + player.w / 2;
    attacker.diveY = H + 40;
    attacker.diveSpeed = 190 + wave * 12;

    divingEnemies.push(attacker);
    incomingWarningUntil = now + 1200;
    nextDiveTime = now + Math.max(3500, 8500 - wave * 350);
  }
}
  const alive = enemies.filter(e => e.alive);
  const enemySpeed = 25 + wave * 5;
  let edgeHit = false;

for (const e of alive) {
  if (e.diving) continue;

  e.x += enemySpeed * e.speed * dt * (e.direction || 1);

  if (e.x < 5 || e.x + e.w > W - 5) {
    edgeHit = true;
  }
}
// Move attacking aliens toward the player
for (const e of divingEnemies) {
  if (!e.alive) continue;

  const safeBoundary = player.y - e.h - (e.h * 3);

  // Hold position and prepare a surprise shot
  if (e.holding) {
    if (now >= e.nextAttack) {
      const dx = player.x + player.w / 2 - (e.x + e.w / 2);
      const dy = player.y + player.h / 2 - (e.y + e.h);
      const distance = Math.hypot(dx, dy) || 1;
      const shotSpeed = 230 + wave * 7;

      enemyShots.push({
        x: e.x + e.w / 2,
        y: e.y + e.h,
        vx: (dx / distance) * shotSpeed,
        vy: (dy / distance) * shotSpeed
      });

      e.holding = false;
      e.returning = true;
    }
  }

  // Dive toward the player
  else if (!e.returning) {
    const targetX = player.x + player.w / 2 - e.w / 2;
    const dx = targetX - e.x;

    e.x += Math.sign(dx) * Math.min(
      Math.abs(dx),
      e.diveSpeed * dt
    );

    e.y += e.diveSpeed * dt;

    if (e.y >= safeBoundary) {
      e.y = safeBoundary;
      e.holding = true;
      e.nextAttack = now + 400 + Math.random() * 900;
    }
  }

  // Retreat after firing
  else {
    e.y -= e.diveSpeed * dt;

    if (e.y + e.h < 0) {
      e.alive = false;
    }
  }
}

divingEnemies = divingEnemies.filter(e => e.alive);

if (edgeHit) {
  for (const e of alive) {
    if (e.diving) continue;

    e.direction = -(e.direction || 1);
    e.y += 13;

    if (e.x < 5) {
      e.x = 5;
    }

    if (e.x + e.w > W - 5) {
      e.x = W - e.w - 5;
    }
  }
}
  if (alive.length && now - lastEnemyShot > Math.max(300, 1000 - wave * 45)) {
    const shooter = alive[Math.floor(Math.random() * alive.length)];

    enemyShots.push({
      x: shooter.x + shooter.w / 2,
      y: shooter.y + shooter.h,
      vx: 0,
      vy: 190 + wave * 8
    });

    lastEnemyShot = now;
  }

  if (boss) {
    boss.x += boss.direction * (150 + wave * 5) * dt;

    if (boss.x < 5 || boss.x + boss.w > W - 5) {
      boss.direction *= -1;
    }

    if (now - boss.lastShot > 700) {
      enemyShots.push({
        x: boss.x + boss.w / 2,
        y: boss.y + boss.h,
        vx: 0,
        vy: 220 + wave * 8
      });

      enemyShots.push({
        x: boss.x + 25,
        y: boss.y + boss.h,
        vx: -65,
        vy: 190 + wave * 8
      });

      enemyShots.push({
        x: boss.x + boss.w - 25,
        y: boss.y + boss.h,
        vx: 65,
        vy: 190 + wave * 8
      });

      boss.lastShot = now;
    }
  }

  for (const s of shots) {
    s.y -= 430 * dt;
    s.x += (s.vx || 0) * 60 * dt;
  }

  for (const s of enemyShots) {
    s.y += s.vy * dt;
    s.x += (s.vx || 0) * dt;
  }

  shots = shots.filter(s => s.y > -20 && s.x > -20 && s.x < W + 20);
  enemyShots = enemyShots.filter(s => s.y < H + 20);

  if (boss) {
    for (const s of shots) {
      if (
        s.x < boss.x + boss.w &&
        s.x + 4 > boss.x &&
        s.y < boss.y + boss.h &&
        s.y + 13 > boss.y
      ) {
        boss.hp--;
        s.y = -30;
      }
    }
  }

  for (const s of shots) {
    for (const e of enemies) {
      if (
        e.alive &&
        s.x < e.x + e.w &&
        s.x + 4 > e.x &&
        s.y < e.y + e.h &&
        s.y + 13 > e.y
      ) {
        e.hp--;
        s.y = -30;

        if (e.hp <= 0) {
          e.alive = false;
          score += e.points;
          scoreEl.textContent = String(score).padStart(4, "0");
          createExplosion(e.x + 15, e.y + 12, e.color);
          dropPowerUp(e.x + 15, e.y + 12);
        }
      }
    }
  }

  if (boss && boss.hp <= 0) {
    score += 2500 + wave * 100;
    bonusMessage = `BOSS DESTROYED! +${2500 + wave * 100}`;
    bonusMessageUntil = performance.now() + 3000;
    scoreEl.textContent = String(score).padStart(4, "0");
    createExplosion(boss.x + boss.w / 2, boss.y + boss.h / 2, "#ff6685", 45);
    boss = null;
  }

  for (const s of enemyShots) {
    if (
      s.x < player.x + player.w &&
      s.x + 5 > player.x &&
      s.y < player.y + player.h &&
      s.y + 11 > player.y &&
      now > invulnerableUntil
    ) {
      s.y = H + 30;

      if (now < shieldUntil) {
        createExplosion(player.x + 20, player.y + 10, "#62a8ff", 8);
      } else {
        lives--;
        livesEl.textContent = lives;
        invulnerableUntil = now + 1200;
        createExplosion(player.x + 20, player.y + 10, "#f6c85f", 18);

        if (lives <= 0) {
          endGame();
          return;
        }
      }
    }
  }

  for (const p of powerUps) {
    p.y += p.vy * dt;

    if (
      p.x > player.x - 10 &&
      p.x < player.x + player.w + 10 &&
      p.y > player.y - 10 &&
      p.y < player.y + player.h + 10
    ) {
      collectPowerUp(p.type);
      p.y = H + 100;
    }
  }

  powerUps = powerUps.filter(p => p.y < H + 20);

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }

  particles = particles.filter(p => p.life > 0);

// Award bonuses when the wave is cleared
if (
  enemies.some(e => e.alive) === false &&
  !boss &&
  !waveBonusAwarded
) {
  waveBonusAwarded = true;

  let bonus = 0;
  let messages = [];

  // Speed bonus
  if (waveTimeLeft >= 40) {
    bonus += 1000;
    messages.push("SPEED BONUS +1,000");
  } else if (waveTimeLeft >= 25) {
    bonus += 600;
    messages.push("SPEED BONUS +600");
  } else if (waveTimeLeft > 0) {
    bonus += 300;
    messages.push("SPEED BONUS +300");
  }

  // Perfect wave
  if (lives >= waveStartLives) {
    bonus += 500;
    perfectWaveStreak++;
    messages.push("PERFECT WAVE +500");
  } else {
    perfectWaveStreak = 0;
  }

  // Three-wave streak
  if (perfectWaveStreak > 0 && perfectWaveStreak % 3 === 0) {
    bonus += 1500;
    messages.push("3-WAVE STREAK +1,500");
  }

  score += bonus;
  scoreEl.textContent = String(score).padStart(4, "0");

  bonusMessage = messages.join("  |  ");
bonusMessageUntil = now + 2500;
}
// Wait before starting the next wave
if (
  waveBonusAwarded &&
  enemies.every(e => !e.alive) &&
  !boss &&
  now >= bonusMessageUntil
) {
  nextWave();
}

}
function loop(now = 0) {
  if (!running) return;

  const dt = Math.min((now - lastTime) / 1000, 0.04);
  lastTime = now;

  update(dt, now);
  draw();

  if (running) requestAnimationFrame(loop);
}

function start() {
  const name = playerNameEl.value.trim();

  if (!/^[a-zA-Z0-9_-]{3,16}$/.test(name)) {
    scoreMessageEl.textContent =
      "Enter a username with 3–16 letters, numbers, _ or -.";
    playerNameEl.focus();
    return;
  }

  reset();

  keys = { left: false, right: false, fire: false };
  running = true;
  gameOver = false;

  lastShot = 0;
  lastEnemyShot = performance.now();
  lastTime = performance.now();

  scoreMessageEl.textContent = "Defend the galaxy!";
  requestAnimationFrame(loop);
}

document.addEventListener("keydown", e => {
  if (["ArrowLeft", "ArrowRight", " "].includes(e.key)) {
    e.preventDefault();
  }

  if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
    keys.left = true;
  }

  if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
    keys.right = true;
  }

  if (e.key === " ") keys.fire = true;
});

document.addEventListener("keyup", e => {
  if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
    keys.left = false;
  }

  if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
    keys.right = false;
  }

  if (e.key === " ") keys.fire = false;
});

function holdButton(id, key) {
  const el = document.getElementById(id);

  el.addEventListener("pointerdown", e => {
    e.preventDefault();
    keys[key] = true;
  });

  ["pointerup", "pointerleave", "pointercancel"].forEach(evt => {
    el.addEventListener(evt, () => {
      keys[key] = false;
    });
  });
}

holdButton("left", "left");
holdButton("right", "right");
holdButton("fire", "fire");

startBtn.addEventListener("click", start);

reset();
draw();
loadLeaderboard();
