export class WorldState {
  constructor() {
    this.cash = 25000;
    this.ticketPrice = 100; // Main Zoo Entry Fee ONLY

    // 1. Main Entrance Counter Cash (Entry Fees only, never animal viewing fees!)
    this.ticketCounterCash = 0;

    // 2. Per-Enclosure Animal Viewing Counters (keyed by enclosureId for automatic future expansion)
    this.enclosureCounters = {};

    // 3. Individual Shop Cashier Counters (keyed by shopId, completely separate from Entry & Viewing!)
    this.shopCounters = {};

    // 4. Unlocked Species & Species Population Tracking (only Rabbit unlocked initially!)
    this.unlockedSpecies = new Set(['rabbit']);
    this.speciesCounts = { rabbit: 4 };

    this.day = 1;
    this.timeOfDay = 10.25; // 0..24 hours
    this.simSpeed = 1;
    this.rating = 4.8;
    this.totalTicketsSold = 0;

    // Rabbit Enclosure Care Metrics (0..100)
    this.rabbitCare = {
      foodLevel: 68,
      waterLevel: 70,
      cleanliness: 74
    };

    this.expansions = {
      west: {
        id: 'west',
        name: 'Savannah Rhino Reserve',
        species: 'White Rhinoceros',
        cost: 8500,
        unlocked: false,
        center: { x: -102, z: 54 },
        rx: 22,
        rz: 20
      },
      east: {
        id: 'east',
        name: 'Grizzly Bear Valley',
        species: 'Grizzly Bear',
        cost: 9500,
        unlocked: false,
        center: { x: 104, z: -8 },
        rx: 22,
        rz: 20
      }
    };

    this.listeners = new Set();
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

  // Register a separate viewing counter for any animal enclosure (active immediately upon animal unlock)
  registerEnclosureCounter(spec) {
    if (!spec || !spec.viewingCounter) return null;
    if (!this.enclosureCounters[spec.id]) {
      this.enclosureCounters[spec.id] = {
        id: spec.id,
        animalName: spec.shortName || spec.species,
        counterName: `${spec.shortName || spec.species} Viewing Counter`,
        viewingFee: spec.viewingFee || 50,
        cash: 0,
        ticketsSold: 0
      };
    }
    return this.enclosureCounters[spec.id];
  }

  // Main Entrance Entry Fee ONLY (never includes animal viewing fees)
  recordEntryPayment(amount = this.ticketPrice) {
    this.ticketCounterCash += amount;
    this.totalTicketsSold += 1;
    this.emit('pendingCash', { source: 'entry', amount });
  }

  // Individual Enclosure Viewing Fee ONLY (never goes to main entrance or balance automatically)
  recordViewingPayment(enclosureId) {
    const c = this.enclosureCounters[enclosureId];
    if (!c) return 0;
    c.cash += c.viewingFee;
    c.ticketsSold += 1;
    this.emit('pendingCash', { source: enclosureId, amount: c.viewingFee });
    return c.viewingFee;
  }

  collectTicketCounter() {
    const amt = this.ticketCounterCash;
    if (amt <= 0) return 0;
    this.ticketCounterCash = 0;
    this.cash += amt;
    this.emit('collect', { source: 'entry', amount: amt });
    return amt;
  }

  collectEnclosureCounter(enclosureId) {
    const c = this.enclosureCounters[enclosureId];
    if (!c || c.cash <= 0) return 0;
    const amt = c.cash;
    c.cash = 0;
    this.cash += amt;
    this.emit('collect', { source: enclosureId, amount: amt });
    return amt;
  }

  // Register an individual Shop cash register
  registerShopCounter(shop) {
    if (!shop) return null;
    if (!this.shopCounters[shop.id]) {
      this.shopCounters[shop.id] = {
        id: shop.id,
        name: shop.name,
        type: shop.type,
        itemLabel: shop.itemLabel,
        itemPrice: shop.itemPrice,
        cash: 0,
        salesCount: 0
      };
    }
    return this.shopCounters[shop.id];
  }

  recordShopPurchase(shopId) {
    const s = this.shopCounters[shopId];
    if (!s) return 0;
    s.cash += s.itemPrice;
    s.salesCount += 1;
    this.emit('pendingCash', { source: shopId, amount: s.itemPrice });
    return s.itemPrice;
  }

  collectShopCounter(shopId) {
    const s = this.shopCounters[shopId];
    if (!s || s.cash <= 0) return 0;
    const amt = s.cash;
    s.cash = 0;
    this.cash += amt;
    this.emit('collect', { source: shopId, amount: amt });
    return amt;
  }

  getTotalShopCash() {
    let sum = 0;
    for (const s of Object.values(this.shopCounters)) {
      sum += s.cash;
    }
    return sum;
  }

  getTotalViewingCash() {
    let sum = 0;
    for (const c of Object.values(this.enclosureCounters)) {
      sum += c.cash;
    }
    return sum;
  }

  getCounterCash() {
    return this.ticketCounterCash + this.getTotalViewingCash() + this.getTotalShopCash();
  }

  unlockSpecies(speciesId) {
    this.unlockedSpecies.add(speciesId);
    this.emit('unlock', speciesId);
  }

  setSpeciesCount(speciesId, count) {
    this.speciesCounts[speciesId] = count;
    if (count > 0) this.unlockedSpecies.add(speciesId);
  }

  spendCash(amount) {
    if (this.cash < amount) return false;
    this.cash -= amount;
    this.emit('cash', { amount: -amount, reason: 'purchase' });
    return true;
  }

  feedRabbits() {
    this.rabbitCare.foodLevel = 100;
    this.emit('care', 'feed');
  }

  refillRabbitWater() {
    this.rabbitCare.waterLevel = 100;
    this.emit('care', 'water');
  }

  cleanRabbitEnclosure() {
    this.rabbitCare.cleanliness = 100;
    this.emit('care', 'clean');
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
    // Daytime-only clock (8:30 AM -> 4:30 PM -> next Day 8:30 AM; zero nighttime!)
    if (this.timeOfDay >= 16.5) {
      this.timeOfDay = 8.5;
      this.day += 1;
    }

    const factor = Math.max(1, rabbitCount * 0.25);
    this.rabbitCare.foodLevel = Math.max(10, this.rabbitCare.foodLevel - simDt * 0.22 * factor);
    this.rabbitCare.waterLevel = Math.max(10, this.rabbitCare.waterLevel - simDt * 0.2 * factor);
    this.rabbitCare.cleanliness = Math.max(15, this.rabbitCare.cleanliness - simDt * 0.18 * factor);

    if (Math.floor(prev * 10) !== Math.floor(this.timeOfDay * 10)) {
      this.emit('time', this.timeOfDay);
    }
  }
}
