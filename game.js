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
const healthFill = document.getElementById("healthFill");
const hitMarkerEl = document.getElementById("hitMarker");
const ammoEl = document.getElementById("ammo");
const reserveEl = document.getElementById("reserve");
const waveEl = document.getElementById("wave");
const messageEl = document.getElementById("message");
const damageEl = document.getElementById("damage");
const weaponNameEl = document.getElementById("weaponName");
const weaponRack = document.getElementById("weaponRack");
const primaryWeaponEl = document.getElementById("primaryWeapon");
const secondaryWeaponEl = document.getElementById("secondaryWeapon");
const skinSelect = document.getElementById("skinSelect");
const skinSwatch = document.getElementById("skinSwatch");
const skinNameEl = document.getElementById("skinName");
const skinCountEl = document.getElementById("skinCount");
const mapSelect = document.getElementById("mapSelect");
const { maps: MAPS, weapons: WEAPONS, skins: SKINS, defaultLoadout } = window.GAME_DATA;

const player = {
  x: 1.7, y: 1.7, angle: 0, health: 100,
  loadout: [], weaponSlot: 0, skinId: "volt-blue", lastShot: 0
};
const zBuffer = [];
let currentMap = MAPS[0];
let wallTexture = null;
let enemies = [];
let skinLoot = null;
let unlockedSkins;
let bullets = [];
let particles = [];
let running = false;
let wave = 1;
let lastTime = 0;
let bob = 0;
let muzzle = 0;
let keys = {};
let messageTimer = 0;
let hitMarkerTimer = 0;
let cameraShake = 0;
let gameMode = "solo";
let networkSendTimer = 0;
let fireHeld = false;
const network = { socket: null, playerId: null, room: null, players: [], pending: null };

function addOptions(select, items, selectedId) {
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.name;
    select.append(option);
  }
  select.value = selectedId;
}

function loadUnlockedSkins() {
  const defaultUnlocked = new Set(["volt-blue"]);
  try {
    const saved = JSON.parse(localStorage.getItem("neon-strike-unlocked-skins") || "[]");
    if (Array.isArray(saved)) {
      for (const id of saved) {
        if (SKINS.some((skin) => skin.id === id)) defaultUnlocked.add(id);
      }
    }
  } catch (error) {
    console.warn("Could not load saved skin unlocks:", error);
  }
  return defaultUnlocked;
}

function populateSkinOptions(selectedId = skinSelect.value) {
  const availableSkins = SKINS.filter((skin) => unlockedSkins.has(skin.id));
  skinSelect.replaceChildren();
  for (const skin of availableSkins) {
    const option = document.createElement("option");
    option.value = skin.id;
    option.textContent = skin.name;
    skinSelect.append(option);
  }
  skinSelect.value = unlockedSkins.has(selectedId) ? selectedId : availableSkins[0].id;
}

function saveUnlockedSkins() {
  try {
    localStorage.setItem("neon-strike-unlocked-skins", JSON.stringify([...unlockedSkins]));
    return true;
  } catch (error) {
    console.warn("Could not save skin unlocks:", error);
    return false;
  }
}

unlockedSkins = loadUnlockedSkins();
addOptions(primaryWeaponEl, WEAPONS, defaultLoadout[0]);
addOptions(secondaryWeaponEl, WEAPONS, defaultLoadout[1]);
populateSkinOptions("volt-blue");
addOptions(mapSelect, MAPS, MAPS[0].id);

function updateSkinPreview(id) {
  const skin = SKINS.find((item) => item.id === id) || SKINS[0];
  document.documentElement.style.setProperty("--skin-body", skin.body);
  document.documentElement.style.setProperty("--skin-trim", skin.trim);
  document.documentElement.style.setProperty("--skin-accent", skin.accent);
  skinSwatch.style.backgroundColor = skin.body;
  skinNameEl.textContent = skin.name;
  skinCountEl.textContent = `SKINS ${unlockedSkins.size} / ${SKINS.length}`;
}

skinSelect.addEventListener("change", () => updateSkinPreview(skinSelect.value));
updateSkinPreview(skinSelect.value);

function chooseMap(id) {
  currentMap = MAPS.find((mapInfo) => mapInfo.id === id) || MAPS[0];
  document.documentElement.style.setProperty("--cyan", currentMap.theme.accent);
  wallTexture = createWallTexture(currentMap.theme);
  return currentMap;
}

function createWallTexture(theme) {
  const texture = document.createElement("canvas");
  texture.width = 128;
  texture.height = 256;
  const textureContext = texture.getContext("2d");
  const [red, green, blue] = theme.wall;
  const base = `rgb(${Math.round(red * 72)}, ${Math.round(green * 72)}, ${Math.round(blue * 72)})`;
  const bright = `rgb(${Math.round(red * 112)}, ${Math.round(green * 112)}, ${Math.round(blue * 112)})`;
  const shade = `rgb(${Math.round(red * 34)}, ${Math.round(green * 34)}, ${Math.round(blue * 34)})`;
  const metal = textureContext.createLinearGradient(0, 0, texture.width, 0);
  metal.addColorStop(0, shade);
  metal.addColorStop(.08, base);
  metal.addColorStop(.5, bright);
  metal.addColorStop(.92, base);
  metal.addColorStop(1, shade);
  textureContext.fillStyle = metal;
  textureContext.fillRect(0, 0, texture.width, texture.height);

  textureContext.fillStyle = "rgba(0,0,0,.24)";
  textureContext.fillRect(0, 8, texture.width, 5);
  textureContext.fillRect(0, texture.height - 13, texture.width, 5);
  textureContext.fillRect(7, 0, 3, texture.height);
  textureContext.fillRect(texture.width - 10, 0, 3, texture.height);
  textureContext.fillStyle = "rgba(255,255,255,.09)";
  textureContext.fillRect(11, 14, 2, texture.height - 28);
  textureContext.fillRect(texture.width - 14, 14, 2, texture.height - 28);

  for (const y of [26, 128, 230]) {
    textureContext.fillStyle = "rgba(0,0,0,.26)";
    textureContext.fillRect(14, y, texture.width - 28, 3);
    textureContext.fillStyle = "rgba(255,255,255,.1)";
    textureContext.fillRect(14, y + 3, texture.width - 28, 2);
  }

  textureContext.fillStyle = colorWithAlpha(theme.accent, .62);
  textureContext.shadowColor = theme.accent;
  textureContext.shadowBlur = 12;
  textureContext.fillRect(18, 52, 4, 44);
  textureContext.shadowBlur = 0;
  textureContext.fillStyle = "rgba(5,8,12,.55)";
  textureContext.fillRect(26, 52, 74, 44);
  textureContext.fillStyle = colorWithAlpha(theme.accent, .28);
  textureContext.fillRect(31, 57, 64, 3);
  textureContext.fillRect(31, 87, 42, 2);
  textureContext.fillStyle = "rgba(255,255,255,.12)";
  for (const x of [18, 106]) {
    for (const y of [18, 108, 146, 218]) {
      textureContext.beginPath();
      textureContext.arc(x, y, 2, 0, Math.PI * 2);
      textureContext.fill();
    }
  }
  textureContext.fillStyle = "rgba(0,0,0,.16)";
  for (let y = 154; y < 208; y += 7) textureContext.fillRect(32, y, 64, 2);

  const panel = textureContext.createLinearGradient(28, 52, 102, 96);
  panel.addColorStop(0, "rgba(255,255,255,.12)");
  panel.addColorStop(.14, "rgba(255,255,255,.025)");
  panel.addColorStop(1, "rgba(0,0,0,.25)");
  textureContext.fillStyle = panel;
  textureContext.fillRect(28, 52, 72, 44);
  textureContext.strokeStyle = "rgba(255,255,255,.12)";
  textureContext.lineWidth = 1;
  textureContext.strokeRect(27.5, 51.5, 73, 45);

  textureContext.fillStyle = "rgba(0,0,0,.25)";
  textureContext.fillRect(30, 114, 68, 7);
  for (let x = 33; x < 97; x += 8) {
    textureContext.fillStyle = "rgba(255,255,255,.13)";
    textureContext.fillRect(x, 115, 3, 5);
  }
  textureContext.fillStyle = colorWithAlpha(theme.accent, .2);
  textureContext.fillRect(30, 132, 68, 2);

  textureContext.save();
  textureContext.beginPath();
  textureContext.rect(32, 164, 64, 36);
  textureContext.clip();
  textureContext.fillStyle = "rgba(255,190,75,.22)";
  for (let x = 28; x < 110; x += 18) {
    textureContext.beginPath();
    textureContext.moveTo(x, 164);
    textureContext.lineTo(x + 7, 164);
    textureContext.lineTo(x - 11, 200);
    textureContext.lineTo(x - 18, 200);
    textureContext.closePath();
    textureContext.fill();
  }
  textureContext.restore();

  textureContext.strokeStyle = "rgba(255,255,255,.11)";
  textureContext.lineWidth = 1;
  textureContext.beginPath();
  textureContext.moveTo(15, 34);
  textureContext.lineTo(22, 34);
  textureContext.moveTo(106, 34);
  textureContext.lineTo(113, 34);
  textureContext.moveTo(15, 220);
  textureContext.lineTo(22, 220);
  textureContext.moveTo(106, 220);
  textureContext.lineTo(113, 220);
  textureContext.stroke();
  return texture;
}

