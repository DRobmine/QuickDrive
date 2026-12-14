import { DASH_LOOP_LEN, ROAD_SEG_LEN } from "./world.js";
import { PLAYER_HALF_LEN, PLAYER_HALF_W } from "./state.js";

export function stepWorldAndTraffic(ctx, world, dt, prevX, prevDist, playerYaw, onCrash) {
  const ps = ctx.playerState;

  const baseSeg = ((ps.distanceM % ROAD_SEG_LEN) + ROAD_SEG_LEN) % ROAD_SEG_LEN;
  for (const seg of world.roadSegments) {
    seg.group.position.set(0, 0, -(ps.distanceM - baseSeg + (seg.index - 4) * ROAD_SEG_LEN - ps.distanceM));
  }

  const distMod = ((ps.distanceM % DASH_LOOP_LEN) + DASH_LOOP_LEN) % DASH_LOOP_LEN;
  for (const d of world.dashMeshes) {
    let z = d.baseZ + distMod;
    if (z > 14) z -= DASH_LOOP_LEN;
    d.mesh.position.set(d.laneX, 0.02, z);
  }

  if (ctx.isRain) {
    const pos = world.rainGeo.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      let ry = pos.getY(i) - 34 * dt;
      let rz = pos.getZ(i) + ps.speed * dt;
      if (ry < 0) ry = 16;
      if (rz > 4) rz = -65;
      pos.setY(i, ry);
      pos.setZ(i, rz);
    }
    pos.needsUpdate = true;
    world.rainPoints.position.x = ps.x;
  }

  const props = world.getRoadsideProps();
  let maxPropDist = props.reduce((m, p) => Math.max(m, p.worldDist), ps.distanceM + 60);
  for (let i = 0; i < props.length; i++) {
    const relZ = -(props[i].worldDist - ps.distanceM);
    if (relZ > 120) {
      maxPropDist += 9 + world.nextRandom() * 5;
      world.recycleRoadsideProp(i, maxPropDist, ctx.isNight);
    }
    props[i].mesh.position.set(props[i].baseOffsetX, 0, -(props[i].worldDist - ps.distanceM));
  }

  const cars = world.getTrafficCars();
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const prevCarDist = car.worldDist;
    let nearestGap = Infinity;
    let nearestSpeed = car.baseSpeed;

    for (let j = 0; j < cars.length; j++) {
      if (i !== j && Math.abs(cars[j].laneX - car.laneX) < 0.2 && cars[j].worldDist > car.worldDist) {
        const gap = cars[j].worldDist - car.worldDist;
        if (gap < nearestGap) {
          nearestGap = gap;
          nearestSpeed = cars[j].currentSpeed;
        }
      }
    }

    const desired =
      nearestGap < 14
        ? Math.min(car.baseSpeed, Math.max(8, nearestSpeed - 3))
        : nearestGap < 22.4
          ? Math.min(car.baseSpeed, nearestSpeed)
          : car.baseSpeed;

    car.currentSpeed += (desired - car.currentSpeed) * Math.min(1, dt * 5);
    car.worldDist += car.currentSpeed * dt;
    const relZ = -(car.worldDist - ps.distanceM);
    car.mesh.position.set(car.laneX, 0, relZ);

    if (ctx.raceActive && ps.alive) {
      const hitX = PLAYER_HALF_W + car.halfW + Math.abs(Math.sin(playerYaw)) * 0.45;
      const hitZ = PLAYER_HALF_LEN + car.halfLen;
      for (let s = 1; s <= 9; s++) {
        const t = s / 9;
        if (
          Math.abs(prevX + (ps.x - prevX) * t - car.laneX) < hitX &&
          Math.abs(prevCarDist + (car.worldDist - prevCarDist) * t - (prevDist + (ps.distanceM - prevDist) * t)) < hitZ
        ) {
          onCrash();
          break;
        }
      }
      if (!ps.alive) break;
    }

    if (relZ > 110) {
      world.recycleTrafficEntry(car, ps.distanceM + 210, ps.distanceM + 300, i);
    }
  }
}