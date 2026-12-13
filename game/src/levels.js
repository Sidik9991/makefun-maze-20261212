// levels.js — the five reef depths of a TIDELINE run. Each depth is bigger,
// braided looser, guarded by more jellyfish and timed by a faster tide, so
// the mazes get harder for a reason the player can feel.
export const LEVELS = [
  { name: 'Sunlit Shallows', cols: 15, rows: 11, braid: 0.10, jellies: 1,
    pearls: 8, urchins: 3, currents: 2, vents: 2, tide: 95,
    palette: { deep: '#0a4d63', water: '#0e7d99', sand: '#f2dfae', sand2: '#e8cf92',
      coral: '#ff7a66', coral2: '#e5533d', kelp: '#2e9e6b', accent: '#ffd166', panel: '#08374a' } },
  { name: 'Kelp Cathedral', cols: 17, rows: 12, braid: 0.14, jellies: 2,
    pearls: 10, urchins: 5, currents: 3, vents: 2, tide: 105,
    palette: { deep: '#073d3a', water: '#0b6e63', sand: '#e9e3b8', sand2: '#d8cf9c',
      coral: '#ff9e5e', coral2: '#d96f32', kelp: '#1f8a4c', accent: '#ffe08a', panel: '#06302e' } },
  { name: 'The Coral Vault', cols: 19, rows: 13, braid: 0.18, jellies: 2,
    pearls: 12, urchins: 7, currents: 4, vents: 3, tide: 115,
    palette: { deep: '#123a6d', water: '#17619e', sand: '#f4e3c0', sand2: '#e6cd9e',
      coral: '#ff6b9d', coral2: '#d63d72', kelp: '#35b08a', accent: '#ffd166', panel: '#0c2c52' } },
  { name: 'Pearl Grotto', cols: 21, rows: 14, braid: 0.22, jellies: 3,
    pearls: 14, urchins: 9, currents: 5, vents: 3, tide: 125,
    palette: { deep: '#2c2a6e', water: '#3d4fa8', sand: '#efe6cf', sand2: '#ddd0ae',
      coral: '#c77dff', coral2: '#9d4edd', kelp: '#4cc9b0', accent: '#ffe8a3', panel: '#201e52' } },
  { name: 'The Drowned Crown', cols: 23, rows: 15, braid: 0.26, jellies: 4,
    pearls: 16, urchins: 11, currents: 6, vents: 4, tide: 140,
    palette: { deep: '#3a1454', water: '#5b2a86', sand: '#f0dfba', sand2: '#e0c894',
      coral: '#ffb703', coral2: '#e07a1f', kelp: '#38b2a8', accent: '#fff3b0', panel: '#2a0f40' } },
];
export const SCORE = { pearl: 100, golden: 300, conch: 250, vent: 40, depth: 500, tideBonus: 10 };
