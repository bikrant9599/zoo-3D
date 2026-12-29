import {
  SAVE_STORAGE_KEY,
  STARTER_ENCLOSURE_ID,
  STARTER_SHOP_ID,
  STARTER_ZONE_ID,
  STARTING_BALANCE,
  TIER_1_ENCLOSURE_IDS,
  TIER_1_SHOP_IDS,
  TIER_2_ENCLOSURE_IDS,
  TIER_2_SHOP_IDS,
  getEnclosureUnlockPrice,
  getEnclosureViewingPrice,
  getShopUnlockPrice,
  getTrainUnlockPrice,
  getZoneUnlockPrice
} from '../data/ProgressionConfig.js';

export const DELIVERY_MAN_COST = 500000; // ₹5,00,000 one-time price for the single Money Car & Driver
export const DELIVERY_MAN_SALARY = 12000; // ₹12,000/day displayed driver salary
export const CAR_MAX_CAPACITY = 200000; // ₹2,00,000 (2 Lakh) maximum vehicle money capacity
export const DELIVERY_STAFF_ROSTER = [
  'Rajesh Kumar',
  'Vikram Singh',
  'Amit Verma',
  'Suresh Yadav'
];
export const DEFAULT_DELIVERY_VAN = 'Money Car #1 (DL-01-ZD-500)';

import { SafeStorage } from './SafeStorage.js';

function getStorage() {
  return SafeStorage;
}

export class WorldState {
  constructor() {
    this.ticketPrice = 100; // Main Zoo Entry Fee ONLY (separate from animal viewing & shops!)
    this.listeners = new Set();
    this._txSeq = 1;
    this._pendingLoadedEnc = {};
    this._pendingLoadedShop = {};
    this._pendingLoadedTrain = {};

    this.resetDefaults();
    this.hasSavedProgress = this.load();
  }

  resetDefaults() {
    this.cash = STARTING_BALANCE;
    this.initialBalance = STARTING_BALANCE;
    this.totalEarned = 0; // Total money collected into available balance
    this.totalSpent = 0;  // Total money spent on unlocking attractions & hiring counter men
    this.purchasePrices = {}; // Exact unlocking price paid per purchased item
    this.hiredCounterMen = new Set(); // Counter IDs ('main_entry', 'vc_<id>', 'shop_<id>', 'train_<id>') hired for ₹40,000!

    // 1. Main Entrance Counter Cash (Entry Fees only)
    this.ticketCounterCash = 0;

    // 2. Per-Enclosure Animal Viewing Counters (keyed by enclosureId)
    this.enclosureCounters = {};

    // 3. Individual Shop Cashier Counters (keyed by shopId)
    this.shopCounters = {};

    // 4. Separate Sightseeing Train Station Ticket Counters
    this.trainCounters = {};
    this.trainState = {}; // Persisted { [trainId]: { s, state, currentStationId, lastStoppedStationId, dwellTimer } }

    // 5. Strict Business Progression: ONLY starter_zone, Rabbit enclosure & Gift Shop unlocked!
    // Both Sightseeing Trains (train_1, train_2) start LOCKED & grayscale!
    this.unlockedZones = new Set([STARTER_ZONE_ID]);
    this.unlockedEnclosures = new Set([STARTER_ENCLOSURE_ID]);
    this.unlockedShops = new Set([STARTER_SHOP_ID]);
    this.unlockedTrains = new Set();
    this.unlockedSpecies = new Set([STARTER_ENCLOSURE_ID]);

    this.speciesCounts = { [STARTER_ENCLOSURE_ID]: 4 };
    this.speciesGenderCounts = {
      [STARTER_ENCLOSURE_ID]: { M: 2, F: 2 }
    };

    this.day = 1;
    this.timeOfDay = 10.25; // Daytime 8:30 AM..4:30 PM
    this.simSpeed = 1;
    this.rating = 4.8;
    this.totalTicketsSold = 0;
    this.enteredToday = 0;
    this.exitedToday = 0;
    this.transactions = [];

    this.rabbitCare = {
      foodLevel: 76,
      waterLevel: 78,
      cleanliness: 82
    };
    this.enclosureCare = {
      rabbit: this.rabbitCare
    };

    // 6. Delivery Staff & Money Transport Van state (persistent!)
    this.delivery = {
      hired: false,
      workerName: DELIVERY_STAFF_ROSTER[0],
      assignedVan: DEFAULT_DELIVERY_VAN,
      salary: DELIVERY_MAN_SALARY,
      completedDeliveries: 0,
      countersVisited: 0,
      totalCollected: 0,
      totalDelivered: 0,
      inTransitCash: 0,
      storedDeliveredCash: 0,
      vehiclePose: null,
      activeTask: null,
      history: [],
      processedTxIds: []
    };

    this._pendingLoadedEnc = {};
    this._pendingLoadedShop = {};
    this._pendingLoadedTrain = {};
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event, payload) {
    for (const fn of this.listeners) {
      fn(event, payload, this);
    }
  }

  _logTx(type, targetId, label, amount) {
    this.transactions.unshift({
      id: `tx_${Date.now().toString(36)}_${this._txSeq++}`,
      type,
      targetId,
      label,
      amount,
      balanceAfter: this.cash,
      day: this.day,
      time: this.timeOfDay
    });
    if (this.transactions.length > 200) {
      this.transactions.length = 200;
    }
  }

