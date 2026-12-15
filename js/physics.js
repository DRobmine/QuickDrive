import { ROAD_WIDTH } from "./world.js";

export const CRUISE_SPEED = 70;          // обычная скорость без газа: 252 км/ч (70 м/с)
export const GAS_TARGET_SPEED = 88;      // скорость при нажатии газа: ~317 км/ч (88 м/с)
export const BRAKE_SPEED = 16;           // тормоз: ~58 км/ч (медленнее трафика, минимум трафика ~72 км/ч)
export const NITRO_SPEED = 102;          // нитро: ~367 км/ч (102 м/с)

export function createPhysicsController(ctx, steeringGroup, callbacks) {
  let lastTelemetrySent = 0;

  function step(dt, now, ctrl) {
    const ps = ctx.playerState;

    if (ps.nitroRemaining > 0) {
      ps.nitroRemaining = Math.max(0, ps.nitroRemaining - dt);
      if (ps.nitroRemaining === 0) ps.nitroCooldown = 8.0;
    } else if (ps.nitroCooldown > 0) {
      ps.nitroCooldown = Math.max(0, ps.nitroCooldown - dt);
    }

    const nitroActive = ps.nitroRemaining > 0 && ctx.raceActive && ps.alive;
    let steerInput = 0;
    let accelerating = false;

    if (ctx.raceActive && ps.alive) {
      accelerating = ctrl.gas || nitroActive;
      const braking = !nitroActive && ctrl.brake;
      const targetSpeed = nitroActive
        ? NITRO_SPEED
        : accelerating
          ? GAS_TARGET_SPEED
          : braking
            ? BRAKE_SPEED
            : CRUISE_SPEED;

      const accelRate = nitroActive ? 6.5 : braking ? 8.5 : 5.2;
      ps.speed += (targetSpeed - ps.speed) * Math.min(1, dt * accelRate);
      ps.distanceM += ps.speed * dt;
      ps.bestDistanceM = Math.max(ps.bestDistanceM, ps.distanceM);

      if (ctrl.left) steerInput -= 1;
      if (ctrl.right) steerInput += 1;
      ps.vx += (steerInput * 16.5 - ps.vx) * Math.min(1, dt * 12);
      ps.x += ps.vx * dt;

      if (Math.abs(ps.x) > ROAD_WIDTH / 2 - 0.85) {
        callbacks.onCrash();
      }

      if (now - lastTelemetrySent > 60) {
        lastTelemetrySent = now;
        callbacks.onSendTelemetry({
          type: "telemetry",
          x: Number(ps.x.toFixed(2)),
          distance_m: Math.floor(ps.distanceM),
        });
      }
    } else if (ctx.raceActive && ps.role === "passenger" && ps.targetDriverId) {
      const host = ctx.roomPlayers.find((p) => p.user_id === ps.targetDriverId && p.role === "driver");
      if (host) {
        ps.x = host.x;
        ps.distanceM = host.distance_m;
        ps.speed = CRUISE_SPEED;
      } else {
        callbacks.onCycleDriver();
      }
    }

    ctx.steerSmooth += (steerInput - ctx.steerSmooth) * Math.min(1, dt * 14);
    steeringGroup.rotation.z = -ctx.steerSmooth * 0.85;

    return { nitroActive, accelerating, lookBack: ctrl.lookBack };
  }

  return { step };
}