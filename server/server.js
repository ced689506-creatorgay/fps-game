"use strict";

const { createServer } = require("node:http");
const { randomInt, randomUUID } = require("node:crypto");
const { WebSocketServer, WebSocket } = require("ws");
const { maps: MAPS, weapons: WEAPONS, skins: SKINS, defaultLoadout } = require("../game-data");

const PORT = Number(process.env.PORT) || 10000;
const MAX_PLAYERS = 8;
const ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const weaponById = new Map(WEAPONS.map((weapon) => [weapon.id, weapon]));
const skinById = new Map(SKINS.map((skin) => [skin.id, skin]));
const allowedOrigins = (process.env.ALLOWED_ORIGINS || [
  "https://ced689506-creatorgay.github.io",
  "http://localhost:4173",
  "http://127.0.0.1:4173"
].join(",")).split(",").map((origin) => origin.trim()).filter(Boolean);
const rooms = new Map();

function isWall(grid, x, y) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  return row < 0 || row >= grid.length || column < 0 || column >= grid[0].length || grid[row][column] !== "0";
}

function makeRoomCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => ROOM_CODE_CHARS[randomInt(ROOM_CODE_CHARS.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function findSpawn(room) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const x = 1.2 + Math.random() * 13.6;
    const y = 1.2 + Math.random() * 13.6;
    if (isWall(room.map.grid, x, y)) continue;
    if ([...room.players.values()].every((player) => Math.hypot(player.x - x, player.y - y) > 1.5)) {
      return { x, y };
    }
  }
  return { x: 1.7, y: 1.7 };
}

function getPlayers(room) {
  return [...room.players.values()].map((player) => {
    const skin = skinById.get(player.skinId) || SKINS[0];
    return {
      id: player.id,
      name: player.name,
      x: player.x,
      y: player.y,
      angle: player.angle,
      health: player.health,
      score: player.score,
      weapons: player.weapons,
      activeSlot: player.activeSlot,
      skinId: player.skinId,
      body: skin.body,
      trim: skin.trim,
      color: skin.accent
    };
  });
}

function broadcast(room) {
  const message = JSON.stringify({ type: "state", players: getPlayers(room) });
  for (const player of room.players.values()) {
    if (player.socket.readyState === WebSocket.OPEN) player.socket.send(message);
  }
}

function sendError(socket, message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "error", message }));
  }
  socket.close(1008, "Invalid room request");
}

function canSeeTarget(room, shooter, target, rayAngle, maxRange) {
  const dx = target.x - shooter.x;
  const dy = target.y - shooter.y;
  const distance = Math.hypot(dx, dy);
  if (distance > maxRange || distance < 0.2) return false;
  let relative = Math.atan2(dy, dx) - rayAngle;
  relative = Math.atan2(Math.sin(relative), Math.cos(relative));
  if (Math.abs(relative) > 0.035 + 0.14 / distance) return false;

  const steps = Math.ceil(distance / 0.05);
  for (let i = 1; i < steps; i++) {
    const ratio = i / steps;
    if (isWall(room.map.grid, shooter.x + dx * ratio, shooter.y + dy * ratio)) return false;
  }
  return true;
}

function respawn(room, player) {
  if (!rooms.has(room.code) || room.players.get(player.id) !== player || player.health > 0) return;
  const spawn = findSpawn(room);
  player.x = spawn.x;
  player.y = spawn.y;
  player.angle = Math.random() * Math.PI * 2;
  player.health = 100;
  broadcast(room);
}

