import * as THREE from 'three';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';
import { distToTrainTrack, isNearTrainStation } from './TrainLayout.js';

// Master Zoo Layout, Terrain Height Function, Enclosure Specs, and Visitor Path Network

export const ZOO_BOUNDS = {
  minX: -176,
  maxX: 176,
  minZ: -145,
  maxZ: 202
};

// 4-sided perimeter stone & wrought-iron boundary enclosing the entire walkable zoo
// Connects cleanly to the West & East wings of the Entrance Lodge at z = -75.5 (x = ±13)
export const ZOO_WALL_BOUNDS = {
  minX: -176,
  maxX: 176,
  minZ: -75.5,
  maxZ: 202
};

// Separate Dedicated Zoo Exit Gate (North Outer Boundary, East of Rabbit Meadow — 100% separated from Entrance!)
export const EXIT_GATE = {
  x: 45.5,
  z: -75.5,
  portalHalfW: 3.1,
  wingOuterHalfW: 6.3
};

export const WATER_BODIES = [
  // Central scenic artificial lake with wooden viewing bridge/deck
  { id: 'central_lake', x: -14, z: 12, rx: 14.5, rz: 10.5, depth: 1.8, level: -0.22 },
  // South-east tranquil pond near food court & washrooms
  { id: 'se_pond', x: 74, z: 82, rx: 16, rz: 12, depth: 1.9, level: -0.22 }
];

// Helper to generate dedicated single-species enclosures with non-overlapping viewing bay & counter
function makeDedicatedHabitat(cfg) {
  const {
    id, name, shortName, species, category, badge,
    center, rx, rz, groundTint, dirtColor, waterHole = null,
    fenceStyle = 'mixed', viewingFee = 80, viewSide, roadCoord
  } = cfg;
  const cx = center.x;
  const cz = center.z;
  let boothPos, managerCollectPos, queueSlots, viewingDeck, exitGate, entryNodeHint, exitNodeHint, cameraPos;

  if (viewSide === 'W') {
    const base = cx - rx;
    boothPos = { x: base - 3.6, z: cz - 4.0 };
    managerCollectPos = { x: base - 6.0, z: cz - 4.0 };
    queueSlots = [0, 1, 2, 3].map((i) => ({ x: base - 5.15, z: cz - 8.6 + i * 1.55 }));
    viewingDeck = { x: base - 3.3, z: cz + 2.4, w: 2.4, d: 6.4 };
    exitGate = { x: base - 5.0, z: cz + 6.8 };
    entryNodeHint = { x: roadCoord, z: cz - 8.0 };
    exitNodeHint = { x: roadCoord, z: cz + 7.0 };
    cameraPos = { x: roadCoord - 6, y: 18, z: cz + 14 };
  } else if (viewSide === 'E') {
    const base = cx + rx;
    boothPos = { x: base + 3.6, z: cz - 4.0 };
    managerCollectPos = { x: base + 6.0, z: cz - 4.0 };
    queueSlots = [0, 1, 2, 3].map((i) => ({ x: base + 5.15, z: cz - 8.6 + i * 1.55 }));
    viewingDeck = { x: base + 3.3, z: cz + 2.4, w: 2.4, d: 6.4 };
    exitGate = { x: base + 5.0, z: cz + 6.8 };
    entryNodeHint = { x: roadCoord, z: cz - 8.0 };
    exitNodeHint = { x: roadCoord, z: cz + 7.0 };
    cameraPos = { x: roadCoord + 6, y: 18, z: cz + 14 };
  } else if (viewSide === 'S') {
    const base = cz + rz;
    boothPos = { x: cx + 4.4, z: base + 3.6 };
    managerCollectPos = { x: cx + 4.4, z: base + 6.0 };
    queueSlots = [0, 1, 2, 3].map((i) => ({ x: cx + 9.0 - i * 1.55, z: base + 5.15 }));
    viewingDeck = { x: cx - 2.2, z: base + 3.3, w: 6.6, d: 2.4 };
    exitGate = { x: cx - 6.8, z: base + 5.0 };
    entryNodeHint = { x: cx + 8.0, z: roadCoord };
    exitNodeHint = { x: cx - 7.0, z: roadCoord };
    cameraPos = { x: cx, y: 18, z: roadCoord + 10 };
  } else {
    // 'N': viewing bay north of enclosure (road is at roadCoord < cz - rz)
    const base = cz - rz;
    boothPos = { x: cx - 4.4, z: base - 3.6 };
    managerCollectPos = { x: cx - 4.4, z: base - 6.0 };
    queueSlots = [0, 1, 2, 3].map((i) => ({ x: cx - 9.0 + i * 1.55, z: base - 5.15 }));
    viewingDeck = { x: cx + 2.2, z: base - 3.3, w: 6.6, d: 2.4 };
    exitGate = { x: cx + 6.8, z: base - 5.0 };
    entryNodeHint = { x: cx - 8.0, z: roadCoord };
    exitNodeHint = { x: cx + 7.0, z: roadCoord };
    cameraPos = { x: cx, y: 18, z: roadCoord - 10 };
  }

  return {
    id,
    name,
    shortName: shortName || name,
    species,
    category,
    badge,
    center: { x: cx, z: cz },
    rx,
    rz,
    groundTint: new THREE.Color(groundTint),
    dirtColor: new THREE.Color(dirtColor),
    waterHole,
    fenceStyle,
    viewingFee,
    viewingCounter: {
      boothPos,
      managerCollectPos,
      entryNodeHint,
      exitNodeHint,
      queueSlots,
      viewingDeck,
      exitGate
    },
    viewPoints: [{ x: viewingDeck.x, z: viewingDeck.z }],
    animalCount: 0,
    active: false,
    cameraTarget: { x: cx, y: 1.8, z: cz },
    cameraPos
  };
}

