// Single source of truth for Zoo Business Progression:
// Starting Zoo: ONLY Rabbit enclosure + Gift Shop (beside main entrance) unlocked FREE.
// Every other enclosure, bird aviary, reptile habitat, aquarium & shop must be unlocked individually!

export const STARTER_ENCLOSURE_ID = 'rabbit';
export const STARTER_SHOP_ID = 'gift_shop'; // Closest shop right next to the main entrance plaza (7.5, -64.0)
export const STARTER_ZONE_ID = 'starter_zone';
export const STARTING_BALANCE = 5000; // Operational cash; must earn & collect revenue before unlocking any attraction!
export const SAVE_STORAGE_KEY = 'wildhorizon_zoo_save_v1';

// Exact continuous Section 1 (North Tier) boundary fence matching the user's red lines!
// Spans West wall (-176) to East wall (+176), clear of every enclosure, booth, shop & station.
export const TIER_1_FENCE_POINTS = [
  [-176.0, -14.0],
  [-137.0, -14.0],
  [-83.0, -14.0],
  [-38.5, -14.0],
  [-34.0, -7.2],
  [33.0, -7.2],
  [37.5, -8.2],
  [88.0, -8.2],
  [92.5, -15.0],
  [176.0, -15.0]
];

// All North Tier enclosures & shops (above the red-line fence) that must be unlocked to open Section 2!
export const TIER_1_ENCLOSURE_IDS = [
  'rabbit',      // Starter FREE
  'monkey',
  'lion',
  'tiger',
  'zebra',
  'gorilla',
  'hippo',
  'kangaroo',
  'fox',
  'crocodile',
  'alligator',
  'tortoise',
  'iguana'
];

export const TIER_1_SHOP_IDS = [
  'gift_shop',   // Starter FREE
  'coffee_shop'
];

// Exact piecewise-linear Z coordinate of the red-line fence at any world X (-176..+176)
export function getTier1FenceZAtX(x) {
  const pts = TIER_1_FENCE_POINTS;
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    if (x <= x2) {
      const t = (x - x1) / ((x2 - x1) || 1);
      return z1 + (z2 - z1) * t;
    }
  }
  return pts[pts.length - 1][1];
}

export function isPointNorthOfTier1Fence(x, z) {
  return z <= getTier1FenceZAtX(x);
}

// 4 Major Locked Expansion Land Zones surrounding the colorful Starter Zoo
export const ZONE_PROGRESSION = {
  starter_zone: {
    id: 'starter_zone',
    name: 'Starter Zoo (Entrance, Exit, Rabbit & Gift Shop)',
    unlockPrice: 0,
    unlockedByDefault: true
  },
  west_expansion: {
    id: 'west_expansion',
    name: 'West Mammals & Coffee Wing',
    unlockPrice: 50000,
    desc: 'Unlocks land & paths to Coffee Shop, Monkey, Zebra, Deer, Gorilla & West Wing'
  },
  central_expansion: {
    id: 'central_expansion',
    name: 'Central Lake, Big Cats & Food Court',
    unlockPrice: 75000,
    desc: 'Unlocks land & paths to Lion, Tiger, Giraffe, Elephant, Central Lake & Food Court'
  },
  east_expansion: {
    id: 'east_expansion',
    name: 'East Reptiles & Oceanarium Aquariums',
    unlockPrice: 100000,
    desc: 'Unlocks land & paths to Crocodile, Alligator & all 9 Glass Aquariums'
  },
  south_expansion: {
    id: 'south_expansion',
    name: 'South Bird Gardens & Aviaries',
    unlockPrice: 60000,
    desc: 'Unlocks land & paths to Peacock, Flamingo, Eagle, Owl, Toucan & Toy Shop'
  }
};

// Individual Sightseeing Train Unlocking Prices (both locked & grayscale initially!)
export const TRAIN_PROGRESSION = {
  train_1: {
    id: 'train_1',
    name: 'Savanna Express #1',
    stationId: 'central_station',
    unlockPrice: 300000
  },
  train_2: {
    id: 'train_2',
    name: 'Wildlands Explorer #2',
    stationId: 'east_station',
    unlockPrice: 450000
  }
};

export function getZoneUnlockPrice(id) {
  return ZONE_PROGRESSION[id]?.unlockPrice ?? 75000;
}

export function getTrainUnlockPrice(id) {
  return TRAIN_PROGRESSION[id]?.unlockPrice ?? 300000;
}

// Dynamic Active Customer Population Target matching exact Zoo Progression milestones
export function getTargetCustomerCount(unlockedEncCount, unlockedShopCount = 1, unlockedTrainCount = 0) {
  let base;
  if (unlockedEncCount <= 1) base = 16;          // Starting zoo: 10–20
  else if (unlockedEncCount === 2) base = 30;    // 2 unlocked: 25–35
  else if (unlockedEncCount <= 4) base = 48;     // 4 unlocked: 40–55
  else if (unlockedEncCount <= 6) base = 68;     // 6 unlocked: 60–75
  else if (unlockedEncCount <= 8) base = 90;     // 8 unlocked: 80–100
  else if (unlockedEncCount <= 12) base = 125;   // 10+ unlocked: 100–150
  else base = 155 + Math.min(25, (unlockedEncCount - 12) * 2); // Fully developed: 150–200

  const shopBonus = Math.max(0, unlockedShopCount - 1) * 3;
  const trainBonus = unlockedTrainCount * 10;
  return Math.min(200, Math.max(12, Math.round(base + shopBonus + trainBonus)));
}

