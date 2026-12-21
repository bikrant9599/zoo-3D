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

  getGenderCounts(spec) {
    return spec.aquatic
      ? this.aquariumSystem.getGenderCountsBySpecies(spec.id)
      : this.animalSystem.getGenderCountsBySpecies(spec.id);
  }

  getSpeciesCount(spec) {
    const g = this.getGenderCounts(spec);
    return g.M + g.F;
  }

  render() {
    if (!this.isOpen || !this.gridEl) return;

    const totalSpeciesUnlocked = ANIMAL_SPECS.filter((s) => this.getSpeciesCount(s) > 0).length;
    const totalAnimals = this.animalSystem.animals.length + this.aquariumSystem.getTotalCount();
    if (this.summaryEl) {
      this.summaryEl.innerHTML = `Dedicated Habitats: <b>${totalSpeciesUnlocked} / ${ANIMAL_SPECS.length}</b> • Total Animals: <b>${totalAnimals}</b> • Balance: <b class="cash">₹${this.worldState.cash.toLocaleString()}</b>`;
    }

    const filtered = this.activeCategory === 'All'
      ? ANIMAL_SPECS
      : ANIMAL_SPECS.filter((s) => s.category === this.activeCategory);

    this.gridEl.innerHTML = '';
    for (const spec of filtered) {
      const enc = ENCLOSURE_SPECS.find((e) => e.id === spec.enclosureId);
      const genders = this.getGenderCounts(spec);
      const count = genders.M + genders.F;
      const maxCap = spec.maxCapacity || 8;
      const isFull = count >= maxCap;
      const unlocked = count > 0 || this.worldState.unlockedSpecies.has(spec.id);
      const canAfford = this.worldState.cash >= spec.cost;
      const care = this.worldState.getEnclosureCare(enc ? enc.id : spec.id);

      const feeding = Math.round(care.foodLevel);
      const condition = Math.round(care.cleanliness);
      const health = count > 0 ? Math.min(100, Math.round(76 + care.foodLevel * 0.14 + care.waterLevel * 0.10)) : 100;
      const pairBonus = genders.M > 0 && genders.F > 0 ? 6 : 0;
      const happy = count > 0 ? Math.min(100, Math.round(74 + care.cleanliness * 0.14 + care.foodLevel * 0.06 + pairBonus)) : 100;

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
          <div>Enclosure: <b>${enc ? enc.name : spec.biome}</b> (1 Species Only)</div>
          <div>Diet: <b>${spec.diet}</b> • Fee: <b>₹${enc?.viewingFee || 60}</b></div>
        </div>
        <div class="ac-genders">
          <span class="g-pill male">♂ Males: <b>${genders.M}</b></span>
          <span class="g-pill female">♀ Females: <b>${genders.F}</b></span>
          <span class="g-pill total ${isFull ? 'full' : ''}">Pop: <b>${count}/${maxCap}</b></span>
        </div>
        <div class="ac-stats">
          <span>❤️ Health: <b>${count > 0 ? `${health}%` : '—'}</b></span>
          <span>😊 Happy: <b>${count > 0 ? `${happy}%` : '—'}</b></span>
          <span>🥗 Food: <b>${count > 0 ? `${feeding}%` : 'Ready'}</b></span>
          <span>🏡 Habitat: <b>${count > 0 ? `${condition}%` : 'Clean'}</b></span>
        </div>
        <div class="ac-actions">
          <button class="ac-buy-btn male" ${!canAfford || isFull ? 'disabled' : ''}>
            ${isFull ? 'Full' : unlocked ? `+♂ Male` : `♂ Male`} • ₹${spec.cost.toLocaleString()}
          </button>
          <button class="ac-buy-btn female" ${!canAfford || isFull ? 'disabled' : ''}>
            ${isFull ? 'Full' : unlocked ? `+♀ Female` : `♀ Female`} • ₹${spec.cost.toLocaleString()}
          </button>
          <button class="ac-view-btn" title="Focus Camera on ${enc ? enc.name : spec.name}">View</button>
        </div>
      `;

      const buyMaleBtn = card.querySelector('.ac-buy-btn.male');
      buyMaleBtn?.addEventListener('click', () => {
        this.onBuySpecies(spec, 'M');
        this.render();
      });

      const buyFemaleBtn = card.querySelector('.ac-buy-btn.female');
      buyFemaleBtn?.addEventListener('click', () => {
        this.onBuySpecies(spec, 'F');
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