export const ENCLOSURE_SPECS = [
  {
    id: 'rabbit',
    name: 'Fluffy Rabbit Meadow',
    shortName: 'Rabbit',
    species: 'European Rabbit',
    badge: 'SMALL MAMMAL HABITAT',
    center: { x: 26, z: -63 },
    rx: 12.5,
    rz: 10.0,
    groundTint: new THREE.Color('#5a8f3d'),
    dirtColor: new THREE.Color('#8e7a4e'),
    waterHole: null, // Uses custom 3D water bowl inside enclosure
    fenceStyle: 'wooden',
    viewingFee: 50,
    viewingCounter: {
      boothPos: { x: 14.5, z: -54.8 },
      managerCollectPos: { x: 14.5, z: -52.6 },
      entryNodeHint: { x: 9.5, z: -50.2 },
      exitNodeHint: { x: 27, z: -47.6 },
      queueSlots: [
        { x: 9.8, z: -53.2 },
        { x: 11.4, z: -53.2 },
        { x: 13.0, z: -53.2 },
        { x: 14.5, z: -53.2 }
      ],
      viewingDeck: { x: 19.9, z: -51.6, w: 7.4, d: 2.3 },
      exitGate: { x: 24.4, z: -50.4 }
    },
    viewPoints: [
      { x: 17.6, z: -53.1 },
      { x: 19.6, z: -52.8 },
      { x: 21.6, z: -52.5 },
      { x: 23.0, z: -52.3 }
    ],
    animalCount: 4,
    cost: 350,
    active: true,
    cameraTarget: { x: 26, y: 1.0, z: -63 },
    cameraPos: { x: 16, y: 13, z: -39 }
  },
  {
    id: 'elephant',
    name: 'Elephant Savanna',
    species: 'African Savanna Elephant',
    badge: 'FUTURE HABITAT',
    center: { x: 0, z: 58 },
    rx: 27.5,
    rz: 19.0,
    groundTint: new THREE.Color('#6f823e'),
    dirtColor: new THREE.Color('#9c8656'),
    waterHole: { x: -14, z: 62, rx: 7.5, rz: 5.5 },
    fenceStyle: 'mixed', // back/sides concrete + front viewing mesh with teal gate
    viewingFee: 90,
    viewingCounter: {
      boothPos: { x: 8.5, z: 35.6 },
      managerCollectPos: { x: 8.5, z: 33.4 },
      entryNodeHint: { x: 0, z: 29.5 },
      exitNodeHint: { x: -26, z: 30.5 },
      queueSlots: [
        { x: 2.5, z: 35.2 },
        { x: 4.5, z: 35.2 },
        { x: 6.5, z: 35.2 },
        { x: 8.5, z: 35.2 }
      ],
      viewingDeck: { x: -6, z: 35.1, w: 8.2, d: 2.5 },
      exitGate: { x: -12, z: 34.0 }
    },
    viewPoints: [
      { x: -9, z: 34.5 },
      { x: -6, z: 34.5 },
      { x: -3, z: 34.5 },
      { x: 0, z: 34.5 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 0, y: 2, z: 56 },
    cameraPos: { x: 0, y: 24, z: 98 }
  },
  {
    id: 'deer',
    name: 'Woodland Deer Meadow',
    species: 'European Fallow Deer',
    badge: 'WOODLAND HERBIVORES',
    center: { x: -53.5, z: 18.5 },
    rx: 13.5,
    rz: 13.5,
    groundTint: new THREE.Color('#638740'),
    dirtColor: new THREE.Color('#a68b58'),
    waterHole: { x: -58, z: 23, rx: 3.8, rz: 3.0 },
    fenceStyle: 'mixed',
    viewingFee: 60,
    viewingCounter: {
      boothPos: { x: -37.2, z: 24.5 },
      managerCollectPos: { x: -34.8, z: 24.5 },
      entryNodeHint: { x: -26, z: 30.5 },
      exitNodeHint: { x: -29.5, z: 14 },
      queueSlots: [
        { x: -36.5, z: 28.8 },
        { x: -36.5, z: 27.2 },
        { x: -36.5, z: 25.6 },
        { x: -36.5, z: 24.2 }
      ],
      viewingDeck: { x: -36.6, z: 17.8, w: 2.5, d: 6.6 },
      exitGate: { x: -35.2, z: 13.5 }
    },
    viewPoints: [
      { x: -37.0, z: 15.8 },
      { x: -37.0, z: 18.0 },
      { x: -37.0, z: 20.2 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -53.5, y: 1.5, z: 18.5 },
    cameraPos: { x: -24, y: 22, z: 48 }
  },
  {
    id: 'zebra',
    name: 'Serengeti Zebra Plains',
    species: 'Plains Zebra',
    badge: 'SAVANNAH HERD',
    center: { x: -61, z: -36 },
    rx: 20.5,
    rz: 18.0,
    groundTint: new THREE.Color('#808d47'),
    dirtColor: new THREE.Color('#b0945d'),
    waterHole: { x: -70, z: -42, rx: 5.2, rz: 4.0 },
    fenceStyle: 'mixed',
    viewingFee: 70,
    viewingCounter: {
      boothPos: { x: -38.2, z: -26.5 },
      managerCollectPos: { x: -35.8, z: -26.5 },
      entryNodeHint: { x: -31, z: -32 },
      exitNodeHint: { x: -31, z: -12 },
      queueSlots: [
        { x: -37.2, z: -31.0 },
        { x: -37.2, z: -29.4 },
        { x: -37.2, z: -27.8 },
        { x: -37.2, z: -26.3 }
      ],
      viewingDeck: { x: -37.6, z: -19.5, w: 2.5, d: 6.8 },
      exitGate: { x: -36.2, z: -14.8 }
    },
    viewPoints: [
      { x: -38.0, z: -17.5 },
      { x: -38.0, z: -19.8 },
      { x: -38.0, z: -22.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -61, y: 1.5, z: -36 },
    cameraPos: { x: -26, y: 22, z: -6 }
  },
  {
    id: 'lion',
    name: 'Pride Rock Lion Territory',
    species: 'African Lion',
    badge: 'APEX PREDATOR',
    center: { x: 9.5, z: -28 },
    rx: 19.5,
    rz: 15.8,
    groundTint: new THREE.Color('#8e8f48'),
    dirtColor: new THREE.Color('#b59359'),
    waterHole: { x: 22, z: -34, rx: 5.0, rz: 3.8 },
    fenceStyle: 'mixed',
    viewingFee: 100,
    viewingCounter: {
      boothPos: { x: -2.0, z: -9.8 },
      managerCollectPos: { x: -2.0, z: -7.6 },
      entryNodeHint: { x: -15, z: -12 },
      exitNodeHint: { x: 16, z: -3.5 },
      queueSlots: [
        { x: -8.0, z: -9.6 },
        { x: -6.0, z: -9.6 },
        { x: -4.0, z: -9.6 },
        { x: -2.0, z: -9.6 }
      ],
      viewingDeck: { x: 8.0, z: -9.1, w: 8.2, d: 2.4 },
      exitGate: { x: 13.5, z: -8.0 }
    },
    viewPoints: [
      { x: 5.0, z: -9.6 },
      { x: 8.0, z: -9.6 },
      { x: 11.0, z: -9.6 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 10, y: 2, z: -28 },
    cameraPos: { x: 10, y: 20, z: 4 }
  },
  {
    id: 'giraffe',
    name: 'Acacia Giraffe Reserve',
    species: 'Reticulated Giraffe',
    badge: 'TALL BROWSERS',
    center: { x: 57, z: 16 },
    rx: 17.5,
    rz: 17.0,
    groundTint: new THREE.Color('#7c8b44'),
    dirtColor: new THREE.Color('#ab8f58'),
    waterHole: { x: 67, z: 23, rx: 4.8, rz: 3.8 },
    fenceStyle: 'mixed',
    viewingFee: 90,
    viewingCounter: {
      boothPos: { x: 35.8, z: 22.5 },
      managerCollectPos: { x: 33.4, z: 22.5 },
      entryNodeHint: { x: 27.5, z: 29.5 },
      exitNodeHint: { x: 28, z: 12 },
      queueSlots: [
        { x: 34.8, z: 27.2 },
        { x: 34.8, z: 25.6 },
        { x: 34.8, z: 24.0 },
        { x: 34.8, z: 22.5 }
      ],
      viewingDeck: { x: 35.0, z: 15.5, w: 2.5, d: 7.0 },
      exitGate: { x: 33.6, z: 11.5 }
    },
    viewPoints: [
      { x: 35.4, z: 13.5 },
      { x: 35.4, z: 16.0 },
      { x: 35.4, z: 18.2 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 57, y: 3, z: 16 },
    cameraPos: { x: 24, y: 24, z: 44 }
  },
  {
    id: 'tiger',
    name: 'Bengal Tiger Jungle',
    species: 'Bengal Tiger',
    badge: 'JUNGLE PREDATOR',
    center: { x: 64, z: -42 },
    rx: 20.0,
    rz: 17.0,
    groundTint: new THREE.Color('#537b3b'),
    dirtColor: new THREE.Color('#8e744b'),
    waterHole: { x: 72, z: -46, rx: 6.0, rz: 4.5 },
    fenceStyle: 'mixed',
    viewingFee: 100,
    viewingCounter: {
      boothPos: { x: 41.2, z: -38.5 },
      managerCollectPos: { x: 38.8, z: -38.5 },
      entryNodeHint: { x: 34.5, z: -48.2 },
      exitNodeHint: { x: 33.5, z: -14 },
      queueSlots: [
        { x: 40.2, z: -44.2 },
        { x: 40.2, z: -42.4 },
        { x: 40.2, z: -40.6 },
        { x: 40.2, z: -38.8 }
      ],
      viewingDeck: { x: 40.6, z: -31.5, w: 2.5, d: 7.2 },
      exitGate: { x: 39.2, z: -26.5 }
    },
    viewPoints: [
      { x: 41.0, z: -29.0 },
      { x: 41.0, z: -31.5 },
      { x: 41.0, z: -34.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 64, y: 2, z: -42 },
    cameraPos: { x: 28, y: 21, z: -12 }
  },
  // === DEDICATED SINGLE-SPECIES MAMMAL, BIRD, REPTILE & AQUARIUM HABITATS ===
  {
    id: 'monkey',
    name: 'Macaque Canopy Sanctuary',
    shortName: 'Monkey',
    species: 'Rhesus Macaque',
    category: 'Mammals',
    badge: 'MONKEY HABITAT',
    center: { x: -34, z: -63 },
    rx: 12.5,
    rz: 9.5,
    groundTint: new THREE.Color('#4d7c35'),
    dirtColor: new THREE.Color('#7f653e'),
    waterHole: { x: -39, z: -66, rx: 3.4, rz: 2.6 },
    fenceStyle: 'mixed',
    viewingFee: 75,
    viewingCounter: {
      boothPos: { x: -24.5, z: -51.8 },
      managerCollectPos: { x: -24.5, z: -49.6 },
      entryNodeHint: { x: -26, z: -44.5 },
      exitNodeHint: { x: -10, z: -52 },
      queueSlots: [
        { x: -29.5, z: -50.2 },
        { x: -27.8, z: -50.2 },
        { x: -26.1, z: -50.2 },
        { x: -24.5, z: -50.2 }
      ],
      viewingDeck: { x: -34.5, z: -51.1, w: 7.4, d: 2.3 },
      exitGate: { x: -39.5, z: -49.6 }
    },
    viewPoints: [
      { x: -36.5, z: -51.5 },
      { x: -34.0, z: -51.5 },
      { x: -31.8, z: -51.5 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -34, y: 2, z: -63 },
    cameraPos: { x: -26, y: 16, z: -38 }
  },
  {
    id: 'penguin',
    name: 'Polar Penguin Cove',
    shortName: 'Penguin',
    species: 'Emperor Penguin',
    category: 'Birds',
    badge: 'ARCTIC WATERFRONT',
    center: { x: -68, z: 93 },
    rx: 14.0,
    rz: 11.5,
    groundTint: new THREE.Color('#c8dce8'),
    dirtColor: new THREE.Color('#dcebf4'),
    waterHole: { x: -71, z: 95, rx: 6.0, rz: 4.5 },
    fenceStyle: 'mixed',
    viewingFee: 80,
    viewingCounter: {
      boothPos: { x: -60.5, z: 79.0 },
      managerCollectPos: { x: -60.5, z: 76.8 },
      entryNodeHint: { x: -68, z: 72.5 },
      exitNodeHint: { x: -68, z: 72.5 },
      queueSlots: [
        { x: -66.0, z: 79.2 },
        { x: -64.2, z: 79.2 },
        { x: -62.4, z: 79.2 },
        { x: -60.6, z: 79.2 }
      ],
      viewingDeck: { x: -68.5, z: 78.8, w: 7.2, d: 2.3 },
      exitGate: { x: -73.0, z: 77.8 }
    },
    viewPoints: [
      { x: -70.8, z: 79.2 },
      { x: -68.5, z: 79.2 },
      { x: -66.2, z: 79.2 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -68, y: 1.5, z: 93 },
    cameraPos: { x: -58, y: 18, z: 66 }
  },

  // --- WEST MAMMAL SANCTUARY (11 Dedicated Mammal Enclosures along x = -126) ---
  makeDedicatedHabitat({
    id: 'gorilla', name: 'Silverback Gorilla Highlands', shortName: 'Gorilla', species: 'Silverback Gorilla',
    category: 'Mammals', badge: 'PRIMATE HIGHLAND', center: { x: -103, z: -54 }, rx: 11.5, rz: 10.2,
    groundTint: '#487634', dirtColor: '#7a633d', waterHole: { x: -98, z: -57, rx: 3.4, rz: 2.5 },
    viewingFee: 95, viewSide: 'W', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'hippo', name: 'Nile Hippopotamus Riverbank', shortName: 'Hippopotamus', species: 'Nile Hippopotamus',
    category: 'Mammals', badge: 'RIVER GIANT', center: { x: -103, z: -26 }, rx: 11.5, rz: 10.2,
    groundTint: '#6a8240', dirtColor: '#967f54', waterHole: { x: -98, z: -28, rx: 5.2, rz: 4.0 },
    viewingFee: 95, viewSide: 'W', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'rhino', name: 'White Rhinoceros Reserve', shortName: 'Rhinoceros', species: 'White Rhinoceros',
    category: 'Mammals', badge: 'SAVANNA ARMOR', center: { x: -103, z: 8 }, rx: 11.5, rz: 10.2,
    groundTint: '#7a8745', dirtColor: '#a68d5c', waterHole: { x: -98, z: 10, rx: 3.6, rz: 2.8 },
    viewingFee: 100, viewSide: 'W', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'bear', name: 'Grizzly Bear Timberland', shortName: 'Bear', species: 'Grizzly Bear',
    category: 'Mammals', badge: 'TIMBER FOREST', center: { x: -103, z: 36 }, rx: 11.5, rz: 10.2,
    groundTint: '#4f7c3a', dirtColor: '#826b46', waterHole: { x: -98, z: 38, rx: 4.2, rz: 3.0 },
    viewingFee: 90, viewSide: 'W', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'panda', name: 'Giant Panda Bamboo Grove', shortName: 'Panda', species: 'Giant Panda',
    category: 'Mammals', badge: 'BAMBOO GROVE', center: { x: -103, z: 64 }, rx: 11.5, rz: 10.2,
    groundTint: '#558c3e', dirtColor: '#88744e', waterHole: { x: -98, z: 66, rx: 3.2, rz: 2.5 },
    viewingFee: 105, viewSide: 'W', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'kangaroo', name: 'Red Kangaroo Outback Plain', shortName: 'Kangaroo', species: 'Red Kangaroo',
    category: 'Mammals', badge: 'OUTBACK PLAIN', center: { x: -149, z: -54 }, rx: 11.5, rz: 10.2,
    groundTint: '#9a7e44', dirtColor: '#bd8d4f', waterHole: { x: -154, z: -56, rx: 3.0, rz: 2.4 },
    viewingFee: 80, viewSide: 'E', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'fox', name: 'Red Fox Woodland Den', shortName: 'Fox', species: 'Red Fox',
    category: 'Mammals', badge: 'WOODLAND DEN', center: { x: -149, z: -26 }, rx: 11.5, rz: 10.2,
    groundTint: '#58823c', dirtColor: '#8b6f47', waterHole: { x: -154, z: -28, rx: 2.8, rz: 2.2 },
    viewingFee: 65, viewSide: 'E', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'wolf', name: 'Grey Wolf Timber Ridge', shortName: 'Wolf', species: 'Grey Wolf',
    category: 'Mammals', badge: 'FOREST PACK', center: { x: -149, z: 8 }, rx: 11.5, rz: 10.2,
    groundTint: '#567a3e', dirtColor: '#827154', waterHole: { x: -154, z: 10, rx: 3.2, rz: 2.4 },
    viewingFee: 80, viewSide: 'E', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'camel', name: 'Bactrian Camel Dunes', shortName: 'Camel', species: 'Bactrian Camel',
    category: 'Mammals', badge: 'ARID DUNES', center: { x: -149, z: 36 }, rx: 11.5, rz: 10.2,
    groundTint: '#ab9453', dirtColor: '#cfb172', waterHole: { x: -154, z: 38, rx: 3.0, rz: 2.3 },
    viewingFee: 75, viewSide: 'E', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'horse', name: 'Mustang Horse Pasture', shortName: 'Horse', species: 'Mustang Horse',
    category: 'Mammals', badge: 'OPEN PASTURE', center: { x: -149, z: 64 }, rx: 11.5, rz: 10.2,
    groundTint: '#658f42', dirtColor: '#9c8353', waterHole: { x: -154, z: 66, rx: 3.2, rz: 2.4 },
    viewingFee: 70, viewSide: 'E', roadCoord: -126
  }),
  makeDedicatedHabitat({
    id: 'cheetah', name: 'African Cheetah Sprint Plain', shortName: 'Cheetah', species: 'African Cheetah',
    category: 'Mammals', badge: 'APEX SPRINTER', center: { x: -149, z: 92 }, rx: 11.5, rz: 10.2,
    groundTint: '#8e8c48', dirtColor: '#b6975e', waterHole: { x: -154, z: 94, rx: 3.4, rz: 2.5 },
    viewingFee: 95, viewSide: 'E', roadCoord: -126
  }),

  // --- SOUTH BIRD GARDENS & AVIARIES (9 Dedicated Bird Habitats along z = 132) ---
  makeDedicatedHabitat({
    id: 'peacock', name: 'Peafowl Royal Garden', shortName: 'Peacock', species: 'Indian Peafowl',
    category: 'Birds', badge: 'GARDEN AVIARY', center: { x: -30, z: 112 }, rx: 11.2, rz: 9.8,
    groundTint: '#528d40', dirtColor: '#8d7a52', waterHole: { x: -33, z: 109, rx: 3.2, rz: 2.4 },
    fenceStyle: 'aviary', viewingFee: 70, viewSide: 'S', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'parrot', name: 'Scarlet Macaw Tropical Aviary', shortName: 'Parrot', species: 'Scarlet Macaw',
    category: 'Birds', badge: 'TROPICAL AVIARY', center: { x: 2, z: 112 }, rx: 11.2, rz: 9.8,
    groundTint: '#48863d', dirtColor: '#846d49', waterHole: { x: 4, z: 109, rx: 3.0, rz: 2.2 },
    fenceStyle: 'aviary', viewingFee: 70, viewSide: 'S', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'flamingo', name: 'Greater Flamingo Lagoon', shortName: 'Flamingo', species: 'Greater Flamingo',
    category: 'Birds', badge: 'SHALLOW LAGOON', center: { x: 32, z: 112 }, rx: 11.2, rz: 9.8,
    groundTint: '#628e4b', dirtColor: '#988966', waterHole: { x: 32, z: 110, rx: 5.8, rz: 4.2 },
    fenceStyle: 'aviary', viewingFee: 75, viewSide: 'S', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'ostrich', name: 'African Ostrich Run', shortName: 'Ostrich', species: 'Common Ostrich',
    category: 'Birds', badge: 'SAVANNA BIRD', center: { x: 62, z: 112 }, rx: 11.2, rz: 9.8,
    groundTint: '#8f8948', dirtColor: '#b89a60', waterHole: { x: 66, z: 109, rx: 3.0, rz: 2.4 },
    viewingFee: 75, viewSide: 'S', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'eagle', name: 'Bald Eagle Highland Crag', shortName: 'Eagle', species: 'Bald Eagle',
    category: 'Birds', badge: 'RAPTOR AERIE', center: { x: -86, z: 154 }, rx: 11.2, rz: 9.8,
    groundTint: '#5b7e3f', dirtColor: '#8a7a5c', waterHole: { x: -88, z: 157, rx: 3.4, rz: 2.4 },
    fenceStyle: 'aviary', viewingFee: 85, viewSide: 'N', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'owl', name: 'Great Horned Owl Timber Grove', shortName: 'Owl', species: 'Great Horned Owl',
    category: 'Birds', badge: 'WOODLAND AVIARY', center: { x: -56, z: 154 }, rx: 11.2, rz: 9.8,
    groundTint: '#486f38', dirtColor: '#7b6647', waterHole: { x: -58, z: 157, rx: 2.8, rz: 2.2 },
    fenceStyle: 'aviary', viewingFee: 75, viewSide: 'N', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'swan', name: 'Mute Swan Serenity Lake', shortName: 'Swan', species: 'Mute Swan',
    category: 'Birds', badge: 'WATERFOWL LAKE', center: { x: -26, z: 154 }, rx: 11.2, rz: 9.8,
    groundTint: '#548b44', dirtColor: '#847e5c', waterHole: { x: -26, z: 156, rx: 6.2, rz: 4.5 },
    fenceStyle: 'aviary', viewingFee: 70, viewSide: 'N', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'duck', name: 'Mallard Duck Lotus Pond', shortName: 'Duck', species: 'Mallard Duck',
    category: 'Birds', badge: 'LOTUS POND', center: { x: 4, z: 154 }, rx: 11.2, rz: 9.8,
    groundTint: '#558e42', dirtColor: '#827c58', waterHole: { x: 4, z: 156, rx: 6.0, rz: 4.4 },
    fenceStyle: 'aviary', viewingFee: 55, viewSide: 'N', roadCoord: 132
  }),
  makeDedicatedHabitat({
    id: 'toucan', name: 'Toco Toucan Canopy Aviary', shortName: 'Toucan', species: 'Toco Toucan',
    category: 'Birds', badge: 'CANOPY AVIARY', center: { x: 34, z: 154 }, rx: 11.2, rz: 9.8,
    groundTint: '#4c873c', dirtColor: '#866e48', waterHole: { x: 36, z: 157, rx: 3.0, rz: 2.2 },
    fenceStyle: 'aviary', viewingFee: 75, viewSide: 'N', roadCoord: 132
  }),

  // --- EAST REPTILE SANCTUARY (7 Dedicated Reptile Habitats along x = 128) ---
  makeDedicatedHabitat({
    id: 'crocodile', name: 'Saltwater Crocodile Lagoon', shortName: 'Crocodile', species: 'Saltwater Crocodile',
    category: 'Reptiles', badge: 'REPTILE LAGOON', center: { x: 106, z: -56 }, rx: 10.5, rz: 9.0,
    groundTint: '#5b783c', dirtColor: '#7b6b45', waterHole: { x: 102, z: -57, rx: 5.2, rz: 4.0 },
    viewingFee: 85, viewSide: 'E', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'alligator', name: 'American Alligator Marsh', shortName: 'Alligator', species: 'American Alligator',
    category: 'Reptiles', badge: 'MARSH WETLANDS', center: { x: 106, z: -30 }, rx: 10.5, rz: 9.0,
    groundTint: '#56753b', dirtColor: '#766842', waterHole: { x: 102, z: -31, rx: 5.0, rz: 3.8 },
    viewingFee: 85, viewSide: 'E', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'turtle', name: 'Painted Pond Turtle Basin', shortName: 'Turtle', species: 'Painted Pond Turtle',
    category: 'Reptiles', badge: 'AQUATIC TERRACE', center: { x: 106, z: 8 }, rx: 10.5, rz: 9.0,
    groundTint: '#5c8442', dirtColor: '#847952', waterHole: { x: 103, z: 8, rx: 5.0, rz: 3.8 },
    viewingFee: 60, viewSide: 'E', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'tortoise', name: 'Galapagos Tortoise Terrace', shortName: 'Tortoise', species: 'Galapagos Tortoise',
    category: 'Reptiles', badge: 'WARM ROCKS', center: { x: 150, z: -56 }, rx: 10.5, rz: 9.0,
    groundTint: '#7f8446', dirtColor: '#a6905c', waterHole: { x: 154, z: -57, rx: 2.8, rz: 2.2 },
    viewingFee: 65, viewSide: 'W', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'iguana', name: 'Green Iguana Solarium', shortName: 'Iguana', species: 'Green Iguana',
    category: 'Reptiles', badge: 'BASKING LOGS', center: { x: 150, z: -30 }, rx: 10.5, rz: 9.0,
    groundTint: '#5e823f', dirtColor: '#8e7c50', waterHole: { x: 154, z: -31, rx: 2.8, rz: 2.2 },
    viewingFee: 65, viewSide: 'W', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'python', name: 'Burmese Python Terrarium', shortName: 'Python', species: 'Burmese Python',
    category: 'Reptiles', badge: 'HUMID MOSS', center: { x: 150, z: 8 }, rx: 10.5, rz: 9.0,
    groundTint: '#4f7639', dirtColor: '#7b6c46', waterHole: { x: 154, z: 7, rx: 3.4, rz: 2.5 },
    viewingFee: 75, viewSide: 'W', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'cobra', name: 'King Cobra Rocky Den', shortName: 'Cobra', species: 'King Cobra',
    category: 'Reptiles', badge: 'ROCKY BRUSH', center: { x: 150, z: 34 }, rx: 10.5, rz: 9.0,
    groundTint: '#7b7e44', dirtColor: '#9e8856', waterHole: { x: 154, z: 33, rx: 2.8, rz: 2.2 },
    viewingFee: 80, viewSide: 'W', roadCoord: 128
  }),

  // --- SOUTH-EAST OCEANARIUM PROMENADE (9 Separate 3D Glass Aquariums along x = 128) ---
  makeDedicatedHabitat({
    id: 'goldfish', name: 'Fancy Goldfish Pavilion', shortName: 'Goldfish', species: 'Fancy Goldfish',
    category: 'Aquatic', badge: 'FRESHWATER AQUARIUM', center: { x: 106, z: 74 }, rx: 10.5, rz: 9.0,
    groundTint: '#2c5c6b', dirtColor: '#5a7c87', fenceStyle: 'aquarium', viewingFee: 55, viewSide: 'E', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'koifish', name: 'Nishikigoi Koi Glass Pool', shortName: 'Koi Fish', species: 'Nishikigoi Koi',
    category: 'Aquatic', badge: 'KOI AQUARIUM', center: { x: 106, z: 100 }, rx: 10.5, rz: 9.0,
    groundTint: '#285e6c', dirtColor: '#537b86', fenceStyle: 'aquarium', viewingFee: 65, viewSide: 'E', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'clownfish', name: 'Clownfish Coral Anemone Tank', shortName: 'Clownfish', species: 'Ocellaris Clownfish',
    category: 'Aquatic', badge: 'CORAL REEF TANK', center: { x: 106, z: 128 }, rx: 10.5, rz: 9.0,
    groundTint: '#215d78', dirtColor: '#487f98', fenceStyle: 'aquarium', viewingFee: 70, viewSide: 'E', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'angelfish', name: 'Emperor Angelfish Reef Tank', shortName: 'Angelfish', species: 'Emperor Angelfish',
    category: 'Aquatic', badge: 'REEF WALL TANK', center: { x: 106, z: 154 }, rx: 10.5, rz: 9.0,
    groundTint: '#1f5874', dirtColor: '#447992', fenceStyle: 'aquarium', viewingFee: 75, viewSide: 'E', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'bluetang', name: 'Blue Tang Surge Aquarium', shortName: 'Blue Tang', species: 'Palette Surgeonfish',
    category: 'Aquatic', badge: 'SURGE REEF TANK', center: { x: 150, z: 74 }, rx: 10.5, rz: 9.0,
    groundTint: '#1b5f80', dirtColor: '#417d9a', fenceStyle: 'aquarium', viewingFee: 75, viewSide: 'W', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'seahorse', name: 'Lined Seahorse Seagrass Tank', shortName: 'Seahorse', species: 'Lined Seahorse',
    category: 'Aquatic', badge: 'KELP SANCTUARY', center: { x: 150, z: 100 }, rx: 10.5, rz: 9.0,
    groundTint: '#27646d', dirtColor: '#4e8388', fenceStyle: 'aquarium', viewingFee: 80, viewSide: 'W', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'jellyfish', name: 'Moon Jellyfish Pelagic Dome', shortName: 'Jellyfish', species: 'Moon Jellyfish',
    category: 'Aquatic', badge: 'GLOW AQUARIUM', center: { x: 150, z: 128 }, rx: 10.5, rz: 9.0,
    groundTint: '#183f6c', dirtColor: '#375c88', fenceStyle: 'aquarium', viewingFee: 90, viewSide: 'W', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'stingray', name: 'Blue-Spotted Stingray Lagoon', shortName: 'Stingray', species: 'Blue-Spotted Ray',
    category: 'Aquatic', badge: 'RAY AQUARIUM', center: { x: 150, z: 154 }, rx: 10.5, rz: 9.0,
    groundTint: '#1d4d70', dirtColor: '#436e8c', fenceStyle: 'aquarium', viewingFee: 95, viewSide: 'W', roadCoord: 128
  }),
  makeDedicatedHabitat({
    id: 'shark', name: 'Blacktip Reef Shark Oceanarium', shortName: 'Small Shark', species: 'Blacktip Reef Shark',
    category: 'Aquatic', badge: 'SHARK OCEANARIUM', center: { x: 150, z: 180 }, rx: 10.5, rz: 9.0,
    groundTint: '#133a5e', dirtColor: '#325878', fenceStyle: 'aquarium', viewingFee: 120, viewSide: 'W', roadCoord: 128
  })
];

// Smooth ellipse distance helper (< 1 inside)
export function ellipseDist(x, z, cx, cz, rx, rz) {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.sqrt(dx * dx + dz * dz);
}

// Smoothstep
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Deterministic terrain heightfield
export function getTerrainHeight(x, z) {
  let h = 0;

  // Keep the entire walled zoo plateau (x: -176..176, z: -75.5..202) + parking flat so all enclosures & paths sit flush!
  const zooMaskX = smoothstep(182, 218, Math.abs(x));
  const zooMaskZPos = smoothstep(206, 240, z);
  const zooMaskZNeg = smoothstep(140, 170, -z);
  const outerMask = Math.max(zooMaskX, zooMaskZPos, zooMaskZNeg);

  if (outerMask > 0.001) {
    // Rolling forested hills & golden ridge in upper right (matching reference image!)
    const hill1 = Math.sin(x * 0.028) * Math.cos(z * 0.025) * 9.5;
    const hill2 = Math.sin(x * 0.065 + 1.2) * Math.sin(z * 0.055 - 0.8) * 4.0;
    // Tall golden mountain ridge in NE / back right
    const neBoost = smoothstep(10, 140, x) * smoothstep(-80, -210, z) * 26.0;
    const backRidge = smoothstep(-135, -230, z) * 18.0;
    h += outerMask * (Math.max(0, hill1 + hill2 + 8.5) + neBoost + backRidge);
  }

  // Depress artificial lakes & ponds
  for (const w of WATER_BODIES) {
    const d = ellipseDist(x, z, w.x, w.z, w.rx, w.rz);
    if (d < 1.15) {
      const basin = 1.0 - smoothstep(0.45, 1.12, d);
      h -= basin * w.depth;
    }
  }

  // Depress enclosure water holes
  for (const enc of ENCLOSURE_SPECS) {
    if (enc.waterHole) {
      const d = ellipseDist(x, z, enc.waterHole.x, enc.waterHole.z, enc.waterHole.rx, enc.waterHole.rz);
      if (d < 1.15) {
        const basin = 1.0 - smoothstep(0.4, 1.1, d);
        h -= basin * 1.15;
      }
    }
  }

  return h;
}

// Dedicated pedestrian-only walkways (NO vehicle driving/divider lines on these!)
export const PEDESTRIAN_ONLY_ROUTES = new Set([
  'parking_walk',
  'exit_walk',
  'central_station_spur',
  'east_station_spur'
]);
export const ROAD_DIVIDER_OFFSET = -0.22; // Slightly favors Car Lane width (~54% Car Space, ~46% spacious Customer Walkway)

// Walking & Driving Road segments (curves / polylines) widened for spacious separated Car & Customer lanes!
export const PATH_ROUTES = [
  // Parking walkway -> Open Queue Entrance
  { id: 'parking_walk', width: 5.2, points: [[0, -114], [0, -98.5]] },
  // Dedicated Exit approach inside the zoo -> Separate Exit Gate (x = 45.5, z = -75.5)
  { id: 'exit_inside_path', width: 5.6, points: [[34.5, -48.2], [41.5, -53.5], [45.0, -61.5], [45.5, -70.5], [45.5, -75.5]] },
  // Dedicated wide pedestrian walkway outside the Exit Gate -> East aisle of Parking Lot (30m from Entrance!)
  { id: 'exit_walk', width: 4.6, points: [[45.5, -75.5], [45.5, -92.0], [39.5, -104.0], [30.5, -110.5], [30.5, -118.0]] },
  // Gate exit -> Main North Concourse & Rabbit Viewing Concourse
  { id: 'gate_concourse', width: 7.2, points: [[0, -73], [0, -58], [-10, -52]] },
  { id: 'rabbit_promenade', width: 5.4, points: [[0, -58], [9.5, -50.2], [14, -48.2], [20, -47.6], [27, -47.6], [34.5, -48.2]] },
  // West Loop (Deer & Zebra — leaves clean grass verge for booths & viewing decks)
  {
    id: 'west_loop',
    width: 6.2,
    points: [
      [-10, -52],
      [-26, -44.5],
      [-31.5, -32],
      [-31.5, -12],
      [-30.2, 14],
      [-29.5, 30.5],
      [-26, 30.5]
    ]
  },
  // Central Spine (Lion front -> Central Lake -> Elephant front)
  {
    id: 'central_spine',
    width: 6.4,
    points: [
      [-10, -52],
      [-15, -34],
      [-15, -12],
      [0, -4.0],
      [16, -3.5],
      [25, -4],
      [28, 12],
      [27.5, 29.5],
      [0, 29.5],
      [-26, 30.5]
    ]
  },
  // East Loop north leg (Rabbit East -> Tiger -> Giraffe North — zero overlap with rabbit_promenade or central_spine!)
  {
    id: 'east_loop',
    width: 6.2,
    points: [
      [34.5, -48.2],
      [34.0, -32],
      [33.5, -14],
      [28, 12]
    ]
  },
  // East Loop south leg (Giraffe South -> Food Court -> Washrooms)
  {
    id: 'east_south_loop',
    width: 6.2,
    points: [
      [27.5, 29.5],
      [38, 46],
      [42, 62],
      [56, 68],
      [66, 62]
    ]
  },
  // South Promenade (in front of Elephant -> Aviary/Reptile North Promenade -> Food Court)
  {
    id: 'south_promenade',
    width: 6.0,
    points: [
      [-29.5, 30.5],
      [-36.5, 46],
      [-38, 62],
      [-32, 77.5],
      [0, 83.2],
      [32, 77.5],
      [42, 62]
    ]
  },
  // Lakefront boardwalk approach
  {
    id: 'lake_spur',
    width: 5.6,
    points: [
      [-15, -12],
      [2, 2],
      [12, 16],
      [27.5, 29.5]
    ]
  },
  // Primate Jungle spur (branches cleanly off west_loop at [-26,-44.5] — zero overlap!)
  {
    id: 'primate_spur',
    width: 5.6,
    points: [
      [-26, -44.5],
      [-30, -45.0],
      [-34, -45.5]
    ]
  },
  // Expansion West spur -> West Mammal Sanctuary Avenue (x = -126)
  {
    id: 'west_exp_spur',
    width: 5.8,
    points: [
      [-31.5, -12],
      [-72.0, -10],
      [-72.0, 26],
      [-68.5, 42],
      [-64, 60],
      [-70, 56]
    ]
  },
  {
    id: 'west_mammal_connect',
    width: 6.0,
    points: [
      [-72.0, -10],
      [-126.0, -10]
    ]
  },
  {
    id: 'west_mammal_ave',
    width: 6.2,
    points: [
      [-126.0, -64],
      [-126.0, -10],
      [-126.0, 36],
      [-126.0, 92],
      [-126.0, 132]
    ]
  },
  // South Aviary, Penguin, Toy Shop & Bird Gardens Boulevard (z = 132)
  {
    id: 'south_habitats_walk',
    width: 5.8,
    points: [
      [-64, 60],
      [-68, 72.5],
      [-56, 73.5],
      [-32, 77.5]
    ]
  },
  {
    id: 'bird_boulevard_connector',
    width: 6.0,
    points: [
      [-14.0, 82.4],
      [-14.0, 132.0]
    ]
  },
  {
    id: 'bird_boulevard',
    width: 6.2,
    points: [
      [-126.0, 132.0],
      [-72.0, 132.0],
      [-14.0, 132.0],
      [34.0, 132.0],
      [78.0, 132.0],
      [90.0, 113.0],
      [128.0, 113.0]
    ]
  },
  // Expansion East spur -> East Reptile & Oceanarium Avenue (branches cleanly at [33.5,-14] — zero overlap!)
  {
    id: 'east_exp_spur',
    width: 5.8,
    points: [
      [33.5, -14],
      [77.5, -12],
      [77.5, 36],
      [77.5, 56],
      [66, 62]
    ]
  },
  {
    id: 'east_reptile_connect',
    width: 6.0,
    points: [
      [77.5, -12],
      [128.0, -12]
    ]
  },
  {
    id: 'east_aquarium_connect',
    width: 6.0,
    points: [
      [77.5, 56],
      [128.0, 56]
    ]
  },
  {
    id: 'east_wing_ave',
    width: 6.2,
    points: [
      [128.0, -64],
      [128.0, -12],
      [128.0, 56],
      [128.0, 113.0],
      [128.0, 184.0]
    ]
  },
  // Dedicated stone walkways connecting both Safari Train Stations to the main visitor road network
  {
    id: 'central_station_spur',
    width: 3.8,
    points: [
      [-32.0, 77.5],
      [-31.6, 86.5],
      [-26.0, 91.5]
    ]
  },
  {
    id: 'east_station_spur',
    width: 3.6,
    points: [
      [77.5, -12.0],
      [74.5, -16.8],
      [66.0, -16.8]
    ]
  }
];

// Serpentine Queue Waypoints outside the Ticket Counter (Z: -97.6 to -79.1)
// Aligned directly with the central 4.2m entrance opening at x = 0, z = -98.5
export const QUEUE_SLOTS = (() => {
  const slots = [];
  // Step straight through center opening (x = 0, z = -98.5)
  slots.push({ x: 0, z: -97.6 });
  slots.push({ x: 0, z: -96.5 });
  // Lane 1: turn left along z = -96.5 (-2.0 -> -5.8)
  for (const x of [-2.0, -3.9, -5.8]) {
    slots.push({ x, z: -96.5 });
  }
  // Turn corner at left opening (x = -5.8, z = -94.5)
  slots.push({ x: -5.8, z: -94.5 });

  // Remaining zig-zag lanes (1.9m spacing, >1.35m from all side/divider rails)
  const lanes = [
    { z: -92.5, x0: -5.8, x1: 5.8, turnZ: -90.5 },
    { z: -88.5, x0: 5.8, x1: -5.8, turnZ: -86.5 },
    { z: -84.5, x0: -5.8, x1: -1.5, turnZ: null }
  ];
  for (const lane of lanes) {
    const steps = Math.max(3, Math.round(Math.abs(lane.x1 - lane.x0) / 1.95));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      slots.push({
        x: lane.x0 + (lane.x1 - lane.x0) * t,
        z: lane.z
      });
    }
    if (lane.turnZ !== null) {
      slots.push({ x: lane.x1, z: lane.turnZ });
    }
  }
  // Walk straight through front opening (x = -3.2..+0.4 at z = -82.5) to Ticket Counter
  slots.push({ x: -1.5, z: -82.5 });
  slots.push({ x: -1.5, z: -80.8 });
  slots.push({ x: -1.5, z: -79.1 });
  return slots;
})();

// Circular stone plazas at every junction (shared by road renderer & grass/prop exclusion!)
export const PLAZA_SPOTS = [
  { x: 0, z: -72, r: 7.2 },
  { x: 45.5, z: -71.5, r: 4.8 }, // Inside dedicated Exit Gate gathering plaza
  { x: 0, z: -58, r: 5.4 },
  { x: -10, z: -52, r: 6.4 },
  { x: 14, z: -48.2, r: 3.6 },
  { x: 34.5, z: -48.2, r: 3.6 },
  { x: -15, z: -12, r: 4.4 },
  { x: 28, z: 12, r: 4.4 },
  { x: 27.5, z: 29.5, r: 4.0 },
  { x: 0, z: 29.5, r: 3.8 },
  { x: -27.5, z: 30.5, r: 4.2 },
  { x: -38, z: 62, r: 4.2 },
  { x: 46, z: 62, r: 12.2 }, // Food court patio!
  { x: -72.0, z: -10, r: 4.2 },
  { x: -64, z: 60, r: 4.0 },
  { x: 0, z: 83.2, r: 4.4 },
  { x: 77.5, z: 36, r: 4.0 },
  { x: 77.5, z: 56, r: 4.0 },
  { x: 77.5, z: -12, r: 4.0 },
  { x: -126, z: -10, r: 4.4 },
  { x: -126, z: 132, r: 4.4 },
  { x: -14, z: 82.4, r: 4.2 },
  { x: -14, z: 132, r: 4.4 },
  { x: 128, z: -12, r: 4.4 },
  { x: 128, z: 56, r: 4.4 },
  { x: 128, z: 113, r: 4.4 }
];

let _cachedRoadSegments = null;
let _roadCellGrid = null;
const ROAD_GRID_CELL = 22;

function cellKey(gx, gz) {
  return ((gx + 512) << 12) | (gz + 512);
}

function addToGrid(grid, minX, maxX, minZ, maxZ, item) {
  const gx0 = Math.floor(minX / ROAD_GRID_CELL);
  const gx1 = Math.floor(maxX / ROAD_GRID_CELL);
  const gz0 = Math.floor(minZ / ROAD_GRID_CELL);
  const gz1 = Math.floor(maxZ / ROAD_GRID_CELL);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const k = cellKey(gx, gz);
      let arr = grid.get(k);
      if (!arr) {
        arr = [];
        grid.set(k, arr);
      }
      arr.push(item);
    }
  }
}

function getCurvedRoadSegments() {
  if (_cachedRoadSegments) return _cachedRoadSegments;
  _cachedRoadSegments = [];
  _roadCellGrid = new Map();
  for (let routeIdx = 0; routeIdx < PATH_ROUTES.length; routeIdx++) {
    const r = PATH_ROUTES[routeIdx];
    const roadY = 0.060 + routeIdx * 0.0016;
    const vecs = r.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
    const n = Math.max(16, Math.ceil(curve.getLength() * 1.2));
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(curve.getPointAt(i / n));
    const hw = r.width * 0.5;
    for (let i = 0; i < n; i++) {
      const ax = pts[i].x;
      const az = pts[i].z;
      const bx = pts[i + 1].x;
      const bz = pts[i + 1].z;
      const dx = bx - ax;
      const dz = bz - az;
      const segLen = Math.hypot(dx, dz) || 1;
      const seg = {
        routeId: r.id,
        roadY,
        isVehicleRoad: !PEDESTRIAN_ONLY_ROUTES.has(r.id),
        ax,
        az,
        bx,
        bz,
        dx,
        dz,
        nx: -dz / segLen,
        nz: dx / segLen,
        invL2: 1 / (dx * dx + dz * dz || 1),
        hw,
        minX: Math.min(ax, bx) - hw,
        maxX: Math.max(ax, bx) + hw,
        minZ: Math.min(az, bz) - hw,
        maxZ: Math.max(az, bz) + hw
      };
      _cachedRoadSegments.push(seg);
      addToGrid(_roadCellGrid, seg.minX - 6, seg.maxX + 6, seg.minZ - 6, seg.maxZ + 6, seg);
    }
  }
  return _cachedRoadSegments;
}

// Exact top surface elevation for human/vehicle feet across plazas, parking lot, curved roads & grass!
export function getWalkableSurfaceY(x, z) {
  let y = Math.max(0.05, getTerrainHeight(x, z));

  // Circular stone plazas physically sit at 0.122 + idx * 0.0004 (highest road-layer surface!)
  for (let i = 0; i < PLAZA_SPOTS.length; i++) {
    const p = PLAZA_SPOTS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz <= p.r * p.r) {
      const py = 0.122 + i * 0.0004;
      if (py > y) y = py;
    }
  }

  // Parking lot asphalt top (0.04 center + 0.07 half-height = 0.11)
  if (Math.abs(x) <= 33.0 && z >= -139.0 && z <= -105.0 && y < 0.11) {
    y = 0.11;
  }

  // Entrance forecourt & Exit Gate stone pads
  if (Math.abs(x) <= 11.5 && z >= -104.0 && z <= -69.5 && y < 0.09) y = 0.09;
  if (x >= 37.3 && x <= 53.7 && z >= -93.8 && z <= -71.5 && y < 0.085) y = 0.085;

  // Curved road ribbons (match ZooArchitecture roadY = 0.060 + routeIdx * 0.0016 exactly!)
  if (y < 0.12) {
    getCurvedRoadSegments();
    const cellSegs = _roadCellGrid.get(cellKey(Math.floor(x / ROAD_GRID_CELL), Math.floor(z / ROAD_GRID_CELL)));
    if (cellSegs) {
      for (let i = 0; i < cellSegs.length; i++) {
        const s = cellSegs[i];
        if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
        const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) * s.invL2));
        const px = s.ax + s.dx * t;
        const pz = s.az + s.dz * t;
        if ((x - px) * (x - px) + (z - pz) * (z - pz) <= s.hw * s.hw) {
          if (s.roadY > y) y = s.roadY;
        }
      }
    }
  }

  return y;
}

// Exact signed clearance distance from (x, z) to EVERY curved road edge, curb & circular plaza
export function distToCurvedRoads(x, z) {
  let minD = Infinity;
  const segs = getCurvedRoadSegments();
  const cellSegs = _roadCellGrid.get(cellKey(Math.floor(x / ROAD_GRID_CELL), Math.floor(z / ROAD_GRID_CELL)));
  const list = cellSegs && cellSegs.length > 0 ? cellSegs : segs;

  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) * s.invL2));
    const d = Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t)) - s.hw;
    if (d < minD) minD = d;
  }
  for (let i = 0; i < PLAZA_SPOTS.length; i++) {
    const p = PLAZA_SPOTS[i];
    if (Math.abs(x - p.x) > p.r + 3.0 || Math.abs(z - p.z) > p.r + 3.0) continue;
    const d = Math.hypot(x - p.x, z - p.z) - p.r;
    if (d < minD) minD = d;
  }
  return minD;
}

