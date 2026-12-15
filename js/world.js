import * as THREE from "three";
import { createRng } from "./rng.js";
import { createLowPolyCarMesh, getBodyMat, getPlateTexture, sharedCarMats } from "./models.js";

export const ROAD_WIDTH = 14;
export const LANE_CENTERS = [-4.9, -1.65, 1.65, 4.9];
export const ROAD_SEG_LEN = 12;
export const DASH_STEP = 14;
export const DASH_COUNT = 18;
export const DASH_LOOP_LEN = DASH_STEP * DASH_COUNT;
export const MIN_GAP_IN_LANE = 24;
const CROSS_LANE_WINDOW = 14;
const MAX_CARS_ABREAST = 2;;

const TRAFFIC_COLORS = [0x388bfd, 0xd29922, 0x8b949e, 0xa371f7, 0x3fb950, 0xf85149, 0x58a6ff, 0xe6edf3];
const CAR_TYPES = ["sedan", "suv", "van"];

const buildingColors = [0x263244, 0x323b4c, 0x2b2f3a, 0x1f2d3d, 0x3a322b];
const buildingMatCache = buildingColors.map(
  (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, flatShading: true })
);
const roofMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.85, flatShading: true });
const winMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9, flatShading: true });
const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.8, flatShading: true });
const poleMat = new THREE.MeshStandardMaterial({ color: 0x6e7681, metalness: 0.6, roughness: 0.4, flatShading: true });
export const bulbNightMat = new THREE.MeshBasicMaterial({ color: 0xffe599 });
export const bulbDayMat = new THREE.MeshBasicMaterial({ color: 0xd0d7de });
const signRedMat = new THREE.MeshBasicMaterial({ color: 0xf85149 });
const signWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf0f6fc });

