import * as THREE from "three";

const plateTextureCache = new Map();
export function getPlateTexture(text = "01 A 777 AA") {
  if (plateTextureCache.has(text)) return plateTextureCache.get(text);
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 30px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  plateTextureCache.set(text, tex);
  return tex;
}

export const sharedCarMats = {
  accent: new THREE.MeshStandardMaterial({ color: 0x11161d, roughness: 0.55, metalness: 0.35, flatShading: true }),
  trim: new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.65, flatShading: true }),
  glass: new THREE.MeshStandardMaterial({ color: 0x67b7ff, roughness: 0.12, metalness: 0.78, flatShading: true }),
  tire: new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.88, flatShading: true }),
  rim: new THREE.MeshStandardMaterial({ color: 0xd0d7de, metalness: 0.85, roughness: 0.22, flatShading: true }),
  tail: new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
  head: new THREE.MeshBasicMaterial({ color: 0xfff8d6 }),
};

const bodyMatCache = new Map();
export function getBodyMat(colorHex) {
  if (bodyMatCache.has(colorHex)) return bodyMatCache.get(colorHex);
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.38, flatShading: true });
  bodyMatCache.set(colorHex, mat);
  return mat;
}

export function getCarConfig(carType) {
  if (carType === "suv") {
    return { w: 1.98, h: 0.78, len: 4.35, cabH: 0.64, cabLen: 2.2, cabZ: 0.05, wheelR: 0.4, liftY: 0.08 };
  }
  if (carType === "van") {
    return { w: 2.04, h: 1.25, len: 4.65, cabH: 0.42, cabLen: 2.4, cabZ: 0.1, wheelR: 0.38, liftY: 0.05 };
  }
  return { w: 1.88, h: 0.62, len: 4.25, cabH: 0.48, cabLen: 1.92, cabZ: 0.12, wheelR: 0.35, liftY: 0 };
}