// Returns signed lane offset on divided Car/Customer roads so cars drive strictly on +norm half
// and walking visitors stay comfortably on the -norm Customer Walkway side of the yellow divider line!
export function getRoadLaneInfo(x, z) {
  let best = null;
  let bestD = Infinity;
  const segs = getCurvedRoadSegments();
  const cellSegs = _roadCellGrid.get(cellKey(Math.floor(x / ROAD_GRID_CELL), Math.floor(z / ROAD_GRID_CELL)));
  const list = cellSegs && cellSegs.length > 0 ? cellSegs : segs;

  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s.isVehicleRoad) continue;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) * s.invL2));
    const px = s.ax + s.dx * t;
    const pz = s.az + s.dz * t;
    const vx = x - px;
    const vz = z - pz;
    const d = Math.hypot(vx, vz);
    if (d <= s.hw + 0.3 && d < bestD) {
      bestD = d;
      const signedLat = vx * s.nx + vz * s.nz;
      best = {
        isVehicleRoad: true,
        routeId: s.routeId,
        hw: s.hw,
        dividerOffset: ROAD_DIVIDER_OFFSET,
        signedLat,
        inCarLane: signedLat > ROAD_DIVIDER_OFFSET - 0.12,
        nx: s.nx,
        nz: s.nz,
        cx: px,
        cz: pz
      };
    }
  }
  return best;
}

