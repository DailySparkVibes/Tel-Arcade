
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const startBtn = document.getElementById("start");
const playerNameEl = document.getElementById("player-name");
const scoreMessageEl = document.getElementById("score-message");
const leaderboardEl = document.getElementById("leaderboard-list");

let player, enemies, shots, enemyShots, score, lives, running, keys, lastShot, lastEnemyShot;

const W = canvas.width, H = canvas.height;

async function loadLeaderboard() {
  try {
    const response = await fetch("/api/leaderboard");
    const data = await response.json();

    if (!response.ok || !data.ok) throw new Error("Leaderboard unavailable");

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
    leaderboardEl.textContent = "Could not load leaderboard. Refresh to try again.";
  }
}

async function submitScore() {
  const name = playerNameEl.value.trim();

  try {
    const response = await fetch("/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, score })
    });

    const data = await response.json();

    if (!response.ok || !data.ok) {
      scoreMessageEl.textContent = data.message || "Score could not be saved.";
      return;
    }

    scoreMessageEl.textContent =
      `Score saved! Your personal best: ${data.personalBest.toLocaleString()}`;

    await loadLeaderboard();
  } catch {
    scoreMessageEl.textContent = "Could not connect to the score server.";
  }
}

function reset() {
  player = { x: W / 2 - 22, y: H - 55, w: 44, h: 18, speed: 5 };
  enemies = [];

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 9; col++) {
      enemies.push({ x: 80 + col * 70, y: 65 + row * 48, w: 30, h: 22, alive: true });
    }
  }

  shots = [];
  enemyShots = [];
  score = 0;
  lives = 3;

  scoreEl.textContent = "0000";
  livesEl.textContent = lives;
}

function drawShip(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x + 8, y + 7, w - 16, h - 7);
  ctx.fillRect(x + 15, y, w - 30, h);
  ctx.fillRect(x, y + h - 5, w, 5);
}

function draw() {
  ctx.fillStyle = "#080f1d";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(70,230,190,.08)";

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

  ctx.fillStyle = "#46e6be";

  for (const e of enemies) {
    if (e.alive) {
      ctx.fillRect(e.x + 5, e.y, 20, 5);
      ctx.fillRect(e.x, e.y + 5, 30, 12);
      ctx.fillRect(e.x + 4, e.y + 17, 6, 5);
      ctx.fillRect(e.x + 20, e.y + 17, 6, 5);

      ctx.fillStyle = "#080f1d";
      ctx.fillRect(e.x + 7, e.y + 8, 4, 4);
      ctx.fillRect(e.x + 19, e.y + 8, 4, 4);
      ctx.fillStyle = "#46e6be";
    }
  }

  if (player) drawShip(player.x, player.y, player.w, player.h, "#f6c85f");

  ctx.fillStyle = "#fff";
  for (const s of shots) ctx.fillRect(s.x, s.y, 4, 12);

  ctx.fillStyle = "#ff6685";
  for (const s of enemyShots) ctx.fillRect(s.x, s.y, 4, 10);

  if (!running) {
    ctx.fillStyle = "rgba(4,9,18,.72)";
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    ctx.font = "bold 30px Arial";
    ctx.fillText("READY PLAYER ONE?", W / 2, H / 2 - 8);

    ctx.font = "15px Arial";
    ctx.fillStyle = "#46e6be";
    ctx.fillText("PRESS START GAME", W / 2, H / 2 + 25);
  }
}

function endGame(message) {
  running = false;
  draw();

  ctx.fillStyle = "#f6c85f";
  ctx.textAlign = "center";
  ctx.font = "bold 24px Arial";
  ctx.fillText(message, W / 2, H / 2 + 65);

  submitScore();
}

function loop(now = 0) {
  if (!running) return;

  if (keys.left) player.x -= player.speed;
  if (keys.right) player.x += player.speed;

  player.x = Math.max(0, Math.min(W - player.w, player.x));

  if (keys.fire && now - lastShot > 300) {
    shots.push({ x: player.x + player.w / 2 - 2, y: player.y });
    lastShot = now;
  }

  if (now - lastEnemyShot > 850 && enemies.some(e => e.alive)) {
    const alive = enemies.filter(e => e.alive);
    const e = alive[Math.floor(Math.random() * alive.length)];
    enemyShots.push({ x: e.x + 15, y: e.y + 22 });
    lastEnemyShot = now;
  }

  shots.forEach(s => s.y -= 7);
  enemyShots.forEach(s => s.y += 4);

  shots = shots.filter(s => s.y > -15);
  enemyShots = enemyShots.filter(s => s.y < H + 10);

  for (const s of shots) {
    for (const e of enemies) {
      if (e.alive && s.x < e.x + e.w && s.x + 4 > e.x &&
          s.y < e.y + e.h && s.y + 12 > e.y) {
        e.alive = false;
        s.y = -30;
        score += 100;
        scoreEl.textContent = String(score).padStart(4, "0");
      }
    }
  }

  for (const s of enemyShots) {
    if (s.x < player.x + player.w && s.x + 4 > player.x &&
        s.y < player.y + player.h && s.y + 10 > player.y) {
      s.y = H + 30;
      lives--;
      livesEl.textContent = lives;

      if (lives <= 0) return endGame("GAME OVER");
    }
  }

  const alive = enemies.filter(e => e.alive);

  if (!alive.length) return endGame("GALAXY SAVED!");

  draw();
  requestAnimationFrame(loop);
}

function start() {
  const name = playerNameEl.value.trim();

  if (!/^[a-zA-Z0-9_-]{3,16}$/.test(name)) {
    scoreMessageEl.textContent =
      "Enter a username with 3–16 letters, numbers, _ or -.";
    playerNameEl.focus();
    return;
  }

  scoreMessageEl.textContent = "Game in progress...";
  reset();

  keys = { left: false, right: false, fire: false };
  running = true;

  lastShot = 0;
  lastEnemyShot = 0;

  requestAnimationFrame(loop);
}

document.addEventListener("keydown", e => {
  if (["ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();

  if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") keys.left = true;
  if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") keys.right = true;
  if (e.key === " ") keys.fire = true;
});

document.addEventListener("keyup", e => {
  if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") keys.left = false;
  if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") keys.right = false;
  if (e.key === " ") keys.fire = false;
});

function holdButton(id, key) {
  const el = document.getElementById(id);

  el.addEventListener("pointerdown", e => {
    e.preventDefault();
    keys[key] = true;
  });

  ["pointerup", "pointerleave", "pointercancel"].forEach(evt => {
    el.addEventListener(evt, () => keys[key] = false);
  });
}

holdButton("left", "left");
holdButton("right", "right");
holdButton("fire", "fire");

startBtn.addEventListener("click", start);

reset();
keys = { left: false, right: false, fire: false };
draw();
loadLeaderboard();