  grantAdReward(amount = 25000, label = 'Rewarded Ad Bonus') {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (amt <= 0) return { ok: false, amount: 0 };
    this.cash += amt;
    this.totalEarned += amt;
    this._logTx('ad_reward', 'gamemonetize_rewarded', label, amt);
    this.emit('adRewardGranted', { amount: amt, cash: this.cash });
    this.save();
    return { ok: true, amount: amt, cash: this.cash };
  }

  // === Progression Queries ===
  isZoneUnlocked(zoneId) {
    return zoneId === STARTER_ZONE_ID || this.unlockedZones.has(zoneId);
  }

  isEnclosureUnlocked(enclosureId) {
    return enclosureId === STARTER_ENCLOSURE_ID || this.unlockedEnclosures.has(enclosureId);
  }

  isShopUnlocked(shopId) {
    return shopId === STARTER_SHOP_ID || this.unlockedShops.has(shopId);
  }

  isTrainUnlocked(trainId) {
    return this.unlockedTrains.has(trainId);
  }

  getUnlockedZoneCount() {
    return this.unlockedZones.size;
  }

  getUnlockedEnclosureCount() {
    return this.unlockedEnclosures.size;
  }

  getUnlockedShopCount() {
    return this.unlockedShops.size;
  }

  getUnlockedTrainCount() {
    return this.unlockedTrains.size;
  }

  // Exact Section 1 (North Tier above the red-line fence) completion status
  getTier1Progress() {
    const total = TIER_1_ENCLOSURE_IDS.length + TIER_1_SHOP_IDS.length;
    let unlocked = 0;
    const missing = [];
    for (const id of TIER_1_ENCLOSURE_IDS) {
      if (this.isEnclosureUnlocked(id)) unlocked++;
      else missing.push(id);
    }
    for (const id of TIER_1_SHOP_IDS) {
      if (this.isShopUnlocked(id)) unlocked++;
      else missing.push(id);
    }
    return { unlocked, total, complete: unlocked >= total, missing };
  }

  isTier1Complete() {
    return this.getTier1Progress().complete;
  }

  getTier2Progress() {
    const total = TIER_2_ENCLOSURE_IDS.length + TIER_2_SHOP_IDS.length;
    let unlocked = 0;
    const missing = [];
    for (const id of TIER_2_ENCLOSURE_IDS) {
      if (this.isEnclosureUnlocked(id)) unlocked++;
      else missing.push(id);
    }
    for (const id of TIER_2_SHOP_IDS) {
      if (this.isShopUnlocked(id)) unlocked++;
      else missing.push(id);
    }
    return { unlocked, total, complete: unlocked >= total, missing };
  }

  isTier2Complete() {
    return this.isTier1Complete() && this.getTier2Progress().complete;
  }

  // === Atomic Expansion Zone & Train Unlocking ===
  unlockZone(zoneId, displayName = zoneId) {
    if (!zoneId) return { ok: false, reason: 'invalid' };
    if (this.isZoneUnlocked(zoneId)) return { ok: false, reason: 'already_unlocked' };
    const price = getZoneUnlockPrice(zoneId);
    if (this.cash < price) {
      return { ok: false, reason: 'insufficient_funds', price, shortfall: price - this.cash };
    }
    this.cash -= price;
    this.totalSpent += price;
    this.unlockedZones.add(zoneId);
    this.purchasePrices[`zone:${zoneId}`] = price;
    this._logTx('unlock_zone', zoneId, `Expanded ${displayName}`, -price);
    this.emit('zoneUnlocked', { zoneId, price, balanceAfter: this.cash });
    this.save();
    return { ok: true, amount: price, balanceAfter: this.cash };
  }

  unlockTrain(trainId, displayName = trainId) {
    if (!trainId) return { ok: false, reason: 'invalid' };
    if (this.isTrainUnlocked(trainId)) return { ok: false, reason: 'already_unlocked' };
    const price = getTrainUnlockPrice(trainId);
    if (this.cash < price) {
      return { ok: false, reason: 'insufficient_funds', price, shortfall: price - this.cash };
    }
    this.cash -= price;
    this.totalSpent += price;
    this.unlockedTrains.add(trainId);
    this.purchasePrices[`train:${trainId}`] = price;
    this._logTx('unlock_train', trainId, `Unlocked ${displayName}`, -price);
    this.emit('trainUnlocked', { trainId, price, balanceAfter: this.cash });
    this.save();
    return { ok: true, amount: price, balanceAfter: this.cash };
  }

  // === Atomic Individual Unlocking (NO auto-unlock, NO double purchase, strictly ONE at a time!) ===
  unlockEnclosure(enclosureId, displayName = enclosureId) {
    if (!enclosureId) return { ok: false, reason: 'invalid' };
    if (this.isEnclosureUnlocked(enclosureId)) {
      return { ok: false, reason: 'already_unlocked' };
    }
    const price = getEnclosureUnlockPrice(enclosureId);
    if (this.cash < price) {
      return { ok: false, reason: 'insufficient_funds', price, shortfall: price - this.cash };
    }
    this.cash -= price;
    this.totalSpent += price;
    this.unlockedEnclosures.add(enclosureId);
    this.unlockedSpecies.add(enclosureId);
    this.purchasePrices[`enc:${enclosureId}`] = price;
    this._logTx('unlock_enclosure', enclosureId, `Unlocked ${displayName}`, -price);
    this.emit('enclosureUnlocked', { enclosureId, price, balanceAfter: this.cash });
    this.save();
    return { ok: true, amount: price, balanceAfter: this.cash };
  }

