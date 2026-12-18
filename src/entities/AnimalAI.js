import * as THREE from 'three';
import { ENCLOSURE_SPECS, ellipseDist, getTerrainHeight } from '../zoo/ZooLayout.js';
import { createAnimalModel } from './AnimalFactory.js';

const SPECIES_NAMES = {
  elephant: ['Tembo', 'Kibo', 'Zuri'],
  deer: ['Willow', 'Bramble', 'Hazel', 'Rowan', 'clover', 'Fern'],
  zebra: ['Stripes', 'Kora', 'Zane', 'Sora', 'Mosi'],
  lion: ['Simba', 'Nala', 'Sarabi', 'Kiara'],
  giraffe: ['Skye', 'Twiggy', 'Kaya', 'Akira'],
  tiger: ['Rajah', 'Shere', 'Tala'],
  rhino: ['Tank', 'Boulder'],
  bear: ['Kodiak', 'Timber']
};

export class AnimalSystem {
  constructor(scene, textures, enclosureSystem) {
    this.scene = scene;
    this.textures = textures;
    this.enclosureSystem = enclosureSystem;
    this.animals = [];
    this.pickables = [];

    for (const spec of ENCLOSURE_SPECS) {
      this.spawnAnimalsForEnclosure(spec);
    }
  }

  spawnAnimalsForEnclosure(spec) {
    const names = SPECIES_NAMES[spec.id] || ['Wildlife'];
    for (let i = 0; i < spec.animalCount; i++) {
      const model = createAnimalModel(spec.id, this.textures, i);

      // Find valid initial position inside enclosure (avoiding waterhole center)
      let x = spec.center.x;
      let z = spec.center.z;
      for (let attempt = 0; attempt < 25; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.2 + Math.random() * 0.55;
        const tx = spec.center.x + Math.cos(ang) * spec.rx * rad;
        const tz = spec.center.z + Math.sin(ang) * spec.rz * rad;
        if (spec.waterHole && ellipseDist(tx, tz, spec.waterHole.x, spec.waterHole.z, spec.waterHole.rx * 1.1, spec.waterHole.rz * 1.1) < 1) {
          continue;
        }
        x = tx;
        z = tz;
        break;
      }

      const yaw = Math.random() * Math.PI * 2;
      model.root.position.set(x, getTerrainHeight(x, z), z);
      model.root.rotation.y = yaw;
      this.scene.add(model.root);

      const animal = {
        id: `${spec.id}_${i}`,
        name: names[i % names.length],
        species: spec.species,
        enclosure: spec,
        model,
        x,
        z,
        yaw,
        targetX: x,
        targetZ: z,
        state: i === 0 ? 'walking' : ['walking', 'eating', 'idle_look', 'sleeping'][i % 4],
        stateTimer: 2 + Math.random() * 6,
        walkPhase: Math.random() * Math.PI * 2,
        speed: spec.id === 'elephant' ? 1.45 : spec.id === 'giraffe' ? 1.7 : 2.15,
        energy: 70 + Math.random() * 25,
        hunger: 65 + Math.random() * 30,
        sleepBlend: 0
      };

      // Tag meshes for click-to-inspect
      model.root.traverse((obj) => {
        if (obj.isMesh) {
          obj.userData.clickType = 'animal';
          obj.userData.animalRef = animal;
          this.pickables.push(obj);
        }
      });

      this.animals.push(animal);
    }
  }