// Nearest point on internal curved walkways (for orienting booths/shops toward the road & building paved aprons)
export function nearestRoadPoint(x, z) {
  let best = { x: 0, z: 0, hw: 2.2, dist: Infinity, edgeDist: Infinity };
  const segs = getCurvedRoadSegments();
  const cellSegs = _roadCellGrid.get(cellKey(Math.floor(x / ROAD_GRID_CELL), Math.floor(z / ROAD_GRID_CELL)));
  const list = cellSegs && cellSegs.length > 0 ? cellSegs : segs;

  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? list : segs;
    for (let i = 0; i < src.length; i++) {
      const s = src[i];
      if (s.az < -74.5 && s.bz < -74.5) continue;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) * s.invL2));
      const px = s.ax + s.dx * t;
      const pz = s.az + s.dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.dist) {
        best = { x: px, z: pz, hw: s.hw, dist: d, edgeDist: d - s.hw };
      }
    }
    if (best.dist < 18 || src === segs) break;
  }
  return best;
}

// Registered paved shop aprons, queue bays, and viewing decks (so NPCs stay 100% on stone pavement!)
export const PAVED_APRONS = [];

export function registerPavedApron(cx, cz, hw, hd, rotY = 0) {
  PAVED_APRONS.push({
    cx,
    cz,
    hw,
    hd,
    rotY,
    cosR: rotY !== 0 ? Math.cos(rotY) : 1,
    sinR: rotY !== 0 ? Math.sin(rotY) : 0,
    maxSpan: Math.max(hw, hd) * 1.45 + 3.0
  });
}

