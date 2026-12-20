import * as THREE from 'three';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';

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
  // === 8 NEW BIOME HABITATS & AQUARIUM PAVILION ===
  {
    id: 'primate',
    name: 'Jungle Primate Canopy',
    shortName: 'Primate',
    species: 'Monkey & Gorilla',
    badge: 'PRIMATE HOUSE',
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
    id: 'savanna_east',
    name: 'Outback & Savanna Plains',
    shortName: 'Outback',
    species: 'Cheetah, Camel, Kangaroo, Horse, Ostrich',
    badge: 'OPEN SAVANNA',
    center: { x: 98, z: -10 },
    rx: 13.0,
    rz: 14.0,
    groundTint: new THREE.Color('#8e8c48'),
    dirtColor: new THREE.Color('#b6975e'),
    waterHole: { x: 103, z: -15, rx: 4.0, rz: 3.2 },
    fenceStyle: 'mixed',
    viewingFee: 85,
    viewingCounter: {
      boothPos: { x: 82.8, z: -15.2 },
      managerCollectPos: { x: 80.5, z: -15.2 },
      entryNodeHint: { x: 77.5, z: -12 },
      exitNodeHint: { x: 77.5, z: -12 },
      queueSlots: [
        { x: 83.0, z: -20.6 },
        { x: 83.0, z: -18.8 },
        { x: 83.0, z: -17.0 },
        { x: 83.0, z: -15.2 }
      ],
      viewingDeck: { x: 82.6, z: -7.5, w: 2.3, d: 7.0 },
      exitGate: { x: 82.2, z: -2.2 }
    },
    viewPoints: [
      { x: 83.0, z: -9.5 },
      { x: 83.0, z: -7.2 },
      { x: 83.0, z: -5.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 98, y: 2, z: -10 },
    cameraPos: { x: 64, y: 20, z: -8 }
  },
  {
    id: 'river_giants',
    name: 'River Giants Sanctuary',
    shortName: 'Hippo & Rhino',
    species: 'Hippopotamus & Rhinoceros',
    badge: 'MEGAHERBIVORES',
    center: { x: -94, z: -10 },
    rx: 14.5,
    rz: 14.5,
    groundTint: new THREE.Color('#6d8340'),
    dirtColor: new THREE.Color('#9e8859'),
    waterHole: { x: -98, z: -12, rx: 5.5, rz: 4.5 },
    fenceStyle: 'mixed',
    viewingFee: 95,
    viewingCounter: {
      boothPos: { x: -76.8, z: -14.8 },
      managerCollectPos: { x: -74.5, z: -14.8 },
      entryNodeHint: { x: -70, z: -10 },
      exitNodeHint: { x: -70, z: -10 },
      queueSlots: [
        { x: -77.2, z: -20.2 },
        { x: -77.2, z: -18.4 },
        { x: -77.2, z: -16.6 },
        { x: -77.2, z: -14.8 }
      ],
      viewingDeck: { x: -77.0, z: -7.5, w: 2.3, d: 7.0 },
      exitGate: { x: -76.4, z: -2.0 }
    },
    viewPoints: [
      { x: -77.4, z: -9.5 },
      { x: -77.4, z: -7.2 },
      { x: -77.4, z: -5.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -94, y: 2, z: -10 },
    cameraPos: { x: -60, y: 20, z: -8 }
  },
  {
    id: 'woodland_wilds',
    name: 'Bamboo & Timber Wilds',
    shortName: 'Bears & Wolves',
    species: 'Bear, Panda, Fox & Wolf',
    badge: 'WOODLAND WILDS',
    center: { x: -94, z: 52 },
    rx: 14.5,
    rz: 14.5,
    groundTint: new THREE.Color('#4f7e3a'),
    dirtColor: new THREE.Color('#846e48'),
    waterHole: { x: -99, z: 46, rx: 4.2, rz: 3.4 },
    fenceStyle: 'mixed',
    viewingFee: 90,
    viewingCounter: {
      boothPos: { x: -76.5, z: 48.0 },
      managerCollectPos: { x: -74.2, z: 48.0 },
      entryNodeHint: { x: -68.5, z: 42.0 },
      exitNodeHint: { x: -64, z: 60 },
      queueSlots: [
        { x: -77.0, z: 42.4 },
        { x: -77.0, z: 44.2 },
        { x: -77.0, z: 46.0 },
        { x: -77.0, z: 47.8 }
      ],
      viewingDeck: { x: -76.6, z: 54.5, w: 2.3, d: 7.0 },
      exitGate: { x: -76.0, z: 59.8 }
    },
    viewPoints: [
      { x: -77.0, z: 52.5 },
      { x: -77.0, z: 54.8 },
      { x: -77.0, z: 57.0 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -94, y: 2, z: 52 },
    cameraPos: { x: -60, y: 20, z: 54 }
  },
  {
    id: 'penguin_cove',
    name: 'Polar Penguin Cove',
    shortName: 'Penguin Cove',
    species: 'Emperor Penguin',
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
  {
    id: 'aviary',
    name: 'Grand Tropical Aviary',
    shortName: 'Aviary Birds',
    species: 'Peacock, Parrot, Flamingo, Eagle, Owl, Swan, Duck, Toucan',
    badge: 'BIRD PARADISE',
    center: { x: -34, z: 97 },
    rx: 14.0,
    rz: 10.5,
    groundTint: new THREE.Color('#4f8a42'),
    dirtColor: new THREE.Color('#8e7b52'),
    waterHole: { x: -37, z: 99, rx: 5.2, rz: 3.8 },
    fenceStyle: 'mixed',
    viewingFee: 70,
    viewingCounter: {
      boothPos: { x: -24.5, z: 84.5 },
      managerCollectPos: { x: -24.5, z: 82.2 },
      entryNodeHint: { x: -32, z: 77.5 },
      exitNodeHint: { x: 0, z: 82.0 },
      queueSlots: [
        { x: -29.8, z: 84.6 },
        { x: -28.0, z: 84.6 },
        { x: -26.2, z: 84.6 },
        { x: -24.5, z: 84.6 }
      ],
      viewingDeck: { x: -34.0, z: 84.2, w: 7.4, d: 2.3 },
      exitGate: { x: -39.2, z: 84.8 }
    },
    viewPoints: [
      { x: -36.5, z: 84.6 },
      { x: -34.0, z: 84.6 },
      { x: -31.5, z: 84.6 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: -34, y: 2, z: 97 },
    cameraPos: { x: -32, y: 18, z: 72 }
  },
  {
    id: 'reptile_lagoon',
    name: 'Emerald Reptile Lagoon',
    shortName: 'Reptile Lagoon',
    species: 'Crocodile, Alligator, Turtle, Tortoise, Iguana, Python, Cobra',
    badge: 'REPTILE WETLANDS',
    center: { x: 34, z: 97 },
    rx: 14.0,
    rz: 10.5,
    groundTint: new THREE.Color('#5a7a3e'),
    dirtColor: new THREE.Color('#7a6c44'),
    waterHole: { x: 36, z: 99, rx: 5.8, rz: 4.2 },
    fenceStyle: 'mixed',
    viewingFee: 80,
    viewingCounter: {
      boothPos: { x: 24.5, z: 84.5 },
      managerCollectPos: { x: 24.5, z: 82.2 },
      entryNodeHint: { x: 32, z: 77.5 },
      exitNodeHint: { x: 0, z: 82.0 },
      queueSlots: [
        { x: 19.2, z: 84.6 },
        { x: 21.0, z: 84.6 },
        { x: 22.8, z: 84.6 },
        { x: 24.5, z: 84.6 }
      ],
      viewingDeck: { x: 34.0, z: 84.2, w: 7.4, d: 2.3 },
      exitGate: { x: 39.2, z: 84.8 }
    },
    viewPoints: [
      { x: 31.5, z: 84.6 },
      { x: 34.0, z: 84.6 },
      { x: 36.5, z: 84.6 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 34, y: 1.5, z: 97 },
    cameraPos: { x: 32, y: 18, z: 72 }
  },
  {
    id: 'aquarium',
    name: 'Oceanarium Glass Aquarium',
    shortName: 'Aquarium',
    species: 'Koi, Goldfish, Clownfish, Angelfish, Tang, Jellyfish, Ray, Shark, Seahorse',
    badge: '3D GLASS AQUARIUM',
    center: { x: 97, z: 48 },
    rx: 13.0,
    rz: 11.5,
    groundTint: new THREE.Color('#2c5c6b'),
    dirtColor: new THREE.Color('#5a7c87'),
    waterHole: null,
    fenceStyle: 'aquarium',
    viewingFee: 110,
    viewingCounter: {
      boothPos: { x: 82.2, z: 42.0 },
      managerCollectPos: { x: 79.8, z: 42.0 },
      entryNodeHint: { x: 78, z: 36 },
      exitNodeHint: { x: 78, z: 54 },
      queueSlots: [
        { x: 82.0, z: 37.0 },
        { x: 82.0, z: 38.8 },
        { x: 82.0, z: 40.6 },
        { x: 82.0, z: 42.4 }
      ],
      viewingDeck: { x: 81.8, z: 49.5, w: 2.3, d: 7.2 },
      exitGate: { x: 81.8, z: 54.5 }
    },
    viewPoints: [
      { x: 82.2, z: 47.2 },
      { x: 82.2, z: 49.5 },
      { x: 82.2, z: 51.8 }
    ],
    animalCount: 0,
    active: false,
    cameraTarget: { x: 97, y: 2.2, z: 48 },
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
  { id: 'rabbit_promenade', width: 4.4, points: [[0, -58], [9.5, -50.2], [14, -48.2], [20, -47.6], [27, -47.6], [34.5, -48.2]] },
  // West Loop (Deer & Zebra — leaves clean grass verge for booths & viewing decks)
  {
    id: 'west_loop',
    width: 5.0,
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
    width: 5.2,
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
  // East Loop (Tiger, Giraffe, Food Court & SE Pond)
  {
    id: 'east_loop',
    width: 5.0,
    points: [
      [-10, -52],
      [14, -48.2],
      [34.5, -48.2],
      [34.0, -32],
      [33.5, -14],
      [28, 12],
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
    width: 4.8,
    points: [
      [-29.5, 30.5],
      [-36.5, 46],
      [-38, 62],
      [-32, 77.5],
      [0, 81.5],
      [32, 77.5],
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
      [27.5, 29.5]
    ]
  },
  // Primate Jungle spur (West North)
  {
    id: 'primate_spur',
    width: 4.4,
    points: [
      [-10, -52],
      [-26, -44.5],
      [-34, -45.5]
    ]
  },
  // Expansion West spur -> Woodland Wilds & River Giants & Penguin Cove
  {
    id: 'west_exp_spur',
    width: 4.4,
    points: [
      [-31.5, -12],
      [-72.0, -10],
      [-72.0, 26],
      [-68.5, 42],
      [-64, 60],
      [-70, 56]
    ]
  },
  // South Aviary, Penguin, Toy Shop & Reptile Lagoon Promenade
  {
    id: 'south_habitats_walk',
    width: 4.4,
    points: [
      [-64, 60],
      [-68, 72.5],
      [-56, 73.5],
      [-32, 77.5]
    ]
  },
  // Expansion East spur -> Savanna East & Aquarium Oceanarium & Snack Shop
  {
    id: 'east_exp_spur',
    width: 4.4,
    points: [
      [28, 12],
      [33.5, -14],
      [77.5, -12],
      [77.5, 36],
      [77.5, 54],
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

// Circular stone plazas at every junction (shared by road renderer & grass/prop exclusion!)
export const PLAZA_SPOTS = [
  { x: 0, z: -72, r: 7.2 },
  { x: 0, z: -58, r: 4.5 },
  { x: -10, z: -52, r: 5.2 },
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
  { x: 0, z: 81.5, r: 5.2 },
  { x: 77.5, z: 36, r: 4.0 },
  { x: 77.5, z: 54, r: 4.0 },
  { x: 77.5, z: -12, r: 4.0 }
];

let _cachedRoadSegments = null;
function getCurvedRoadSegments() {
  if (_cachedRoadSegments) return _cachedRoadSegments;
  _cachedRoadSegments = [];
  for (const r of PATH_ROUTES) {
    const vecs = r.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
    const n = Math.max(16, Math.ceil(curve.getLength() * 1.2));
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(curve.getPointAt(i / n));
    for (let i = 0; i < n; i++) {
      _cachedRoadSegments.push({
        ax: pts[i].x,
        az: pts[i].z,
        bx: pts[i + 1].x,
        bz: pts[i + 1].z,
        hw: r.width * 0.5
      });
    }
  }
  return _cachedRoadSegments;
}

// Exact signed clearance distance from (x, z) to EVERY curved road edge, curb & circular plaza
export function distToCurvedRoads(x, z) {
  let minD = Infinity;
  const segs = getCurvedRoadSegments();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const dx = s.bx - s.ax;
    const dz = s.bz - s.az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
    const d = Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) - s.hw;
    if (d < minD) minD = d;
  }
  for (let i = 0; i < PLAZA_SPOTS.length; i++) {
    const p = PLAZA_SPOTS[i];
    const d = Math.hypot(x - p.x, z - p.z) - p.r;
    if (d < minD) minD = d;
  }
  return minD;
}

// Nearest point on internal curved walkways (for orienting booths/shops toward the road & building paved aprons)
export function nearestRoadPoint(x, z) {
  let best = { x: 0, z: 0, hw: 2.2, dist: Infinity, edgeDist: Infinity };
  const segs = getCurvedRoadSegments();
  // Skip parking_walk & exit_walk (first ~40 segs) by checking z > -75 or matching point
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.az < -74.5 && s.bz < -74.5) continue;
    const dx = s.bx - s.ax;
    const dz = s.bz - s.az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
    const px = s.ax + dx * t;
    const pz = s.az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.dist) {
      best = { x: px, z: pz, hw: s.hw, dist: d, edgeDist: d - s.hw };
    }
  }
  return best;
}

// Registered paved shop aprons, queue bays, and viewing decks (so NPCs stay 100% on stone pavement!)
export const PAVED_APRONS = [];

export function registerPavedApron(cx, cz, hw, hd, rotY = 0) {
  PAVED_APRONS.push({ cx, cz, hw, hd, rotY });
}

// Exact signed clearance distance to ANY walkable paved surface (roads, plazas, forecourt, parking, shop/counter aprons)
export function distToPavedWalkways(x, z) {
  let minD = distToCurvedRoads(x, z);

  // Entrance forecourt & queue pad
  const dFore = Math.max(Math.abs(x) - 11.2, Math.max(-102.5 - z, z - (-72.5)));
  if (dFore < minD) minD = dFore;

  // Parking lot asphalt
  const dPark = Math.max(Math.abs(x) - 33.0, Math.max(-139.0 - z, z - (-105.0)));
  if (dPark < minD) minD = dPark;

  for (let i = 0; i < PAVED_APRONS.length; i++) {
    const a = PAVED_APRONS[i];
    const dx = x - a.cx;
    const dz = z - a.cz;
    let lx = dx;
    let lz = dz;
    if (a.rotY !== 0) {
      const c = Math.cos(a.rotY);
      const s = Math.sin(a.rotY);
      lx = dx * c - dz * s;
      lz = dx * s + dz * c;
    }
    const d = Math.max(Math.abs(lx) - a.hw, Math.abs(lz) - a.hd);
    if (d < minD) minD = d;
  }

  return minD;
}

// Curated Broadleaf Oak & Pine Garden Trees (zero overlap with roads, shops, plaques & viewing decks!)
export const OAK_TREE_SPOTS = [
  { x: -16, z: -68.5, s: 1.05 }, // Left of Entrance Plaza
  { x: 38, z: -70.5, s: 1.05 },  // North-East Entrance lawn
  { x: 42, z: -64, s: 1.1 },     // East of Rabbit Meadow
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
  [-52, -74], [-38, -74], [38, -74], [54, -74], [86, -58],
  [90, -28], [88, 36], [88, 66], [56, 96], [-52, 88],
  [-62, 14], [-45, 22], [52, -52], [72, -32]
];

function isPropSpotClear(x, z, radius, encMargin = 1.3) {
  if (Math.abs(x) > 108 || z < -72 || z > 108) return false;
  // Clear of Entrance Lodge & Queue Forecourt
  if (Math.abs(x) < 14.5 && z < -68) return false;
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

  const benchRoutes = ['gate_concourse', 'rabbit_promenade', 'west_loop', 'central_spine', 'east_loop', 'south_promenade', 'lake_spur', 'west_exp_spur', 'east_exp_spur', 'south_habitats_walk'];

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

  // 3. Symmetrical Curb Bollards along Main Entrance Concourse & Lake Approach
  for (const [bx, bz] of [[-4.0, -66.0], [4.0, -66.0], [-4.0, -60.5], [4.0, -60.5]]) {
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