// Individual Unlocking Fees (paid by Zoo Owner) & Customer Viewing Fees (paid per guest per enclosure)
export const ENCLOSURE_PROGRESSION = {
  // === Starter (FREE & permanently unlocked) ===
  rabbit: { unlockPrice: 0, viewingPrice: 300, unlockedByDefault: true },

  // === Exact User-Specified Enclosures ===
  deer: { unlockPrice: 75000, viewingPrice: 500 },
  peacock: { unlockPrice: 80000, viewingPrice: 600 },
  zebra: { unlockPrice: 100000, viewingPrice: 700 },
  monkey: { unlockPrice: 110000, viewingPrice: 750 },
  giraffe: { unlockPrice: 150000, viewingPrice: 900 },
  bear: { unlockPrice: 175000, viewingPrice: 1000 },
  penguin: { unlockPrice: 180000, viewingPrice: 1000 },
  lion: { unlockPrice: 200000, viewingPrice: 1200 },
  tiger: { unlockPrice: 225000, viewingPrice: 1300 },
  elephant: { unlockPrice: 250000, viewingPrice: 1500 },

  // === Remaining Mammals ===
  fox: { unlockPrice: 65000, viewingPrice: 450 },
  horse: { unlockPrice: 85000, viewingPrice: 600 },
  wolf: { unlockPrice: 105000, viewingPrice: 750 },
  kangaroo: { unlockPrice: 115000, viewingPrice: 800 },
  camel: { unlockPrice: 125000, viewingPrice: 850 },
  cheetah: { unlockPrice: 185000, viewingPrice: 1100 },
  gorilla: { unlockPrice: 195000, viewingPrice: 1150 },
  panda: { unlockPrice: 215000, viewingPrice: 1250 },
  hippo: { unlockPrice: 220000, viewingPrice: 1250 },
  rhino: { unlockPrice: 240000, viewingPrice: 1400 },

  // === Remaining Birds ===
  duck: { unlockPrice: 50000, viewingPrice: 400 },
  parrot: { unlockPrice: 70000, viewingPrice: 500 },
  swan: { unlockPrice: 85000, viewingPrice: 600 },
  flamingo: { unlockPrice: 95000, viewingPrice: 650 },
  toucan: { unlockPrice: 95000, viewingPrice: 650 },
  owl: { unlockPrice: 105000, viewingPrice: 700 },
  ostrich: { unlockPrice: 110000, viewingPrice: 750 },
  eagle: { unlockPrice: 140000, viewingPrice: 900 },

  // === Reptiles ===
  turtle: { unlockPrice: 60000, viewingPrice: 450 },
  tortoise: { unlockPrice: 70000, viewingPrice: 500 },
  iguana: { unlockPrice: 80000, viewingPrice: 550 },
  python: { unlockPrice: 115000, viewingPrice: 800 },
  cobra: { unlockPrice: 130000, viewingPrice: 850 },
  alligator: { unlockPrice: 165000, viewingPrice: 950 },
  crocodile: { unlockPrice: 175000, viewingPrice: 1000 },

  // === Aquatic / Glass Aquariums (each unlocked individually!) ===
  goldfish: { unlockPrice: 120000, viewingPrice: 800 },
  koifish: { unlockPrice: 140000, viewingPrice: 900 },
  clownfish: { unlockPrice: 160000, viewingPrice: 1000 },
  angelfish: { unlockPrice: 175000, viewingPrice: 1050 },
  bluetang: { unlockPrice: 185000, viewingPrice: 1100 },
  seahorse: { unlockPrice: 190000, viewingPrice: 1150 },
  jellyfish: { unlockPrice: 200000, viewingPrice: 1200 },
  stingray: { unlockPrice: 200000, viewingPrice: 1200 },
  shark: { unlockPrice: 200000, viewingPrice: 1200 }
};

// Individual Shop Unlocking Prices (Gift Shop near main entrance is FREE starter!)
export const SHOP_PROGRESSION = {
  gift_shop: { unlockPrice: 0, unlockedByDefault: true },
  juice_shop: { unlockPrice: 40000 },
  ice_cream_shop: { unlockPrice: 45000 },
  food_shop: { unlockPrice: 50000 },
  snack_shop: { unlockPrice: 55000 },
  toy_shop: { unlockPrice: 60000 },
  coffee_shop: { unlockPrice: 65000 },
  merch_shop: { unlockPrice: 70000 },
  souvenir_shop: { unlockPrice: 80000 },
  restaurant: { unlockPrice: 150000 }
};

export function getEnclosureUnlockPrice(id) {
  return ENCLOSURE_PROGRESSION[id]?.unlockPrice ?? 100000;
}

export function getEnclosureViewingPrice(id) {
  return ENCLOSURE_PROGRESSION[id]?.viewingPrice ?? 500;
}

export function getShopUnlockPrice(id) {
  return SHOP_PROGRESSION[id]?.unlockPrice ?? 60000;
}

export function formatINR(amount) {
  return `₹${Math.max(0, Math.round(amount || 0)).toLocaleString('en-IN')}`;
}