function colorWithAlpha(hex, alpha) {
  const value = hex.replace("#", "");
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return `rgba(${red},${green},${blue},${alpha})`;
}

mapSelect.addEventListener("change", () => chooseMap(mapSelect.value));
chooseMap(MAPS[0].id);
primaryWeaponEl.addEventListener("change", () => {
  if (primaryWeaponEl.value === secondaryWeaponEl.value) {
    secondaryWeaponEl.value = WEAPONS.find((weapon) => weapon.id !== primaryWeaponEl.value).id;
  }
});
secondaryWeaponEl.addEventListener("change", () => {
  if (secondaryWeaponEl.value === primaryWeaponEl.value) {
    primaryWeaponEl.value = WEAPONS.find((weapon) => weapon.id !== secondaryWeaponEl.value).id;
  }
});

function weaponConfig(slot = player.weaponSlot) {
  const loadoutItem = player.loadout[slot];
  return loadoutItem ? WEAPONS.find((weapon) => weapon.id === loadoutItem.id) : WEAPONS[0];
}

function activeLoadout() {
  return player.loadout[player.weaponSlot];
}

function resize() {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  ctx.imageSmoothingEnabled = true;
}
addEventListener("resize", resize);
resize();

function isWall(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);
  const grid = currentMap.grid;
  return my < 0 || my >= grid.length || mx < 0 || mx >= grid[0].length || grid[my][mx] !== "0";
}

function showMessage(text, duration = 1.2) {
  messageEl.textContent = text;
  messageEl.classList.add("show");
  messageTimer = duration;
}

function spawnSkinLoot() {
  const lockedSkins = SKINS.filter((skin) => !unlockedSkins.has(skin.id));
  if (!lockedSkins.length) {
    skinLoot = null;
    return;
  }

  const safeTiles = [];
  for (let y = 1; y < currentMap.grid.length - 1; y++) {
    for (let x = 1; x < currentMap.grid[y].length - 1; x++) {
      if (currentMap.grid[y][x] !== "0") continue;
      const px = x + .5;
      const py = y + .5;
      if (Math.hypot(px - player.x, py - player.y) < 4) continue;
      if (enemies.some((enemy) => Math.hypot(px - enemy.x, py - enemy.y) < 2)) continue;
      safeTiles.push({ x: px, y: py });
    }
  }
  if (!safeTiles.length) {
    skinLoot = null;
    return;
  }

  const tile = safeTiles[Math.floor(Math.random() * safeTiles.length)];
  const skin = lockedSkins[Math.floor(Math.random() * lockedSkins.length)];
  skinLoot = { ...tile, skinId: skin.id, bob: Math.random() * Math.PI * 2 };
}

function startWave() {
  if (gameMode !== "solo") return;
  enemies = [];
  const count = 3 + wave * 2;
  for (let i = 0; i < count; i++) {
    let x, y;
    do {
      x = 1 + Math.random() * (currentMap.grid[0].length - 2);
      y = 1 + Math.random() * (currentMap.grid.length - 2);
    } while (isWall(x, y) || Math.hypot(x - player.x, y - player.y) < 5);
    const skin = SKINS[Math.floor(Math.random() * SKINS.length)];
    enemies.push({
      x,
      y,
      health: 100 + wave * 8,
      speed: .45 + wave * .025,
      hit: 0,
      angle: 0,
      skinId: skin.id,
      scale: .92 + Math.random() * .16
    });
  }
  spawnSkinLoot();
  waveEl.textContent = `${currentMap.name.toUpperCase()} // WAVE ${wave}`;
  showMessage(skinLoot ? `WAVE ${wave} // SKIN DROP SIGNAL DETECTED` : `WAVE ${wave} // ${count} HOSTILES`, 2);
}

function resetGame(mode = "solo") {
  Object.assign(player, {
    x: 1.7,
    y: 1.7,
    angle: 0,
    health: 100,
    loadout: [primaryWeaponEl.value, secondaryWeaponEl.value].map((id) => {
      const weapon = WEAPONS.find((item) => item.id === id);
      return { id, ammo: weapon.clip, reserve: weapon.reserve };
    }),
    weaponSlot: 0,
    skinId: skinSelect.value,
    lastShot: 0
  });
  wave = 1;
  gameMode = mode;
  skinLoot = null;
  particles = [];
  bullets = [];
  updateHud();
  enemies = [];
  if (mode === "solo") {
    startWave();
  } else {
    waveEl.textContent = `${currentMap.name.toUpperCase()} // ROOM ${network.room}`;
    showMessage("ONLINE // ELIMINATE THE OPPONENTS", 2.5);
  }
}

