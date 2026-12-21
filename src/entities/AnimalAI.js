import * as THREE from 'three';
import { ENCLOSURE_SPECS, ellipseDist, getTerrainHeight } from '../zoo/ZooLayout.js';
import { ANIMAL_SPEC_MAP } from '../data/AnimalCatalog.js';
import { createAnimalModel } from './AnimalFactory.js';

const SPECIES_NAMES = {
  rabbit: ['Clover', 'Pippin', 'Daisy', 'Mochi', 'Bramble', 'Cotton', 'Hazel', 'Nutmeg', 'Maple', 'Biscuit'],
  elephant: ['Tembo', 'Kibo', 'Zuri'],
  deer: ['Willow', 'Bramble', 'Hazel', 'Rowan', 'Fern'],
  zebra: ['Stripes', 'Kora', 'Zane', 'Sora', 'Mosi'],
  lion: ['Simba', 'Nala', 'Sarabi', 'Kiara'],
  giraffe: ['Skye', 'Twiggy', 'Kaya', 'Akira'],
  tiger: ['Rajah', 'Shere', 'Tala'],
  rhino: ['Tank', 'Boulder'],
  bear: ['Kodiak', 'Timber'],
  panda: ['Bao', 'Mei'],
  fox: ['Rusty', 'Vixen'],
  wolf: ['Timber', 'Luna'],
  monkey: ['Milo', 'Coco'],
  gorilla: ['Kong', 'Bantu'],
  hippo: ['Moto', 'Puddles'],
  kangaroo: ['Boomer', 'Ruby'],
  camel: ['Sahara', 'Dune'],
  horse: ['Spirit', 'Blaze'],
  cheetah: ['Dash', 'Sable'],
  peacock: ['Indra', 'Azure'],
  parrot: ['Rio', 'Mango'],
  flamingo: ['Coral', 'Rosie'],
  ostrich: ['Zoom', 'Feather'],
  penguin: ['Pingu', 'Waddles'],
  eagle: ['Talon', 'Sky'],
  owl: ['Hoot', 'Athena'],
  swan: ['Odette', 'Grace'],
  duck: ['Quackers', 'Puddle'],
  toucan: ['Toco', 'Tiki'],
  crocodile: ['Snapper', 'Nile'],
  alligator: ['Gator', 'Swamp'],
  turtle: ['Shelly', 'Splash'],
  tortoise: ['Darwin', 'Tank'],
  iguana: ['Spike', 'Verde'],
  python: ['Slinky', 'Burma'],
  cobra: ['Viper', 'Raja']
};

export class AnimalSystem {
  constructor(scene, textures, enclosureSystem, collisionWorld) {
    this.scene = scene;
    this.textures = textures;
    this.enclosureSystem = enclosureSystem;
    this.collisionWorld = collisionWorld;
    this.animals = [];
    this.pickables = [];

    // Only spawn initially unlocked species (Rabbit x4 at start: 2 Males + 2 Females!)
    for (const spec of ENCLOSURE_SPECS) {
      if (spec.active !== false && spec.animalCount > 0) {
        for (let i = 0; i < spec.animalCount; i++) {
          this.spawnSingleAnimal(spec, i, null, null, spec.id, i % 2 === 0 ? 'M' : 'F');
        }
      }
    }
  }

