(function (scope) {
  const ORIGINAL_MAP = [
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

  function makeGrid(blocks) {
    const grid = Array.from({ length: 16 }, (_, y) =>
      Array.from({ length: 16 }, (_, x) => (x === 0 || y === 0 || x === 15 || y === 15 ? "1" : "0"))
    );
    for (const [x, y, width, height] of blocks) {
      for (let row = y; row < y + height; row++) {
        for (let column = x; column < x + width; column++) {
          grid[row][column] = "1";
        }
      }
    }
    return grid.map((row) => row.join(""));
  }

  const mapSpecs = [
    {
      id: "neon-foundry", name: "Neon Foundry", grid: ORIGINAL_MAP,
      theme: { accent: "#66f6ff", wall: [0.42, 0.52, 0.55], sky: ["#111925", "#263846"], floor: ["#17202a", "#080a0d"] }
    },
    {
      id: "cargo-yard", name: "Cargo Yard", blocks: [[4,3,2,2],[9,3,3,2],[6,7,4,2],[3,11,3,2],[10,11,2,2]],
      theme: { accent: "#ffd166", wall: [0.58, 0.48, 0.34], sky: ["#201914", "#493524"], floor: ["#28211a", "#0c0a08"] }
    },
    {
      id: "reactor-hall", name: "Reactor Hall", blocks: [[4,3,2,2],[10,3,2,2],[4,10,2,2],[10,10,2,2],[7,6,2,4]],
      theme: { accent: "#72f1b8", wall: [0.34, 0.58, 0.48], sky: ["#101b1a", "#24453b"], floor: ["#14241f", "#080d0c"] }
    },
    {
      id: "crossroads", name: "Crossroads", blocks: [[6,3,2,3],[6,10,2,3],[3,6,3,2],[10,6,3,2],[2,2,2,2],[12,12,2,2]],
      theme: { accent: "#b69cff", wall: [0.46, 0.42, 0.62], sky: ["#171421", "#352a4b"], floor: ["#201a2a", "#09080d"] }
    },
    {
      id: "neon-garden", name: "Neon Garden", blocks: [[3,3,3,2],[10,3,3,2],[6,6,4,2],[3,10,2,3],[11,10,2,3]],
      theme: { accent: "#c5ff6b", wall: [0.43, 0.59, 0.35], sky: ["#151d16", "#334829"], floor: ["#1a2818", "#090d08"] }
    },
    {
      id: "training-deck", name: "Training Deck", blocks: [[4,3,1,5],[8,2,1,5],[11,4,2,1],[3,10,2,1],[7,9,1,5],[11,10,2,2]],
      theme: { accent: "#5fd7ff", wall: [0.37, 0.53, 0.63], sky: ["#101a23", "#294256"], floor: ["#17252f", "#080b10"] }
    },
    {
      id: "prism-vault", name: "Prism Vault", blocks: [[7,2,2,2],[4,4,2,2],[10,4,2,2],[2,7,3,2],[11,7,3,2],[4,10,2,2],[10,10,2,2],[7,12,2,2]],
      theme: { accent: "#ff71ce", wall: [0.61, 0.39, 0.56], sky: ["#211321", "#48244a"], floor: ["#28162a", "#0c080d"] }
    },
    {
      id: "foamworks", name: "Foamworks", blocks: [[3,3,4,1],[9,3,4,1],[3,5,1,3],[12,5,1,3],[5,7,2,2],[9,7,2,2],[3,11,4,1],[9,11,4,1]],
      theme: { accent: "#ff9b54", wall: [0.63, 0.46, 0.35], sky: ["#211914", "#493126"], floor: ["#292019", "#0c0908"] }
    },
    {
      id: "skybridge", name: "Skybridge", blocks: [[4,3,2,1],[10,3,2,1],[4,6,2,1],[10,6,2,1],[4,9,2,1],[10,9,2,1],[4,12,2,1],[10,12,2,1],[7,7,2,2]],
      theme: { accent: "#78aaff", wall: [0.36, 0.48, 0.68], sky: ["#11182a", "#283e69"], floor: ["#182236", "#080a11"] }
    },
    {
      id: "data-core", name: "Data Core", blocks: [[5,3,6,1],[3,5,1,6],[12,5,1,6],[5,12,6,1],[6,5,1,2],[9,5,1,2],[6,9,1,3],[9,9,1,3]],
      theme: { accent: "#ff6d73", wall: [0.62, 0.38, 0.42], sky: ["#211316", "#4a262c"], floor: ["#29181b", "#0c0809"] }
    },
    {
      id: "open-range", name: "Open Range", blocks: [[4,4,1,1],[11,4,1,1],[7,7,2,1],[3,10,1,1],[12,10,1,1],[5,12,1,1],[10,12,1,1]],
      theme: { accent: "#91e8ff", wall: [0.37, 0.55, 0.68], sky: ["#101d2d", "#315879"], floor: ["#182c3d", "#080e17"] }
    }
  ];

  const maps = mapSpecs.map((spec) => ({
    ...spec,
    grid: spec.grid || makeGrid(spec.blocks)
  }));

  const weapons = [
    { id: "dart-ace", name: "Dart Ace", clip: 12, reserve: 72, fireRate: 0.27, damage: 34, pellets: 1, spread: 0.012, range: 12, barrels: 1 },
    { id: "popstorm", name: "Popstorm", clip: 24, reserve: 120, fireRate: 0.1, damage: 14, pellets: 1, spread: 0.035, range: 10, barrels: 1 },
    { id: "foam-ranger", name: "Foam Ranger", clip: 6, reserve: 36, fireRate: 0.65, damage: 72, pellets: 1, spread: 0.004, range: 20, barrels: 1 },
    { id: "twin-popper", name: "Twin Popper", clip: 10, reserve: 60, fireRate: 0.38, damage: 24, pellets: 2, spread: 0.035, range: 11, barrels: 2 },
    { id: "scatterburst", name: "Scatterburst", clip: 8, reserve: 48, fireRate: 0.52, damage: 10, pellets: 7, spread: 0.12, range: 8, barrels: 3 },
    { id: "cyclone-caster", name: "Cyclone Caster", clip: 30, reserve: 150, fireRate: 0.075, damage: 10, pellets: 1, spread: 0.055, range: 10, barrels: 1 },
    { id: "mega-comet", name: "Mega Comet", clip: 5, reserve: 30, fireRate: 0.82, damage: 100, pellets: 1, spread: 0.006, range: 18, barrels: 1 },
    { id: "triple-tap", name: "Triple Tap", clip: 15, reserve: 90, fireRate: 0.32, damage: 18, pellets: 3, spread: 0.045, range: 12, barrels: 3 },
    { id: "arc-repeater", name: "Arc Repeater", clip: 18, reserve: 90, fireRate: 0.18, damage: 28, pellets: 1, spread: 0.018, range: 14, barrels: 2 },
    { id: "thunder-drum", name: "Thunder Drum", clip: 40, reserve: 160, fireRate: 0.12, damage: 12, pellets: 1, spread: 0.06, range: 9, barrels: 1 }
  ];

  const skins = [
    { id: "volt-blue", name: "Volt Blue", body: "#1266d1", trim: "#f5c542", accent: "#66f6ff" },
    { id: "solar-flare", name: "Solar Flare", body: "#ff6b35", trim: "#ffd166", accent: "#fff1a8" },
    { id: "toxic-lime", name: "Toxic Lime", body: "#477a32", trim: "#c5ff6b", accent: "#e5ff9b" },
    { id: "pink-pulse", name: "Pink Pulse", body: "#b52d77", trim: "#ff71ce", accent: "#ffd1f2" },
    { id: "arctic-frost", name: "Arctic Frost", body: "#93c5e8", trim: "#e9fbff", accent: "#66f6ff" },
    { id: "stealth-purple", name: "Stealth Purple", body: "#392c6d", trim: "#a78bfa", accent: "#d8ccff" },
    { id: "candy-camo", name: "Candy Camo", body: "#d64f78", trim: "#7de3c0", accent: "#fff0a6" },
    { id: "lava-core", name: "Lava Core", body: "#542b2c", trim: "#ff623d", accent: "#ffba62" },
    { id: "mint-chip", name: "Mint Chip", body: "#286b63", trim: "#8ef0c2", accent: "#d2ffe7" },
    { id: "gold-rush", name: "Gold Rush", body: "#806128", trim: "#ffd166", accent: "#fff0a6" },
    { id: "galaxy-ink", name: "Galaxy Ink", body: "#252d55", trim: "#b69cff", accent: "#e4d7ff" },
    { id: "whiteout", name: "Whiteout", body: "#a8b7c5", trim: "#ffffff", accent: "#d8f8ff" }
  ];

  const defaultLoadout = ["dart-ace", "popstorm"];
  const content = { maps, weapons, skins, defaultLoadout };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = content;
  } else {
    scope.GAME_DATA = content;
  }
})(globalThis);
