const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const startOverlay = document.getElementById("start");
const soloButton = document.getElementById("soloButton");
const hostButton = document.getElementById("hostButton");
const joinButton = document.getElementById("joinButton");
const roomInput = document.getElementById("roomInput");
const connectionStatus = document.getElementById("connectionStatus");
const leaderboard = document.getElementById("leaderboard");
const healthEl = document.getElementById("health");
const ammoEl = document.getElementById("ammo");
const reserveEl = document.getElementById("reserve");
const waveEl = document.getElementById("wave");
const messageEl = document.getElementById("message");
const damageEl = document.getElementById("damage");

const map = [
  "1111111111111111",
  "1000000000000001",
  "1011110111110101",
  "1000010000010001",
  "1111011111011101",
  "1001000001000001",
  "1011011101111101",
  "1000010000000001",
  "1011110110111101",
  "1000000100001001",
  "1011101111101001",
  "1000100000001001",
  "1110111111101001",
  "1000000000100001",
  "1011111110101101",
  "1111111111111111"
];

const player = { x: 1.7, y: 1.7, angle: 0, health: 100, ammo: 12, reserve: 72 };
const zBuffer = [];
let enemies = [];
let bullets = [];
let particles = [];
let running = false;
let wave = 1;
let lastTime = 0;
let bob = 0;
let muzzle = 0;
let keys = {};
let messageTimer = 0;
let gameMode = "solo";
let networkSendTimer = 0;
const network = { socket: null, playerId: null, room: null, players: [], pending: null };

function resize() {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  ctx.imageSmoothingEnabled = false;
}
addEventListener("resize", resize);
resize();

function isWall(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);
  return my < 0 || my >= map.length || mx < 0 || mx >= map[0].length || map[my][mx] !== "0";
}

function showMessage(text, duration = 1.2) {
  messageEl.textContent = text;
  messageEl.classList.add("show");
  messageTimer = duration;
}

function startWave() {
  if (gameMode !== "solo") return;
  enemies = [];
  const count = 3 + wave * 2;
  for (let i = 0; i < count; i++) {
    let x, y;
    do {
      x = 1 + Math.random() * (map[0].length - 2);
      y = 1 + Math.random() * (map.length - 2);
    } while (isWall(x, y) || Math.hypot(x - player.x, y - player.y) < 5);
    enemies.push({ x, y, health: 2 + Math.floor(wave / 3), speed: .45 + wave * .025, hit: 0, angle: 0 });
  }
  waveEl.textContent = `WAVE ${wave}`;
  showMessage(`WAVE ${wave} // ${count} HOSTILES`, 2);
}

function resetGame(mode = "solo") {
  Object.assign(player, { x: 1.7, y: 1.7, angle: 0, health: 100, ammo: 12, reserve: 72 });
  wave = 1;
  gameMode = mode;
  particles = [];
  bullets = [];
  updateHud();
  enemies = [];
  if (mode === "solo") {
    startWave();
  } else {
    waveEl.textContent = `ROOM ${network.room}`;
    showMessage("ONLINE // ELIMINATE THE OPPONENTS", 2.5);
  }
}

function updateHud() {
  healthEl.textContent = Math.max(0, Math.ceil(player.health));
  ammoEl.textContent = player.ammo;
  reserveEl.textContent = player.reserve;
}

function resetTitle() {
  startOverlay.querySelector(".eyebrow").textContent = "COMBAT SIMULATION // 01";
  startOverlay.querySelector("h1").innerHTML = "NEON<br /><span>STRIKE</span>";
}

function startSolo() {
  resetTitle();
  startOverlay.classList.add("hidden");
  canvas.requestPointerLock();
  resetGame();
  running = true;
}

soloButton.addEventListener("click", startSolo);
hostButton.addEventListener("click", () => connectMultiplayer(true));
joinButton.addEventListener("click", () => {
  const room = roomInput.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(room)) {
    connectionStatus.textContent = "ENTER A 6-CHARACTER ROOM CODE";
    return;
  }
  connectMultiplayer(false, room);
});
roomInput.addEventListener("input", () => {
  roomInput.value = roomInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
});