  unlockShop(shopId, displayName = shopId) {
    if (!shopId) return { ok: false, reason: 'invalid' };
    if (this.isShopUnlocked(shopId)) {
      return { ok: false, reason: 'already_unlocked' };
    }
    const price = getShopUnlockPrice(shopId);
    if (this.cash < price) {
      return { ok: false, reason: 'insufficient_funds', price, shortfall: price - this.cash };
    }
    this.cash -= price;
    this.totalSpent += price;
    this.unlockedShops.add(shopId);
    this.purchasePrices[`shop:${shopId}`] = price;
    this._logTx('unlock_shop', shopId, `Unlocked ${displayName}`, -price);
    this.emit('shopUnlocked', { shopId, price, balanceAfter: this.cash });
    this.save();
    return { ok: true, amount: price, balanceAfter: this.cash };
  }

  // === Counter Registrations (auto-hydrate saved balances!) ===
  registerEnclosureCounter(spec) {
    if (!spec || !spec.viewingCounter) return null;
    if (!this.enclosureCounters[spec.id]) {
      const viewingFee = getEnclosureViewingPrice(spec.id);
      const saved = this._pendingLoadedEnc[spec.id];
      this.enclosureCounters[spec.id] = {
        id: spec.id,
        animalName: spec.shortName || spec.species,
        counterName: `${spec.shortName || spec.species} Viewing Counter`,
        viewingFee,
        unlockPrice: getEnclosureUnlockPrice(spec.id),
        cash: saved ? Math.max(0, Math.round(saved.cash || 0)) : 0,
        ticketsSold: saved ? Math.max(0, Math.round(saved.ticketsSold || 0)) : 0
      };
      delete this._pendingLoadedEnc[spec.id];
    }
    return this.enclosureCounters[spec.id];
  }

  registerShopCounter(shop) {
    if (!shop) return null;
    if (!this.shopCounters[shop.id]) {
      const saved = this._pendingLoadedShop[shop.id];
      this.shopCounters[shop.id] = {
        id: shop.id,
        name: shop.name,
        type: shop.type,
        itemLabel: shop.itemLabel,
        itemPrice: shop.itemPrice,
        unlockPrice: getShopUnlockPrice(shop.id),
        cash: saved ? Math.max(0, Math.round(saved.cash || 0)) : 0,
        salesCount: saved ? Math.max(0, Math.round(saved.salesCount || 0)) : 0
      };
      delete this._pendingLoadedShop[shop.id];
    }
    return this.shopCounters[shop.id];
  }

  registerTrainCounter(station) {
    if (!station) return null;
    if (!this.trainCounters[station.id]) {
      const saved = this._pendingLoadedTrain[station.id];
      this.trainCounters[station.id] = {
        id: station.id,
        name: station.name,
        shortName: station.shortName,
        ticketPrice: station.ticketPrice || 60,
        cash: saved ? Math.max(0, Math.round(saved.cash || 0)) : 0,
        ticketsSold: saved ? Math.max(0, Math.round(saved.ticketsSold || 0)) : 0
      };
      delete this._pendingLoadedTrain[station.id];
    }
    return this.trainCounters[station.id];
  }

  // === Customer Payments (strictly stay at their respective counters until manually collected!) ===
  recordEntryPayment(amount = this.ticketPrice) {
    this.ticketCounterCash += amount;
    this.totalTicketsSold += 1;
    this.enteredToday += 1;
    this.emit('pendingCash', { source: 'entry', amount });
  }

  recordCustomerExit() {
    this.exitedToday += 1;
  }

  recordViewingPayment(enclosureId) {
    if (!this.isEnclosureUnlocked(enclosureId)) return 0;
    const c = this.enclosureCounters[enclosureId];
    if (!c) return 0;
    c.cash += c.viewingFee;
    c.ticketsSold += 1;
    this.emit('pendingCash', { source: enclosureId, amount: c.viewingFee });
    return c.viewingFee;
  }

  recordShopPurchase(shopId) {
    if (!this.isShopUnlocked(shopId)) return 0;
    const s = this.shopCounters[shopId];
    if (!s) return 0;
    s.cash += s.itemPrice;
    s.salesCount += 1;
    this.emit('pendingCash', { source: shopId, amount: s.itemPrice });
    return s.itemPrice;
  }

  recordTrainTicketPayment(stationId) {
    const trainId = stationId === 'east_station' ? 'train_2' : 'train_1';
    if (!this.isTrainUnlocked(trainId) && !this.isTrainUnlocked('train_1') && !this.isTrainUnlocked('train_2')) {
      return 0;
    }
    const tc = this.trainCounters[stationId];
    if (!tc) return 0;
    tc.cash += tc.ticketPrice;
    tc.ticketsSold += 1;
    this.emit('pendingCash', { source: `train_${stationId}`, amount: tc.ticketPrice });
    return tc.ticketPrice;
  }

  // === Manual & Counter-Man Money Collection (atomic reset -> prevents double collection!) ===
  collectTicketCounter(silent = false) {
    const amt = this.ticketCounterCash;
    if (amt <= 0) return 0;
    this.ticketCounterCash = 0;
    this.cash += amt;
    this.totalEarned += amt;
    if (!silent) this._logTx('collect_entry', 'entry', 'Collected Main Entry Fees', amt);
    this.emit('collect', { source: 'entry', amount: amt, auto: silent });
    if (!silent) this.save();
    return amt;
  }

  collectEnclosureCounter(enclosureId, silent = false) {
    const c = this.enclosureCounters[enclosureId];
    if (!c || c.cash <= 0) return 0;
    const amt = c.cash;
    c.cash = 0;
    this.cash += amt;
    this.totalEarned += amt;
    if (!silent) this._logTx('collect_viewing', enclosureId, `Collected ${c.counterName}`, amt);
    this.emit('collect', { source: enclosureId, amount: amt, auto: silent });
    if (!silent) this.save();
    return amt;
  }

