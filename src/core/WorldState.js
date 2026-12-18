export class WorldState {
  constructor() {
    this.cash = 24500;
    this.ticketPrice = 25;
    this.day = 1;
    this.timeOfDay = 10.25; // 0..24 hours (starts around golden late morning)
    this.simSpeed = 1;      // 0 = paused, 1 = normal, 3 = fast
    this.rating = 4.8;
    this.totalTicketsSold = 0;
    this.foodSales = 0;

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

  addCash(amount, reason = '') {
    this.cash += amount;
    this.emit('cash', { amount, reason });
  }

  spendCash(amount) {
    if (this.cash < amount) return false;
    this.cash -= amount;
    this.emit('cash', { amount: -amount, reason: 'purchase' });
    return true;
  }

  setTicketPrice(delta) {
    this.ticketPrice = Math.max(5, Math.min(80, this.ticketPrice + delta));
    // Slight rating nudge if price is high
    this.rating = Number(Math.max(3.6, Math.min(5.0, 5.0 - Math.max(0, this.ticketPrice - 25) * 0.025)).toFixed(1));
    this.emit('ticketPrice', this.ticketPrice);
  }

  setSimSpeed(speed) {
    this.simSpeed = speed;
    this.emit('simSpeed', speed);
  }

  advanceTime(dt) {
    if (this.simSpeed === 0) return;
    // 1 real second = 0.06 game hours at 1x (~6.6 minutes full 24h cycle)
    const prev = this.timeOfDay;
    this.timeOfDay += dt * 0.055 * this.simSpeed;
    if (this.timeOfDay >= 24) {
      this.timeOfDay -= 24;
      this.day += 1;
    }
    if (Math.floor(prev * 10) !== Math.floor(this.timeOfDay * 10)) {
      this.emit('time', this.timeOfDay);
    }
  }
}