export function createLowPolyCarMesh(colorHex, carType = "sedan", plateText = "01 Q 123 DR") {
  const car = new THREE.Group();
  const bodyMat = getBodyMat(colorHex);
  const cfg = getCarConfig(carType);
  const baseY = 0.36 + cfg.liftY;

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.98, 0.12, cfg.len * 0.86), sharedCarMats.accent);
  skirt.position.y = baseY + 0.06;
  car.add(skirt);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.len), bodyMat);
  chassis.position.y = baseY + cfg.h * 0.42;
  car.add(chassis);

  const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.86, 0.12, cfg.len * 0.34), bodyMat);
  hoodSlope.position.set(0, baseY + cfg.h * 0.84, -cfg.len * 0.28);
  hoodSlope.rotation.x = 0.07;
  car.add(hoodSlope);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.56, 0.22, 0.06), sharedCarMats.accent);
  grille.position.set(0, baseY + cfg.h * 0.46, -cfg.len / 2 - 0.01);
  car.add(grille);

  const bumperGeo = new THREE.CylinderGeometry(0.16, 0.16, cfg.w * 0.94, 8);
  bumperGeo.rotateZ(Math.PI / 2);
  const frontBumper = new THREE.Mesh(bumperGeo, sharedCarMats.trim);
  frontBumper.position.set(0, baseY + 0.14, -cfg.len / 2 - 0.04);
  car.add(frontBumper);

  const rearBumper = new THREE.Mesh(bumperGeo, sharedCarMats.trim);
  rearBumper.position.set(0, baseY + 0.14, cfg.len / 2 + 0.04);
  car.add(rearBumper);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.83, cfg.cabH, cfg.cabLen), sharedCarMats.glass);
  cabin.position.set(0, baseY + cfg.h * 0.82 + cfg.cabH * 0.45, cfg.cabZ);
  car.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.79, 0.08, cfg.cabLen * 0.92), bodyMat);
  roof.position.set(0, baseY + cfg.h * 0.82 + cfg.cabH * 0.95, cfg.cabZ);
  car.add(roof);

  if (carType === "sedan") {
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.86, 0.05, 0.24), sharedCarMats.accent);
    wingBlade.position.set(0, baseY + cfg.h * 0.98, cfg.len * 0.43);
    wingBlade.rotation.x = -0.15;
    car.add(wingBlade);

    for (const sx of [-cfg.w * 0.3, cfg.w * 0.3]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.12), sharedCarMats.accent);
      strut.position.set(sx, baseY + cfg.h * 0.88, cfg.len * 0.43);
      car.add(strut);
    }
  }

  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.12, 0.14);
  for (const mx of [-cfg.w / 2 - 0.11, cfg.w / 2 + 0.11]) {
    const m = new THREE.Mesh(mirrorGeo, bodyMat);
    m.position.set(mx, baseY + cfg.h * 0.85, cfg.cabZ - cfg.cabLen * 0.35);
    car.add(m);
  }

  const tireGeo = new THREE.CylinderGeometry(cfg.wheelR, cfg.wheelR, 0.28, 10);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(cfg.wheelR * 0.6, cfg.wheelR * 0.6, 0.3, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const archGeo = new THREE.BoxGeometry(0.14, cfg.wheelR * 1.15, cfg.wheelR * 2.1);

  for (const wx of [-cfg.w * 0.48, cfg.w * 0.48]) {
    for (const wz of [-cfg.len * 0.3, cfg.len * 0.3]) {
      const tire = new THREE.Mesh(tireGeo, sharedCarMats.tire);
      tire.position.set(wx, cfg.wheelR, wz);
      car.add(tire);

      const rim = new THREE.Mesh(rimGeo, sharedCarMats.rim);
      rim.position.set(wx, cfg.wheelR, wz);
      car.add(rim);

      const arch = new THREE.Mesh(archGeo, sharedCarMats.accent);
      arch.position.set(wx + (wx < 0 ? -0.05 : 0.05), cfg.wheelR + 0.06, wz);
      car.add(arch);
    }
  }

  const headGeo = new THREE.BoxGeometry(0.34, 0.14, 0.08);
  for (const hx of [-cfg.w * 0.34, cfg.w * 0.34]) {
    const hl = new THREE.Mesh(headGeo, sharedCarMats.head);
    hl.position.set(hx, baseY + cfg.h * 0.56, -cfg.len / 2 - 0.02);
    car.add(hl);
  }

  const tailGeo = new THREE.BoxGeometry(0.38, 0.15, 0.08);
  for (const tx of [-cfg.w * 0.34, cfg.w * 0.34]) {
    const tl = new THREE.Mesh(tailGeo, sharedCarMats.tail);
    tl.position.set(tx, baseY + cfg.h * 0.58, cfg.len / 2 + 0.02);
    car.add(tl);
  }

  const plateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.14),
    new THREE.MeshBasicMaterial({ map: getPlateTexture(plateText) })
  );
  plateMesh.name = "plateMesh";
  plateMesh.position.set(0, baseY + 0.28, cfg.len / 2 + 0.045);
  car.add(plateMesh);

  return car;
}

