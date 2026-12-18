export class WorldState {
  constructor() {
    this.cash = 25000;
    this.ticketPrice = 100;

    // Money is ONLY paid at the official Ticket Counter and stays there until collected manually!
    this.ticketCounterCash = 0;

    this.day = 1;
    this.timeOfDay = 10.25; // 0..24 hours
    this.simSpeed = 1;      // 0 = paused, 1 = normal, 3 = fast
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

  getCounterCash() {
    return this.ticketCounterCash;
  }

  recordTicketPayment(amount = this.ticketPrice) {
    this.ticketCounterCash += amount;
    this.totalTicketsSold += 1;
    this.emit('pendingCash', { source: 'ticket', amount });
  }

  collectTicketCounter() {
    const amt = this.ticketCounterCash;
    if (amt <= 0) return 0;
    this.ticketCounterCash = 0;
    this.cash += amt;
    this.emit('collect', { source: 'ticket', amount: amt });
    return amt;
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
    this.timeOfDay += simDt * 0.055;
    if (this.timeOfDay >= 24) {
      this.timeOfDay -= 24;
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
