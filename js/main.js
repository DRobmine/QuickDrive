import * as THREE from "three";
import { createCabinGroup, createLowPolyCarMesh } from "./models.js";
import { bulbDayMat, bulbNightMat, createWorld } from "./world.js";
import { computeStandings, createAppContext, DRIVER_SEAT_X, isMultiplayerRoom, pickRoundSeed } from "./state.js";
import { createHudController } from "./hud.js";
import { createNetworkClient } from "./network.js";
import { createPhysicsController } from "./physics.js";
import { BASE_FOV, updateCameraAndPlayerMesh } from "./camera.js";
import { stepWorldAndTraffic } from "./traffic.js";

const ctx = createAppContext();

const scene = new THREE.Scene();
const skyColorNight = new THREE.Color(0x0c1320);
const skyColorDay = new THREE.Color(0x5b82a8);
scene.background = skyColorNight.clone();
scene.fog = new THREE.Fog(0x0c1320, 75, 330);

const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.08, 360);
camera.position.set(DRIVER_SEAT_X, 1.48, 0.28);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
document.body.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.58);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0xfff1d0, 1.2);
dirLight.position.set(18, 35, 20);
scene.add(dirLight);

const { cabinGroup, speedNeedle, rpmNeedle, steeringGroup } = createCabinGroup(DRIVER_SEAT_X);
scene.add(cabinGroup);

const playerOuterCar = createLowPolyCarMesh(0xd9383a, "sedan", "01 Q 777 DR");
playerOuterCar.visible = false;
scene.add(playerOuterCar);

const nitroFlameGroup = new THREE.Group();
const flameMat = new THREE.MeshBasicMaterial({ color: 0x388bfd, transparent: true, opacity: 0.9 });
const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
for (const fx of [-0.52, 0.52]) {
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.58, 8), flameMat);
  outer.rotation.x = Math.PI / 2;
  outer.position.set(fx, 0.42, 2.38);
  nitroFlameGroup.add(outer);

  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 8), flameCoreMat);
  inner.rotation.x = Math.PI / 2;
  inner.position.set(fx, 0.42, 2.26);
  nitroFlameGroup.add(inner);
}
nitroFlameGroup.visible = false;
playerOuterCar.add(nitroFlameGroup);

const world = createWorld(scene);
let hud;
let net;

function toggleNight() {
  ctx.isNight = !ctx.isNight;
  scene.background = (ctx.isNight ? skyColorNight : skyColorDay).clone();
  scene.fog.color.copy(ctx.isNight ? skyColorNight : skyColorDay);
  ambientLight.intensity = ctx.isNight ? 0.55 : 0.95;
  dirLight.intensity = ctx.isNight ? 1.15 : 1.65;
  for (const p of world.getRoadsideProps()) {
    const bulb = p.mesh.getObjectByName("lampBulb");
    if (bulb) bulb.material = ctx.isNight ? bulbNightMat : bulbDayMat;
  }
}

function toggleRain() {
  ctx.isRain = !ctx.isRain;
  world.rainPoints.visible = ctx.isRain;
  world.roadMat.roughness = ctx.isRain ? 0.25 : 0.78;
}

function toggleCameraView() {
  ctx.playerState.cameraView = ctx.playerState.cameraView === "inside" ? "outside" : "inside";
  hud.setCameraButtonText();
}

function activateNitro() {
  if (!ctx.raceActive || !ctx.playerState.alive) return;
  if (ctx.playerState.nitroRemaining > 0 || ctx.playerState.nitroCooldown > 0) return;
  ctx.playerState.nitroRemaining = 5.0;
}

function cleanWasher() {
  ctx.playerState.washerAlpha = Math.max(0, ctx.playerState.washerAlpha - 0.5);
  hud.syncWasherOverlay();
}

function cycleTargetDriver() {
  const drivers = ctx.roomPlayers.filter((p) => p.role === "driver" && p.user_id !== ctx.userId);
  if (!drivers.length) return;
  const idx = drivers.findIndex((d) => d.user_id === ctx.playerState.targetDriverId);
  const next = drivers[(idx + 1) % drivers.length];
  ctx.playerState.targetDriverId = next.user_id;
  hud.setTargetDriverLabel(next.name);
}

function sendPrank(prank) {
  if (!ctx.playerState.targetDriverId) return;
  net.send({ type: "passenger_prank", prank, target_driver_id: ctx.playerState.targetDriverId });
}

function finishRound(text) {
  if (ctx.roundEnded) return;
  ctx.roundEnded = true;
  ctx.raceActive = false;
  hud.showBanner(text, computeStandings(ctx));
}