  collectShopCounter(shopId, silent = false) {
    const s = this.shopCounters[shopId];
    if (!s || s.cash <= 0) return 0;
    const amt = s.cash;
    s.cash = 0;
    this.cash += amt;
    this.totalEarned += amt;
    if (!silent) this._logTx('collect_shop', shopId, `Collected ${s.name}`, amt);
    this.emit('collect', { source: shopId, amount: amt, auto: silent });
    if (!silent) this.save();
    return amt;
  }

  collectTrainCounter(stationId, silent = false) {
    const tc = this.trainCounters[stationId];
    if (!tc || tc.cash <= 0) return 0;
    const amt = tc.cash;
    tc.cash = 0;
    this.cash += amt;
    this.totalEarned += amt;
    if (!silent) this._logTx('collect_train', stationId, `Collected ${tc.name}`, amt);
    this.emit('collect', { source: `train_${stationId}`, amount: amt, auto: silent });
    if (!silent) this.save();
    return amt;
  }

  // === Hire Counter Man (₹40,000 per counter -> serves guests & auto-collects money!) ===
  hasCounterMan(counterId) {
    return Boolean(counterId && this.hiredCounterMen.has(counterId));
  }

  hireCounterMan(counterId, label = 'Counter', cost = 40000) {
    if (!counterId) return { ok: false, reason: 'invalid' };
    if (this.hiredCounterMen.has(counterId)) return { ok: false, reason: 'already_hired' };
    if (this.cash < cost) return { ok: false, reason: 'insufficient_funds', price: cost, shortfall: cost - this.cash };
    this.cash -= cost;
    this.totalSpent += cost;
    this.hiredCounterMen.add(counterId);
    this._logTx('hire_staff', counterId, `Hired Counter Man for ${label}`, -cost);
    this.emit('counterManHired', { counterId, cost, balanceAfter: this.cash });
    this.save();
    return { ok: true, amount: cost, balanceAfter: this.cash };
  }

  getHiredCounterManCount() {
    return this.hiredCounterMen.size;
  }

  // === Single Money Car & Delivery Driver (₹5,00,000, Atomic, Persistent, Dedupe-Guarded!) ===
  isDeliveryManHired() {
    return Boolean(this.delivery && this.delivery.hired);
  }

  hasMoneyCar() {
    return this.isDeliveryManHired();
  }

  hireDeliveryMan(name = DELIVERY_STAFF_ROSTER[0], cost = DELIVERY_MAN_COST) {
    if (this.delivery.hired) {
      return { ok: false, reason: 'already_hired' };
    }
    if (this.cash < cost) {
      return { ok: false, reason: 'insufficient_funds', price: cost, shortfall: cost - this.cash };
    }
    this.cash -= cost;
    this.totalSpent += cost;
    this.delivery.hired = true;
    this.delivery.workerName = name || DELIVERY_STAFF_ROSTER[0];
    this.delivery.assignedVan = DEFAULT_DELIVERY_VAN;
    this.delivery.salary = DELIVERY_MAN_SALARY;
    this._logTx('buy_money_car', 'car_shop', `Bought Money Car (${this.delivery.workerName})`, -cost);
    this.emit('deliveryHired', { workerName: this.delivery.workerName, cost, balanceAfter: this.cash });
    this.save();
    return { ok: true, amount: cost, balanceAfter: this.cash, workerName: this.delivery.workerName };
  }

  buyMoneyCar(name = DELIVERY_STAFF_ROSTER[0]) {
    return this.hireDeliveryMan(name, DELIVERY_MAN_COST);
  }

  replaceDeliveryMan(newName) {
    if (!this.delivery.hired) return { ok: false, reason: 'not_hired' };
    const clean = (newName || '').trim() || DELIVERY_STAFF_ROSTER[0];
    const oldName = this.delivery.workerName;
    this.delivery.workerName = clean;
    this._logTx('replace_delivery', 'delivery_staff', `Replaced ${oldName} with ${clean}`, 0);
    this.emit('deliveryReplaced', { oldName, newName: clean });
    this.save();
    return { ok: true, workerName: clean };
  }

  fireDeliveryMan() {
    if (!this.delivery.hired) return { ok: false, reason: 'not_hired' };
    const oldName = this.delivery.workerName;
    let recovered = 0;
    // Safety guarantee: never lose in-transit cash if fired mid-delivery!
    if (this.delivery.inTransitCash > 0) {
      recovered = this.delivery.inTransitCash;
      this.delivery.inTransitCash = 0;
      this.cash += recovered;
      this.totalEarned += recovered;
      this.delivery.storedDeliveredCash += recovered;
      this._logTx('delivery_recovery', 'delivery_storage', `Recovered in-transit cash on dismissal`, recovered);
    }
    this.delivery.hired = false;
    this.delivery.activeTask = null;
    this._logTx('fire_delivery', 'delivery_staff', `Dismissed Delivery Man (${oldName})`, 0);
    this.emit('deliveryFired', { workerName: oldName, recovered });
    this.save();
    return { ok: true, recovered, workerName: oldName };
  }

  generateDeliveryTxId(prefix = 'dlv') {
    return `${prefix}_${Date.now().toString(36)}_${this._txSeq++}`;
  }