function updateHud() {
  const health = Math.max(0, Math.ceil(player.health));
  healthEl.textContent = health;
  healthFill.style.width = `${health}%`;
  healthFill.style.background = health <= 30
    ? "linear-gradient(90deg, #ff416c, #ff8c72)"
    : "linear-gradient(90deg, var(--cyan), #b6ffff)";
  const weapon = weaponConfig();
  const ammo = activeLoadout();
  ammoEl.textContent = ammo?.ammo ?? weapon.clip;
  reserveEl.textContent = ammo?.reserve ?? weapon.reserve;
  weaponNameEl.textContent = `${player.weaponSlot + 1} // ${weapon.name.toUpperCase()}`;
  weaponRack.replaceChildren();
  player.loadout.forEach((loadoutItem, index) => {
    const itemWeapon = WEAPONS.find((item) => item.id === loadoutItem.id);
    const slot = document.createElement("div");
    slot.className = `weapon-slot${index === player.weaponSlot ? " active" : ""}`;
    slot.innerHTML = `<b>[${index + 1}] ${index === 0 ? "PRIMARY" : "SECONDARY"}</b><strong></strong><div></div>`;
    slot.querySelector("strong").textContent = itemWeapon.name;
    slot.querySelector("div").textContent = `${loadoutItem.ammo} / ${loadoutItem.reserve}`;
    weaponRack.append(slot);
  });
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
  url.searchParams.set("map", mapSelect.value);
  url.searchParams.set("weapons", `${primaryWeaponEl.value},${secondaryWeaponEl.value}`);
  url.searchParams.set("skin", skinSelect.value);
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
      const selectedMap = chooseMap(data.mapId);
      mapSelect.value = selectedMap.id;
      const ownPlayer = data.players.find((p) => p.id === network.playerId);
      if (ownPlayer?.skinId) skinSelect.value = ownPlayer.skinId;
      updateSkinPreview(skinSelect.value);
      connectionStatus.textContent = "";
      hostButton.disabled = false;
      joinButton.disabled = false;
      resetTitle();
      startOverlay.classList.add("hidden");
      resetGame("multi");
      if (ownPlayer) {
        Object.assign(player, { x: ownPlayer.x, y: ownPlayer.y, angle: ownPlayer.angle });
        if (Array.isArray(ownPlayer.weapons) && ownPlayer.weapons.length === 2) {
          player.loadout = ownPlayer.weapons.map((id) => {
            const weapon = WEAPONS.find((item) => item.id === id);
            return { id, ammo: weapon.clip, reserve: weapon.reserve };
          });
        }
        player.weaponSlot = ownPlayer.activeSlot || 0;
        player.skinId = ownPlayer.skinId || skinSelect.value;
        updateHud();
      }
      running = true;
      return;
    }
    if (data.type === "state" && network.socket === socket) {
      network.players = data.players.filter((p) => p.id !== network.playerId);
      const self = data.players.find((p) => p.id === network.playerId);
      if (self) {
        const wasEliminated = player.health <= 0;
        player.health = self.health;
        player.weaponSlot = self.activeSlot || 0;
        if (self.skinId) player.skinId = self.skinId;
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
  if (event.code === "Digit1") switchWeapon(0);
  if (event.code === "Digit2") switchWeapon(1);
});
document.addEventListener("keyup", (event) => keys[event.code] = false);

canvas.addEventListener("mousedown", (event) => {
  if (event.button === 0) {
    fireHeld = true;
    shoot();
  }
});
document.addEventListener("mouseup", (event) => {
  if (event.button === 0) fireHeld = false;
});
canvas.addEventListener("wheel", (event) => {
  if (!running) return;
  switchWeapon(1 - player.weaponSlot);
  event.preventDefault();
}, { passive: false });

function reload() {
  const weapon = weaponConfig();
  const ammo = activeLoadout();
  if (!ammo || ammo.ammo >= weapon.clip || ammo.reserve <= 0 || !running) return;
  const needed = weapon.clip - ammo.ammo;
  const amount = Math.min(needed, ammo.reserve);
  ammo.reserve -= amount;
  ammo.ammo += amount;
  showMessage("RELOADING");
  updateHud();
}

function switchWeapon(slot) {
  if (slot < 0 || slot >= player.loadout.length || slot === player.weaponSlot) return;
  player.weaponSlot = slot;
  player.lastShot = 0;
  updateHud();
  sendPlayerState();
  showMessage(`BLASTER ${slot + 1} // ${weaponConfig().name.toUpperCase()}`);
}

function sendPlayerState() {
  if (gameMode !== "multi" || network.socket?.readyState !== WebSocket.OPEN) return;
  network.socket.send(JSON.stringify({
    type: "move",
    x: player.x,
    y: player.y,
    angle: player.angle,
    weapons: player.loadout.map((item) => item.id),
    activeSlot: player.weaponSlot,
    skinId: player.skinId
  }));
}

