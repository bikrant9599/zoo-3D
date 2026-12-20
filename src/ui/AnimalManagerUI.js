import { ANIMAL_SPECS } from '../data/AnimalCatalog.js';
import { ENCLOSURE_SPECS } from '../zoo/ZooLayout.js';

export class AnimalManagerUI {
  constructor({ worldState, animalSystem, aquariumSystem, onBuySpecies, onFocusEnclosure }) {
    this.worldState = worldState;
    this.animalSystem = animalSystem;
    this.aquariumSystem = aquariumSystem;
    this.onBuySpecies = onBuySpecies;
    this.onFocusEnclosure = onFocusEnclosure;

    this.isOpen = false;
    this.activeCategory = 'All';

    this.panelEl = document.getElementById('animal-manager-panel');
    this.gridEl = document.getElementById('animal-grid');
    this.summaryEl = document.getElementById('animal-manager-summary');
    this.bindControls();
  }

  bindControls() {
    const toggleBtn = document.getElementById('btn-animal-manager');
    const closeBtn = document.getElementById('btn-close-animals');
    toggleBtn?.addEventListener('click', () => this.toggle());
    closeBtn?.addEventListener('click', () => this.close());

    const tabs = document.querySelectorAll('#animal-cat-tabs .cat-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        this.activeCategory = tab.dataset.cat || 'All';
        this.render();
      });
    });
  }

  toggle() {
    this.isOpen ? this.close() : this.open();
  }

  open() {
    this.isOpen = true;
    this.panelEl?.classList.remove('hidden');
    this.render();
  }

  close() {
    this.isOpen = false;
    this.panelEl?.classList.add('hidden');
  }

  getSpeciesCount(spec) {
    return spec.aquatic
      ? this.aquariumSystem.getCountBySpecies(spec.id)
      : this.animalSystem.getCountBySpecies(spec.id);
  }

  render() {
    if (!this.isOpen || !this.gridEl) return;

    const totalSpeciesUnlocked = ANIMAL_SPECS.filter((s) => this.getSpeciesCount(s) > 0).length;
    const totalAnimals = this.animalSystem.animals.length + this.aquariumSystem.getTotalCount();
    if (this.summaryEl) {
      this.summaryEl.innerHTML = `Species Unlocked: <b>${totalSpeciesUnlocked} / ${ANIMAL_SPECS.length}</b> • Total Animals: <b>${totalAnimals}</b> • Balance: <b class="cash">₹${this.worldState.cash.toLocaleString()}</b>`;
    }

    const filtered = this.activeCategory === 'All'
      ? ANIMAL_SPECS
      : ANIMAL_SPECS.filter((s) => s.category === this.activeCategory);

    this.gridEl.innerHTML = '';
    for (const spec of filtered) {
      const enc = ENCLOSURE_SPECS.find((e) => e.id === spec.enclosureId);
      const count = this.getSpeciesCount(spec);
      const unlocked = count > 0 || this.worldState.unlockedSpecies.has(spec.id);
      const canAfford = this.worldState.cash >= spec.cost;
      const health = count > 0 ? Math.round(88 + (this.worldState.rabbitCare.foodLevel * 0.12)) : 100;
      const happy = count > 0 ? Math.round(85 + (this.worldState.rabbitCare.cleanliness * 0.15)) : 100;

      const card = document.createElement('div');
      card.className = `animal-card ${count > 0 ? 'active-species' : ''}`;
      card.innerHTML = `
        <div class="ac-head">
          <div>
            <div class="ac-name">${spec.name}</div>
            <div class="ac-sci">${spec.species}</div>
          </div>
          <span class="ac-badge">${spec.category}</span>
        </div>
        <div class="ac-meta">
          <div>Habitat: <b>${enc ? enc.name : spec.biome}</b></div>
          <div>Diet: <b>${spec.diet}</b> • Fee: <b>₹${enc?.viewingFee || 60}</b></div>
          <div>Owned: <b class="${count > 0 ? 'owned-yes' : ''}">${count}</b> • Status: <b>${count > 0 ? `Healthy (${health}% HP / ${happy}% Happy)` : 'Locked'}</b></div>
        </div>
        <div class="ac-actions">
          <button class="ac-buy-btn" ${!canAfford ? 'disabled' : ''}>
            ${unlocked ? `Add ${spec.name}` : `Unlock & Buy`} • ₹${spec.cost.toLocaleString()}
          </button>
          <button class="ac-view-btn" title="View Habitat">View</button>
        </div>
      `;

      const buyBtn = card.querySelector('.ac-buy-btn');
      buyBtn?.addEventListener('click', () => {
        this.onBuySpecies(spec);
        this.render();
      });

      const viewBtn = card.querySelector('.ac-view-btn');
      viewBtn?.addEventListener('click', () => {
        if (enc) this.onFocusEnclosure(enc);
      });

      this.gridEl.appendChild(card);
    }
  }
}