function connectMultiplayer(create, room = "") {
  if (network.pending || network.socket) return;
  const baseUrl = window.MULTIPLAYER_SERVER_URL;
  if (!baseUrl) {
    connectionStatus.textContent = "MULTIPLAYER SERVER IS NOT CONFIGURED";
    return;
  }

  const url = new URL(baseUrl);
  if (room) url.searchParams.set("room", room);
  if (create) url.searchParams.set("create", "1");
  connectionStatus.textContent = "CONNECTING TO ARENA...";
  hostButton.disabled = true;
  joinButton.disabled = true;
  canvas.requestPointerLock();

  let socket;
  try {
    socket = new WebSocket(url);
  } catch (error) {
    connectionStatus.textContent = "COULD NOT CONNECT TO THE MULTIPLAYER SERVER";
    hostButton.disabled = false;
    joinButton.disabled = false;
    return;
  }
  network.pending = socket;

  socket.addEventListener("message", (event) => {
    let data;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }

    if (data.type === "error") {
      connectionStatus.textContent = data.message;
      socket.close();
      return;
    }
    if (data.type === "welcome") {
      if (network.pending !== socket) return;
      network.pending = null;
      network.socket = socket;
      network.playerId = data.playerId;
      network.room = data.room;
      network.players = data.players;
      connectionStatus.textContent = "";
      hostButton.disabled = false;
      joinButton.disabled = false;
      resetTitle();
      startOverlay.classList.add("hidden");
      resetGame("multi");
      const self = data.players.find((p) => p.id === network.playerId);
      if (self) Object.assign(player, { x: self.x, y: self.y, angle: self.angle });
      running = true;
      return;
    }
    if (data.type === "state" && network.socket === socket) {
      network.players = data.players.filter((p) => p.id !== network.playerId);
      const self = data.players.find((p) => p.id === network.playerId);
      if (self) {
        const wasEliminated = player.health <= 0;
        player.health = self.health;
        if (self.health <= 0) {
          showMessage("ELIMINATED // RESPAWNING", 1.2);
        } else if (wasEliminated) {
          player.x = self.x;
          player.y = self.y;
          player.angle = self.angle;
        }
        updateHud();
      }
      updateLeaderboard(data.players);
    }
  });

  socket.addEventListener("error", () => {
    connectionStatus.textContent = "SERVER UNAVAILABLE - TRY AGAIN";
  });
  socket.addEventListener("close", () => {
    if (network.pending === socket) network.pending = null;
    if (network.socket === socket) {
      network.socket = null;
      network.playerId = null;
      network.room = null;
      network.players = [];
      if (gameMode === "multi") {
        running = false;
        document.exitPointerLock();
        startOverlay.classList.remove("hidden");
        connectionStatus.textContent = "DISCONNECTED FROM MULTIPLAYER";
      }
    }
    hostButton.disabled = false;
    joinButton.disabled = false;
  });
}

function updateLeaderboard(players) {
  leaderboard.replaceChildren();
  for (const entry of [...players].sort((a, b) => b.score - a.score).slice(0, 5)) {
    const row = document.createElement("span");
    row.textContent = `${entry.name}  //  ${entry.score}`;
    row.style.color = entry.color;
    leaderboard.append(row);
  }
}

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement !== canvas && running && player.health > 0) {
    showMessage("CLICK ARENA TO RE-ENTER", 99);
  }
});

canvas.addEventListener("click", () => {
  if (!running) return;
  if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
});

document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement === canvas) player.angle += event.movementX * .0022;
});

document.addEventListener("keydown", (event) => {
  keys[event.code] = true;
  if (event.code === "KeyR") reload();
});
document.addEventListener("keyup", (event) => keys[event.code] = false);

canvas.addEventListener("mousedown", (event) => {
  if (event.button === 0) shoot();
});

function reload() {
  if (player.ammo === 12 || player.reserve <= 0 || !running) return;
  const needed = 12 - player.ammo;
  const amount = Math.min(needed, player.reserve);
  player.reserve -= amount;
  player.ammo += amount;
  showMessage("RELOADING");
  updateHud();
}

function shoot() {
  if (!running || player.health <= 0) return;
  if (player.ammo <= 0) {
    showMessage("EMPTY // PRESS R");
    return;
  }
  player.ammo--;
  muzzle = 1;
  updateHud();
  if (gameMode === "multi" && network.socket?.readyState === WebSocket.OPEN) {
    network.socket.send(JSON.stringify({ type: "shoot" }));
    return;
  }

  let target = null;
  let targetScreenX = Infinity;
  const rayAngle = player.angle;
  const spread = .012;
  const rayX = rayAngle + (Math.random() - .5) * spread;
  for (const enemy of enemies) {
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const dist = Math.hypot(dx, dy);
    let relative = Math.atan2(dy, dx) - rayX;
    relative = Math.atan2(Math.sin(relative), Math.cos(relative));
    if (Math.abs(relative) < .025 + .12 / dist && dist < 12) {
      if (dist < targetScreenX) {
        targetScreenX = dist;
        target = enemy;
      }
    }
  }

  if (target) {
    target.health--;
    target.hit = 1;
    if (target.health <= 0) {
      for (let i = 0; i < 12; i++) {
        particles.push({ x: target.x, y: target.y, life: 1, vx: (Math.random()-.5)*1.5, vy: (Math.random()-.5)*1.5 });
      }
      enemies.splice(enemies.indexOf(target), 1);
    }
  }
}