function checkLastManStanding() {
  if (ctx.roundEnded || !ctx.raceActive) return;
  const aliveDrivers = ctx.roomPlayers.filter((p) => p.role === "driver");
  if (ctx.roomPlayers.length > 1 && aliveDrivers.length === 1) {
    finishRound(`Победитель (1 место): ${aliveDrivers[0].name}`);
  }
}

function startLocalRace(seed = ctx.currentSeed) {
  ctx.currentSeed = seed;
  world.resetWorld(ctx.currentSeed, ctx.isNight);
  Object.assign(ctx.playerState, {
    x: 0,
    vx: 0,
    speed: 55,
    distanceM: 0,
    bestDistanceM: 0,
    role: "driver",
    alive: true,
    washerAlpha: 0,
    targetDriverId: null,
    nitroRemaining: 0,
    nitroCooldown: 0,
  }); 
  for (const p of ctx.roomPlayers) {
    p.role = "driver";
    p.distance_m = 0;
    p.best_distance_m = 0;
  }
  ctx.roundEnded = false;
  ctx.raceActive = true;
  hud.hideOverlaysForRace();
}

function triggerStartOrRestart() {
  if (ctx.raceActive) return;
  ctx.inLobby = false;
  hud.updateLobbyUI();
  const seedForRound = pickRoundSeed(ctx);
  net.send({ type: "start_race", seed: seedForRound });
  startLocalRace(seedForRound);
}

function onCrash() {
  if (!ctx.playerState.alive) return;
  ctx.playerState.alive = false;
  ctx.playerState.role = "passenger";
  ctx.playerState.speed = 0;
  ctx.playerState.nitroRemaining = 0;
  ctx.playerState.bestDistanceM = Math.max(ctx.playerState.bestDistanceM, ctx.playerState.distanceM);

  const me = ctx.roomPlayers.find((p) => p.user_id === ctx.userId);
  if (me) {
    me.role = "passenger";
    me.best_distance_m = Math.floor(ctx.playerState.bestDistanceM);
  }
  net.send({ type: "crash", distance_m: Math.floor(ctx.playerState.bestDistanceM) });

  const standings = computeStandings(ctx);
  const myPlace = standings.find((s) => s.isMe)?.place ?? standings.length;
  const drivers = ctx.roomPlayers.filter((p) => p.role === "driver" && p.user_id !== ctx.userId);

  if (drivers.length > 1) {
    ctx.playerState.targetDriverId = drivers[0].user_id;
    hud.setTargetDriverLabel(drivers[0].name);
    hud.showPassengerBar(true);
  } else if (drivers.length === 1 && isMultiplayerRoom(ctx)) {
    finishRound(`Победитель (1 место): ${drivers[0].name}`);
  } else {
    finishRound(`Вы заняли ${myPlace} место (${Math.floor(ctx.playerState.bestDistanceM)} м)!`);
  }
}

hud = createHudController(ctx, {
  onStartOrRestart: triggerStartOrRestart,
  onNitro: activateNitro,
  onToggleCamera: toggleCameraView,
  onCleanWasher: cleanWasher,
  onToggleRain: toggleRain,
  onToggleNight: toggleNight,
  onCycleDriver: cycleTargetDriver,
  onPrank: sendPrank,
});

net = createNetworkClient(ctx, {
  onStartLocalRace: startLocalRace,
  onResetWorld: (s) => world.resetWorld(s, ctx.isNight),
  onLobbyChanged: () => hud.updateLobbyUI(),
  onCheckWinner: checkLastManStanding,
  onFinishRound: finishRound,
  onHighBeam: () => hud.flashHighBeam(),
  onWasherChanged: () => hud.syncWasherOverlay(),
});

const physics = createPhysicsController(ctx, steeringGroup, {
  onCrash,
  onSendTelemetry: (payload) => net.send(payload),
  onCycleDriver: cycleTargetDriver,
});

net.connect();

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  const prevX = ctx.playerState.x;
  const prevDist = ctx.playerState.distanceM;
  const { nitroActive, accelerating, lookBack } = physics.step(dt, now, hud.readControls());

  const { kmh, speedNorm } = updateCameraAndPlayerMesh(
    ctx, dt, now, now * 0.001, camera, cabinGroup, playerOuterCar,
    nitroFlameGroup, speedNeedle, rpmNeedle, nitroActive, accelerating, lookBack
  );

  stepWorldAndTraffic(ctx, world, dt, prevX, prevDist, playerOuterCar.rotation.y, onCrash);
  hud.updateHud(kmh, nitroActive, accelerating, speedNorm);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});