export function createWorld(scene) {
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e232c, roughness: 0.78, metalness: 0.1, flatShading: true });
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.9, flatShading: true });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x484f58, roughness: 0.85, flatShading: true });
  const guardrailMat = new THREE.MeshStandardMaterial({ color: 0x8b949e, metalness: 0.4, roughness: 0.45, flatShading: true });

  const roadSegments = [];
  const segRoadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_SEG_LEN + 0.35);
  const segSidewalkGeo = new THREE.BoxGeometry(22, 0.25, ROAD_SEG_LEN + 0.35);
  const segCurbGeo = new THREE.BoxGeometry(0.4, 0.22, ROAD_SEG_LEN + 0.35);
  const segGuardrailGeo = new THREE.BoxGeometry(0.32, 0.85, ROAD_SEG_LEN + 0.35);

  for (let i = 0; i < 30; i++) {
    const group = new THREE.Group();
    const rMesh = new THREE.Mesh(segRoadGeo, roadMat);
    rMesh.rotation.x = -Math.PI / 2;
    group.add(rMesh);

    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(segSidewalkGeo, sidewalkMat);
      sw.position.set(side * (ROAD_WIDTH / 2 + 11), 0.1, 0);
      group.add(sw);

      const curb = new THREE.Mesh(segCurbGeo, curbMat);
      curb.position.set(side * (ROAD_WIDTH / 2 - 0.1), 0.11, 0);
      group.add(curb);

      const gr = new THREE.Mesh(segGuardrailGeo, guardrailMat);
      gr.position.set(side * (ROAD_WIDTH / 2 + 0.28), 0.45, 0);
      group.add(gr);
    }

    scene.add(group);
    roadSegments.push({ group, index: i });
  }

  const dashMeshes = [];
  const dashGeo = new THREE.PlaneGeometry(0.16, 4.5);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe6edf3 });
  for (const laneX of [-3.3, 0, 3.3]) {
    for (let i = 0; i < DASH_COUNT; i++) {
      const baseZ = 14 - i * DASH_STEP;
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(laneX, 0.02, baseZ);
      scene.add(dash);
      dashMeshes.push({ mesh: dash, laneX, baseZ });
    }
  }

  const RAIN_COUNT = 750;
  const rainGeo = new THREE.BufferGeometry();
  const rainPositions = new Float32Array(RAIN_COUNT * 3);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 34;
    rainPositions[i * 3 + 1] = Math.random() * 16;
    rainPositions[i * 3 + 2] = -Math.random() * 65;
  }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: 0xaed6ff, size: 0.14, transparent: true, opacity: 0.65 })
  );
  rainPoints.visible = false;
  scene.add(rainPoints);

  let rng = createRng(424242);
  let trafficCars = [];
  const roadsideProps = [];

  function canPlaceInLane(laneIdx, candidateDist, carsList, ignoreIdx = -1) {
  const laneX = LANE_CENTERS[laneIdx];
  let abreastCount = 0;

  for (let i = 0; i < carsList.length; i++) {
    if (i === ignoreIdx) continue;
    const c = carsList[i];
    const distDiff = Math.abs(c.worldDist - candidateDist);

    // Проверка дистанции в той же полосе
    if (Math.abs(c.laneX - laneX) < 0.2 && distDiff < MIN_GAP_IN_LANE) {
      return false;
    }

    // Проверка, сколько машин уже стоит рядом поперёк дороги
    if (distDiff < CROSS_LANE_WINDOW) {
      abreastCount++;
      if (abreastCount >= MAX_CARS_ABREAST) {
        return false;
      }
    }
  }
  return true;
}

  function randomPlate() {
    const num = Math.floor(100 + rng() * 899);
    const letters = "ABEKMHOPCTYX";
    const l1 = letters[Math.floor(rng() * letters.length)];
    const l2 = letters[Math.floor(rng() * letters.length)];
    return `01 ${l1}${num}${l2}`;
  }

  function pickTrafficSlot(minAheadDist, maxAheadDist, existingCars, ignoreIdx) {
    let chosenLane = Math.floor(rng() * LANE_CENTERS.length);
    let chosenDist = minAheadDist + rng() * (maxAheadDist - minAheadDist);
    let foundFreeSlot = false;

    for (let attempt = 0; attempt < 24; attempt++) {
      const laneIdx = Math.floor(rng() * LANE_CENTERS.length);
      const dist = minAheadDist + rng() * (maxAheadDist - minAheadDist);
      if (canPlaceInLane(laneIdx, dist, existingCars, ignoreIdx)) {
        chosenLane = laneIdx;
        chosenDist = dist;
        foundFreeSlot = true;
        break;
      }
    }

    if (!foundFreeSlot) {
      const maxExisting = existingCars.reduce((m, c) => Math.max(m, c.worldDist), minAheadDist);
      chosenDist = maxExisting + MIN_GAP_IN_LANE;
    }

    const carType = CAR_TYPES[Math.floor(rng() * CAR_TYPES.length)];
    const halfW = carType === "van" ? 1.05 : carType === "suv" ? 1.02 : 0.96;
    const halfLen = carType === "van" ? 2.38 : carType === "suv" ? 2.22 : 2.15;
    const speed = 20 + rng() * 16;

    return { carType, halfW, halfLen, laneX: LANE_CENTERS[chosenLane], worldDist: chosenDist, speed };
  }

  function createTrafficEntry(minAheadDist, maxAheadDist, existingCars, ignoreIdx = -1) {
    const slot = pickTrafficSlot(minAheadDist, maxAheadDist, existingCars, ignoreIdx);
    const colorHex = TRAFFIC_COLORS[Math.floor(rng() * TRAFFIC_COLORS.length)];
    const mesh = createLowPolyCarMesh(colorHex, slot.carType, randomPlate());
    scene.add(mesh);

    return {
      mesh,
      carType: slot.carType,
      halfW: slot.halfW,
      halfLen: slot.halfLen,
      laneX: slot.laneX,
      worldDist: slot.worldDist,
      baseSpeed: slot.speed,
      currentSpeed: slot.speed,
    };
  }

  function recycleTrafficEntry(entry, minAheadDist, maxAheadDist, ignoreIdx) {
    const slot = pickTrafficSlot(minAheadDist, maxAheadDist, trafficCars, ignoreIdx);
    const colorHex = TRAFFIC_COLORS[Math.floor(rng() * TRAFFIC_COLORS.length)];
    const plateMesh = entry.mesh.getObjectByName("plateMesh");
    if (plateMesh) plateMesh.material.map = getPlateTexture(randomPlate());

    entry.mesh.traverse((child) => {
      if (child.isMesh && child.material && child.material.color && child !== plateMesh) {
        if (
          child.material === sharedCarMats.accent ||
          child.material === sharedCarMats.trim ||
          child.material === sharedCarMats.glass ||
          child.material === sharedCarMats.tire ||
          child.material === sharedCarMats.rim ||
          child.material === sharedCarMats.head ||
          child.material === sharedCarMats.tail
        ) {
          return;
        }
        child.material = getBodyMat(colorHex);
      }
    });

    entry.carType = slot.carType;
    entry.halfW = slot.halfW;
    entry.halfLen = slot.halfLen;
    entry.laneX = slot.laneX;
    entry.worldDist = slot.worldDist;
    entry.baseSpeed = slot.speed;
    entry.currentSpeed = slot.speed;
  }

  function createLowPolyLamp(side, isNight) {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 6), poleMat);
    pole.position.set(0, 3.1, 0);
    lamp.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.1), poleMat);
    arm.position.set(-side * 1.0, 6.1, 0);
    lamp.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.24), isNight ? bulbNightMat : bulbDayMat);
    bulb.name = "lampBulb";
    bulb.position.set(-side * 1.9, 6.02, 0);
    lamp.add(bulb);
    return lamp;
  }

  function createLowPolyTree() {
    const tree = new THREE.Group();
    const trunkH = 2.4;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, trunkH, 6), trunkMat);
    trunk.position.y = trunkH / 2;
    tree.add(trunk);

    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 6), foliageMat);
    crown1.position.y = trunkH + 1.0;
    tree.add(crown1);

    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.0, 6), foliageMat);
    crown2.position.y = trunkH + 2.1;
    tree.add(crown2);
    return tree;
  }

  function createLowPolySign(side) {
    const signGroup = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 6), poleMat);
    post.position.y = 1.4;
    signGroup.add(post);

    const plate = new THREE.Mesh(new THREE.CircleGeometry(0.45, 12), signRedMat);
    plate.position.set(0, 2.65, 0.04);
    plate.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    signGroup.add(plate);

    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.33, 12), signWhiteMat);
    inner.position.set(0, 2.65, side > 0 ? -0.02 : 0.05);
    inner.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    signGroup.add(inner);
    return signGroup;
  }

  function createLowPolyBuilding() {
    const w = 7 + rng() * 6;
    const h = 11 + rng() * 22;
    const d = 8 + rng() * 7;
    const bGroup = new THREE.Group();
    const mat = buildingMatCache[Math.floor(rng() * buildingMatCache.length)];

    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    bMesh.position.y = h / 2;
    bGroup.add(bMesh);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.4, d * 0.92), roofMat);
    roofCap.position.y = h + 0.2;
    bGroup.add(roofCap);

    const winGeo = new THREE.PlaneGeometry(0.7, 0.9);
    for (let wy = 3.2; wy < h - 2; wy += 3.6) {
      for (let wx = -w / 2 + 1.5; wx < w / 2 - 1.0; wx += 2.4) {
        if (rng() < 0.42) {
          const win = new THREE.Mesh(winGeo, winMat);
          win.position.set(wx, wy, d / 2 + 0.03);
          bGroup.add(win);
        }
      }
    }
    return bGroup;
  }

  function buildPropMesh(worldDist, isNight) {
    const side = rng() < 0.5 ? -1 : 1;
    const roll = rng();

    if (roll < 0.18) {
      const ox = side * (ROAD_WIDTH / 2 + 1.1);
      return { mesh: createLowPolyLamp(side, isNight), worldDist, baseOffsetX: ox };
    }
    if (roll < 0.34) {
      const ox = side * (ROAD_WIDTH / 2 + 1.15);
      return { mesh: createLowPolySign(side), worldDist, baseOffsetX: ox };
    }
    if (roll < 0.58) {
      const ox = side * (ROAD_WIDTH / 2 + 2.8 + rng() * 2.5);
      const tree = createLowPolyTree();
      const s = 0.85 + rng() * 0.4;
      tree.scale.set(s, s, s);
      return { mesh: tree, worldDist, baseOffsetX: ox };
    }
    const ox = side * (ROAD_WIDTH / 2 + 8.5 + rng() * 5.5);
    return { mesh: createLowPolyBuilding(), worldDist, baseOffsetX: ox };
  }

  function resetWorld(seed, isNight) {
    rng = createRng(seed);

    for (const item of trafficCars) scene.remove(item.mesh);
    trafficCars = [];
    for (let i = 0; i < 24; i++) {
      trafficCars.push(createTrafficEntry(40 + i * 11, 56 + i * 14, trafficCars));
    }

    for (const p of roadsideProps) scene.remove(p.mesh);
    roadsideProps.length = 0;
    for (let d = -60; d < 320; d += 10) {
      const item = buildPropMesh(d, isNight);
      item.mesh.position.set(item.baseOffsetX, 0, 0);
      scene.add(item.mesh);
      roadsideProps.push(item);
    }
  }

  return {
    roadMat,
    roadSegments,
    dashMeshes,
    rainGeo,
    rainPoints,
    getTrafficCars: () => trafficCars,
    getRoadsideProps: () => roadsideProps,
    resetWorld,
    recycleTrafficEntry,
    recycleRoadsideProp(idx, newWorldDist, isNight) {
      const old = roadsideProps[idx];
      if (old) scene.remove(old.mesh);
      const item = buildPropMesh(newWorldDist, isNight);
      item.mesh.position.set(item.baseOffsetX, 0, 0);
      scene.add(item.mesh);
      roadsideProps[idx] = item;
    },
    nextRandom: () => rng(),
  };
}