// Exact signed clearance distance to ANY walkable paved surface (roads, plazas, forecourt, parking, shop/counter aprons)
export function distToPavedWalkways(x, z) {
  let minD = distToCurvedRoads(x, z);
  if (minD <= 0.0) return minD;

  // Entrance forecourt & queue pad
  if (Math.abs(x) < 16 && z > -106 && z < -69) {
    const dFore = Math.max(Math.abs(x) - 11.2, Math.max(-102.5 - z, z - (-72.5)));
    if (dFore < minD) minD = dFore;
    if (minD <= 0.0) return minD;
  }

  // Dedicated Exit Gate portal & outer waiting courtyard pad
  if (x > 36 && x < 55 && z > -96 && z < -70) {
    const dExit = Math.max(Math.abs(x - 45.5) - 8.2, Math.max(-94.0 - z, z - (-72.0)));
    if (dExit < minD) minD = dExit;
    if (minD <= 0.0) return minD;
  }

  // Parking lot asphalt
  if (Math.abs(x) < 38 && z > -142 && z < -102) {
    const dPark = Math.max(Math.abs(x) - 33.0, Math.max(-139.0 - z, z - (-105.0)));
    if (dPark < minD) minD = dPark;
    if (minD <= 0.0) return minD;
  }

  for (let i = 0; i < PAVED_APRONS.length; i++) {
    const a = PAVED_APRONS[i];
    const dx = x - a.cx;
    const dz = z - a.cz;
    if (dx > a.maxSpan || dx < -a.maxSpan || dz > a.maxSpan || dz < -a.maxSpan) continue;
    let lx = dx;
    let lz = dz;
    if (a.rotY !== 0) {
      lx = dx * a.cosR - dz * a.sinR;
      lz = dx * a.sinR + dz * a.cosR;
    }
    const d = Math.max(Math.abs(lx) - a.hw, Math.abs(lz) - a.hd);
    if (d < minD) minD = d;
    if (minD <= 0.0) return minD;
  }

  return minD;
}