  spawnSingleAnimal(spec, variantIdx = null, customX = null, customZ = null, speciesId = null, gender = null) {
    const actualSpeciesId = speciesId || spec.id;
    // STRICT RULE: Only ONE species per enclosure! Never mix different species!
    if (actualSpeciesId !== spec.id) return null;

    const catSpec = ANIMAL_SPEC_MAP[actualSpeciesId];
    if (catSpec?.maxCapacity && this.getCountBySpecies(actualSpeciesId) >= catSpec.maxCapacity) {
      return null;
    }

    const counts = this.getGenderCountsBySpecies(actualSpeciesId);
    const actualGender = gender === 'M' || gender === 'F' ? gender : (counts.M <= counts.F ? 'M' : 'F');

    const names = SPECIES_NAMES[actualSpeciesId] || ['Wildlife'];
    const idx = variantIdx !== null ? variantIdx : this.animals.length;
    const model = createAnimalModel(actualSpeciesId, this.textures, idx, actualGender);

    const isSwimmer =
      actualSpeciesId === 'penguin' ||
      actualSpeciesId === 'duck' ||
      actualSpeciesId === 'swan' ||
      actualSpeciesId === 'crocodile' ||
      actualSpeciesId === 'alligator' ||
      actualSpeciesId === 'turtle' ||
      actualSpeciesId === 'hippo';

    let x = customX ?? spec.center.x;
    let z = customZ ?? spec.center.z;
    if (customX === null || customZ === null) {
      for (let attempt = 0; attempt < 25; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.16 + Math.random() * 0.56;
        const tx = spec.center.x + Math.cos(ang) * spec.rx * rad;
        const tz = spec.center.z + Math.sin(ang) * spec.rz * rad;
        if (!isSwimmer && spec.waterHole && ellipseDist(tx, tz, spec.waterHole.x, spec.waterHole.z, spec.waterHole.rx * 1.1, spec.waterHole.rz * 1.1) < 1) {
          continue;
        }
        if (spec.id === 'rabbit' && (Math.hypot(tx - 21.8, tz - (-66.6)) < 2.4 || Math.hypot(tx - 30.8, tz - (-66.2)) < 2.0 || Math.hypot(tx - 28.2, tz - (-60.4)) < 1.2)) {
          continue;
        }
        x = tx;
        z = tz;
        break;
      }
    }
    if (this.collisionWorld) {
      const safe = this.collisionWorld.resolveAnimal(x, z, 0.4, spec, false);
      x = safe.x;
      z = safe.z;
    }

    const yaw = Math.random() * Math.PI * 2;
    model.root.position.set(x, getTerrainHeight(x, z), z);
    model.root.rotation.y = yaw;
    this.scene.add(model.root);

    const isRabbit = actualSpeciesId === 'rabbit';
    const initStates = isRabbit
      ? ['hopping', 'eating', 'sitting', 'walking']
      : ['walking', 'eating', 'idle_look', 'sleeping'];

    const radiusMap = {
      elephant: 1.45,
      rhino: 1.1,
      hippo: 1.15,
      giraffe: 0.95,
      lion: 0.78,
      tiger: 0.78,
      bear: 0.85,
      panda: 0.75,
      gorilla: 0.78,
      crocodile: 0.82,
      alligator: 0.82
    };

    const animal = {
      id: `${actualSpeciesId}_${actualGender}_${idx}_${Date.now().toString(36)}`,
      speciesId: actualSpeciesId,
      gender: actualGender,
      name: `${names[idx % names.length]} (${actualGender === 'M' ? '♂' : '♀'})`,
      colliderRadius: radiusMap[actualSpeciesId] || (isRabbit ? 0.36 : catSpec?.category === 'Birds' ? 0.38 : 0.62),
      skipDynamicCollision: false,
      species: catSpec ? catSpec.species : spec.species,
      enclosure: spec,
      model,
      x,
      z,
      yaw,
      targetX: x,
      targetZ: z,
      socialPartner: null,
      state: idx === 0 ? (isRabbit ? 'hopping' : 'walking') : initStates[idx % initStates.length],
      stateTimer: 1.5 + Math.random() * 4.5,
      walkPhase: Math.random() * Math.PI * 2,
      blinkTimer: 1 + Math.random() * 4,
      sitBlend: 0,
      flightBlend: 0,
      baseSpeed: catSpec?.speed || (isRabbit ? 2.2 : 2.0),
      speed: catSpec?.speed || (isRabbit ? 2.2 : 2.0),
      isSwimmer,
      energy: 78 + Math.random() * 20,
      hunger: 74 + Math.random() * 24,
      sleepBlend: 0
    };

    if (animal.state === 'hopping' || animal.state === 'walking') {
      this.pickNextTarget(animal, 'walking');
    }

    model.root.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.clickType = 'animal';
        obj.userData.animalRef = animal;
        this.pickables.push(obj);
      }
    });

    this.animals.push(animal);
    return animal;
  }

  getCountBySpecies(speciesId) {
    let n = 0;
    for (const a of this.animals) {
      if (a.speciesId === speciesId) n++;
    }
    return n;
  }

  getGenderCountsBySpecies(speciesId) {
    let M = 0;
    let F = 0;
    for (const a of this.animals) {
      if (a.speciesId === speciesId) {
        if (a.gender === 'F') F++;
        else M++;
      }
    }
    return { M, F };
  }

  findSameSpeciesPartner(animal) {
    let best = null;
    let bestD = 5.5;
    for (const other of this.animals) {
      if (other === animal || other.enclosure !== animal.enclosure || other.speciesId !== animal.speciesId) continue;
      if (other.state === 'sleeping') continue;
      const d = Math.hypot(other.x - animal.x, other.z - animal.z);
      if (d > 0.6 && d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  getRabbits() {
    return this.animals.filter((a) => a.speciesId === 'rabbit');
  }

  pickNextTarget(animal, mode) {
    const enc = animal.enclosure;
    const bowl = this.enclosureSystem.waterBowls?.get(enc.id);
    if (mode === 'drinking' && bowl) {
      const ang = Math.random() * Math.PI * 2;
      animal.targetX = bowl.x + Math.cos(ang) * 1.05;
      animal.targetZ = bowl.z + Math.sin(ang) * 1.05;
      return;
    }
    if (mode === 'drinking' && enc.waterHole) {
      const ang = Math.random() * Math.PI * 2;
      animal.targetX = enc.waterHole.x + Math.cos(ang) * (enc.waterHole.rx * 1.05);
      animal.targetZ = enc.waterHole.z + Math.sin(ang) * (enc.waterHole.rz * 1.05);
      return;
    }
    if (mode === 'eating') {
      const spots = this.enclosureSystem.feedSpots.get(enc.id);
      if (spots && spots.length > 0) {
        const sp = spots[Math.floor(Math.random() * spots.length)];
        const spread = enc.id === 'rabbit' ? 1.4 : 2.5;
        animal.targetX = sp.x + (Math.random() - 0.5) * spread;
        animal.targetZ = sp.z + (Math.random() - 0.5) * spread;
        return;
      }
    }
    // General roam inside safe inner 76% of enclosure (randomly changing direction)
    for (let k = 0; k < 15; k++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.15 + Math.random() * 0.62;
      const tx = enc.center.x + Math.cos(ang) * enc.rx * rad;
      const tz = enc.center.z + Math.sin(ang) * enc.rz * rad;
      if (!animal.isSwimmer && enc.waterHole && ellipseDist(tx, tz, enc.waterHole.x, enc.waterHole.z, enc.waterHole.rx * 1.05, enc.waterHole.rz * 1.05) < 1) {
        continue;
      }
      animal.targetX = tx;
      animal.targetZ = tz;
      return;
    }
  }

  update(dt, timeOfDay, focusPos = null) {
    const isNight = timeOfDay < 5.5 || timeOfDay > 20.5;
    this._animTick = ((this._animTick || 0) + 1) | 0;
    const fx = focusPos ? focusPos.x : 0;
    const fz = focusPos ? focusPos.z : 0;

    for (const a of this.animals) {
      a.stateTimer -= dt;

      if (a.stateTimer <= 0) {
        a.socialPartner = null;
        const isRabbit = a.enclosure.id === 'rabbit';
        const isFlyer = a.speciesId === 'parrot' || a.speciesId === 'eagle' || a.speciesId === 'owl' || a.speciesId === 'toucan' || a.speciesId === 'duck' || a.speciesId === 'swan';
        const hasDrink = Boolean(a.enclosure.waterHole || this.enclosureSystem.waterBowls?.get(a.enclosure.id));
        const r = Math.random();
        if (isNight && r < 0.62) {
          a.state = 'sleeping';
          a.stateTimer = 8 + Math.random() * 10;
        } else if (isRabbit || a.speciesId === 'kangaroo') {
          if (r < 0.34) {
            a.state = 'hopping';
            a.speed = a.baseSpeed * 1.3;
            this.pickNextTarget(a, 'walking');
            a.stateTimer = 3.2 + Math.random() * 3.5;
          } else if (r < 0.52) {
            a.state = 'walking';
            a.speed = a.baseSpeed * 0.8;
            this.pickNextTarget(a, 'walking');
            a.stateTimer = 3.2 + Math.random() * 3.5;
          } else if (r < 0.66) {
            a.state = 'moving_to_eat';
            a.speed = a.baseSpeed;
            this.pickNextTarget(a, 'eating');
            a.stateTimer = 7;
          } else if (r < 0.78 && hasDrink) {
            a.state = 'moving_to_drink';
            a.speed = a.baseSpeed;
            this.pickNextTarget(a, 'drinking');
            a.stateTimer = 7;
          } else if (r < 0.88) {
            const partner = this.findSameSpeciesPartner(a);
            if (partner) {
              a.state = 'socializing';
              a.socialPartner = partner;
              a.stateTimer = 3.0 + Math.random() * 2.5;
            } else {
              a.state = 'sitting';
              a.stateTimer = 2.5 + Math.random() * 3.0;
            }
          } else {
            a.state = 'sleeping';
            a.stateTimer = 4.5 + Math.random() * 4.5;
          }
        } else if (isFlyer && r < 0.24) {
          a.state = 'flying';
          a.speed = a.baseSpeed * 1.55;
          this.pickNextTarget(a, 'walking');
          a.stateTimer = 3.5 + Math.random() * 2.8;
        } else if (r < 0.44) {
          a.state = 'walking';
          const isSprinter = (a.speciesId === 'lion' || a.speciesId === 'tiger' || a.speciesId === 'cheetah' || a.speciesId === 'horse' || a.speciesId === 'ostrich' || a.speciesId === 'wolf') && Math.random() < 0.35;
          a.speed = isSprinter ? a.baseSpeed * 1.55 : a.baseSpeed;
          this.pickNextTarget(a, 'walking');
          a.stateTimer = 5 + Math.random() * 6;
        } else if (r < 0.64) {
          a.state = 'moving_to_eat';
          a.speed = a.baseSpeed;
          this.pickNextTarget(a, 'eating');
          a.stateTimer = 9;
        } else if (r < 0.78 && hasDrink) {
          a.state = 'moving_to_drink';
          a.speed = a.baseSpeed;
          this.pickNextTarget(a, 'drinking');
          a.stateTimer = 9;
        } else if (r < 0.88) {
          const partner = this.findSameSpeciesPartner(a);
          if (partner) {
            a.state = 'socializing';
            a.socialPartner = partner;
            a.stateTimer = 3.2 + Math.random() * 2.5;
          } else {
            a.state = 'idle_look';
            a.stateTimer = 3.5 + Math.random() * 4;
          }
        } else {
          a.state = 'sleeping';
          a.stateTimer = 5 + Math.random() * 6;
        }
      }

      if (a.state === 'socializing' && a.socialPartner) {
        const faceYaw = Math.atan2(a.socialPartner.x - a.x, a.socialPartner.z - a.z);
        const diff = Math.atan2(Math.sin(faceYaw - a.yaw), Math.cos(faceYaw - a.yaw));
        a.yaw += diff * Math.min(1, dt * 5.0);
      }

      const isMoving = a.state === 'walking' || a.state === 'hopping' || a.state === 'flying' || a.state === 'moving_to_eat' || a.state === 'moving_to_drink';
      if (isMoving) {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.75) {
          if (a.state === 'moving_to_eat') {
            a.state = 'eating';
            a.stateTimer = 4.5 + Math.random() * 4;
          } else if (a.state === 'moving_to_drink') {
            a.state = 'drinking';
            a.stateTimer = 4.0 + Math.random() * 3.5;
            const bowl = this.enclosureSystem.waterBowls?.get(a.enclosure.id);
            if (bowl) {
              a.yaw = Math.atan2(bowl.x - a.x, bowl.z - a.z);
            } else if (a.enclosure.waterHole) {
              a.yaw = Math.atan2(a.enclosure.waterHole.x - a.x, a.enclosure.waterHole.z - a.z);
            }
          } else {
            a.state = a.enclosure.id === 'rabbit' ? 'sitting' : 'idle_look';
            a.stateTimer = 2.5 + Math.random() * 3;
          }
        } else {
          // Separation from enclosure peers
          const sepRadius = a.enclosure.id === 'rabbit' ? 1.55 : 3.4;
          let sepX = 0;
          let sepZ = 0;
          for (const other of this.animals) {
            if (other === a || other.enclosure !== a.enclosure) continue;
            const ox = a.x - other.x;
            const oz = a.z - other.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.001 && od < sepRadius) {
              const push = (sepRadius - od) / sepRadius;
              sepX += (ox / od) * push * 1.6;
              sepZ += (oz / od) * push * 1.6;
            }
          }

          const vx = (dx / dist) * a.speed + sepX;
          const vz = (dz / dist) * a.speed + sepZ;
          const desiredYaw = Math.atan2(vx, vz);
          const diff = Math.atan2(Math.sin(desiredYaw - a.yaw), Math.cos(desiredYaw - a.yaw));
          a.yaw += diff * Math.min(1, dt * 7.2);

          const nextX = a.x + Math.sin(a.yaw) * a.speed * dt;
          const nextZ = a.z + Math.cos(a.yaw) * a.speed * dt;

          const resolved = this.collisionWorld
            ? this.collisionWorld.resolveAnimal(nextX, nextZ, a.colliderRadius, a.enclosure, a.state === 'moving_to_drink')
            : { x: nextX, z: nextZ };
          const blocked = Math.hypot(resolved.x - nextX, resolved.z - nextZ) > 0.08;
          a.x = resolved.x;
          a.z = resolved.z;
          if (blocked) {
            this.pickNextTarget(a, 'walking');
          }
        }
      }
    }

    // Hard non-overlapping separation between rabbits (and Manager if inside meadow!)
    if (this.collisionWorld && this.animals.length > 0) {
      this.collisionWorld.resolveDynamicCrowd(this.animals, 0.36);
    }

    for (let ai = 0; ai < this.animals.length; ai++) {
      const a = this.animals[ai];
      if (this.collisionWorld) {
        const clamped = this.collisionWorld.resolveAnimal(a.x, a.z, a.colliderRadius, a.enclosure, a.state === 'moving_to_drink' || a.state === 'drinking');
        a.x = clamped.x;
        a.z = clamped.z;
      }
      const isMoving = a.state === 'walking' || a.state === 'hopping' || a.state === 'flying' || a.state === 'moving_to_eat' || a.state === 'moving_to_drink';
      const d2 = (a.x - fx) * (a.x - fx) + (a.z - fz) * (a.z - fz);
      if (focusPos && d2 > 4225 && ((this._animTick + ai) & 3) !== 0) {
        // Distant animals >65m move smoothly every frame with lighter joint animation cadence
        a.model.root.position.set(a.x, getTerrainHeight(a.x, a.z), a.z);
        a.model.root.rotation.y = a.yaw;
      } else {
        this.animateAnimal(a, dt, isMoving);
      }
    }
  }

  animateAnimal(a, dt, isMoving) {
    const m = a.model;
    const terrainY = getTerrainHeight(a.x, a.z);
    const inWater = a.enclosure.waterHole &&
      ellipseDist(a.x, a.z, a.enclosure.waterHole.x, a.enclosure.waterHole.z, a.enclosure.waterHole.rx * 0.95, a.enclosure.waterHole.rz * 0.95) < 1.0;
    const isRabbit = a.speciesId === 'rabbit';
    const isHopper = isRabbit || a.speciesId === 'kangaroo';
    const now = performance.now();

    // Sleeping, sitting & bird flight transitions
    const targetSleep = a.state === 'sleeping' && !inWater ? 1 : 0;
    a.sleepBlend += (targetSleep - a.sleepBlend) * Math.min(1, dt * 3.5);
    const targetSit = a.state === 'sitting' ? 1 : 0;
    a.sitBlend = (a.sitBlend || 0) + (targetSit - (a.sitBlend || 0)) * Math.min(1, dt * 4.5);
    const targetFly = a.state === 'flying' && !inWater ? 1 : 0;
    a.flightBlend = (a.flightBlend || 0) + (targetFly - (a.flightBlend || 0)) * Math.min(1, dt * 4.0);

    const waterFloatY = inWater ? -0.18 + Math.max(0, terrainY) : terrainY;
    m.root.position.set(a.x, waterFloatY, a.z);
    m.root.rotation.y = a.yaw;

    // Lower body when sleeping, tilt when sitting, or lift gently during aviary flight!
    const flyHeight = a.flightBlend * (1.25 + Math.sin(now * 0.005 + a.walkPhase) * 0.28);
    m.bodyPivot.position.y = -a.sleepBlend * (m.baseY * 0.48) + a.sitBlend * 0.04 + flyHeight;
    m.bodyPivot.rotation.z = isRabbit || m.isBird ? 0 : a.sleepBlend * 0.14;
    m.bodyPivot.rotation.x = isRabbit ? -a.sitBlend * 0.34 : (inWater && a.speciesId === 'penguin' ? 0.85 : 0);

    if (m.isSnake && m.spineSegments) {
      // Real continuous sinusoidal S-wave slithering & cobra upright hood flare!
      a.walkPhase += dt * (isMoving ? a.speed * 4.2 : 1.4);
      const isCobraAlert = a.speciesId === 'cobra' && !isMoving && a.state !== 'sleeping';
      m.spineSegments.forEach((seg, si) => {
        const amp = isMoving ? 0.14 : 0.04;
        seg.position.x = Math.sin(a.walkPhase - si * 0.65) * amp;
        seg.position.y = isCobraAlert && si < 3 ? 0.08 + (2 - si) * 0.12 : 0.08;
      });
      m.headPivot.position.y = isCobraAlert ? 0.46 : 0.11;
      m.headPivot.position.x = m.spineSegments[0].position.x;
      if (m.hoodMesh) {
        m.hoodMesh.scale.x = isCobraAlert ? 1.55 : 0.9;
      }
      return;
    }

    if (isMoving && a.sleepBlend < 0.2) {
      if (isHopper && (a.state === 'hopping' || a.state === 'moving_to_eat' || a.state === 'moving_to_drink')) {
        a.walkPhase += dt * a.speed * 3.6;
        const hopSin = Math.abs(Math.sin(a.walkPhase));
        const hopPitch = Math.cos(a.walkPhase) * 0.24;
        m.bodyPivot.position.y += hopSin * (a.speciesId === 'kangaroo' ? 0.48 : 0.36);
        m.bodyPivot.rotation.x += hopPitch;

        if (m.legs.length >= 4) {
          const frontReach = Math.sin(a.walkPhase + 0.4) * 0.65;
          const hindKick = -Math.sin(a.walkPhase) * 0.72;
          m.legs[0].rotation.x = frontReach;
          m.legs[1].rotation.x = frontReach;
          m.legs[2].rotation.x = hindKick;
          m.legs[3].rotation.x = hindKick;
        }
        m.headPivot.rotation.x = -hopPitch * 0.4;
        m.headPivot.rotation.y = 0;
      } else {
        a.walkPhase += dt * a.speed * 4.0;
        const swing = Math.sin(a.walkPhase) * 0.44;
        if (m.legs.length >= 4) {
          m.legs[0].rotation.x = swing;
          m.legs[3].rotation.x = swing;
          m.legs[1].rotation.x = -swing;
          m.legs[2].rotation.x = -swing;
        } else if (m.legs.length === 2) {
          m.legs[0].rotation.x = swing;
          m.legs[1].rotation.x = -swing;
          if (a.speciesId === 'penguin' && !inWater) {
            m.bodyPivot.rotation.z = Math.sin(a.walkPhase) * 0.12;
          }
        }
        m.bodyPivot.position.y += Math.abs(Math.sin(a.walkPhase)) * (isRabbit ? 0.04 : 0.055);
        m.headPivot.rotation.x = Math.sin(a.walkPhase * 2) * 0.06;
        m.headPivot.rotation.y = 0;
      }
    } else {
      for (let i = 0; i < m.legs.length; i++) {
        const tuck = a.sleepBlend * (i < 2 ? -1.1 : 1.1) + (isRabbit && i < 2 ? a.sitBlend * -0.45 : 0);
        m.legs[i].rotation.x += (tuck - m.legs[i].rotation.x) * Math.min(1, dt * 5);
      }

      if (a.state === 'eating' || a.state === 'drinking') {
        const dip = a.speciesId === 'giraffe' && a.state === 'eating' ? -0.18 : (isRabbit ? 0.48 : 0.68);
        const chew = Math.sin(now * (isRabbit ? 0.014 : 0.006)) * (isRabbit ? 0.08 : 0.1);
        m.headPivot.rotation.x += (dip + chew - m.headPivot.rotation.x) * Math.min(1, dt * 5);
      } else if (a.state === 'socializing') {
        const nod = Math.sin(now * 0.007 + a.walkPhase) * 0.22;
        m.headPivot.rotation.x += (nod - m.headPivot.rotation.x) * Math.min(1, dt * 6);
        m.headPivot.rotation.y += (Math.sin(now * 0.003 + a.walkPhase) * 0.18 - m.headPivot.rotation.y) * Math.min(1, dt * 4);
      } else if (a.state === 'sitting' || a.state === 'idle_look') {
        const look = Math.sin(now * 0.0018 + a.walkPhase) * 0.38;
        const roarLift = a.speciesId === 'lion' && Math.sin(now * 0.002 + a.walkPhase) > 0.85 ? -0.28 : 0.04;
        const targetHeadX = isRabbit ? a.sitBlend * 0.25 : roarLift;
        m.headPivot.rotation.x += (targetHeadX - m.headPivot.rotation.x) * Math.min(1, dt * 4);
        m.headPivot.rotation.y += (look - m.headPivot.rotation.y) * Math.min(1, dt * 3);
      } else if (a.state === 'sleeping') {
        m.headPivot.rotation.x += (0.38 - m.headPivot.rotation.x) * Math.min(1, dt * 3);
        const breath = 1 + Math.sin(now * 0.0024 + a.walkPhase) * 0.03;
        m.bodyPivot.scale.set(breath, 1, 1);
      }
    }

    // Bird wings flap (energetic in flight!) & Peacock fan display
    if (m.wingL && m.wingR) {
      const flap = a.flightBlend > 0.25
        ? Math.sin(now * 0.026 + a.walkPhase) * 0.85
        : ((isMoving || a.state === 'idle_look' || a.state === 'socializing') && Math.sin(now * 0.0015 + a.walkPhase) > 0.55
            ? Math.sin(now * 0.018) * 0.55
            : (inWater && a.speciesId === 'penguin' ? Math.sin(now * 0.012) * 0.45 : 0.05));
      m.wingL.rotation.z = -flap;
      m.wingR.rotation.z = flap;
    }
    if (m.fanTail) {
      const display = a.state === 'idle_look' || a.state === 'socializing' ? 1.0 : 0.45;
      m.fanTail.scale.setScalar(display);
    }

    if (a.state !== 'sleeping') {
      m.bodyPivot.scale.set(1, 1, 1);
    }

    // Tail swish / cotton tail wiggle
    m.tailPivot.rotation.z = Math.sin(now * 0.004 + a.walkPhase) * 0.22;

    // Rabbit animated ears, twitching nose & natural eye blinking!
    if (isRabbit && m.earL && m.earR) {
      const earBase = a.sleepBlend * -0.95 + a.sitBlend * 0.22 - (a.state === 'hopping' ? Math.sin(a.walkPhase) * 0.25 : 0);
      const earTwitch = Math.sin(now * 0.005 + a.walkPhase) * 0.08;
      m.earL.rotation.x = -0.16 + earBase + earTwitch;
      m.earR.rotation.x = -0.16 + earBase - earTwitch * 0.8;

      if (m.noseMesh) {
        const sniff = Math.sin(now * 0.022 + a.walkPhase);
        m.noseMesh.position.y = 0.025 + sniff * 0.004;
        m.noseMesh.scale.set(1.1 + sniff * 0.08, 0.85, 0.9);
      }
    } else if (m.earL && m.earR) {
      // Elephant ear flap
      const flap = Math.sin(now * 0.0026 + a.walkPhase) * 0.18;
      m.earL.rotation.y = flap;
      m.earR.rotation.y = -flap;
    }

    // Natural eye blinking (Rabbits, Lions & expressive rigs with animated eyeGrp)
    if (m.eyes && m.eyes.length > 0) {
      a.blinkTimer -= dt;
      if (a.blinkTimer < -0.14) a.blinkTimer = 2.4 + Math.random() * 3.2;
      const eyeScaleY = a.state === 'sleeping' || a.blinkTimer < 0 ? 0.12 : 1.0;
      for (const eyeGrp of m.eyes) {
        eyeGrp.scale.y = eyeScaleY;
      }
    }

    if (m.trunkSegments.length === 3) {
      const t = now * 0.0025 + a.walkPhase;
      const drinkBend = a.state === 'drinking' ? -0.45 : 0;
      m.trunkSegments[0].rotation.x = drinkBend + Math.sin(t) * 0.18;
      m.trunkSegments[1].rotation.x = drinkBend * 0.6 + Math.cos(t * 1.2) * 0.22;
      m.trunkSegments[2].rotation.x = 0.25 + Math.sin(t * 1.5) * 0.25;
    }
  }
}
