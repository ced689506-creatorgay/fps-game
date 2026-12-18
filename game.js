const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const startOverlay = document.getElementById("start");
const startButton = document.getElementById("startButton");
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

function resetGame() {
  Object.assign(player, { x: 1.7, y: 1.7, angle: 0, health: 100, ammo: 12, reserve: 72 });
  wave = 1;
  particles = [];
  bullets = [];
  updateHud();
  startWave();
}

function updateHud() {
  healthEl.textContent = Math.max(0, Math.ceil(player.health));
  ammoEl.textContent = player.ammo;
  reserveEl.textContent = player.reserve;
}

startButton.addEventListener("click", () => {
  startOverlay.classList.add("hidden");
  canvas.requestPointerLock();
  resetGame();
  running = true;
});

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

  if (running && enemies.length === 0) {
    running = false;
    setTimeout(() => {
      wave++;
      player.reserve = Math.min(99, player.reserve + 18);
      player.health = Math.min(100, player.health + 20);
      updateHud();
      running = true;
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
  startButton.textContent = "REDEPLOY";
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

  const floor = ctx.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, "#17202a");
  floor.addColorStop(1, "#080a0d");
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, w, h - horizon);

  ctx.globalAlpha = .12;
  ctx.fillStyle = "#66f6ff";
  for (let y = horizon; y < h; y += 28) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.globalAlpha = 1;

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
    const edge = (Math.abs(hitX - Math.round(hitX)) < .03 || Math.abs(hitY - Math.round(hitY)) < .03);
    ctx.fillStyle = edge ? `rgb(${shade*.48}, ${shade*.68}, ${shade*.72})` : `rgb(${shade*.42}, ${shade*.52}, ${shade*.55})`;
    ctx.fillRect(i * 2, top, 2, wallHeight);

    ctx.globalAlpha = .12;
    ctx.fillStyle = "#66f6ff";
    ctx.fillRect(i * 2, top, 2, 2);
    ctx.globalAlpha = 1;
  }

  drawSprites();
  drawGun();
}

function drawSprites() {
  const w = canvas.width;
  const h = canvas.height;
  const horizon = h * .5 + Math.sin(bob) * 3;
  const fov = Math.PI / 3;
  const visible = enemies.slice().sort((a, b) => {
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

    ctx.fillStyle = enemy.hit ? "#ffffff" : "#ff416c";
    ctx.shadowColor = "#ff416c";
    ctx.shadowBlur = enemy.hit ? 20 : 8;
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

  ctx.fillStyle = "#151a20";
  ctx.beginPath();
  ctx.moveTo(-w*.075, -h*.12);
  ctx.lineTo(-w*.045, -h*.25);
  ctx.lineTo(w*.045, -h*.25);
  ctx.lineTo(w*.075, -h*.12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#343d45";
  ctx.fillRect(-w*.026, -h*.34, w*.052, h*.22);
  ctx.fillStyle = "#11161b";
  ctx.fillRect(-w*.018, -h*.38, w*.036, h*.14);
  ctx.fillStyle = "#66f6ff";
  ctx.fillRect(-w*.004, -h*.36, w*.008, h*.12);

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
  }
  if (messageTimer > 0) {
    messageTimer -= dt;
    if (messageTimer <= 0) messageEl.classList.remove("show");
  }
  drawWorld();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