  getCounterCashByKey(key) {
    if (!key) return 0;
    if (key === 'main_entry') return Math.max(0, Math.round(this.ticketCounterCash || 0));
    if (key.startsWith('vc_')) return Math.max(0, Math.round(this.enclosureCounters[key.slice(3)]?.cash || 0));
    if (key.startsWith('shop_')) return Math.max(0, Math.round(this.shopCounters[key.slice(5)]?.cash || 0));
    if (key.startsWith('train_')) return Math.max(0, Math.round(this.trainCounters[key.slice(6)]?.cash || 0));
    return 0;
  }

  // Atomic counter pickup -> caps at remaining vehicle capacity (₹2,00,000), leaving excess safely at counter!
  pickupCounterCashForDelivery(key, label = key, txId = null, maxCapacity = CAR_MAX_CAPACITY) {
    if (!key) return { ok: false, reason: 'invalid', amount: 0 };
    const cleanTx = txId || this.generateDeliveryTxId('pk');
    if (this.delivery.processedTxIds.includes(cleanTx)) {
      return { ok: false, reason: 'duplicate_tx', amount: 0 };
    }
    const remainingCap = Math.max(0, Math.round(maxCapacity - (this.delivery.inTransitCash || 0)));
    if (remainingCap <= 0) {
      return { ok: false, reason: 'car_full', amount: 0 };
    }

    let take = 0;
    let leftover = 0;
    if (key === 'main_entry') {
      const avail = Math.max(0, Math.round(this.ticketCounterCash || 0));
      if (avail <= 0) return { ok: false, reason: 'empty', amount: 0 };
      take = Math.min(avail, remainingCap);
      this.ticketCounterCash = Math.max(0, avail - take);
      leftover = this.ticketCounterCash;
    } else if (key.startsWith('vc_')) {
      const c = this.enclosureCounters[key.slice(3)];
      const avail = c ? Math.max(0, Math.round(c.cash || 0)) : 0;
      if (!c || avail <= 0) return { ok: false, reason: 'empty', amount: 0 };
      take = Math.min(avail, remainingCap);
      c.cash = Math.max(0, avail - take);
      leftover = c.cash;
    } else if (key.startsWith('shop_')) {
      const s = this.shopCounters[key.slice(5)];
      const avail = s ? Math.max(0, Math.round(s.cash || 0)) : 0;
      if (!s || avail <= 0) return { ok: false, reason: 'empty', amount: 0 };
      take = Math.min(avail, remainingCap);
      s.cash = Math.max(0, avail - take);
      leftover = s.cash;
    } else if (key.startsWith('train_')) {
      const tc = this.trainCounters[key.slice(6)];
      const avail = tc ? Math.max(0, Math.round(tc.cash || 0)) : 0;
      if (!tc || avail <= 0) return { ok: false, reason: 'empty', amount: 0 };
      take = Math.min(avail, remainingCap);
      tc.cash = Math.max(0, avail - take);
      leftover = tc.cash;
    } else {
      return { ok: false, reason: 'unknown_counter', amount: 0 };
    }

    take = Math.round(take);
    this.delivery.inTransitCash += take;
    this.delivery.totalCollected = (this.delivery.totalCollected || 0) + take;
    this.delivery.countersVisited = (this.delivery.countersVisited || 0) + 1;
    if (!this.delivery.activeTask) {
      this.delivery.activeTask = {
        txId: this.generateDeliveryTxId('trip'),
        mode: 'single',
        items: [],
        startedDay: this.day,
        startedTime: this.timeOfDay
      };
    }
    this.delivery.activeTask.items.push({ key, label, amount: take, txId: cleanTx });
    this.delivery.processedTxIds.push(cleanTx);
    if (this.delivery.processedTxIds.length > 120) {
      this.delivery.processedTxIds.splice(0, this.delivery.processedTxIds.length - 120);
    }
    this.emit('deliveryPickup', {
      key,
      label,
      amount: take,
      leftover,
      inTransitCash: this.delivery.inTransitCash
    });
    this.save();
    return { ok: true, amount: take, leftover, txId: cleanTx, inTransitCash: this.delivery.inTransitCash };
  }

  // Atomic Money Storage unload -> credits exact inTransitCash to balance & growing storage pile
  completeDeliveryUnload(txId = null) {
    const tripTx = txId || this.delivery.activeTask?.txId || this.generateDeliveryTxId('unload');
    if (this.delivery.processedTxIds.includes(`unload_${tripTx}`)) {
      return { ok: false, reason: 'duplicate_unload', amount: 0 };
    }
    const amt = Math.max(0, Math.round(this.delivery.inTransitCash || 0));
    const items = Array.isArray(this.delivery.activeTask?.items) ? this.delivery.activeTask.items : [];
    const countersLabel = items.length > 0
      ? (items.length <= 2 ? items.map((i) => i.label).join(', ') : `${items[0].label} + ${items.length - 1} more`)
      : 'Money Return';

    if (amt <= 0) {
      this.delivery.activeTask = null;
      this.save();
      return { ok: false, reason: 'empty', amount: 0 };
    }

    this.delivery.inTransitCash = 0;
    this.cash += amt;
    this.totalEarned += amt;
    this.delivery.storedDeliveredCash += amt;
    this.delivery.totalDelivered += amt;
    this.delivery.completedDeliveries += 1;
    this.delivery.processedTxIds.push(`unload_${tripTx}`);
    if (this.delivery.processedTxIds.length > 120) {
      this.delivery.processedTxIds.splice(0, this.delivery.processedTxIds.length - 120);
    }

    this.delivery.history.unshift({
      txId: tripTx,
      workerName: this.delivery.workerName,
      countersLabel,
      count: items.length,
      amount: amt,
      day: this.day,
      time: this.timeOfDay
    });
    if (this.delivery.history.length > 40) this.delivery.history.length = 40;

    this.delivery.activeTask = null;
    this._logTx('delivery_unload', 'money_car', `Collected from Money Car: ${countersLabel}`, amt);
    this.emit('deliveryCompleted', { txId: tripTx, amount: amt, countersLabel, storedDeliveredCash: this.delivery.storedDeliveredCash });
    this.save();
    return { ok: true, txId: tripTx, amount: amt, countersLabel };
  }