function shoot() {
  if (!running || player.health <= 0) return;
  const weapon = weaponConfig();
  const ammo = activeLoadout();
  const now = performance.now();
  if (now - player.lastShot < weapon.fireRate * 1000) return;
  if (ammo.ammo <= 0) {
    showMessage("EMPTY // PRESS R");
    return;
  }
  player.lastShot = now;
  ammo.ammo--;
  muzzle = 1;
  cameraShake = Math.max(cameraShake, .7);
  updateHud();
  if (gameMode === "multi" && network.socket?.readyState === WebSocket.OPEN) {
    network.socket.send(JSON.stringify({ type: "shoot", weaponId: weapon.id }));
    return;
  }

  for (let pellet = 0; pellet < weapon.pellets; pellet++) {
    const rayAngle = player.angle + (Math.random() - .5) * weapon.spread;
    const wallDistance = castRay(rayAngle);
    let target = null;
    let targetDistance = Math.min(weapon.range, wallDistance);
    for (const enemy of enemies) {
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const dist = Math.hypot(dx, dy);
      let relative = Math.atan2(dy, dx) - rayAngle;
      relative = Math.atan2(Math.sin(relative), Math.cos(relative));
      if (Math.abs(relative) < .035 + .14 / dist && dist < targetDistance) {
        targetDistance = dist;
        target = enemy;
      }
    }

    if (target) {
      hitMarkerTimer = .14;
      hitMarkerEl.classList.add("confirmed");
      target.health -= weapon.damage;
      target.hit = 1;
      if (target.health <= 0) {
        for (let i = 0; i < 12; i++) {
          particles.push({ x: target.x, y: target.y, life: 1, vx: (Math.random()-.5)*1.5, vy: (Math.random()-.5)*1.5 });
        }
        enemies.splice(enemies.indexOf(target), 1);
      }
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

function updateSkinLoot(dt) {
  if (!running || gameMode !== "solo" || !skinLoot) return;
  skinLoot.bob += dt * 2.4;
  if (Math.hypot(skinLoot.x - player.x, skinLoot.y - player.y) > .72) return;

  const skin = SKINS.find((item) => item.id === skinLoot.skinId);
  if (!skin) {
    skinLoot = null;
    return;
  }
  unlockedSkins.add(skin.id);
  const saved = saveUnlockedSkins();
  populateSkinOptions(skin.id);
  player.skinId = skin.id;
  updateSkinPreview(skin.id);
  for (let i = 0; i < 18; i++) {
    particles.push({
      x: skinLoot.x,
      y: skinLoot.y,
      life: 1,
      vx: (Math.random() - .5) * 2,
      vy: (Math.random() - .5) * 2,
      color: skin.accent
    });
  }
  skinLoot = null;
  showMessage(saved ? `${skin.name.toUpperCase()} UNLOCKED // EQUIPPED` : `${skin.name.toUpperCase()} UNLOCKED // SAVE FAILED`, 2.4);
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
      for (const loadoutItem of player.loadout) {
        const weapon = WEAPONS.find((item) => item.id === loadoutItem.id);
        loadoutItem.reserve = Math.min(weapon.reserve, loadoutItem.reserve + 18);
      }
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
  const rayDirX = Math.cos(angle);
  const rayDirY = Math.sin(angle);
  let mapX = Math.floor(player.x);
  let mapY = Math.floor(player.y);
  const deltaDistX = Math.abs(1 / (rayDirX || 1e-12));
  const deltaDistY = Math.abs(1 / (rayDirY || 1e-12));
  const stepX = rayDirX < 0 ? -1 : 1;
  const stepY = rayDirY < 0 ? -1 : 1;
  let sideDistX = (rayDirX < 0 ? player.x - mapX : mapX + 1 - player.x) * deltaDistX;
  let sideDistY = (rayDirY < 0 ? player.y - mapY : mapY + 1 - player.y) * deltaDistY;
  let side = 0;
  const grid = currentMap.grid;

  for (let step = 0; step < 128; step++) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }
    if (mapY < 0 || mapY >= grid.length || mapX < 0 || mapX >= grid[0].length || grid[mapY][mapX] !== "0") {
      const distance = Math.max(.001, side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY);
      const wallHit = side === 0 ? player.y + distance * rayDirY : player.x + distance * rayDirX;
      let wallU = wallHit - Math.floor(wallHit);
      if ((side === 0 && rayDirX > 0) || (side === 1 && rayDirY < 0)) wallU = 1 - wallU;
      return { distance, side, wallU };
    }
  }
  return { distance: 20, side: 0, wallU: 0 };
}

function drawWorld() {
  const w = canvas.width;
  const h = canvas.height;
  const horizon = h * .5 + Math.sin(bob) * 3;
  const theme = currentMap.theme;
  if (cameraShake > 0) {
    ctx.save();
    const shake = cameraShake * devicePixelRatio;
    ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  }

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, theme.sky[0]);
  sky.addColorStop(1, theme.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon);

  ctx.save();
  ctx.strokeStyle = colorWithAlpha(theme.accent, .07);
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
  ceilingLight.addColorStop(0, colorWithAlpha(theme.accent, 0));
  ceilingLight.addColorStop(.5, colorWithAlpha(theme.accent, .22));
  ceilingLight.addColorStop(1, colorWithAlpha(theme.accent, 0));
  ctx.fillStyle = ceilingLight;
  ctx.fillRect(w*.38, horizon*.93, w*.24, Math.max(2, h*.005));
  ctx.fillStyle = colorWithAlpha(theme.accent, .12);
  for (const offset of [-.3, .3]) {
    const center = w * (.5 + offset);
    const fixtureWidth = w * .012;
    const fixtureHeight = Math.max(2, h * .003);
    ctx.fillRect(center - fixtureWidth / 2, horizon * .71, fixtureWidth, fixtureHeight);
    ctx.fillRect(center - fixtureWidth, horizon * .71 + fixtureHeight, fixtureWidth * 2, 1);
  }
  ctx.restore();

  const floor = ctx.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, theme.floor[0]);
  floor.addColorStop(1, theme.floor[1]);
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, w, h - horizon);

  ctx.save();
  ctx.strokeStyle = colorWithAlpha(theme.accent, .13);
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

  const floorGlow = ctx.createRadialGradient(w / 2, h * 1.03, 0, w / 2, h * 1.03, h * .72);
  floorGlow.addColorStop(0, colorWithAlpha(theme.accent, .17));
  floorGlow.addColorStop(.38, colorWithAlpha(theme.accent, .09));
  floorGlow.addColorStop(1, colorWithAlpha(theme.accent, 0));
  ctx.fillStyle = floorGlow;
  ctx.fillRect(0, horizon, w, h - horizon);

  const floorReflection = ctx.createLinearGradient(0, horizon, 0, h);
  floorReflection.addColorStop(0, colorWithAlpha(theme.accent, 0));
  floorReflection.addColorStop(.55, colorWithAlpha(theme.accent, .035));
  floorReflection.addColorStop(1, colorWithAlpha(theme.accent, 0));
  ctx.fillStyle = floorReflection;
  ctx.beginPath();
  ctx.moveTo(w * .47, horizon);
  ctx.lineTo(w * .53, horizon);
  ctx.lineTo(w * .78, h);
  ctx.lineTo(w * .22, h);
  ctx.closePath();
  ctx.fill();

  const haze = ctx.createLinearGradient(0, horizon - h * .09, 0, horizon + h * .13);
  haze.addColorStop(0, "rgba(0,0,0,0)");
  haze.addColorStop(.5, colorWithAlpha(theme.accent, .055));
  haze.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - h * .09, w, h * .22);

  zBuffer.length = 0;
  const fov = Math.PI / 3;
  const columns = Math.ceil(w / Math.max(1, devicePixelRatio));
  const columnWidth = w / columns;
  for (let i = 0; i < columns; i++) {
    const screenRatio = i / columns;
    const rayAngle = player.angle - fov / 2 + screenRatio * fov;
    const ray = castRay(rayAngle);
    const distance = ray.distance * Math.cos(rayAngle - player.angle);
    zBuffer[i] = distance;

    const wallHeight = Math.min(h * 2, h / Math.max(.001, distance) * .75);
    const top = horizon - wallHeight / 2;
    const textureX = Math.min(wallTexture.width - 1, Math.floor(ray.wallU * wallTexture.width));
    ctx.drawImage(wallTexture, textureX, 0, 1, wallTexture.height, i * columnWidth, top, columnWidth + 1, wallHeight);
    const shade = Math.min(.68, .14 + distance * .026 + ray.side * .12);
    ctx.fillStyle = `rgba(2,5,9,${shade})`;
    ctx.fillRect(i * columnWidth, top, columnWidth + 1, wallHeight);
    const fog = Math.min(.32, Math.max(0, (distance - 5) * .014));
    if (fog > 0) {
      ctx.fillStyle = colorWithAlpha(theme.sky[1], fog);
      ctx.fillRect(i * columnWidth, top, columnWidth + 1, wallHeight);
    }
    if (ray.side === 1) {
      ctx.fillStyle = "rgba(0,0,0,.13)";
      ctx.fillRect(i * columnWidth, top, columnWidth + 1, wallHeight);
    }
  }

  drawSprites();
  drawGun();

  const vignette = ctx.createRadialGradient(w/2, h/2, h*.18, w/2, h/2, h*.78);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,.48)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  if (cameraShake > 0) ctx.restore();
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
    const size = h / Math.max(.35, distance) * .48 * (enemy.scale || 1);
    const column = Math.floor(screenX / w * zBuffer.length);
    if (column >= 0 && column < zBuffer.length && distance > zBuffer[column] + .15) continue;

    ctx.save();
    ctx.translate(screenX, horizon + size * .08);
    ctx.scale(1, 1);

    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.beginPath();
    ctx.ellipse(0, size * .42, size * .34, size * .09, 0, 0, Math.PI*2);
    ctx.fill();

    const characterSkin = SKINS.find((skin) => skin.id === enemy.skinId);
    const spriteColor = characterSkin?.body || (enemy.kind === "player" ? (enemy.body || enemy.color) : (enemy.color || "#ff416c"));
    const spriteTrim = characterSkin?.trim || "#91a4b0";
    const spriteAccent = characterSkin?.accent || currentMap.theme.accent;
    const armor = ctx.createLinearGradient(-size*.2, 0, size*.2, 0);
    armor.addColorStop(0, "#111821");
    armor.addColorStop(.22, spriteColor);
    armor.addColorStop(.48, enemy.hit ? "#ffffff" : colorWithAlpha(spriteTrim, .72));
    armor.addColorStop(.76, spriteColor);
    armor.addColorStop(1, "#10151d");

    ctx.fillStyle = "#10151d";
    ctx.beginPath();
    ctx.moveTo(-size*.1, size*.06);
    ctx.lineTo(-size*.085, size*.24);
    ctx.lineTo(-size*.115, size*.41);
    ctx.lineTo(-size*.035, size*.43);
    ctx.lineTo(0, size*.25);
    ctx.lineTo(size*.035, size*.43);
    ctx.lineTo(size*.115, size*.41);
    ctx.lineTo(size*.085, size*.24);
    ctx.lineTo(size*.1, size*.06);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#26313c";
    ctx.beginPath();
    ctx.moveTo(-size*.13, size*.36);
    ctx.lineTo(-size*.15, size*.43);
    ctx.lineTo(-size*.035, size*.45);
    ctx.lineTo(0, size*.28);
    ctx.lineTo(size*.035, size*.45);
    ctx.lineTo(size*.15, size*.43);
    ctx.lineTo(size*.13, size*.36);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#080d13";
    ctx.beginPath();
    ctx.moveTo(-size*.17, size*.36);
    ctx.lineTo(-size*.035, size*.37);
    ctx.lineTo(-size*.015, size*.43);
    ctx.lineTo(-size*.16, size*.45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(size*.035, size*.37);
    ctx.lineTo(size*.17, size*.36);
    ctx.lineTo(size*.16, size*.45);
    ctx.lineTo(size*.015, size*.43);
    ctx.closePath();
    ctx.fill();

    for (const side of [-1, 1]) {
      ctx.fillStyle = "#18232e";
      ctx.beginPath();
      ctx.moveTo(side * size*.1, size*.17);
      ctx.lineTo(side * size*.035, size*.19);
      ctx.lineTo(side * size*.045, size*.31);
      ctx.lineTo(side * size*.11, size*.32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = colorWithAlpha(spriteColor, .74);
      ctx.beginPath();
      ctx.moveTo(side * size*.105, size*.205);
      ctx.lineTo(side * size*.04, size*.215);
      ctx.lineTo(side * size*.05, size*.285);
      ctx.lineTo(side * size*.11, size*.29);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = colorWithAlpha(spriteTrim, .86);
      ctx.lineWidth = Math.max(1, size*.009);
      ctx.stroke();
      ctx.fillStyle = "#101820";
      ctx.beginPath();
      ctx.ellipse(side * size*.075, size*.325, size*.044, size*.034, 0, 0, Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = colorWithAlpha(spriteTrim, .75);
      ctx.stroke();
      ctx.fillStyle = "#0a1118";
      ctx.beginPath();
      ctx.moveTo(side * size*.035, size*.35);
      ctx.lineTo(side * size*.12, size*.35);
      ctx.lineTo(side * size*.16, size*.405);
      ctx.lineTo(side * size*.13, size*.43);
      ctx.lineTo(side * size*.025, size*.425);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.22)";
      ctx.fillRect(side * size*.035, size*.39, size*.075, size*.009);
    }

    ctx.fillStyle = "#101923";
    ctx.beginPath();
    ctx.moveTo(-size*.1, -size*.2);
    ctx.lineTo(-size*.145, -size*.16);
    ctx.lineTo(-size*.135, size*.045);
    ctx.lineTo(-size*.1, size*.075);
    ctx.lineTo(size*.1, size*.075);
    ctx.lineTo(size*.135, size*.045);
    ctx.lineTo(size*.145, -size*.16);
    ctx.lineTo(size*.1, -size*.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(220,240,250,.24)";
    ctx.lineWidth = Math.max(1, size*.008);
    ctx.stroke();
    ctx.fillStyle = colorWithAlpha(spriteTrim, .62);
    ctx.fillRect(-size*.135, -.02*size, size*.035, size*.09);
    ctx.fillRect(size*.1, -.02*size, size*.035, size*.09);
    ctx.fillStyle = "#0c141c";
    ctx.fillRect(-size*.095, -size*.17, size*.19, size*.035);

    const armShade = ctx.createLinearGradient(-size*.24, 0, size*.24, 0);
    armShade.addColorStop(0, "#121821");
    armShade.addColorStop(.45, spriteColor);
    armShade.addColorStop(.62, spriteTrim);
    armShade.addColorStop(1, "#151b23");
    ctx.fillStyle = armShade;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * size*.13, -size*.23);
      ctx.lineTo(side * size*.21, -size*.2);
      ctx.lineTo(side * size*.22, -size*.03);
      ctx.lineTo(side * size*.17, size*.08);
      ctx.lineTo(side * size*.12, size*.025);
      ctx.lineTo(side * size*.15, -size*.08);
      ctx.closePath();
      ctx.fill();
    }
    for (const side of [-1, 1]) {
      ctx.fillStyle = colorWithAlpha(spriteColor, .9);
      ctx.beginPath();
      ctx.moveTo(side * size*.14, -size*.215);
      ctx.lineTo(side * size*.205, -size*.225);
      ctx.lineTo(side * size*.245, -size*.17);
      ctx.lineTo(side * size*.23, -size*.095);
      ctx.lineTo(side * size*.17, -size*.075);
      ctx.lineTo(side * size*.135, -size*.13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = colorWithAlpha(spriteTrim, .9);
      ctx.lineWidth = Math.max(1, size*.01);
      ctx.stroke();
      ctx.fillStyle = colorWithAlpha(spriteAccent, .8);
      ctx.beginPath();
      ctx.arc(side * size*.19, -size*.155, size*.018, 0, Math.PI*2);
      ctx.fill();
      ctx.fillStyle = "#141d27";
      ctx.beginPath();
      ctx.ellipse(side * size*.185, -size*.015, size*.04, size*.052, side*.12, 0, Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = "rgba(220,240,250,.32)";
      ctx.stroke();
    }

    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.moveTo(-size*.13, -size*.23);
    ctx.lineTo(-size*.17, -size*.13);
    ctx.lineTo(-size*.12, size*.1);
    ctx.lineTo(-size*.09, size*.17);
    ctx.lineTo(size*.09, size*.17);
    ctx.lineTo(size*.12, size*.1);
    ctx.lineTo(size*.17, -size*.13);
    ctx.lineTo(size*.13, -size*.23);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = colorWithAlpha(spriteColor, .66);
    ctx.lineWidth = Math.max(1, size * .009);
    ctx.stroke();

    ctx.fillStyle = colorWithAlpha(spriteTrim, .72);
    ctx.beginPath();
    ctx.moveTo(-size*.09, -size*.19);
    ctx.lineTo(size*.09, -size*.19);
    ctx.lineTo(size*.075, size*.055);
    ctx.lineTo(0, size*.11);
    ctx.lineTo(-size*.075, size*.055);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = colorWithAlpha(spriteTrim, .94);
    ctx.lineWidth = Math.max(1, size*.014);
    ctx.beginPath();
    ctx.moveTo(-size*.055, -size*.16);
    ctx.lineTo(-size*.055, size*.015);
    ctx.moveTo(size*.055, -size*.16);
    ctx.lineTo(size*.055, size*.015);
    ctx.moveTo(-size*.07, -size*.045);
    ctx.lineTo(size*.07, -size*.045);
    ctx.stroke();
    ctx.fillStyle = "rgba(8,15,22,.78)";
    ctx.beginPath();
    ctx.moveTo(-size*.052, -size*.12);
    ctx.lineTo(size*.052, -size*.12);
    ctx.lineTo(size*.045, size*.025);
    ctx.lineTo(0, size*.055);
    ctx.lineTo(-size*.045, size*.025);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = colorWithAlpha(spriteAccent, .9);
    ctx.fillRect(-size*.035, -size*.105, size*.07, size*.024);
    ctx.fillStyle = "rgba(255,255,255,.5)";
    ctx.fillRect(-size*.025, -size*.1, size*.05, size*.005);

    ctx.strokeStyle = colorWithAlpha(spriteColor, .58);
    ctx.lineWidth = Math.max(1, size * .008);
    ctx.beginPath();
    ctx.moveTo(-size*.12, -size*.14);
    ctx.lineTo(-size*.08, size*.04);
    ctx.moveTo(size*.12, -size*.14);
    ctx.lineTo(size*.08, size*.04);
    ctx.moveTo(-size*.07, size*.08);
    ctx.lineTo(size*.07, size*.08);
    ctx.stroke();
    ctx.fillStyle = colorWithAlpha(spriteColor, .28);
    ctx.beginPath();
    ctx.ellipse(-size*.13, -size*.17, size*.055, size*.08, -.3, 0, Math.PI*2);
    ctx.ellipse(size*.13, -size*.17, size*.055, size*.08, .3, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.fillRect(-size*.15, -size*.18, size*.025, size*.035);
    ctx.fillRect(size*.125, -size*.18, size*.025, size*.035);

    ctx.fillStyle = "#151e28";
    ctx.fillRect(-size*.095, size*.115, size*.19, size*.04);
    ctx.fillStyle = colorWithAlpha(spriteTrim, .92);
    ctx.fillRect(-size*.031, size*.116, size*.062, size*.038);
    ctx.fillStyle = colorWithAlpha(spriteAccent, .92);
    ctx.fillRect(-size*.009, size*.126, size*.018, size*.016);
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#17212b";
      ctx.fillRect(side * size*.102, size*.12, size*.052, size*.065);
      ctx.fillStyle = colorWithAlpha(spriteColor, .82);
      ctx.fillRect(side * size*.102, size*.12, size*.052, size*.022);
      ctx.fillStyle = "rgba(255,255,255,.3)";
      ctx.fillRect(side * size*.102, size*.12, size*.052, size*.004);
    }

    ctx.fillStyle = "#101820";
    ctx.beginPath();
    ctx.ellipse(0, -size*.32, size*.09, size*.095, 0, 0, Math.PI*2);
    ctx.fill();
    const helmet = ctx.createLinearGradient(-size*.1, -size*.4, size*.08, -size*.23);
    helmet.addColorStop(0, "#d4dde0");
    helmet.addColorStop(.18, spriteTrim);
    helmet.addColorStop(.52, "#5e707b");
    helmet.addColorStop(1, "#1a2731");
    ctx.fillStyle = helmet;
    ctx.beginPath();
    ctx.moveTo(-size*.095, -size*.31);
    ctx.quadraticCurveTo(-size*.11, -size*.39, -size*.045, -size*.405);
    ctx.quadraticCurveTo(size*.04, -size*.42, size*.095, -size*.35);
    ctx.lineTo(size*.085, -size*.28);
    ctx.lineTo(size*.055, -size*.25);
    ctx.lineTo(-size*.065, -size*.25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(235,246,250,.58)";
    ctx.lineWidth = Math.max(1, size*.008);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.34)";
    ctx.beginPath();
    ctx.ellipse(-size*.025, -size*.386, size*.04, size*.009, -.18, Math.PI, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = "#080d13";
    ctx.fillRect(-size*.078, -size*.335, size*.156, size*.065);
    ctx.fillStyle = "#263944";
    ctx.fillRect(-size*.065, -size*.327, size*.13, size*.047);
    ctx.shadowColor = spriteAccent;
    ctx.shadowBlur = size * .035;
    ctx.fillStyle = colorWithAlpha(spriteAccent, .95);
    ctx.fillRect(-size*.05, -size*.309, size*.1, size*.016);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(210,240,255,.75)";
    ctx.fillRect(-size*.043, -size*.289, size*.032, size*.005);
    ctx.fillRect(size*.011, -size*.289, size*.032, size*.005);
    ctx.fillStyle = "#121b24";
    ctx.fillRect(-size*.07, -size*.258, size*.14, size*.016);
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.fillRect(-size*.075, size*.17, size*.15, size*.018);

    if (enemy.kind === "player") {
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(4,8,13,.8)";
      ctx.fillRect(-size*.38, -size*.53, size*.76, size*.095);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${Math.max(9, size*.075)}px Arial`;
      ctx.textAlign = "center";
      ctx.fillText(enemy.name || "PLAYER", 0, -size*.46);
    }
    ctx.restore();
  }

  if (skinLoot) {
    const dx = skinLoot.x - player.x;
    const dy = skinLoot.y - player.y;
    let angle = Math.atan2(dy, dx) - player.angle;
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    const distance = Math.hypot(dx, dy);
    if (Math.abs(angle) < fov * .62) {
      const screenX = (angle / fov + .5) * w;
      const size = h / Math.max(.4, distance) * .28;
      const column = Math.floor(screenX / w * zBuffer.length);
      if (column < 0 || column >= zBuffer.length || distance <= zBuffer[column] + .1) {
        const skin = SKINS.find((item) => item.id === skinLoot.skinId) || SKINS[0];
        const float = Math.sin(skinLoot.bob) * size * .055;
        const baseY = horizon + size * .25 - float;
        ctx.save();
        ctx.translate(screenX, baseY);

        const halo = ctx.createRadialGradient(0, 0, size*.04, 0, 0, size*.62);
        halo.addColorStop(0, colorWithAlpha(skin.accent, .3));
        halo.addColorStop(1, colorWithAlpha(skin.accent, 0));
        ctx.fillStyle = halo;
        ctx.fillRect(-size*.7, -size*.8, size*1.4, size);

        ctx.fillStyle = "rgba(0,0,0,.52)";
        ctx.beginPath();
        ctx.ellipse(0, size*.04, size*.42, size*.12, 0, 0, Math.PI*2);
        ctx.fill();

        ctx.save();
        ctx.translate(0, -size*.56);
        ctx.rotate(skinLoot.bob * .35);
        ctx.strokeStyle = colorWithAlpha(skin.accent, .82);
        ctx.lineWidth = Math.max(1, size*.025);
        ctx.shadowColor = skin.accent;
        ctx.shadowBlur = size*.16;
        ctx.beginPath();
        ctx.arc(0, 0, size*.29, 0, Math.PI*2);
        ctx.stroke();
        ctx.fillStyle = colorWithAlpha(skin.accent, .2);
        ctx.beginPath();
        ctx.arc(0, 0, size*.2, 0, Math.PI*2);
        ctx.fill();
        ctx.restore();

        const crate = ctx.createLinearGradient(-size*.32, -size*.48, size*.32, -size*.05);
        crate.addColorStop(0, skin.trim);
        crate.addColorStop(.24, skin.body);
        crate.addColorStop(.72, skin.body);
        crate.addColorStop(1, "#101820");
        ctx.fillStyle = crate;
        ctx.shadowColor = skin.accent;
        ctx.shadowBlur = size*.12;
        ctx.beginPath();
        ctx.moveTo(-size*.34, -size*.43);
        ctx.lineTo(-size*.22, -size*.56);
        ctx.lineTo(size*.22, -size*.56);
        ctx.lineTo(size*.34, -size*.43);
        ctx.lineTo(size*.3, -size*.08);
        ctx.lineTo(-size*.3, -size*.08);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = colorWithAlpha(skin.trim, .95);
        ctx.lineWidth = Math.max(1, size*.018);
        ctx.stroke();

        ctx.fillStyle = "rgba(5,10,16,.82)";
        ctx.fillRect(-size*.2, -size*.42, size*.4, size*.23);
        ctx.fillStyle = skin.accent;
        ctx.shadowColor = skin.accent;
        ctx.shadowBlur = size*.1;
        ctx.fillRect(-size*.13, -size*.36, size*.26, size*.035);
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,255,255,.82)";
        ctx.font = `900 ${Math.max(9, size*.1)}px Arial`;
        ctx.textAlign = "center";
        ctx.fillText("SKIN DROP", 0, -size*.64);
        ctx.restore();
      }
    }
  }

  ctx.save();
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
    ctx.fillStyle = p.color || "#ffd166";
    ctx.shadowColor = p.color || "#ffd166";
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
  const weapon = weaponConfig();
  const skin = SKINS.find((item) => item.id === player.skinId) || SKINS[0];
  const kick = muzzle * 18;
  const sway = Math.sin(bob) * 5;
  ctx.save();
  ctx.translate(w/2 + sway, h + kick);

  const sleeve = ctx.createLinearGradient(-w*.26, -h*.12, w*.26, -h*.12);
  sleeve.addColorStop(0, "#111923");
  sleeve.addColorStop(.5, "#303b47");
  sleeve.addColorStop(1, "#111923");
  ctx.fillStyle = sleeve;
  ctx.beginPath();
  ctx.moveTo(-w*.24, -h*.12);
  ctx.lineTo(-w*.15, -h*.25);
  ctx.lineTo(-w*.095, -h*.28);
  ctx.lineTo(-w*.045, -h*.15);
  ctx.lineTo(-w*.065, 0);
  ctx.lineTo(-w*.28, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w*.24, -h*.12);
  ctx.lineTo(w*.15, -h*.25);
  ctx.lineTo(w*.095, -h*.28);
  ctx.lineTo(w*.045, -h*.15);
  ctx.lineTo(w*.065, 0);
  ctx.lineTo(w*.28, 0);
  ctx.closePath();
  ctx.fill();
  const glove = ctx.createLinearGradient(0, -h*.24, 0, -h*.15);
  glove.addColorStop(0, "#84939b");
  glove.addColorStop(.42, "#4b5962");
  glove.addColorStop(1, "#1c252d");
  ctx.fillStyle = glove;
  ctx.beginPath();
  ctx.ellipse(-w*.075, -h*.2, w*.025, h*.038, -.25, 0, Math.PI*2);
  ctx.ellipse(w*.075, -h*.2, w*.025, h*.038, .25, 0, Math.PI*2);
  ctx.fill();
  ctx.strokeStyle = "rgba(220,242,250,.3)";
  ctx.lineWidth = Math.max(1, w*.0015);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * w*.075, -h*.2, w*.025, h*.038, side * -.25, 0, Math.PI*2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * w*.061, -h*.197);
    ctx.quadraticCurveTo(side * w*.075, -h*.19, side * w*.089, -h*.197);
    ctx.moveTo(side * w*.063, -h*.207);
    ctx.quadraticCurveTo(side * w*.075, -h*.2, side * w*.087, -h*.207);
    ctx.stroke();
  }

  const shell = ctx.createLinearGradient(-w*.1, 0, w*.1, 0);
  shell.addColorStop(0, "#20394b");
  shell.addColorStop(.2, skin.body);
  shell.addColorStop(.48, skin.trim);
  shell.addColorStop(.62, skin.body);
  shell.addColorStop(1, "#142434");
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.moveTo(-w*.095, -h*.15);
  ctx.lineTo(-w*.082, -h*.28);
  ctx.lineTo(-w*.058, -h*.315);
  ctx.lineTo(w*.057, -h*.315);
  ctx.lineTo(w*.084, -h*.27);
  ctx.lineTo(w*.103, -h*.16);
  ctx.lineTo(w*.07, -h*.115);
  ctx.lineTo(-w*.07, -h*.115);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colorWithAlpha(skin.trim, .88);
  ctx.lineWidth = Math.max(2, w*.002);
  ctx.stroke();
  ctx.fillStyle = colorWithAlpha(skin.accent, .12);
  ctx.beginPath();
  ctx.moveTo(-w*.066, -h*.26);
  ctx.lineTo(-w*.045, -h*.292);
  ctx.lineTo(-w*.008, -h*.292);
  ctx.lineTo(-w*.013, -h*.18);
  ctx.lineTo(-w*.055, -h*.18);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#182532";
  ctx.beginPath();
  ctx.moveTo(-w*.047, -h*.16);
  ctx.lineTo(-w*.035, -h*.07);
  ctx.lineTo(-w*.022, -h*.045);
  ctx.lineTo(w*.03, -h*.045);
  ctx.lineTo(w*.037, -h*.075);
  ctx.lineTo(w*.05, -h*.16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colorWithAlpha(skin.trim, .76);
  ctx.stroke();

  const gripPanel = ctx.createLinearGradient(-w*.035, 0, w*.035, 0);
  gripPanel.addColorStop(0, "#15202a");
  gripPanel.addColorStop(.5, skin.trim);
  gripPanel.addColorStop(1, "#19232d");
  ctx.fillStyle = gripPanel;
  ctx.beginPath();
  ctx.moveTo(-w*.027, -h*.147);
  ctx.lineTo(-w*.02, -h*.072);
  ctx.lineTo(w*.02, -h*.072);
  ctx.lineTo(w*.028, -h*.147);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(10,18,26,.42)";
  for (let rib = 0; rib < 4; rib++) {
    ctx.fillRect(-w*.016, -h*(.135 - rib*.015), w*.032, h*.004);
  }

  ctx.fillStyle = "#e7e8d2";
  ctx.beginPath();
  ctx.ellipse(w*.058, -h*.185, w*.012, h*.018, -.3, 0, Math.PI*2);
  ctx.fill();
  ctx.fillStyle = skin.accent;
  ctx.beginPath();
  ctx.arc(w*.058, -h*.185, w*.006, 0, Math.PI*2);
  ctx.fill();

  const barrelSpacing = w * .024;
  const barrelLength = weapon.range > 15 ? .19 : .145;
  for (let barrel = 0; barrel < weapon.barrels; barrel++) {
    const offset = (barrel - (weapon.barrels - 1) / 2) * barrelSpacing;
    const barrelWidth = w * (weapon.barrels > 1 ? .014 : .02);
    const muzzleY = -h * (.3 + barrelLength);
    const tube = ctx.createLinearGradient(offset - barrelWidth, 0, offset + barrelWidth, 0);
    tube.addColorStop(0, "#172b3b");
    tube.addColorStop(.28, skin.body);
    tube.addColorStop(.58, skin.trim);
    tube.addColorStop(1, "#20394b");
    ctx.fillStyle = tube;
    ctx.fillRect(offset - barrelWidth, -h*.3, barrelWidth*2, h*barrelLength);
    ctx.fillStyle = "#f36a24";
    ctx.fillRect(offset - barrelWidth*1.35, muzzleY, barrelWidth*2.7, h*.018);
    ctx.fillStyle = "#ffb53d";
    ctx.fillRect(offset - barrelWidth*1.35, muzzleY, barrelWidth*2.7, h*.004);
    ctx.fillStyle = "#15212b";
    ctx.beginPath();
    ctx.ellipse(offset, muzzleY, barrelWidth*.9, h*.005, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.fillRect(offset - barrelWidth*.48, -h*.31, barrelWidth*.25, h*barrelLength*.72);
  }

  ctx.fillStyle = "#233341";
  ctx.beginPath();
  ctx.moveTo(-w*.028, -h*.18);
  ctx.lineTo(-w*.023, -h*.105);
  ctx.lineTo(w*.023, -h*.105);
  ctx.lineTo(w*.028, -h*.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f36a24";
  ctx.fillRect(-w*.026, -h*.184, w*.052, h*.012);

  ctx.fillStyle = skin.trim;
  ctx.beginPath();
  ctx.moveTo(-w*.037, -h*.316);
  ctx.lineTo(-w*.03, -h*.34);
  ctx.lineTo(w*.03, -h*.34);
  ctx.lineTo(w*.037, -h*.316);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#31485a";
  ctx.fillRect(-w*.024, -h*.365, w*.048, h*.025);
  ctx.fillStyle = skin.accent;
  ctx.fillRect(-w*.006, -h*.359, w*.012, h*.008);

  if (weapon.clip >= 30) {
    const drum = ctx.createLinearGradient(-w*.1, 0, -w*.035, 0);
    drum.addColorStop(0, "#1c2a36");
    drum.addColorStop(.5, skin.body);
    drum.addColorStop(1, skin.trim);
    ctx.fillStyle = drum;
    ctx.beginPath();
    ctx.ellipse(-w*.067, -h*.12, w*.035, h*.05, -.12, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = colorWithAlpha(skin.trim, .85);
    ctx.lineWidth = Math.max(1, w*.002);
    ctx.stroke();
    ctx.fillStyle = "rgba(10,18,26,.68)";
    for (let chamber = 0; chamber < 5; chamber++) {
      ctx.beginPath();
      ctx.arc(-w*.067 + Math.cos(chamber*Math.PI*2/5)*w*.021, -h*.12 + Math.sin(chamber*Math.PI*2/5)*h*.029, w*.004, 0, Math.PI*2);
      ctx.fill();
    }
  }

  if (muzzle > 0.15) {
    const flashY = -h * (.3 + barrelLength);
    const flash = ctx.createRadialGradient(0, flashY, 0, 0, flashY, h*.09);
    flash.addColorStop(0, "rgba(255,255,240,.95)");
    flash.addColorStop(.2, "rgba(255,177,75,.9)");
    flash.addColorStop(1, "rgba(255,177,75,0)");
    ctx.fillStyle = flash;
    ctx.beginPath();
    ctx.arc(0, flashY, h*.09, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = "#fff4d2";
    ctx.beginPath();
    ctx.moveTo(-w*.025, flashY);
    ctx.lineTo(0, flashY - h*.09);
    ctx.lineTo(w*.025, flashY);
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
    updateSkinLoot(dt);
    if (gameMode === "multi" && network.socket?.readyState === WebSocket.OPEN) {
      networkSendTimer += dt;
      if (networkSendTimer >= .05) {
        networkSendTimer = 0;
        sendPlayerState();
      }
    }
    if (fireHeld && time - player.lastShot >= weaponConfig().fireRate * 1000) shoot();
  }
  if (messageTimer > 0) {
    messageTimer -= dt;
    if (messageTimer <= 0) messageEl.classList.remove("show");
  }
  if (hitMarkerTimer > 0) {
    hitMarkerTimer -= dt;
    if (hitMarkerTimer <= 0) hitMarkerEl.classList.remove("confirmed");
  }
  cameraShake = Math.max(0, cameraShake - dt * 3.5);
  drawWorld();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
