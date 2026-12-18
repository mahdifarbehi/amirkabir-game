// Shared colours of the world (map and city scenes). Owned by the lead. See docs/DESIGN.md section 6.
// Hex sRGB. Both scene teams import from here and stay inside this palette (shade/tint is fine).
// Add a missing colour in one line; never rename or remove one (two teams import this file).
export const PAL = {
  // land
  plain: '#d9b47a', plainWarm: '#e2bd84', apricot: '#e8c08e', oasis: '#b9b86a', meadow: '#9fbf6a', gorgan: '#7fae62',
  salt: '#f1e9d8', saltShade: '#dccfb8', sand: '#e6cf9c',
  rock: '#8a6f78', rockDeep: '#6b5a72', slate: '#7b7f95', snow: '#fbf8f2', foothill: '#b98f6a',
  sea: '#2f6f9f', seaShallow: '#4fb0b3', river: '#5fb7c2', pool: '#58c2c8',
  // building
  adobe: '#d8b48a', adobeLight: '#ecd3ab', adobeDark: '#b98d63', plaster: '#f3e6cf', mudWhite: '#efe3cc',
  roofEdge: '#a67c55', timber: '#6d4a33', wallCity: '#c9a274', wallTop: '#e0c092',
  turquoise: '#2bb3b1', turquoiseDeep: '#168a93', lapis: '#27468f', gold: '#e6b23c', goldLight: '#f6d67a',
  rose: '#e59aa0', roseDeep: '#c96f7d', saffron: '#f0a630', indigo: '#3b3f8f', wheat: '#e8cf7a', fieldGreen: '#86b85a',
  fieldDark: '#5f9a4a', fallow: '#c79e6b',
  // plants
  cypress: '#2f5d45', cypressLight: '#3f7556', plane: '#7fae5a', planeLight: '#9cc56d', poplar: '#a8c66a', blossom: '#f2b8c6',
  // sides
  gov: '#1f8a5b', govLight: '#35b07a', rebel: '#b8323a', rebelLight: '#d9545a', khan: '#5b7a9d', khanLight: '#7f9cbd',
  // roads
  road: '#c79f73', roadImproved: '#f0dcb4', track: '#b98f66',
  // light
  sun: '#fff1d6', skyFill: '#bcd4ee', shadowTint: '#5b6c9a', haze: '#f3dfb8', skyTop: '#9cc7e6', skyHorizon: '#f6e3bf',
  ink: '#2b2118',
};
export const SIDE = { gov: PAL.gov, rebel: PAL.rebel, khan: PAL.khan };
