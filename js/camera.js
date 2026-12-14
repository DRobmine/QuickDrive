import { DRIVER_SEAT_X, PASSENGER_SEAT_X } from "./state.js";

export const BASE_FOV = 76;

export function updateCameraAndPlayerMesh(
  ctx,
  dt,
  now,
  timeSec,
  camera,
  cabinGroup,
  playerOuterCar,
  nitroFlameGroup,
  speedNeedle,
  rpmNeedle,
  nitroActive,
  accelerating,
  lookBack
) {
  const ps = ctx.playerState;
  const kmh = ps.speed * 3.6;
  speedNeedle.rotation.z = 0.9 - Math.min(1, kmh / 310) * 2.2;
  rpmNeedle.rotation.z = 0.8 - ((kmh % 90) / 90) * 1.9;

  const speedNorm = Math.max(0, Math.min(1, (kmh - 60) / 140));
  const targetFov = BASE_FOV + speedNorm * 6 + (nitroActive ? 5 : accelerating ? 1.5 : 0);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
  camera.updateProjectionMatrix();

  const bobFreq = (9 + speedNorm * 12) * (nitroActive ? 1.12 : 1);
  const bobAmp = (0.0025 + speedNorm * 0.008 + (nitroActive ? 0.003 : 0)) * Math.min(1, ps.speed / 25);
  const headBobY = Math.sin(timeSec * bobFreq) * bobAmp;
  const headBobX = Math.cos(timeSec * bobFreq * 0.5) * bobAmp * 0.6;
  ctx.headPitch += ((accelerating ? 0.006 : 0) - ctx.headPitch) * Math.min(1, dt * 9);

  playerOuterCar.position.set(ps.x, headBobY * 0.3, 0);
  playerOuterCar.rotation.y = -ps.vx * 0.018;
  playerOuterCar.rotation.z = -ps.vx * 0.01;
  nitroFlameGroup.visible = nitroActive;
  if (nitroActive) {
    nitroFlameGroup.scale.set(1, 1, 0.85 + Math.sin(now * 0.06) * 0.2);
  }

  if (lookBack) {
    cabinGroup.visible = false;
    playerOuterCar.visible = true;
    camera.position.set(ps.x, 2.45 + headBobY, -4.6);
    camera.rotation.set(0.14, Math.PI, ps.vx * 0.008);
  } else if (ps.cameraView === "outside") {
    cabinGroup.visible = false;
    playerOuterCar.visible = true;
    camera.position.set(ps.x + headBobX * 0.5, 2.55 + headBobY, 6.2);
    camera.rotation.set(-0.14, 0, -ps.vx * 0.008);
  } else {
    cabinGroup.visible = true;
    playerOuterCar.visible = false;
    cabinGroup.position.set(ps.x + headBobX * 0.35, headBobY * 0.4, 0);
    cabinGroup.rotation.set(ctx.headPitch * 0.3, 0, -ps.vx * 0.006);
    const seatX = ps.role === "passenger" ? PASSENGER_SEAT_X : DRIVER_SEAT_X;
    camera.position.set(ps.x + seatX + headBobX, 1.48 + headBobY, 0.28);
    camera.rotation.set(ctx.headPitch * 0.3, 0, -ps.vx * 0.006);
  }

  return { kmh, speedNorm };
}