  getTotalViewingCash() {
    let sum = 0;
    for (const c of Object.values(this.enclosureCounters)) sum += c.cash;
    for (const p of Object.values(this._pendingLoadedEnc)) sum += p.cash || 0;
    return sum;
  }

  getTotalShopCash() {
    let sum = 0;
    for (const s of Object.values(this.shopCounters)) sum += s.cash;
    for (const p of Object.values(this._pendingLoadedShop)) sum += p.cash || 0;
    return sum;
  }

  getTotalTrainCash() {
    let sum = 0;
    for (const tc of Object.values(this.trainCounters)) sum += tc.cash;
    for (const p of Object.values(this._pendingLoadedTrain)) sum += p.cash || 0;
    return sum;
  }

  getCounterCash() {
    return this.ticketCounterCash + this.getTotalViewingCash() + this.getTotalShopCash() + this.getTotalTrainCash();
  }

  // Legacy helper kept for AnimalSystem species tracking (does NOT bypass payment!)
  unlockSpecies(speciesId) {
    this.unlockedSpecies.add(speciesId);
    this.emit('unlock', speciesId);
  }

  getEnclosureCare(enclosureId) {
    if (!this.enclosureCare[enclosureId]) {
      this.enclosureCare[enclosureId] = {
        foodLevel: 88,
        waterLevel: 90,
        cleanliness: 92
      };
    }
    return this.enclosureCare[enclosureId];
  }

  getSpeciesGenderCounts(speciesId) {
    return this.speciesGenderCounts[speciesId] || { M: 0, F: 0 };
  }

  setSpeciesGenderCounts(speciesId, males, females) {
    this.speciesGenderCounts[speciesId] = { M: males, F: females };
    this.speciesCounts[speciesId] = males + females;
  }

  setSpeciesCount(speciesId, count) {
    this.speciesCounts[speciesId] = count;
    if (!this.speciesGenderCounts[speciesId]) {
      const m = Math.ceil(count / 2);
      this.speciesGenderCounts[speciesId] = { M: m, F: count - m };
    }
  }

  spendCash(amount, label = 'Purchase') {
    if (amount < 0 || this.cash < amount) return false;
    this.cash -= amount;
    this.totalSpent += amount;
    this._logTx('expense', 'care', label, -amount);
    this.emit('cash', { amount: -amount, reason: label });
    this.save();
    return true;
  }

  feedEnclosure(enclosureId = 'rabbit') {
    this.getEnclosureCare(enclosureId).foodLevel = 100;
    this.emit('care', { type: 'feed', enclosureId });
  }

  refillEnclosureWater(enclosureId = 'rabbit') {
    this.getEnclosureCare(enclosureId).waterLevel = 100;
    this.emit('care', { type: 'water', enclosureId });
  }

  cleanEnclosure(enclosureId = 'rabbit') {
    this.getEnclosureCare(enclosureId).cleanliness = 100;
    this.emit('care', { type: 'clean', enclosureId });
  }

  feedRabbits() {
    this.feedEnclosure('rabbit');
  }

  refillRabbitWater() {
    this.refillEnclosureWater('rabbit');
  }

  cleanRabbitEnclosure() {
    this.cleanEnclosure('rabbit');
  }

  setSimSpeed(speed) {
    this.simSpeed = speed;
    this.emit('simSpeed', speed);
  }

  advanceTime(dt, rabbitCount = 4) {
    if (this.simSpeed === 0) return;
    const simDt = dt * this.simSpeed;
    const prev = this.timeOfDay;
    this.timeOfDay += simDt * 0.035;
    if (this.timeOfDay >= 16.5) {
      this.timeOfDay = 8.5;
      this.day += 1;
      this.enteredToday = 0;
      this.exitedToday = 0;
    }

    const factor = Math.max(1, rabbitCount * 0.25);
    this.rabbitCare.foodLevel = Math.max(15, this.rabbitCare.foodLevel - simDt * 0.16 * factor);
    this.rabbitCare.waterLevel = Math.max(15, this.rabbitCare.waterLevel - simDt * 0.15 * factor);
    this.rabbitCare.cleanliness = Math.max(20, this.rabbitCare.cleanliness - simDt * 0.14 * factor);

    for (const [eid, care] of Object.entries(this.enclosureCare)) {
      if (eid === 'rabbit') continue;
      if (!this.isEnclosureUnlocked(eid)) continue;
      if ((this.speciesCounts[eid] || 0) <= 0) continue;
      care.foodLevel = Math.max(25, care.foodLevel - simDt * 0.1);
      care.waterLevel = Math.max(25, care.waterLevel - simDt * 0.09);
      care.cleanliness = Math.max(30, care.cleanliness - simDt * 0.08);
    }

    if (Math.floor(prev * 10) !== Math.floor(this.timeOfDay * 10)) {
      this.emit('time', this.timeOfDay);
    }
  }