function handleMessage(room, player, raw) {
  let message;
  try {
    message = JSON.parse(raw.toString());
  } catch {
    sendError(player.socket, "INVALID MESSAGE");
    return;
  }
  if (!message || typeof message !== "object") return;

  if (message.type === "move") {
    const { x, y, angle } = message;
    if (![x, y, angle].every(Number.isFinite) || player.health <= 0) return;
    if (x < 1 || x > 15 || y < 1 || y > 15 || isWall(room.map.grid, x, y)) return;
    const now = Date.now();
    const elapsed = Math.min(0.25, Math.max(0, (now - player.lastMove) / 1000));
    const distance = Math.hypot(x - player.x, y - player.y);
    if (distance > 3 * elapsed + 0.22) return;
    player.x = x;
    player.y = y;
    player.angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (Array.isArray(message.weapons) && message.weapons.length === 2 &&
        message.weapons.every((id) => weaponById.has(id)) && message.weapons[0] !== message.weapons[1]) {
      player.weapons = message.weapons;
    }
    if (message.activeSlot === 0 || message.activeSlot === 1) player.activeSlot = message.activeSlot;
    if (skinById.has(message.skinId)) player.skinId = message.skinId;
    player.lastMove = now;
    broadcast(room);
    return;
  }

  if (message.type === "shoot") {
    const now = Date.now();
    const weapon = weaponById.get(message.weaponId);
    if (!weapon || !player.weapons.includes(weapon.id) || player.health <= 0 ||
        player.weapons[player.activeSlot] !== weapon.id || now - player.lastShot < weapon.fireRate * 1000) return;
    player.lastShot = now;
    const eliminated = new Set();
    for (let pellet = 0; pellet < weapon.pellets; pellet++) {
      const rayAngle = player.angle + (Math.random() - 0.5) * weapon.spread;
      const target = [...room.players.values()]
        .filter((other) => other.id !== player.id && other.health > 0 &&
          canSeeTarget(room, player, other, rayAngle, weapon.range))
        .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
      if (!target) continue;
      target.health = Math.max(0, target.health - weapon.damage);
      if (target.health === 0 && !eliminated.has(target.id)) {
        eliminated.add(target.id);
        player.score++;
        setTimeout(() => respawn(room, target), 1800);
      }
    }
    broadcast(room);
  }
}

const server = createServer((request, response) => {
  if (request.url === "/healthz") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", rooms: rooms.size }));
    return;
  }
  response.writeHead(404, { "content-type": "text/plain" });
  response.end("Not found");
});

const webSockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });

server.on("upgrade", (request, socket, head) => {
  const origin = request.headers.origin;
  if (!origin || !allowedOrigins.includes(origin)) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }

  let url;
  try {
    url = new URL(request.url, `http://${request.headers.host}`);
  } catch {
    socket.destroy();
    return;
  }
  if (url.pathname !== "/ws") {
    socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
    socket.destroy();
    return;
  }
  webSockets.handleUpgrade(request, socket, head, (client) => {
    webSockets.emit("connection", client, request, url);
  });
});

webSockets.on("connection", (socket, _request, url) => {
  const create = url.searchParams.get("create") === "1";
  let code = create ? makeRoomCode() : (url.searchParams.get("room") || "").toUpperCase();
  const requestedMap = MAPS.find((map) => map.id === url.searchParams.get("map")) || MAPS[0];
  const requestedWeapons = (url.searchParams.get("weapons") || "").split(",");
  const loadout = requestedWeapons.length === 2 &&
    requestedWeapons.every((id) => weaponById.has(id)) &&
    requestedWeapons[0] !== requestedWeapons[1] ? requestedWeapons : defaultLoadout;
  const skinId = skinById.has(url.searchParams.get("skin")) ? url.searchParams.get("skin") : SKINS[0].id;
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    sendError(socket, "ROOM CODE MUST BE 6 CHARACTERS");
    return;
  }

  let room = rooms.get(code);
  if (!room && create) {
    room = { code, map: requestedMap, players: new Map() };
    rooms.set(code, room);
  }
  if (!room) {
    sendError(socket, "ROOM NOT FOUND");
    return;
  }
  if (room.players.size >= MAX_PLAYERS) {
    sendError(socket, "ROOM IS FULL");
    return;
  }

  const id = randomUUID();
  const spawn = findSpawn(room);
  const player = {
    id,
    name: `PILOT-${id.slice(0, 4).toUpperCase()}`,
    socket,
    ...spawn,
    angle: Math.random() * Math.PI * 2,
    health: 100,
    score: 0,
    weapons: loadout,
    activeSlot: 0,
    skinId,
    lastMove: Date.now(),
    lastShot: 0
  };
  room.players.set(id, player);
  socket.send(JSON.stringify({ type: "welcome", playerId: id, room: code, mapId: room.map.id, players: getPlayers(room) }));
  broadcast(room);

  socket.on("message", (raw) => handleMessage(room, player, raw));
  socket.on("close", () => {
    room.players.delete(id);
    if (room.players.size === 0) rooms.delete(code);
    else broadcast(room);
  });
  socket.on("error", (error) => {
    console.error("WebSocket client error:", error.message);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`NEON STRIKE multiplayer server listening on ${PORT}`);
});
