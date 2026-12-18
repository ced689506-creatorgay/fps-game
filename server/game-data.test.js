"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { maps, weapons, skins, defaultLoadout } = require("../game-data");

test("the arena selector has ten distinct, enclosed maps", () => {
  assert.equal(maps.length, 10);
  assert.equal(new Set(maps.map((map) => map.id)).size, 10);
  for (const map of maps) {
    assert.equal(map.grid.length, 16, `${map.name} row count`);
    assert.ok(map.grid.every((row) => row.length === 16), `${map.name} row width`);
    assert.ok(map.grid.every((row) => row[0] === "1" && row[15] === "1"), `${map.name} side walls`);
    assert.ok(map.grid[0].split("").every((cell) => cell === "1"), `${map.name} top wall`);
    assert.ok(map.grid[15].split("").every((cell) => cell === "1"), `${map.name} bottom wall`);
    assert.equal(map.grid[1][1], "0", `${map.name} starting tile is open`);
  }
});

test("ten blasters, twelve skins, and a two-blaster default loadout are available", () => {
  assert.equal(weapons.length, 10);
  assert.equal(skins.length, 12);
  assert.equal(defaultLoadout.length, 2);
  assert.notEqual(defaultLoadout[0], defaultLoadout[1]);
  assert.ok(defaultLoadout.every((id) => weapons.some((weapon) => weapon.id === id)));
  assert.ok(weapons.every((weapon) => weapon.clip > 0 && weapon.fireRate > 0 && weapon.damage > 0));
});