  pickNextTarget(animal, mode) {
    const enc = animal.enclosure;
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
        animal.targetX = sp.x + (Math.random() - 0.5) * 2.5;
        animal.targetZ = sp.z + (Math.random() - 0.5) * 2.5;
        return;
      }
    }
    // General roam inside safe inner 76% of enclosure
    for (let k = 0; k < 15; k++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.15 + Math.random() * 0.62;
      const tx = enc.center.x + Math.cos(ang) * enc.rx * rad;
      const tz = enc.center.z + Math.sin(ang) * enc.rz * rad;
      if (enc.waterHole && ellipseDist(tx, tz, enc.waterHole.x, enc.waterHole.z, enc.waterHole.rx * 1.05, enc.waterHole.rz * 1.05) < 1) {
        continue;
      }
      animal.targetX = tx;
      animal.targetZ = tz;
      return;
    }
  }

  update(dt, timeOfDay) {
    const isNight = timeOfDay < 5.5 || timeOfDay > 20.5;

    for (const a of this.animals) {
      a.stateTimer -= dt;

      if (a.stateTimer <= 0) {
        // Transition to next realistic behavior
        const r = Math.random();
        if (isNight && r < 0.65) {
          a.state = 'sleeping';
          a.stateTimer = 8 + Math.random() * 10;
        } else if (r < 0.42) {
          a.state = 'walking';
          this.pickNextTarget(a, 'walking');
          a.stateTimer = 6 + Math.random() * 7;
        } else if (r < 0.65) {
          a.state = 'moving_to_eat';
          this.pickNextTarget(a, 'eating');
          a.stateTimer = 10;
        } else if (r < 0.82 && a.enclosure.waterHole) {
          a.state = 'moving_to_drink';
          this.pickNextTarget(a, 'drinking');
          a.stateTimer = 10;
        } else if (r < 0.92) {
          a.state = 'idle_look';
          a.stateTimer = 3.5 + Math.random() * 4;
        } else {
          a.state = 'sleeping';
          a.stateTimer = 6 + Math.random() * 7;
        }
      }

      const isMoving = a.state === 'walking' || a.state === 'moving_to_eat' || a.state === 'moving_to_drink';
      if (isMoving) {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.85) {
          if (a.state === 'moving_to_eat') {
            a.state = 'eating';
            a.stateTimer = 4.5 + Math.random() * 4;
          } else if (a.state === 'moving_to_drink') {
            a.state = 'drinking';
            a.stateTimer = 4.0 + Math.random() * 3.5;
            // Face water hole center
            if (a.enclosure.waterHole) {
              a.yaw = Math.atan2(a.enclosure.waterHole.x - a.x, a.enclosure.waterHole.z - a.z);
            }
          } else {
            a.state = 'idle_look';
            a.stateTimer = 2.5 + Math.random() * 3;
          }
        } else {
          // Separation from enclosure peers
          let sepX = 0;
          let sepZ = 0;
          for (const other of this.animals) {
            if (other === a || other.enclosure !== a.enclosure) continue;
            const ox = a.x - other.x;
            const oz = a.z - other.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.001 && od < 3.4) {
              const push = (3.4 - od) / 3.4;
              sepX += (ox / od) * push * 1.6;
              sepZ += (oz / od) * push * 1.6;
            }
          }

          const vx = (dx / dist) * a.speed + sepX;
          const vz = (dz / dist) * a.speed + sepZ;
          const desiredYaw = Math.atan2(vx, vz);
          const diff = Math.atan2(Math.sin(desiredYaw - a.yaw), Math.cos(desiredYaw - a.yaw));
          a.yaw += diff * Math.min(1, dt * 4.5);

          const nextX = a.x + Math.sin(a.yaw) * a.speed * dt;
          const nextZ = a.z + Math.cos(a.yaw) * a.speed * dt;

          // Keep strictly inside enclosure boundary
          if (ellipseDist(nextX, nextZ, a.enclosure.center.x, a.enclosure.center.z, a.enclosure.rx * 0.86, a.enclosure.rz * 0.86) < 1) {
            a.x = nextX;
            a.z = nextZ;
          } else {
            this.pickNextTarget(a, 'walking');
          }
        }
      }

      // Smoothly animate articulated joints
      this.animateAnimal(a, dt, isMoving);
    }
  }

  animateAnimal(a, dt, isMoving) {
    const m = a.model;
    const terrainY = getTerrainHeight(a.x, a.z);

    // Sleeping lie-down transition
    const targetSleep = a.state === 'sleeping' ? 1 : 0;
    a.sleepBlend += (targetSleep - a.sleepBlend) * Math.min(1, dt * 3.5);

    m.root.position.set(a.x, terrainY, a.z);
    m.root.rotation.y = a.yaw;

    // Lower body when sleeping
    m.bodyPivot.position.y = -a.sleepBlend * (m.baseY * 0.48);
    m.bodyPivot.rotation.z = a.sleepBlend * 0.14;

    if (isMoving && a.sleepBlend < 0.2) {
      a.walkPhase += dt * a.speed * 4.0;
      const swing = Math.sin(a.walkPhase) * 0.42;
      // Diagonal quadruped gait (FL/BR together, FR/BL opposite)
      if (m.legs.length >= 4) {
        m.legs[0].rotation.x = swing;
        m.legs[3].rotation.x = swing;
        m.legs[1].rotation.x = -swing;
        m.legs[2].rotation.x = -swing;
      }
      // Subtle gait body bob & head bob
      m.bodyPivot.position.y += Math.abs(Math.sin(a.walkPhase)) * 0.06;
      m.headPivot.rotation.x = Math.sin(a.walkPhase * 2) * 0.05;
      m.headPivot.rotation.y = 0;
    } else {
      // Relax legs (or tuck when sleeping)
      for (let i = 0; i < m.legs.length; i++) {
        const tuck = a.sleepBlend * (i < 2 ? -1.1 : 1.1);
        m.legs[i].rotation.x += (tuck - m.legs[i].rotation.x) * Math.min(1, dt * 5);
      }

      if (a.state === 'eating' || a.state === 'drinking') {
        // Giraffe grazes raised feeder gently, others dip head down
        const dip = a.enclosure.id === 'giraffe' && a.state === 'eating' ? 0.22 : 0.72;
        const chew = Math.sin(performance.now() * 0.006) * 0.1;
        m.headPivot.rotation.x += (dip + chew - m.headPivot.rotation.x) * Math.min(1, dt * 4);
      } else if (a.state === 'idle_look') {
        const look = Math.sin(performance.now() * 0.0014 + a.walkPhase) * 0.35;
        m.headPivot.rotation.x += (0.04 - m.headPivot.rotation.x) * Math.min(1, dt * 4);
        m.headPivot.rotation.y += (look - m.headPivot.rotation.y) * Math.min(1, dt * 3);
      } else if (a.state === 'sleeping') {
        m.headPivot.rotation.x += (0.45 - m.headPivot.rotation.x) * Math.min(1, dt * 3);
        // Gentle breathing
        const breath = 1 + Math.sin(performance.now() * 0.002 + a.walkPhase) * 0.025;
        m.bodyPivot.scale.set(breath, 1, 1);
      }
    }

    if (a.state !== 'sleeping') {
      m.bodyPivot.scale.set(1, 1, 1);
    }

    // Tail swish
    m.tailPivot.rotation.z = Math.sin(performance.now() * 0.004 + a.walkPhase) * 0.22;

    // Elephant ears flap & trunk swings/curls
    if (m.earL && m.earR) {
      const flap = Math.sin(performance.now() * 0.0026 + a.walkPhase) * 0.18;
      m.earL.rotation.y = flap;
      m.earR.rotation.y = -flap;
    }
    if (m.trunkSegments.length === 3) {
      const t = performance.now() * 0.0025 + a.walkPhase;
      const drinkBend = a.state === 'drinking' ? -0.45 : 0;
      m.trunkSegments[0].rotation.x = drinkBend + Math.sin(t) * 0.18;
      m.trunkSegments[1].rotation.x = drinkBend * 0.6 + Math.cos(t * 1.2) * 0.22;
      m.trunkSegments[2].rotation.x = 0.25 + Math.sin(t * 1.5) * 0.25;
    }
  }
}