  // === Full Save / Load Persistence (localStorage) ===
  serialize() {
    const encData = { ...this._pendingLoadedEnc };
    for (const [id, c] of Object.entries(this.enclosureCounters)) {
      encData[id] = { cash: c.cash, ticketsSold: c.ticketsSold };
    }
    const shopData = { ...this._pendingLoadedShop };
    for (const [id, s] of Object.entries(this.shopCounters)) {
      shopData[id] = { cash: s.cash, salesCount: s.salesCount };
    }
    const trainData = { ...this._pendingLoadedTrain };
    for (const [id, tc] of Object.entries(this.trainCounters)) {
      trainData[id] = { cash: tc.cash, ticketsSold: tc.ticketsSold };
    }
    return {
      version: 1,
      initialBalance: this.initialBalance || STARTING_BALANCE,
      initial150kApplied: true,
      setExact150kApplied: true,
      resetLocksToStarterApplied: true,
      cash: Math.max(0, Math.round(this.cash)),
      totalEarned: Math.max(0, Math.round(this.totalEarned)),
      totalSpent: Math.max(0, Math.round(this.totalSpent)),
      purchasePrices: { ...(this.purchasePrices || {}) },
      hiredCounterMen: Array.from(this.hiredCounterMen),
      ticketCounterCash: Math.max(0, Math.round(this.ticketCounterCash)),
      totalTicketsSold: Math.max(0, Math.round(this.totalTicketsSold)),
      day: Math.max(1, Math.round(this.day)),
      timeOfDay: this.timeOfDay,
      enteredToday: Math.max(0, Math.round(this.enteredToday)),
      exitedToday: Math.max(0, Math.round(this.exitedToday)),
      unlockedZones: Array.from(this.unlockedZones),
      unlockedEnclosures: Array.from(this.unlockedEnclosures),
      unlockedShops: Array.from(this.unlockedShops),
      unlockedTrains: Array.from(this.unlockedTrains),
      colorStates: {
        tier1Complete: this.isTier1Complete(),
        unlockedEnclosures: Array.from(this.unlockedEnclosures),
        unlockedShops: Array.from(this.unlockedShops),
        unlockedTrains: Array.from(this.unlockedTrains)
      },
      customerAccess: {
        tier1Open: this.isTier1Complete()
      },
      enclosureCounters: encData,
      shopCounters: shopData,
      trainCounters: trainData,
      trainState: { ...(this.trainState || {}) },
      speciesGenderCounts: this.speciesGenderCounts,
      enclosureCare: this.enclosureCare,
      delivery: {
        hired: Boolean(this.delivery.hired),
        workerName: this.delivery.workerName || DELIVERY_STAFF_ROSTER[0],
        assignedVan: this.delivery.assignedVan || DEFAULT_DELIVERY_VAN,
        salary: DELIVERY_MAN_SALARY,
        completedDeliveries: Math.max(0, Math.round(this.delivery.completedDeliveries || 0)),
        countersVisited: Math.max(0, Math.round(this.delivery.countersVisited || 0)),
        totalCollected: Math.max(0, Math.round(this.delivery.totalCollected || 0)),
        totalDelivered: Math.max(0, Math.round(this.delivery.totalDelivered || 0)),
        inTransitCash: Math.max(0, Math.round(this.delivery.inTransitCash || 0)),
        storedDeliveredCash: Math.max(0, Math.round(this.delivery.storedDeliveredCash || 0)),
        vehiclePose: this.delivery.vehiclePose || null,
        activeTask: this.delivery.activeTask || null,
        history: Array.isArray(this.delivery.history) ? this.delivery.history.slice(0, 40) : [],
        processedTxIds: Array.isArray(this.delivery.processedTxIds) ? this.delivery.processedTxIds.slice(-120) : []
      },
      transactions: this.transactions.slice(0, 200)
    };
  }

