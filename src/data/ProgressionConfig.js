// Single source of truth for Zoo Business Progression:
// Starting Zoo: ONLY Rabbit enclosure + Gift Shop (beside main entrance) unlocked FREE.
// Every other enclosure, bird aviary, reptile habitat, aquarium & shop must be unlocked individually!

export const STARTER_ENCLOSURE_ID = 'rabbit';
export const STARTER_SHOP_ID = 'gift_shop'; // Closest shop right next to the main entrance plaza (7.5, -64.0)
export const STARTING_BALANCE = 5000; // Operational cash; must earn & collect revenue before unlocking any attraction!
export const SAVE_STORAGE_KEY = 'wildhorizon_zoo_save_v1';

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
