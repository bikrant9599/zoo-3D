import * as THREE from 'three';

// Master Zoo Layout, Terrain Height Function, Enclosure Specs, and Visitor Path Network

export const ZOO_BOUNDS = {
  minX: -112,
  maxX: 112,
  minZ: -145,
  maxZ: 112
};

// 4-sided perimeter stone & wrought-iron boundary enclosing the entire walkable zoo
// Connects cleanly to the West & East wings of the Entrance Lodge at z = -75.5 (x = ±13)
export const ZOO_WALL_BOUNDS = {
  minX: -112,
  maxX: 112,
  minZ: -75.5,
  maxZ: 112
};

export const WATER_BODIES = [
  // Central scenic artificial lake with wooden viewing bridge/deck
  { id: 'central_lake', x: -14, z: 12, rx: 14.5, rz: 10.5, depth: 1.8, level: -0.22 },
  // South-east tranquil pond near food court & washrooms
  { id: 'se_pond', x: 74, z: 82, rx: 16, rz: 12, depth: 1.9, level: -0.22 }
];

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
      boothPos: { x: 14.5, z: -55.8 },
      managerCollectPos: { x: 14.5, z: -53.6 },
      entryNodeHint: { x: 9.5, z: -52.5 },
      exitNodeHint: { x: 27, z: -49.2 },
      queueSlots: [
        { x: 9.8, z: -54.0 },
        { x: 11.4, z: -54.0 },
        { x: 13.0, z: -54.0 },
        { x: 14.5, z: -54.0 }
      ],
      viewingDeck: { x: 19.9, z: -52.7, w: 7.4, d: 1.9 },
      exitGate: { x: 24.4, z: -50.8 }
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
    rx: 29.5,
    rz: 20.5,
    groundTint: new THREE.Color('#6f823e'),
    dirtColor: new THREE.Color('#9c8656'),
    waterHole: { x: -14, z: 62, rx: 7.5, rz: 5.5 },
    fenceStyle: 'mixed', // back/sides concrete + front viewing mesh with teal gate
    viewingFee: 90,
    viewingCounter: {
      boothPos: { x: 8.5, z: 34.5 },
      managerCollectPos: { x: 8.5, z: 32.2 },
      entryNodeHint: { x: 0, z: 32 },
      exitNodeHint: { x: -26, z: 33 },
      queueSlots: [
        { x: 2.5, z: 34.2 },
        { x: 4.5, z: 34.2 },
        { x: 6.5, z: 34.2 },
        { x: 8.5, z: 34.2 }
      ],
      viewingDeck: { x: -6, z: 34.5, w: 8.0, d: 2.2 },
      exitGate: { x: -12, z: 33.5 }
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
    center: { x: -56, z: 20 },
    rx: 21.0,
    rz: 19.0,
    groundTint: new THREE.Color('#638740'),
    dirtColor: new THREE.Color('#a68b58'),
    waterHole: { x: -64, z: 26, rx: 5.2, rz: 4.0 },
    fenceStyle: 'mixed',
    viewingFee: 60,
    viewingCounter: {
      boothPos: { x: -33.2, z: 26.5 },
      managerCollectPos: { x: -31.0, z: 26.5 },
      entryNodeHint: { x: -30, z: 32 },
      exitNodeHint: { x: -29.5, z: 14 },
      queueSlots: [
        { x: -32.2, z: 30.8 },
        { x: -32.2, z: 29.2 },
        { x: -32.2, z: 27.6 },
        { x: -32.2, z: 26.2 }
      ],
      viewingDeck: { x: -32.5, z: 19.5, w: 2.2, d: 6.8 },
      exitGate: { x: -31.0, z: 15.0 }
    },
    viewPoints: [
      { x: -32.2, z: 17.5 },
      { x: -32.2, z: 20.0 },
      { x: -32.2, z: 22.5 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -56, y: 1.5, z: 20 },
    cameraPos: { x: -24, y: 22, z: 48 }
  },
  {
    id: 'zebra',
    name: 'Serengeti Zebra Plains',
    species: 'Plains Zebra',
    badge: 'SAVANNAH HERD',
    center: { x: -58, z: -36 },
    rx: 21.0,
    rz: 18.5,
    groundTint: new THREE.Color('#808d47'),
    dirtColor: new THREE.Color('#b0945d'),
    waterHole: { x: -68, z: -42, rx: 5.5, rz: 4.2 },
    fenceStyle: 'mixed',
    viewingFee: 70,
    viewingCounter: {
      boothPos: { x: -34.2, z: -26.5 },
      managerCollectPos: { x: -32.0, z: -26.5 },
      entryNodeHint: { x: -31, z: -32 },
      exitNodeHint: { x: -31, z: -12 },
      queueSlots: [
        { x: -33.2, z: -31.0 },
        { x: -33.2, z: -29.4 },
        { x: -33.2, z: -27.8 },
        { x: -33.2, z: -26.3 }
      ],
      viewingDeck: { x: -33.2, z: -19.5, w: 2.2, d: 6.6 },
      exitGate: { x: -32.0, z: -14.8 }
    },
    viewPoints: [
      { x: -33.0, z: -17.5 },
      { x: -33.0, z: -19.8 },
      { x: -33.0, z: -22.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -58, y: 1.5, z: -36 },
    cameraPos: { x: -26, y: 22, z: -6 }
  },
  {
    id: 'lion',
    name: 'Pride Rock Lion Territory',
    species: 'African Lion',
    badge: 'APEX PREDATOR',
    center: { x: 10, z: -28 },
    rx: 20.5,
    rz: 16.5,
    groundTint: new THREE.Color('#8e8f48'),
    dirtColor: new THREE.Color('#b59359'),
    waterHole: { x: 22, z: -34, rx: 5.0, rz: 3.8 },
    fenceStyle: 'mixed',
    viewingFee: 100,
    viewingCounter: {
      boothPos: { x: -2.0, z: -9.5 },
      managerCollectPos: { x: -2.0, z: -7.2 },
      entryNodeHint: { x: -15, z: -12 },
      exitNodeHint: { x: 6, z: -6 },
      queueSlots: [
        { x: -8.0, z: -9.2 },
        { x: -6.0, z: -9.2 },
        { x: -4.0, z: -9.2 },
        { x: -2.0, z: -9.2 }
      ],
      viewingDeck: { x: 8.0, z: -9.2, w: 8.0, d: 2.0 },
      exitGate: { x: 13.5, z: -7.5 }
    },
    viewPoints: [
      { x: 5.0, z: -9.2 },
      { x: 8.0, z: -9.2 },
      { x: 11.0, z: -9.2 }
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
    center: { x: 56, z: 16 },
    rx: 21.5,
    rz: 20.0,
    groundTint: new THREE.Color('#7c8b44'),
    dirtColor: new THREE.Color('#ab8f58'),
    waterHole: { x: 68, z: 24, rx: 5.4, rz: 4.2 },
    fenceStyle: 'mixed',
    viewingFee: 90,
    viewingCounter: {
      boothPos: { x: 31.8, z: 22.5 },
      managerCollectPos: { x: 29.6, z: 22.5 },
      entryNodeHint: { x: 27.5, z: 31 },
      exitNodeHint: { x: 28, z: 12 },
      queueSlots: [
        { x: 30.8, z: 27.2 },
        { x: 30.8, z: 25.6 },
        { x: 30.8, z: 24.0 },
        { x: 30.8, z: 22.5 }
      ],
      viewingDeck: { x: 31.2, z: 15.5, w: 2.2, d: 7.0 },
      exitGate: { x: 29.8, z: 11.5 }
    },
    viewPoints: [
      { x: 31.2, z: 13.5 },
      { x: 31.2, z: 16.0 },
      { x: 31.2, z: 18.2 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 56, y: 3, z: 16 },
    cameraPos: { x: 24, y: 24, z: 44 }
  },
  {
    id: 'tiger',
    name: 'Bengal Tiger Jungle',
    species: 'Bengal Tiger',
    badge: 'JUNGLE PREDATOR',
    center: { x: 60, z: -42 },
    rx: 20.5,
    rz: 17.5,
    groundTint: new THREE.Color('#537b3b'),
    dirtColor: new THREE.Color('#8e744b'),
    waterHole: { x: 68, z: -46, rx: 6.5, rz: 4.8 },
    fenceStyle: 'mixed',
    viewingFee: 100,
    viewingCounter: {
      boothPos: { x: 37.5, z: -38.5 },
      managerCollectPos: { x: 35.2, z: -38.5 },
      entryNodeHint: { x: 34.5, z: -49.2 },
      exitNodeHint: { x: 33.5, z: -14 },
      queueSlots: [
        { x: 36.2, z: -44.2 },
        { x: 36.2, z: -42.4 },
        { x: 36.2, z: -40.6 },
        { x: 36.2, z: -38.8 }
      ],
      viewingDeck: { x: 36.5, z: -31.5, w: 2.2, d: 7.2 },
      exitGate: { x: 35.2, z: -26.5 }
    },
    viewPoints: [
      { x: 36.5, z: -29.0 },
      { x: 36.5, z: -31.5 },
      { x: 36.5, z: -34.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 60, y: 2, z: -42 },
    cameraPos: { x: 28, y: 21, z: -12 }
  },
  // === 8 NEW BIOME HABITATS & AQUARIUM PAVILION ===
  {
    id: 'primate',
    name: 'Jungle Primate Canopy',
    shortName: 'Primate',
    species: 'Monkey & Gorilla',
    badge: 'PRIMATE HOUSE',
    center: { x: -34, z: -62 },
    rx: 12.5,
    rz: 9.5,
    groundTint: new THREE.Color('#4d7c35'),
    dirtColor: new THREE.Color('#7f653e'),
    waterHole: { x: -39, z: -65, rx: 3.4, rz: 2.6 },
    fenceStyle: 'mixed',
    viewingFee: 75,
    viewingCounter: {
      boothPos: { x: -24.5, z: -51.5 },
      managerCollectPos: { x: -24.5, z: -49.2 },
      entryNodeHint: { x: -26, z: -46 },
      exitNodeHint: { x: -10, z: -52 },
      queueSlots: [
        { x: -29.5, z: -49.8 },
        { x: -27.8, z: -49.8 },
        { x: -26.1, z: -49.8 },
        { x: -24.5, z: -49.8 }
      ],
      viewingDeck: { x: -34.5, z: -50.8, w: 7.4, d: 2.0 },
      exitGate: { x: -39.5, z: -49.2 }
    },
    viewPoints: [
      { x: -36.5, z: -50.8 },
      { x: -34.0, z: -50.8 },
      { x: -31.8, z: -50.8 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -34, y: 2, z: -62 },
    cameraPos: { x: -26, y: 16, z: -38 }
  },
  {
    id: 'savanna_east',
    name: 'Outback & Savanna Plains',
    shortName: 'Outback',
    species: 'Cheetah, Camel, Kangaroo, Horse, Ostrich',
    badge: 'OPEN SAVANNA',
    center: { x: 93, z: -10 },
    rx: 15.0,
    rz: 14.5,
    groundTint: new THREE.Color('#8e8c48'),
    dirtColor: new THREE.Color('#b6975e'),
    waterHole: { x: 99, z: -15, rx: 4.5, rz: 3.5 },
    fenceStyle: 'mixed',
    viewingFee: 85,
    viewingCounter: {
      boothPos: { x: 75.5, z: -14.5 },
      managerCollectPos: { x: 73.2, z: -14.5 },
      entryNodeHint: { x: 82, z: -10 },
      exitNodeHint: { x: 82, z: -10 },
      queueSlots: [
        { x: 76.2, z: -20.0 },
        { x: 76.2, z: -18.2 },
        { x: 76.2, z: -16.4 },
        { x: 76.2, z: -14.6 }
      ],
      viewingDeck: { x: 76.2, z: -7.5, w: 2.0, d: 7.2 },
      exitGate: { x: 76.8, z: -2.2 }
    },
    viewPoints: [
      { x: 76.2, z: -9.5 },
      { x: 76.2, z: -7.2 },
      { x: 76.2, z: -5.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 93, y: 2, z: -10 },
    cameraPos: { x: 64, y: 20, z: -8 }
  },
  {
    id: 'river_giants',
    name: 'River Giants Sanctuary',
    shortName: 'Hippo & Rhino',
    species: 'Hippopotamus & Rhinoceros',
    badge: 'MEGAHERBIVORES',
    center: { x: -90, z: -10 },
    rx: 16.0,
    rz: 15.0,
    groundTint: new THREE.Color('#6d8340'),
    dirtColor: new THREE.Color('#9e8859'),
    waterHole: { x: -95, z: -12, rx: 6.2, rz: 5.0 },
    fenceStyle: 'mixed',
    viewingFee: 95,
    viewingCounter: {
      boothPos: { x: -72.0, z: -14.5 },
      managerCollectPos: { x: -69.5, z: -14.5 },
      entryNodeHint: { x: -70, z: -10 },
      exitNodeHint: { x: -70, z: -10 },
      queueSlots: [
        { x: -72.2, z: -20.2 },
        { x: -72.2, z: -18.4 },
        { x: -72.2, z: -16.6 },
        { x: -72.2, z: -14.8 }
      ],
      viewingDeck: { x: -72.2, z: -7.5, w: 2.0, d: 7.4 },
      exitGate: { x: -72.2, z: -2.0 }
    },
    viewPoints: [
      { x: -72.2, z: -9.5 },
      { x: -72.2, z: -7.2 },
      { x: -72.2, z: -5.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -90, y: 2, z: -10 },
    cameraPos: { x: -60, y: 20, z: -8 }
  },
  {
    id: 'woodland_wilds',
    name: 'Bamboo & Timber Wilds',
    shortName: 'Bears & Wolves',
    species: 'Bear, Panda, Fox & Wolf',
    badge: 'WOODLAND WILDS',
    center: { x: -90, z: 52 },
    rx: 16.0,
    rz: 15.0,
    groundTint: new THREE.Color('#4f7e3a'),
    dirtColor: new THREE.Color('#846e48'),
    waterHole: { x: -96, z: 46, rx: 4.5, rz: 3.6 },
    fenceStyle: 'mixed',
    viewingFee: 90,
    viewingCounter: {
      boothPos: { x: -71.5, z: 48.0 },
      managerCollectPos: { x: -69.2, z: 48.0 },
      entryNodeHint: { x: -78, z: 56 },
      exitNodeHint: { x: -64, z: 60 },
      queueSlots: [
        { x: -72.2, z: 42.4 },
        { x: -72.2, z: 44.2 },
        { x: -72.2, z: 46.0 },
        { x: -72.2, z: 47.8 }
      ],
      viewingDeck: { x: -72.2, z: 54.5, w: 2.0, d: 7.4 },
      exitGate: { x: -72.2, z: 59.8 }
    },
    viewPoints: [
      { x: -72.2, z: 52.5 },
      { x: -72.2, z: 54.8 },
      { x: -72.2, z: 57.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -90, y: 2, z: 52 },
    cameraPos: { x: -60, y: 20, z: 54 }
  },
  {
    id: 'penguin_cove',
    name: 'Polar Penguin Cove',
    shortName: 'Penguin Cove',
    species: 'Emperor Penguin',
    badge: 'ARCTIC WATERFRONT',
    center: { x: -66, z: 86 },
    rx: 14.5,
    rz: 12.0,
    groundTint: new THREE.Color('#c8dce8'),
    dirtColor: new THREE.Color('#dcebf4'),
    waterHole: { x: -69, z: 88, rx: 6.4, rz: 4.8 },
    fenceStyle: 'mixed',
    viewingFee: 80,
    viewingCounter: {
      boothPos: { x: -57.5, z: 72.0 },
      managerCollectPos: { x: -57.5, z: 69.8 },
      entryNodeHint: { x: -64, z: 60 },
      exitNodeHint: { x: -38, z: 62 },
      queueSlots: [
        { x: -63.0, z: 72.2 },
        { x: -61.2, z: 72.2 },
        { x: -59.4, z: 72.2 },
        { x: -57.6, z: 72.2 }
      ],
      viewingDeck: { x: -66.0, z: 72.2, w: 7.4, d: 2.0 },
      exitGate: { x: -71.0, z: 70.5 }
    },
    viewPoints: [
      { x: -68.5, z: 72.2 },
      { x: -66.0, z: 72.2 },
      { x: -63.5, z: 72.2 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -66, y: 1.5, z: 86 },
    cameraPos: { x: -58, y: 18, z: 60 }
  },
  {
    id: 'aviary',
    name: 'Grand Tropical Aviary',
    shortName: 'Aviary Birds',
    species: 'Peacock, Parrot, Flamingo, Eagle, Owl, Swan, Duck, Toucan',
    badge: 'BIRD PARADISE',
    center: { x: -34, z: 93 },
    rx: 14.5,
    rz: 11.0,
    groundTint: new THREE.Color('#4f8a42'),
    dirtColor: new THREE.Color('#8e7b52'),
    waterHole: { x: -37, z: 95, rx: 5.5, rz: 4.0 },
    fenceStyle: 'mixed',
    viewingFee: 70,
    viewingCounter: {
      boothPos: { x: -24.0, z: 80.2 },
      managerCollectPos: { x: -24.0, z: 78.0 },
      entryNodeHint: { x: -26, z: 84 },
      exitNodeHint: { x: 0, z: 88 },
      queueSlots: [
        { x: -29.4, z: 80.5 },
        { x: -27.6, z: 80.5 },
        { x: -25.8, z: 80.5 },
        { x: -24.0, z: 80.5 }
      ],
      viewingDeck: { x: -34.0, z: 80.5, w: 8.0, d: 2.0 },
      exitGate: { x: -39.5, z: 81.2 }
    },
    viewPoints: [
      { x: -36.8, z: 80.5 },
      { x: -34.0, z: 80.5 },
      { x: -31.2, z: 80.5 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -34, y: 2, z: 93 },
    cameraPos: { x: -32, y: 18, z: 68 }
  },
  {
    id: 'reptile_lagoon',
    name: 'Emerald Reptile Lagoon',
    shortName: 'Reptile Lagoon',
    species: 'Crocodile, Alligator, Turtle, Tortoise, Iguana, Python, Cobra',
    badge: 'REPTILE WETLANDS',
    center: { x: 34, z: 93 },
    rx: 14.5,
    rz: 11.0,
    groundTint: new THREE.Color('#5a7a3e'),
    dirtColor: new THREE.Color('#7a6c44'),
    waterHole: { x: 36, z: 95, rx: 6.2, rz: 4.4 },
    fenceStyle: 'mixed',
    viewingFee: 80,
    viewingCounter: {
      boothPos: { x: 24.0, z: 80.2 },
      managerCollectPos: { x: 24.0, z: 78.0 },
      entryNodeHint: { x: 28, z: 84 },
      exitNodeHint: { x: 0, z: 88 },
      queueSlots: [
        { x: 18.6, z: 80.5 },
        { x: 20.4, z: 80.5 },
        { x: 22.2, z: 80.5 },
        { x: 24.0, z: 80.5 }
      ],
      viewingDeck: { x: 34.0, z: 80.5, w: 8.0, d: 2.0 },
      exitGate: { x: 39.5, z: 81.2 }
    },
    viewPoints: [
      { x: 31.2, z: 80.5 },
      { x: 34.0, z: 80.5 },
      { x: 36.8, z: 80.5 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 34, y: 1.5, z: 93 },
    cameraPos: { x: 32, y: 18, z: 68 }
  },
  {
    id: 'aquarium',
    name: 'Oceanarium Glass Aquarium',
    shortName: 'Aquarium',
    species: 'Koi, Goldfish, Clownfish, Angelfish, Tang, Jellyfish, Ray, Shark, Seahorse',
    badge: '3D GLASS AQUARIUM',
    center: { x: 93, z: 48 },
    rx: 14.0,
    rz: 11.5,
    groundTint: new THREE.Color('#2c5c6b'),
    dirtColor: new THREE.Color('#5a7c87'),
    waterHole: null,
    fenceStyle: 'aquarium',
    viewingFee: 110,
    viewingCounter: {
      boothPos: { x: 76.8, z: 42.5 },
      managerCollectPos: { x: 74.5, z: 42.5 },
      entryNodeHint: { x: 78, z: 36 },
      exitNodeHint: { x: 78, z: 54 },
      queueSlots: [
        { x: 77.2, z: 37.2 },
        { x: 77.2, z: 39.0 },
        { x: 77.2, z: 40.8 },
        { x: 77.2, z: 42.6 }
      ],
      viewingDeck: { x: 77.2, z: 49.5, w: 2.2, d: 7.4 },
      exitGate: { x: 77.8, z: 54.5 }
    },
    viewPoints: [
      { x: 77.2, z: 47.2 },
      { x: 77.2, z: 49.5 },
      { x: 77.2, z: 51.8 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 93, y: 2.2, z: 48 },
    cameraPos: { x: 64, y: 16, z: 48 }
  }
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

  // Keep the entire walled zoo plateau (x: -112..112, z: -75.5..112) + parking flat so all enclosures & paths sit flush!
  const zooMaskX = smoothstep(115, 146, Math.abs(x));
  const zooMaskZPos = smoothstep(114, 144, z);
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

// Walking path segments (curves / polylines) used both to render cobblestone paths and build visitor graph
export const PATH_ROUTES = [
  // Parking walkway -> Open Queue Entrance
  { id: 'parking_walk', width: 5.2, points: [[0, -114], [0, -98.5]] },
  // Dedicated Exit walkway from Gate Exit back to Parking (clears Lodge wings, Ticket Booth & Queue!)
  { id: 'exit_walk', width: 2.6, points: [[3.4, -74], [3.4, -81.2], [9.4, -81.2], [9.4, -102], [4.5, -114]] },
  // Gate exit -> Main North Concourse & Rabbit Viewing Concourse
  { id: 'gate_concourse', width: 6.4, points: [[0, -73], [0, -58], [-10, -52]] },
  { id: 'rabbit_promenade', width: 4.6, points: [[0, -58], [9.5, -52.5], [14, -50.2], [20, -49.5], [27, -49.2], [34.5, -49.2]] },
  // West Loop (Deer & Zebra)
  {
    id: 'west_loop',
    width: 5.2,
    points: [
      [-10, -52],
      [-26, -46],
      [-31, -32],
      [-31, -12],
      [-29.5, 14],
      [-30, 32],
      [-26, 33]
    ]
  },
  // Central Spine (Lion front -> Central Lake -> Elephant front)
  {
    id: 'central_spine',
    width: 5.4,
    points: [
      [-10, -52],
      [-16, -34],
      [-15, -12],
      [6, -6],
      [25, -4],
      [28, 12],
      [27.5, 31],
      [0, 32],
      [-26, 33]
    ]
  },
  // East Loop (Tiger, Giraffe, Food Court & SE Pond)
  {
    id: 'east_loop',
    width: 5.2,
    points: [
      [-10, -52],
      [14, -50.2],
      [34.5, -49.2],
      [35, -34],
      [33.5, -14],
      [28, 12],
      [27.5, 31],
      [38, 46],
      [42, 62],
      [56, 68],
      [66, 62]
    ]
  },
  // South Promenade (in front of Elephant -> Food Court -> Pond)
  {
    id: 'south_promenade',
    width: 5.0,
    points: [
      [-30, 32],
      [-36.5, 46],
      [-38, 62],
      [-26, 84],
      [0, 88],
      [28, 84],
      [42, 62]
    ]
  },
  // Lakefront boardwalk approach
  {
    id: 'lake_spur',
    width: 4.4,
    points: [
      [-15, -12],
      [2, 2],
      [12, 16],
      [27.5, 31]
    ]
  },
  // Primate Jungle spur (West North)
  {
    id: 'primate_spur',
    width: 4.4,
    points: [
      [-10, -52],
      [-26, -46],
      [-34, -49]
    ]
  },
  // Expansion West spur -> Woodland Wilds & River Giants & Penguin Cove
  {
    id: 'west_exp_spur',
    width: 4.6,
    points: [
      [-31, -12],
      [-70, -10],
      [-70, 26],
      [-64, 60],
      [-78, 56]
    ]
  },
  // South Aviary, Penguin, Toy Shop & Reptile Lagoon Promenade
  {
    id: 'south_habitats_walk',
    width: 4.6,
    points: [
      [-64, 60],
      [-58, 70],
      [-26, 84],
      [0, 88],
      [28, 84],
      [54, 70],
      [42, 62]
    ]
  },
  // Expansion East spur -> Savanna East & Aquarium Oceanarium & Snack Shop
  {
    id: 'east_exp_spur',
    width: 4.6,
    points: [
      [28, 12],
      [33.5, -14],
      [80, -10],
      [78, 36],
      [78, 54],
      [66, 62]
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
    let prev = null;
    for (const [px, pz] of route.points) {
      const curr = getOrAddNode(px, pz, route.id);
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
    foodCourt: getOrAddNode(42, 62, 'foodCourt'),
    washrooms: getOrAddNode(66, 62, 'washrooms'),
    centralLake: getOrAddNode(2, 2, 'centralLake'),
    westExp: getOrAddNode(-78, 56, 'westExp'),
    eastExp: getOrAddNode(82, -10, 'eastExp')
  };

  // Connect active enclosure viewpoints (or viewingCounter entry/exit nodes) to nearest path nodes
  for (const enc of ENCLOSURE_SPECS) {
    if (enc.viewingCounter) {
      enc.viewingCounter.entryNodeIdx = getOrAddNode(
        enc.viewingCounter.entryNodeHint.x,
        enc.viewingCounter.entryNodeHint.z,
        `vc_entry_${enc.id}`
      );
      enc.viewingCounter.exitNodeIdx = getOrAddNode(
        enc.viewingCounter.exitNodeHint.x,
        enc.viewingCounter.exitNodeHint.z,
        `vc_exit_${enc.id}`
      );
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