// Curated Broadleaf Oak & Pine Garden Trees (zero overlap with roads, shops, plaques & viewing decks!)
export const OAK_TREE_SPOTS = [
  { x: -16, z: -68.5, s: 1.05 }, // Left of Entrance Plaza
  { x: 56.5, z: -68.0, s: 1.05 }, // Framing East side of dedicated Exit Gate lawn
  { x: 58.0, z: -56.5, s: 1.1 },  // Framing South-East Exit walkway lawn
  { x: -21, z: -70.5, s: 0.98 }, // North-West Entrance lawn
  { x: -18, z: -42, s: 1.05 },   // West of Lion / South of Primate
  { x: 4, z: 22, s: 1.05 },      // Lakeside shade
  { x: -36, z: -6, s: 1.0 },     // West central walkway shade
  { x: 42, z: 39, s: 1.08 },     // Food court north garden shade
  { x: 58, z: 72, s: 1.12 },     // South-east pond promenade
  { x: -28, z: -102, s: 1.15 },  // Parking border west
  { x: 28, z: -102, s: 1.15 }    // Parking border east
];

export const PINE_GARDEN_SPOTS = [
  [-86, 28], [-88, 12], [-82, -32], [-86, -42], [-82, -62],
  [-52, -74], [-38, -74], [58.5, -73.5], [66.0, -73.5], [86, -58],
  [90, -28], [88, 36], [88, 66], [56, 96], [-52, 88],
  [-62, 14], [-45, 22], [52, -52], [72, -32]
];

