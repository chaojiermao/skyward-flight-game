// Skyward Courier — shared tuning constants and sky palettes.
// Everything the other modules need to agree on lives here: the logical canvas size,
// the flight-model limits and one colour palette per time of day.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

export const FLIGHT = {
  minThrottleSpeed: 16, // m/s, engine idling in flight
  maxThrottleSpeed: 78, // m/s at full throttle (about 152 kt)
  liftoffSpeed: 27, // m/s where the wings start to carry the plane
  stallSpeed: 24, // below this the nose drops and the stall warning sounds
  maxPitchUp: 0.38, // radians of climb the elevator can hold
  maxPitchDown: -0.42,
  maxRoll: 0.96, // radians of bank at full stick (about 55 degrees)
  rollResponse: 3.2, // how fast the bank follows the stick, per second
  pitchResponse: 2.6,
  gravity: 9.81,
  gearHeight: 1.7, // metres from the ground to the fuselage when parked
  fuelBurnAtFullThrottle: 0.62, // fuel units per second at full throttle
  fuelBurnAtIdle: 0.08,
};

export const SCORING = {
  ringPoints: 300,
  starPoints: 100,
  starFuel: 9, // a star is a floating fuel cache: points and a top-up
  landingBonus: 1000,
  smoothLandingBonus: 400,
  secondBonus: 2, // points per second of fuel-efficient flying left unused at landing
};

// One palette per time of day. Terrain colours are shared; the sky, fog and light change.
export const PALETTES = {
  dawn: {
    skyTop: '#2e4a7d',
    skyMid: '#7fa8c9',
    skyHorizon: '#f7c98b',
    sun: '#ffd9a0',
    sunX: 0.78,
    fog: '#e8c9a0',
    cloud: '#f6e3cf',
    cloudShade: '#c9a68c',
    light: 1.0,
  },
  day: {
    skyTop: '#2f6fd0',
    skyMid: '#79b4e8',
    skyHorizon: '#cfe8f7',
    sun: '#fff3c4',
    sunX: 0.3,
    fog: '#cfe0ee',
    cloud: '#ffffff',
    cloudShade: '#b9cfe2',
    light: 1.06,
  },
  dusk: {
    skyTop: '#26355e',
    skyMid: '#7d5f8e',
    skyHorizon: '#f0925c',
    sun: '#ffab63',
    sunX: 0.18,
    fog: '#d99a76',
    cloud: '#e8b48f',
    cloudShade: '#8e6480',
    light: 0.94,
  },
};

export const TERRAIN_COLORS = {
  deepWater: '#1d5f8a',
  water: '#2f7fb5',
  shore: '#c9bd8f',
  meadow: '#69a854',
  grass: '#4d8f43',
  forest: '#2f6b35',
  rock: '#8a8378',
  highRock: '#a49a8b',
  snow: '#f4f6f8',
};