export function createCabinGroup(driverSeatX) {
  const cabinGroup = new THREE.Group();

  const dashMatDark = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.72, flatShading: true });
  const dashMatTrim = new THREE.MeshStandardMaterial({ color: 0x21262d, roughness: 0.55, flatShading: true });

  const dashBoard = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.26, 0.72), dashMatDark);
  dashBoard.position.set(0, 0.88, -0.58);
  cabinGroup.add(dashBoard);

  const clusterHood = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.28), dashMatTrim);
  clusterHood.position.set(driverSeatX, 1.05, -0.46);
  cabinGroup.add(clusterHood);

  const gaugeDialMat = new THREE.MeshBasicMaterial({ color: 0x0d1117 });
  const speedDial = new THREE.Mesh(new THREE.CircleGeometry(0.056, 16), gaugeDialMat);
  speedDial.position.set(driverSeatX - 0.075, 1.06, -0.315);
  cabinGroup.add(speedDial);

  const rpmDial = new THREE.Mesh(new THREE.CircleGeometry(0.048, 16), gaugeDialMat);
  rpmDial.position.set(driverSeatX + 0.085, 1.06, -0.315);
  cabinGroup.add(rpmDial);

  const speedNeedle = new THREE.Mesh(
    new THREE.BoxGeometry(0.007, 0.044, 0.006),
    new THREE.MeshBasicMaterial({ color: 0xff5555 })
  );
  speedNeedle.position.set(driverSeatX - 0.075, 1.06, -0.31);
  cabinGroup.add(speedNeedle);

  const rpmNeedle = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.036, 0.006),
    new THREE.MeshBasicMaterial({ color: 0x58a6ff })
  );
  rpmNeedle.position.set(driverSeatX + 0.085, 1.06, -0.31);
  cabinGroup.add(rpmNeedle);

  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.62), dashMatTrim);
  centerConsole.position.set(0.03, 0.84, -0.45);
  cabinGroup.add(centerConsole);

  const shifterStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.12, 8),
    new THREE.MeshStandardMaterial({ color: 0x8b949e, metalness: 0.6 })
  );
  shifterStick.position.set(0.03, 0.98, -0.38);
  shifterStick.rotation.x = 0.2;
  cabinGroup.add(shifterStick);

  const shifterKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xd9383a, roughness: 0.35 })
  );
  shifterKnob.position.set(0.03, 1.04, -0.365);
  cabinGroup.add(shifterKnob);

  const hoodTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.76, 0.14, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xd9383a, metalness: 0.38, roughness: 0.32, flatShading: true })
  );
  hoodTop.position.set(0, 0.72, -1.68);
  hoodTop.rotation.x = 0.08;
  cabinGroup.add(hoodTop);

  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.12, 0.24), dashMatDark);
  roofHeader.position.set(0, 2.02, -0.36);
  cabinGroup.add(roofHeader);

  const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), dashMatDark);
  mirrorArm.position.set(0.04, 1.9, -0.34);
  cabinGroup.add(mirrorArm);

  const rearMirror = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.028), dashMatDark);
  rearMirror.position.set(0.04, 1.84, -0.32);
  rearMirror.rotation.y = 0.12;
  cabinGroup.add(rearMirror);

  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.05),
    new THREE.MeshBasicMaterial({ color: 0x3b4d63 })
  );
  mirrorGlass.position.set(0.04, 1.84, -0.304);
  mirrorGlass.rotation.y = 0.12;
  cabinGroup.add(mirrorGlass);

  const pillarGeo = new THREE.CylinderGeometry(0.026, 0.034, 1.15, 8);
  const leftPillar = new THREE.Mesh(pillarGeo, dashMatDark);
  leftPillar.position.set(-1.14, 1.46, -0.46);
  leftPillar.rotation.z = -0.14;
  leftPillar.rotation.x = 0.22;
  cabinGroup.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, dashMatDark);
  rightPillar.position.set(1.14, 1.46, -0.46);
  rightPillar.rotation.z = 0.14;
  rightPillar.rotation.x = 0.22;
  cabinGroup.add(rightPillar);

  const glareMat = new THREE.MeshBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.025,
    depthWrite: false,
  });
  const glareStreak1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.9), glareMat);
  glareStreak1.position.set(-0.82, 1.5, -0.42);
  glareStreak1.rotation.z = -0.3;
  cabinGroup.add(glareStreak1);

  const glareStreak2 = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.8), glareMat);
  glareStreak2.position.set(0.78, 1.5, -0.42);
  glareStreak2.rotation.z = -0.3;
  cabinGroup.add(glareStreak2);

  const steeringGroup = new THREE.Group();
  steeringGroup.position.set(driverSeatX, 0.98, -0.22);
  steeringGroup.rotation.x = -0.42;
  cabinGroup.add(steeringGroup);

  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.022, 10, 22),
    new THREE.MeshStandardMaterial({ color: 0x21262d, roughness: 0.48 })
  );
  steeringGroup.add(wheelRim);

  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.038, 12),
    new THREE.MeshStandardMaterial({ color: 0x30363d, metalness: 0.45 })
  );
  wheelHub.rotation.x = Math.PI / 2;
  steeringGroup.add(wheelHub);

  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.026, 0.018), dashMatTrim);
  steeringGroup.add(spokeH);

  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.155, 0.018), dashMatTrim);
  spokeV.position.y = -0.07;
  steeringGroup.add(spokeV);

  return { cabinGroup, speedNeedle, rpmNeedle, steeringGroup };
}