  save() {
    const store = getStorage();
    if (!store) return false;
    try {
      store.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.serialize()));
      return true;
    } catch {
      return false;
    }
  }

  load() {
    const store = getStorage();
    if (!store) return false;
    try {
      const raw = store.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d || d.version !== 1) return false;

      // Set EVERY player (fresh & existing pre-migration saves) to exact ₹1,50,000 ONCE;
      // future earnings & spending after this migration persist normally across reloads!
      this.initialBalance = STARTING_BALANCE;
      const needsExact150kMigration = !d.setExact150kApplied;
      this.cash = needsExact150kMigration
        ? STARTING_BALANCE
        : Math.max(0, Math.round(Number(d.cash) || 0));
      this.purchasePrices = d.purchasePrices && typeof d.purchasePrices === 'object' ? { ...d.purchasePrices } : {};
      this.totalEarned = Math.max(0, Math.round(Number(d.totalEarned) || 0));
      this.totalSpent = Math.max(0, Math.round(Number(d.totalSpent) || 0));
      this.hiredCounterMen = new Set(Array.isArray(d.hiredCounterMen) ? d.hiredCounterMen : []);
      this.ticketCounterCash = Math.max(0, Math.round(Number(d.ticketCounterCash) || 0));
      this.totalTicketsSold = Math.max(0, Math.round(Number(d.totalTicketsSold) || 0));
      this.day = Math.max(1, Math.round(Number(d.day) || 1));
      this.timeOfDay = Math.min(16.4, Math.max(8.5, Number(d.timeOfDay) || 10.25));
      this.enteredToday = Math.max(0, Math.round(Number(d.enteredToday) || 0));
      this.exitedToday = Math.max(0, Math.round(Number(d.exitedToday) || 0));

      // One-time relock: lock ALL shops, cages, aquariums, trains & expansion zones except Rabbit + Gift Shop (entrance shop)
      // New purchases unlocked AFTER this migration persist normally across reloads!
      const needsRelock = !d.resetLocksToStarterApplied;
      if (needsRelock) {
        this.unlockedZones = new Set([STARTER_ZONE_ID]);
        this.unlockedEnclosures = new Set([STARTER_ENCLOSURE_ID]);
        this.unlockedShops = new Set([STARTER_SHOP_ID]);
        this.unlockedTrains = new Set();
        this.unlockedSpecies = new Set([STARTER_ENCLOSURE_ID]);
        this.hiredCounterMen = new Set(
          Array.from(this.hiredCounterMen).filter(
            (id) => id === 'main_entry' || id === `vc_${STARTER_ENCLOSURE_ID}` || id === `shop_${STARTER_SHOP_ID}`
          )
        );
        const keptPrices = {};
        for (const [k, v] of Object.entries(this.purchasePrices)) {
          if (k === `enc:${STARTER_ENCLOSURE_ID}` || k === `shop:${STARTER_SHOP_ID}`) keptPrices[k] = v;
        }
        this.purchasePrices = keptPrices;
      } else {
        this.unlockedZones = new Set([STARTER_ZONE_ID, ...(Array.isArray(d.unlockedZones) ? d.unlockedZones : [])]);
        this.unlockedEnclosures = new Set([STARTER_ENCLOSURE_ID, ...(Array.isArray(d.unlockedEnclosures) ? d.unlockedEnclosures : [])]);
        this.unlockedShops = new Set([STARTER_SHOP_ID, ...(Array.isArray(d.unlockedShops) ? d.unlockedShops : [])]);
        this.unlockedTrains = new Set(Array.isArray(d.unlockedTrains) ? d.unlockedTrains : []);
        this.unlockedSpecies = new Set(this.unlockedEnclosures);
      }

      this._pendingLoadedEnc = d.enclosureCounters && typeof d.enclosureCounters === 'object' ? { ...d.enclosureCounters } : {};
      this._pendingLoadedShop = d.shopCounters && typeof d.shopCounters === 'object' ? { ...d.shopCounters } : {};
      this._pendingLoadedTrain = d.trainCounters && typeof d.trainCounters === 'object' ? { ...d.trainCounters } : {};
      this.trainState = d.trainState && typeof d.trainState === 'object' ? { ...d.trainState } : {};
      if (needsRelock) {
        for (const id of Object.keys(this._pendingLoadedEnc)) {
          if (id !== STARTER_ENCLOSURE_ID) delete this._pendingLoadedEnc[id];
        }
        for (const id of Object.keys(this._pendingLoadedShop)) {
          if (id !== STARTER_SHOP_ID) delete this._pendingLoadedShop[id];
        }
        this._pendingLoadedTrain = {};
      }

      if (d.speciesGenderCounts && typeof d.speciesGenderCounts === 'object') {
        const src = d.speciesGenderCounts;
        this.speciesGenderCounts = needsRelock
          ? { [STARTER_ENCLOSURE_ID]: src[STARTER_ENCLOSURE_ID] || { M: 2, F: 2 } }
          : { ...src };
        this.speciesCounts = {};
        for (const [sp, gc] of Object.entries(this.speciesGenderCounts)) {
          this.speciesCounts[sp] = (gc?.M || 0) + (gc?.F || 0);
        }
      }
      if (d.enclosureCare && typeof d.enclosureCare === 'object') {
        this.enclosureCare = { ...this.enclosureCare, ...d.enclosureCare };
        if (this.enclosureCare.rabbit) this.rabbitCare = this.enclosureCare.rabbit;
      }
      if (d.delivery && typeof d.delivery === 'object') {
        const dv = d.delivery;
        this.delivery = {
          hired: Boolean(dv.hired),
          workerName: dv.workerName || DELIVERY_STAFF_ROSTER[0],
          assignedVan: dv.assignedVan || DEFAULT_DELIVERY_VAN,
          salary: DELIVERY_MAN_SALARY,
          completedDeliveries: Math.max(0, Math.round(Number(dv.completedDeliveries) || 0)),
          countersVisited: Math.max(0, Math.round(Number(dv.countersVisited) || 0)),
          totalCollected: Math.max(0, Math.round(Number(dv.totalCollected) || Number(dv.totalDelivered) || 0)),
          totalDelivered: Math.max(0, Math.round(Number(dv.totalDelivered) || 0)),
          inTransitCash: Math.max(0, Math.round(Number(dv.inTransitCash) || 0)),
          storedDeliveredCash: Math.max(0, Math.round(Number(dv.storedDeliveredCash) || 0)),
          vehiclePose: dv.vehiclePose && typeof dv.vehiclePose === 'object' ? dv.vehiclePose : null,
          activeTask: dv.activeTask && typeof dv.activeTask === 'object' ? dv.activeTask : null,
          history: Array.isArray(dv.history) ? dv.history.slice(0, 40) : [],
          processedTxIds: Array.isArray(dv.processedTxIds) ? dv.processedTxIds.slice(-120) : []
        };
      }
      this.transactions = Array.isArray(d.transactions) ? d.transactions.slice(0, 200) : [];
      if (needsExact150kMigration || needsRelock) {
        this.save();
      }
      return true;
    } catch {
      return false;
    }
  }

  resetSave() {
    const store = getStorage();
    if (store) {
      try { store.removeItem(SAVE_STORAGE_KEY); } catch {}
    }
    this.resetDefaults();
    this.hasSavedProgress = false;
    this.emit('reset', null);
  }
}
