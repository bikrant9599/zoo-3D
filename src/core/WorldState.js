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

    // 3B. Separate Sightseeing Train Station Ticket Counters (never auto-transferred!)
    this.trainCounters = {};

    // 4. Unlocked Species & Male/Female Population Tracking (only Rabbit unlocked initially: 2M + 2F = 4!)
    this.unlockedSpecies = new Set(['rabbit']);
    this.speciesCounts = { rabbit: 4 };
    this.speciesGenderCounts = {
      rabbit: { M: 2, F: 2 }
    };

    this.day = 1;
    this.timeOfDay = 10.25; // 0..24 hours
    this.simSpeed = 1;
    this.rating = 4.8;
    this.totalTicketsSold = 0;

    // Per-Enclosure Care Metrics (0..100); rabbitCare kept as live reference for existing handlers
    this.rabbitCare = {
      foodLevel: 76,
      waterLevel: 78,
      cleanliness: 82
    };
    this.enclosureCare = {
      rabbit: this.rabbitCare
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

  // Separate Train Station Ticket Counters (strictly isolated from Entry, Viewing & Shop cash!)
  registerTrainCounter(station) {
    if (!station) return null;
    if (!this.trainCounters[station.id]) {
      this.trainCounters[station.id] = {
        id: station.id,
        name: station.name,
        shortName: station.shortName,
        ticketPrice: station.ticketPrice || 60,
        cash: 0,
        ticketsSold: 0
      };
    }
    return this.trainCounters[station.id];
  }

  recordTrainTicketPayment(stationId) {
    const tc = this.trainCounters[stationId];
    if (!tc) return 0;
    tc.cash += tc.ticketPrice;
    tc.ticketsSold += 1;
    this.emit('pendingCash', { source: `train_${stationId}`, amount: tc.ticketPrice });
    return tc.ticketPrice;
  }

  collectTrainCounter(stationId) {
    const tc = this.trainCounters[stationId];
    if (!tc || tc.cash <= 0) return 0;
    const amt = tc.cash;
    tc.cash = 0;
    this.cash += amt;
    this.emit('collect', { source: `train_${stationId}`, amount: amt });
    return amt;
  }

  getTotalTrainCash() {
    let sum = 0;
    for (const tc of Object.values(this.trainCounters)) {
      sum += tc.cash;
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
    return this.ticketCounterCash + this.getTotalViewingCash() + this.getTotalShopCash() + this.getTotalTrainCash();
  }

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
    const total = males + females;
    this.speciesCounts[speciesId] = total;
    if (total > 0) this.unlockedSpecies.add(speciesId);
  }

  setSpeciesCount(speciesId, count) {
    this.speciesCounts[speciesId] = count;
    if (!this.speciesGenderCounts[speciesId]) {
      const m = Math.ceil(count / 2);
      this.speciesGenderCounts[speciesId] = { M: m, F: count - m };
    }
    if (count > 0) this.unlockedSpecies.add(speciesId);
  }

  spendCash(amount) {
    if (this.cash < amount) return false;
    this.cash -= amount;
    this.emit('cash', { amount: -amount, reason: 'purchase' });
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
    // Daytime-only clock (8:30 AM -> 4:30 PM -> next Day 8:30 AM; zero nighttime!)
    if (this.timeOfDay >= 16.5) {
      this.timeOfDay = 8.5;
      this.day += 1;
    }

    const factor = Math.max(1, rabbitCount * 0.25);
    this.rabbitCare.foodLevel = Math.max(15, this.rabbitCare.foodLevel - simDt * 0.16 * factor);
    this.rabbitCare.waterLevel = Math.max(15, this.rabbitCare.waterLevel - simDt * 0.15 * factor);
    this.rabbitCare.cleanliness = Math.max(20, this.rabbitCare.cleanliness - simDt * 0.14 * factor);

    for (const [eid, care] of Object.entries(this.enclosureCare)) {
      if (eid === 'rabbit') continue;
      if ((this.speciesCounts[eid] || 0) <= 0) continue;
      care.foodLevel = Math.max(25, care.foodLevel - simDt * 0.1);
      care.waterLevel = Math.max(25, care.waterLevel - simDt * 0.09);
      care.cleanliness = Math.max(30, care.cleanliness - simDt * 0.08);
    }

    if (Math.floor(prev * 10) !== Math.floor(this.timeOfDay * 10)) {
      this.emit('time', this.timeOfDay);
    }
  }
}