function isPropSpotClear(x, z, radius, encMargin = 1.3) {
  if (Math.abs(x) > 172 || z < -72 || z > 196) return false;
  // Clear of dedicated Sightseeing Railway tracks & both Safari Train Stations!
  if (distToTrainTrack(x, z) < radius + 2.6 || isNearTrainStation(x, z, 0.5)) return false;
  // Clear of Entrance Lodge & Queue Forecourt
  if (Math.abs(x) < 14.5 && z < -68) return false;
  // Clear of Car Shop showroom (-9.5, -66.8) & open exit driveway corridor to Main Concourse (0, -64.0)
  if (x > -13.2 && x < -1.2 && z > -71.2 && z < -61.8) return false;
  // Clear of Dedicated Exit Gate, Courtyard & Inner Exit Walkway
  if (x > 36.5 && x < 54.5 && z < -67.5) return false;
  if (x > 40.5 && x < 50.0 && z > -69 && z < -51) return false;
  // Clear of Washrooms & apron
  if (Math.hypot(x - 63.5, z - 51.5) < 5.2 || Math.hypot(x - 64.8, z - 57.6) < 4.5) return false;
  // Clear of Central Lake boardwalk
  if (Math.hypot(x - (-4), z - 5) < 5.6) return false;
  // Clear of Food Court tables
  for (const [tx, tz] of [[38, 63], [45, 65], [51, 63], [42, 70], [49, 70]]) {
    if (Math.hypot(x - tx, z - tz) < 2.8) return false;
  }
  // Clear of all water bodies
  for (const w of WATER_BODIES) {
    if (ellipseDist(x, z, w.x, w.z, w.rx + radius + 0.8, w.rz + radius + 0.8) < 1) return false;
  }
  // Clear of all enclosures, viewing counters, viewing decks & queues
  for (const enc of ENCLOSURE_SPECS) {
    if (ellipseDist(x, z, enc.center.x, enc.center.z, enc.rx + encMargin, enc.rz + encMargin) < 1) return false;
    const vc = enc.viewingCounter;
    if (vc) {
      if (Math.hypot(x - vc.boothPos.x, z - vc.boothPos.z) < 3.0) return false;
      if (vc.viewingDeck) {
        const dk = vc.viewingDeck;
        if (Math.abs(x - dk.x) < dk.w * 0.5 + 1.8 && Math.abs(z - dk.z) < dk.d * 0.5 + 1.8) return false;
      }
      for (const sl of vc.queueSlots) {
        if (Math.hypot(x - sl.x, z - sl.z) < 2.2) return false;
      }
    }
  }
  // Clear of all 10 Shops & their front service aprons
  for (const s of SHOP_SPECS) {
    if (Math.hypot(x - s.center.x, z - s.center.z) < Math.max(s.w, s.d) * 0.65 + 2.8) return false;
  }
  // Clear of Oak & Acacia tree trunks
  for (const t of OAK_TREE_SPOTS) {
    if (Math.hypot(x - t.x, z - t.z) < radius + 2.0) return false;
  }
  return true;
}

// Systematically generated Benches (parallel to road curbs, facing walkways/scenic views, never blocking viewing areas!)
// and Streetlights (evenly spaced along road curbs with vertical clearance from trees & benches!)
const _curbLayout = (() => {
  const benches = [];
  const lamps = [];
  const bollards = [];

  const benchRoutes = ['gate_concourse', 'rabbit_promenade', 'west_loop', 'central_spine', 'east_loop', 'east_south_loop', 'south_promenade', 'lake_spur', 'west_exp_spur', 'east_exp_spur', 'south_habitats_walk', 'west_mammal_ave', 'bird_boulevard', 'east_wing_ave'];

  // 1. Place Benches systematically at scenic roadside setbacks (~0.98m outside road edge)
  for (const r of PATH_ROUTES) {
    if (!benchRoutes.includes(r.id)) continue;
    const vecs = r.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
    const len = curve.getLength();
    const steps = Math.max(3, Math.floor(len / 7.5));
    const offset = r.width * 0.5 + 1.05;

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const nx = -tan.z;
      const nz = tan.x;

      for (const side of [1, -1]) {
        const bx = pt.x + nx * side * offset;
        const bz = pt.z + nz * side * offset;
        const rd = distToCurvedRoads(bx, bz);
        if (rd < 0.72 || rd > 1.75) continue;
        if (!isPropSpotClear(bx, bz, 1.35, 1.75)) continue;
        // Ensure bench & adjacent trash bin stay >= 15m from neighboring benches
        if (benches.some((b) => Math.hypot(b.x - bx, b.z - bz) < 15.5)) continue;

        // Check left/right bin endpoint along tangent also clears road & obstacles
        const binX = bx + tan.x * 1.35;
        const binZ = bz + tan.z * 1.35;
        if (distToCurvedRoads(binX, binZ) < 0.55 || !isPropSpotClear(binX, binZ, 0.5, 1.3)) continue;

        // Face straight toward the walkway (opposite the outward normal: -side * normal)
        const ry = Math.atan2(-side * nx, -side * nz);
        benches.push({ x: bx, z: bz, ry, binOffsetX: tan.x * 1.35, binOffsetZ: tan.z * 1.35 });
        registerPavedApron(bx, bz, 1.35, 0.75, ry);
        break; // At most 1 bench per station so opposite side stays open
      }
    }
  }

  // 2. Place Streetlights evenly along every walkway curb (~15m spacing, alternating sides)
  let sideToggle = 0;
  for (const r of PATH_ROUTES) {
    if (r.id === 'parking_walk' || r.id === 'exit_walk') continue;
    const vecs = r.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
    const len = curve.getLength();
    const steps = Math.max(3, Math.floor(len / 6.5));
    const offset = r.width * 0.5 + 0.68;

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const nx = -tan.z;
      const nz = tan.x;
      const preferSide = sideToggle % 2 === 0 ? 1 : -1;

      for (const side of [preferSide, -preferSide]) {
        const lx = pt.x + nx * side * offset;
        const lz = pt.z + nz * side * offset;
        const rd = distToCurvedRoads(lx, lz);
        if (rd < 0.44 || rd > 1.25) continue;
        if (!isPropSpotClear(lx, lz, 0.6, 1.15)) continue;
        if (benches.some((b) => Math.hypot(b.x - lx, b.z - lz) < 3.4)) continue;
        if (lamps.some((l) => Math.hypot(l.x - lx, l.z - lz) < 14.5)) continue;

        // Arm points toward the walkway (-side * normal)
        const armYaw = Math.atan2(-side * nx, -side * nz);
        lamps.push({ x: lx, z: lz, ry: armYaw });
        sideToggle++;
        break;
      }
    }
  }

  // Add symmetrical Entrance Forecourt & Parking Perimeter Streetlights
  for (const [lx, lz, ry] of [
    [-11.8, -73.0, Math.PI * 0.5],
    [11.8, -73.0, -Math.PI * 0.5],
    [-33.8, -134.0, Math.PI * 0.5],
    [33.8, -134.0, -Math.PI * 0.5],
    [-33.8, -110.0, Math.PI * 0.5],
    [33.8, -110.0, -Math.PI * 0.5]
  ]) {
    lamps.push({ x: lx, z: lz, ry });
  }

  // 3. Symmetrical Curb Bollards along Main Entrance Concourse & Lake Approach (skip Car Shop driveway on West curb!)
  for (const [bx, bz] of [[4.0, -66.0], [-4.0, -60.5], [4.0, -60.5]]) {
    if (distToCurvedRoads(bx, bz) >= 0.4) {
      bollards.push([bx, bz]);
    }
  }

  return { benches, lamps, bollards };
})();

