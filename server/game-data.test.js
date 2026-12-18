"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { maps, weapons, skins, defaultLoadout } = require("../game-data");

test("the arena selector has eleven distinct, enclosed maps", () => {
  assert.equal(maps.length, 11);
  assert.equal(new Set(maps.map((map) => map.id)).size, 11);
  for (const map of maps) {
    assert.equal(map.grid.length, 16, `${map.name} row count`);
    assert.ok(map.grid.every((row) => row.length === 16), `${map.name} row width`);
    assert.ok(map.grid.every((row) => row[0] === "1" && row[15] === "1"), `${map.name} side walls`);
    assert.ok(map.grid[0].split("").every((cell) => cell === "1"), `${map.name} top wall`);
    assert.ok(map.grid[15].split("").every((cell) => cell === "1"), `${map.name} bottom wall`);
    assert.equal(map.grid[1][1], "0", `${map.name} starting tile is open`);
  }
});

test("Open Range has more walkable space than any other arena", () => {
  const openTiles = (map) => map.grid.join("").split("").filter((tile) => tile === "0").length;
  const openRange = maps.find((map) => map.id === "open-range");
  const otherMaps = maps.filter((map) => map.id !== "open-range");
  assert.ok(openRange);
  assert.ok(openTiles(openRange) > Math.max(...otherMaps.map(openTiles)));

  const visited = new Set(["1,1"]);
  const queue = [[1, 1]];
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let index = 0; index < queue.length; index++) {
    const [x, y] = queue[index];
    for (const [dx, dy] of directions) {
      const nextX = x + dx;
      const nextY = y + dy;
      const key = `${nextX},${nextY}`;
      if (openRange.grid[nextY]?.[nextX] === "0" && !visited.has(key)) {
        visited.add(key);
        queue.push([nextX, nextY]);
      }
    }
  }
  assert.equal(visited.size, openTiles(openRange), "all open-map tiles are reachable from spawn");
});

test("ten blasters, twelve skins, and a two-blaster default loadout are available", () => {
  assert.equal(weapons.length, 10);
  assert.equal(skins.length, 12);
  assert.equal(defaultLoadout.length, 2);
  assert.notEqual(defaultLoadout[0], defaultLoadout[1]);
  assert.ok(defaultLoadout.every((id) => weapons.some((weapon) => weapon.id === id)));
  assert.ok(weapons.every((weapon) => weapon.clip > 0 && weapon.fireRate > 0 && weapon.damage > 0));
});