function movePlayer(dt) {
  let forward = 0, strafe = 0;
  if (keys.KeyW) forward += 1;
  if (keys.KeyS) forward -= 1;
  if (keys.KeyA) strafe -= 1;
  if (keys.KeyD) strafe += 1;
  const length = Math.hypot(forward, strafe);
  if (!length) return;
  forward /= length;
  strafe /= length;
  const sprint = keys.ShiftLeft || keys.ShiftRight ? 1.55 : 1;
  const speed = 2.5 * sprint * dt;
  const dx = (Math.cos(player.angle) * forward + Math.cos(player.angle + Math.PI/2) * strafe) * speed;
  const dy = (Math.sin(player.angle) * forward + Math.sin(player.angle + Math.PI/2) * strafe) * speed;
  if (!isWall(player.x + dx, player.y)) player.x += dx;
  if (!isWall(player.x, player.y + dy)) player.y += dy;
  bob += dt * 9 * sprint;
}

function updateEnemies(dt) {
  for (const enemy of enemies) {
    enemy.hit = Math.max(0, enemy.hit - dt * 4);
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    enemy.angle = Math.atan2(dy, dx);
    if (dist > .55) {
      const step = enemy.speed * dt;
      const nx = enemy.x + dx / dist * step;
      const ny = enemy.y + dy / dist * step;
      if (!isWall(nx, enemy.y)) enemy.x = nx;
      if (!isWall(enemy.x, ny)) enemy.y = ny;
    } else if (!enemy.cooldown || enemy.cooldown <= 0) {
      player.health -= 8;
      enemy.cooldown = .8;
      damageEl.style.opacity = "1";
      setTimeout(() => damageEl.style.opacity = "0", 100);
      updateHud();
      if (player.health <= 0) endGame();
    }
    enemy.cooldown = enemy.cooldown ? enemy.cooldown - dt : 0;
  }

  for (const particle of particles) {
    particle.life -= dt * 1.8;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  particles = particles.filter(p => p.life > 0);

  if (gameMode === "solo" && running && enemies.length === 0) {
    running = false;
    setTimeout(() => {
      wave++;
      player.reserve = Math.min(99, player.reserve + 18);
      player.health = Math.min(100, player.health + 20);
      updateHud();
      running = true;
      leaderboard.replaceChildren();
      startWave();
    }, 1800);
    showMessage("SECTOR CLEAR", 1.8);
  }
}

function endGame() {
  running = false;
  document.exitPointerLock();
  startOverlay.classList.remove("hidden");
  startOverlay.querySelector(".eyebrow").textContent = "MISSION TERMINATED";
  startOverlay.querySelector("h1").innerHTML = "GAME<br /><span>OVER</span>";
}

function castRay(angle) {
  let distance = 0;
  const step = .025;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  while (distance < 20) {
    const x = player.x + dx * distance;
    const y = player.y + dy * distance;
    if (isWall(x, y)) break;
    distance += step;
  }
  return distance;
}

function drawWorld() {
  const w = canvas.width;
  const h = canvas.height;
  const horizon = h * .5 + Math.sin(bob) * 3;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#111925");
  sky.addColorStop(1, "#263846");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon);

  ctx.save();
  ctx.strokeStyle = "rgba(102,246,255,.07)";
  ctx.lineWidth = Math.max(1, devicePixelRatio);
  for (let row = 1; row <= 10; row++) {
    const depth = row / 10;
    const y = horizon - (1 - depth) * (1 - depth) * horizon;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let col = -8; col <= 8; col++) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + col * 3, horizon);
    ctx.lineTo(w / 2 + col * w / 8, 0);
    ctx.stroke();
  }
  const ceilingLight = ctx.createLinearGradient(w*.38, 0, w*.62, 0);
  ceilingLight.addColorStop(0, "rgba(102,246,255,0)");
  ceilingLight.addColorStop(.5, "rgba(102,246,255,.22)");
  ceilingLight.addColorStop(1, "rgba(102,246,255,0)");
  ctx.fillStyle = ceilingLight;
  ctx.fillRect(w*.38, horizon*.93, w*.24, Math.max(2, h*.005));
  ctx.restore();

  const floor = ctx.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, "#17202a");
  floor.addColorStop(1, "#080a0d");
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, w, h - horizon);

  ctx.save();
  ctx.strokeStyle = "rgba(102,246,255,.13)";
  ctx.lineWidth = Math.max(1, devicePixelRatio);
  for (let row = 1; row <= 13; row++) {
    const depth = row / 13;
    const y = horizon + depth * depth * (h - horizon);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let col = -8; col <= 8; col++) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + col * 3, horizon);
    ctx.lineTo(w / 2 + col * w / 8, h);
    ctx.stroke();
  }
  ctx.restore();

  zBuffer.length = 0;
  const fov = Math.PI / 3;
  const columns = Math.ceil(w / 2);
  for (let i = 0; i < columns; i++) {
    const screenRatio = i / columns;
    const rayAngle = player.angle - fov / 2 + screenRatio * fov;
    let distance = castRay(rayAngle);
    distance *= Math.cos(rayAngle - player.angle);
    zBuffer[i] = distance;

    const wallHeight = Math.min(h * 2, h / Math.max(.001, distance) * .75);
    const top = horizon - wallHeight / 2;
    const shade = Math.max(28, 155 - distance * 11);
    const hitX = player.x + Math.cos(rayAngle) * distance;
    const hitY = player.y + Math.sin(rayAngle) * distance;
    const edge = (Math.abs(hitX - Math.round(hitX)) < .035 || Math.abs(hitY - Math.round(hitY)) < .035);
    const panelU = Math.abs(hitX - Math.floor(hitX) - .5) < .035 || Math.abs(hitY - Math.floor(hitY) - .5) < .035;
    const tint = panelU ? 1.22 : 1;
    ctx.fillStyle = edge ? `rgb(${shade*.48}, ${shade*.68}, ${shade*.72})` : `rgb(${shade*.42*tint}, ${shade*.52*tint}, ${shade*.55*tint})`;
    ctx.fillRect(i * 2, top, 2, wallHeight);

    ctx.globalAlpha = Math.min(.25, .08 + 1 / distance * .04);
    ctx.fillStyle = "#05080c";
    for (const seam of [.18, .5, .82]) {
      ctx.fillRect(i * 2, top + wallHeight * seam, 2, Math.max(1, wallHeight * .006));
    }
    if (panelU && distance < 8) {
      ctx.globalAlpha = Math.max(0, .35 - distance * .035);
      ctx.fillStyle = "#66f6ff";
      ctx.fillRect(i * 2, top + wallHeight * .28, 2, Math.max(2, wallHeight * .025));
    }
    ctx.globalAlpha = 1;
  }

  drawSprites();
  drawGun();

  const vignette = ctx.createRadialGradient(w/2, h/2, h*.18, w/2, h/2, h*.78);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,.62)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function drawSprites() {
  const w = canvas.width;
  const h = canvas.height;
  const horizon = h * .5 + Math.sin(bob) * 3;
  const fov = Math.PI / 3;
  const sprites = enemies.concat(network.players.filter((remote) => remote.health > 0).map((remote) => ({
    ...remote,
    kind: "player",
    hit: 0
  })));
  const visible = sprites.sort((a, b) => {
    return Math.hypot(b.x-player.x, b.y-player.y) - Math.hypot(a.x-player.x, a.y-player.y);
  });

  for (const enemy of visible) {
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    let angle = Math.atan2(dy, dx) - player.angle;
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (Math.abs(angle) > fov * .65) continue;

    const distance = Math.hypot(dx, dy);
    const screenX = (angle / fov + .5) * w;
    const size = h / Math.max(.35, distance) * .48;
    const column = Math.floor(screenX / 2);
    if (column >= 0 && column < zBuffer.length && distance > zBuffer[column] + .15) continue;

    ctx.save();
    ctx.translate(screenX, horizon + size * .08);
    ctx.scale(1, 1);

    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.beginPath();
    ctx.ellipse(0, size * .42, size * .34, size * .09, 0, 0, Math.PI*2);
    ctx.fill();

    const spriteColor = enemy.color || "#ff416c";
    ctx.fillStyle = enemy.hit ? "#ffffff" : spriteColor;
    ctx.shadowColor = spriteColor;
    ctx.shadowBlur = enemy.hit ? 20 : 14;
    ctx.beginPath();
    ctx.moveTo(-size*.22, size*.42);
    ctx.lineTo(-size*.26, -size*.12);
    ctx.lineTo(-size*.16, -size*.36);
    ctx.lineTo(0, -size*.43);
    ctx.lineTo(size*.16, -size*.36);
    ctx.lineTo(size*.26, -size*.12);
    ctx.lineTo(size*.22, size*.42);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#090b0f";
    ctx.fillRect(-size*.13, -size*.28, size*.26, size*.12);
    ctx.fillStyle = "#66f6ff";
    ctx.shadowColor = "#66f6ff";
    ctx.fillRect(-size*.09, -size*.245, size*.06, size*.025);
    ctx.fillRect(size*.03, -size*.245, size*.06, size*.025);
    if (enemy.kind === "player") {
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(4,8,13,.8)";
      ctx.fillRect(-size*.35, -size*.58, size*.7, size*.1);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${Math.max(9, size*.09)}px Arial`;
      ctx.textAlign = "center";
      ctx.fillText(enemy.name || "PLAYER", 0, -size*.505);
    }
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = "#ffd166";
  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = 8;
  for (const p of particles) {
    const dx = p.x - player.x;
    const dy = p.y - player.y;
    let angle = Math.atan2(dy, dx) - player.angle;
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (Math.abs(angle) > fov / 2) continue;
    const dist = Math.hypot(dx, dy);
    const x = (angle/fov+.5)*w;
    const y = horizon;
    ctx.globalAlpha = p.life;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, h/dist*.018), 0, Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGun() {
  const w = canvas.width;
  const h = canvas.height;
  const kick = muzzle * 18;
  const sway = Math.sin(bob) * 5;
  ctx.save();
  ctx.translate(w/2 + sway, h + kick);

  const metal = ctx.createLinearGradient(-w*.07, -h*.2, w*.07, -h*.2);
  metal.addColorStop(0, "#11161b");
  metal.addColorStop(.35, "#3a444c");
  metal.addColorStop(.55, "#202830");
  metal.addColorStop(1, "#090d11");
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(-w*.09, -h*.13);
  ctx.lineTo(-w*.056, -h*.25);
  ctx.lineTo(-w*.032, -h*.285);
  ctx.lineTo(w*.042, -h*.285);
  ctx.lineTo(w*.06, -h*.24);
  ctx.lineTo(w*.09, -h*.13);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#080c10";
  ctx.fillRect(-w*.018, -h*.37, w*.036, h*.15);
  ctx.fillStyle = "#58636b";
  ctx.fillRect(-w*.025, -h*.30, w*.05, h*.018);
  ctx.fillStyle = "#151b21";
  ctx.fillRect(-w*.018, -h*.27, w*.036, h*.13);
  ctx.fillStyle = "#77848b";
  ctx.fillRect(-w*.009, -h*.26, w*.004, h*.08);
  ctx.fillRect(w*.006, -h*.26, w*.004, h*.08);

  ctx.fillStyle = "#202830";
  ctx.beginPath();
  ctx.moveTo(-w*.023, -h*.17);
  ctx.lineTo(-w*.019, -h*.08);
  ctx.lineTo(w*.02, -h*.08);
  ctx.lineTo(w*.024, -h*.17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#39444c";
  ctx.fillRect(-w*.04, -h*.285, w*.08, h*.012);
  ctx.fillStyle = "#66f6ff";
  ctx.shadowColor = "#66f6ff";
  ctx.shadowBlur = 8;
  ctx.fillRect(-w*.004, -h*.36, w*.008, h*.055);
  ctx.shadowBlur = 0;

  if (muzzle > 0.15) {
    ctx.fillStyle = "#fff5b0";
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.moveTo(-w*.025, -h*.39);
    ctx.lineTo(0, -h*.48);
    ctx.lineTo(w*.025, -h*.39);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  muzzle *= .78;
}

function loop(time) {
  const dt = Math.min(.05, (time - lastTime) / 1000 || 0);
  lastTime = time;
  if (running) {
    movePlayer(dt);
    updateEnemies(dt);
    if (gameMode === "multi" && network.socket?.readyState === WebSocket.OPEN) {
      networkSendTimer += dt;
      if (networkSendTimer >= .05) {
        networkSendTimer = 0;
        network.socket.send(JSON.stringify({
          type: "move",
          x: player.x,
          y: player.y,
          angle: player.angle
        }));
      }
    }
  }
  if (messageTimer > 0) {
    messageTimer -= dt;
    if (messageTimer <= 0) messageEl.classList.remove("show");
  }
  drawWorld();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