export const BENCH_SPOTS = _curbLayout.benches;
export const STREETLIGHT_SPOTS = _curbLayout.lamps;
export const BOLLARD_SPOTS = _curbLayout.bollards;

// Build a clean navigation graph from PATH_ROUTES for visitors
export function buildNavGraph() {
  const nodes = [];
  const MERGE_DIST = 2.6;

  function getOrAddNode(x, z, tag = null) {
    for (let i = 0; i < nodes.length; i++) {
      const dx = nodes[i].x - x;
      const dz = nodes[i].z - z;
      if (dx * dx + dz * dz < MERGE_DIST * MERGE_DIST) {
        if (tag && !nodes[i].tag) nodes[i].tag = tag;
        return i;
      }
    }
    const idx = nodes.length;
    nodes.push({ id: idx, x, z, edges: [], tag });
    return idx;
  }

  for (const route of PATH_ROUTES) {
    if (route.id === 'parking_walk' || route.id === 'exit_walk') continue; // entrance/exit lanes handled separately
    const vecs = route.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
    const totalLen = curve.getLength();
    const isVeh = !PEDESTRIAN_ONLY_ROUTES.has(route.id);
    const walkOffset = isVeh ? route.width * 0.27 : 0; // Place pedestrian waypoints inside Customer Walkway (-norm half)!
    // Subdivide long curved spans (~9m spacing) so EVERY nav edge hugs the real stone road with 0m off-road chord error!
    const subdivs = Math.max(route.points.length - 1, Math.ceil(totalLen / 9.0));
    let prev = null;
    for (let si = 0; si <= subdivs; si++) {
      const u = si / subdivs;
      const pt = curve.getPointAt(u);
      let wx = pt.x;
      let wz = pt.z;
      // Offset interior spans into Customer Walkway while keeping exact junction endpoints sharable
      if (isVeh && si > 0 && si < subdivs) {
        const tan = curve.getTangentAt(u).normalize();
        const nx = -tan.z;
        const nz = tan.x;
        wx = pt.x - nx * walkOffset;
        wz = pt.z - nz * walkOffset;
      }
      const curr = getOrAddNode(wx, wz, route.id);
      if (prev !== null && prev !== curr) {
        if (!nodes[prev].edges.includes(curr)) nodes[prev].edges.push(curr);
        if (!nodes[curr].edges.includes(prev)) nodes[curr].edges.push(prev);
      }
      prev = curr;
    }
  }

  // Mark key POI node indices
  const pois = {
    gateExit: getOrAddNode(0, -73, 'gateExit'),
    exitGate: getOrAddNode(45.5, -75.5, 'exitGate'),
    foodCourt: getOrAddNode(42, 62, 'foodCourt'),
    washrooms: getOrAddNode(66, 62, 'washrooms'),
    centralLake: getOrAddNode(2, 2, 'centralLake'),
    westExp: getOrAddNode(-70, 56, 'westExp'),
    eastExp: getOrAddNode(77.5, -12, 'eastExp')
  };

  // Connect active enclosure viewpoints (or viewingCounter entry/exit nodes) to nearest path nodes
  function ensureConnected(idx) {
    if (nodes[idx].edges.length > 0) return;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (i === idx || nodes[i].edges.length === 0) continue;
      const d = Math.hypot(nodes[i].x - nodes[idx].x, nodes[i].z - nodes[idx].z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (!nodes[idx].edges.includes(best)) nodes[idx].edges.push(best);
    if (!nodes[best].edges.includes(idx)) nodes[best].edges.push(idx);
  }

  for (const enc of ENCLOSURE_SPECS) {
    if (enc.viewingCounter) {
      enc.viewingCounter.entryNodeIdx = getOrAddNode(
        enc.viewingCounter.entryNodeHint.x,
        enc.viewingCounter.entryNodeHint.z,
        `vc_entry_${enc.id}`
      );
      ensureConnected(enc.viewingCounter.entryNodeIdx);
      enc.viewingCounter.exitNodeIdx = getOrAddNode(
        enc.viewingCounter.exitNodeHint.x,
        enc.viewingCounter.exitNodeHint.z,
        `vc_exit_${enc.id}`
      );
      ensureConnected(enc.viewingCounter.exitNodeIdx);
      enc.navNodes = [enc.viewingCounter.entryNodeIdx];
      continue;
    }
    enc.navNodes = enc.viewPoints.map((vp) => {
      const idx = getOrAddNode(vp.x, vp.z, `view_${enc.id}`);
      if (nodes[idx].edges.length === 0) {
        // Connect to nearest existing node
        let best = 0;
        let bestD = Infinity;
        for (let i = 0; i < nodes.length; i++) {
          if (i === idx) continue;
          const d = Math.hypot(nodes[i].x - vp.x, nodes[i].z - vp.z);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        nodes[idx].edges.push(best);
        nodes[best].edges.push(idx);
      }
      return idx;
    });
  }

  // Stitch every route junction & guarantee 100% single connected component across the entire zoo!
  const linkNodes = (a, b) => {
    if (a === b) return;
    if (!nodes[a].edges.includes(b)) nodes[a].edges.push(b);
    if (!nodes[b].edges.includes(a)) nodes[b].edges.push(a);
  };

  // Link any route endpoints/POIs sitting across the same wide junction/plaza (<= 5.4m)
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (nodes[i].tag === nodes[j].tag && nodes[i].tag) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
      if (d <= 5.4) linkNodes(i, j);
    }
  }

  // Merge any remaining disconnected component to its closest node in the main component
  const getMainReachable = () => {
    const vis = new Set([0]);
    const queue = [0];
    while (queue.length > 0) {
      const u = queue.shift();
      for (const v of nodes[u].edges) {
        if (!vis.has(v)) {
          vis.add(v);
          queue.push(v);
        }
      }
    }
    return vis;
  };
  let reach = getMainReachable();
  while (reach.size < nodes.length) {
    let bestA = -1;
    let bestB = -1;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (reach.has(i)) continue;
      for (const j of reach) {
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
        if (d < bestD) {
          bestD = d;
          bestA = i;
          bestB = j;
        }
      }
    }
    if (bestA < 0 || bestB < 0) break;
    linkNodes(bestA, bestB);
    reach = getMainReachable();
  }

  return { nodes, pois };
}

export const CAMERA_PRESETS = {
  overview: { pos: new THREE.Vector3(0, 92, 128), target: new THREE.Vector3(0, 0, -8) },
  entrance: { pos: new THREE.Vector3(-22, 28, -42), target: new THREE.Vector3(0, 2, -84) },
  rabbit: { pos: new THREE.Vector3(15, 11.5, -40), target: new THREE.Vector3(26, 0.8, -63) },
  deer: { pos: new THREE.Vector3(-22, 24, 52), target: new THREE.Vector3(-56, 1, 20) },
  zebra: { pos: new THREE.Vector3(-24, 24, -4), target: new THREE.Vector3(-58, 1, -36) },
  lion: { pos: new THREE.Vector3(8, 22, 8), target: new THREE.Vector3(10, 2, -28) },
  elephant: { pos: new THREE.Vector3(0, 26, 102), target: new THREE.Vector3(0, 2, 56) },
  giraffe: { pos: new THREE.Vector3(24, 26, 48), target: new THREE.Vector3(56, 3, 16) },
  tiger: { pos: new THREE.Vector3(26, 22, -10), target: new THREE.Vector3(60, 2, -42) },
  foodcourt: { pos: new THREE.Vector3(14, 26, 98), target: new THREE.Vector3(52, 2, 68) },
  parking: { pos: new THREE.Vector3(-28, 32, -84), target: new THREE.Vector3(0, 1, -120) }
};
