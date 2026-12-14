import { computeStandings } from "./state.js";

export function createHudController(ctx, handlers) {
  const keys = new Set();
  const touchState = { left: false, right: false, gas: false, brake: false };
  let lookBackHeldByButton = false;

  const hudRefs = {
    room: document.getElementById("room-label"),
    status: document.getElementById("status-label"),
    place: document.getElementById("place-label"),
    speed: document.getElementById("speed-label"),
    nitro: document.getElementById("nitro-label"),
    dist: document.getElementById("dist-label"),
    alive: document.getElementById("alive-label"),
    role: document.getElementById("role-label"),
    leaderboard: document.getElementById("leaderboard-list"),
    speedLines: document.getElementById("speed-lines"),
    camBtn: document.getElementById("cam-btn"),
    washer: document.getElementById("washer-overlay"),
    highbeam: document.getElementById("highbeam-flash"),
    passengerBar: document.getElementById("passenger-bar"),
    targetDriver: document.getElementById("target-driver-label"),
    banner: document.getElementById("banner"),
    bannerText: document.getElementById("banner-text"),
    bannerStandings: document.getElementById("banner-standings"),
    lobby: document.getElementById("lobby-overlay"),
    lobbyList: document.getElementById("lobby-players-list"),
  };

  const prevHud = {};
  function setText(key, el, val) {
    if (prevHud[key] !== val) {
      prevHud[key] = val;
      el.textContent = val;
    }
  }
  function setHtml(key, el, html) {
    if (prevHud[key] !== html) {
      prevHud[key] = html;
      el.innerHTML = html;
    }
  }

  function updateLobbyUI() {
    if (!ctx.inLobby || ctx.raceActive) {
      hudRefs.lobby.style.display = "none";
      return;
    }
    const names = ctx.roomPlayers.map((p) => p.name).join(", ");
    hudRefs.lobbyList.textContent = `В комнате (${ctx.roomPlayers.length}): ${names}`;
    hudRefs.lobby.style.display = "block";
  }

  function setCameraButtonText() {
    hudRefs.camBtn.textContent =
      ctx.playerState.cameraView === "inside" ? "Камера: Салон (E)" : "Камера: Снаружи (E)";
  }

  function syncWasherOverlay() {
    hudRefs.washer.style.opacity = String(ctx.playerState.washerAlpha);
  }

  function flashHighBeam() {
    hudRefs.highbeam.style.opacity = "0.88";
    setTimeout(() => {
      hudRefs.highbeam.style.opacity = "0";
    }, 240);
  }

  function setTargetDriverLabel(name) {
    hudRefs.targetDriver.textContent = `Пассажир у: ${name}`;
  }

  function showPassengerBar(visible) {
    hudRefs.passengerBar.style.display = visible ? "flex" : "none";
  }

  function showBanner(text, standings) {
    hudRefs.bannerStandings.innerHTML = standings
      .map((s) => {
        const cls = s.place === 1 ? "gold" : s.place === 2 ? "silver" : s.place === 3 ? "bronze" : "";
        const meTag = s.isMe ? " (Вы)" : "";
        const statusTag = s.alive ? "финиш" : `${s.distanceM} м`;
        return `<div class="standing-row ${cls}"><span>${s.place} место — ${s.name}${meTag}</span><span>${statusTag}</span></div>`;
      })
      .join("");
    hudRefs.bannerText.textContent = text;
    hudRefs.banner.style.display = "block";
  }

  function hideOverlaysForRace() {
    syncWasherOverlay();
    showPassengerBar(false);
    hudRefs.banner.style.display = "none";
    hudRefs.lobby.style.display = "none";
  }

  function bindHold(id, onPress, onRelease) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.classList.add("active");
      onPress();
    });
    const release = () => {
      el.classList.remove("active");
      onRelease();
    };
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("pointerleave", release);
  }

  bindHold("touch-left", () => (touchState.left = true), () => (touchState.left = false));
  bindHold("touch-right", () => (touchState.right = true), () => (touchState.right = false));
  bindHold("touch-gas", () => (touchState.gas = true), () => (touchState.gas = false));
  bindHold("touch-brake", () => (touchState.brake = true), () => (touchState.brake = false));
  bindHold("lookback-btn", () => (lookBackHeldByButton = true), () => (lookBackHeldByButton = false));

  document.getElementById("start-btn").addEventListener("click", handlers.onStartOrRestart);
  document.getElementById("lobby-start-btn").addEventListener("click", handlers.onStartOrRestart);
  document.getElementById("restart-btn").addEventListener("click", handlers.onStartOrRestart);
  document.getElementById("nitro-btn").addEventListener("click", handlers.onNitro);
  document.getElementById("cam-btn").addEventListener("click", handlers.onToggleCamera);
  document.getElementById("wiper-btn").addEventListener("click", handlers.onCleanWasher);
  document.getElementById("weather-btn").addEventListener("click", handlers.onToggleRain);
  document.getElementById("night-btn").addEventListener("click", handlers.onToggleNight);
  document.getElementById("switch-driver-btn").addEventListener("click", handlers.onCycleDriver);
  document.getElementById("prank-honk").addEventListener("click", () => handlers.onPrank("honk"));
  document.getElementById("prank-beam").addEventListener("click", () => handlers.onPrank("high_beam"));
  document.getElementById("prank-washer").addEventListener("click", () => handlers.onPrank("washer"));

  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "Enter") {
      e.preventDefault();
      handlers.onStartOrRestart();
      return;
    }
    if (e.code === "KeyQ") handlers.onNitro();
    if (e.code === "KeyE") handlers.onToggleCamera();
    if (e.code === "KeyR") handlers.onCleanWasher();
    if (e.code === "KeyB") handlers.onToggleRain();
    if (e.code === "KeyN") handlers.onToggleNight();
    if (ctx.playerState.role === "passenger") {
      if (e.code === "KeyH") handlers.onPrank("honk");
      if (e.code === "KeyF") handlers.onPrank("high_beam");
      if (e.code === "Space") {
        e.preventDefault();
        handlers.onPrank("washer");
      }
      if (e.code === "Tab") {
        e.preventDefault();
        handlers.onCycleDriver();
      }
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));

  function readControls() {
    return {
      left: keys.has("KeyA") || keys.has("ArrowLeft") || touchState.left,
      right: keys.has("KeyD") || keys.has("ArrowRight") || touchState.right,
      gas: keys.has("KeyW") || keys.has("ArrowUp") || touchState.gas,
      brake: keys.has("KeyS") || keys.has("ArrowDown") || touchState.brake,
      lookBack: keys.has("KeyC") || lookBackHeldByButton,
    };
  }

  function updateHud(kmh, nitroActive, accelerating, speedNorm) {
    const standings = computeStandings(ctx);
    const myStanding = standings.find((s) => s.isMe) || standings[0];
    const aliveCount = standings.filter((s) => s.alive).length;

    hudRefs.speedLines.style.opacity = String(
      nitroActive ? 0.65 : speedNorm * (accelerating ? 0.6 : 0.3)
    );

    const nitroText =
      ctx.playerState.nitroRemaining > 0
        ? `Нитро: АКТИВНО (${ctx.playerState.nitroRemaining.toFixed(1)} с)`
        : ctx.playerState.nitroCooldown > 0
          ? `Нитро: зарядка (${Math.ceil(ctx.playerState.nitroCooldown)} с)`
          : "Нитро: Готово (Q)";

    const statusText = ctx.raceActive
      ? ctx.playerState.role === "passenger"
        ? "Вы пассажир — пакостите другу!"
        : "Заезд идёт — выживает последний!"
      : ctx.roundEnded
        ? "Раунд завершён (нажми Enter)"
        : "Ожидание игроков (нажми Enter)";

    const lbHtml = standings
      .slice(0, 6)
      .map((s) => {
        const cls = `${s.isMe ? "me" : ""} ${!s.alive ? "out" : ""}`.trim();
        return `<div class="lb-row ${cls}"><span>${s.place}. ${s.name}</span><span>${s.distanceM} м</span></div>`;
      })
      .join("");

    setText("room", hudRefs.room, `Комната: ${ctx.roomCode} | Seed: ${ctx.currentSeed}`);
    setText("status", hudRefs.status, statusText);
    setText("place", hudRefs.place, `Место: ${myStanding.place} / ${standings.length}`);
    setText("speed", hudRefs.speed, `${Math.round(kmh)} км/ч`);
    setText("nitro", hudRefs.nitro, nitroText);
    setText("dist", hudRefs.dist, `Дистанция: ${Math.floor(ctx.playerState.bestDistanceM)} м`);
    setText("alive", hudRefs.alive, `Живых в заезде: ${aliveCount}`);
    setText("role", hudRefs.role, `Режим: ${ctx.playerState.role === "driver" ? "Водитель" : "Пассажир"}`);
    setHtml("leaderboard", hudRefs.leaderboard, lbHtml);
  }

  return {
    readControls,
    updateLobbyUI,
    setCameraButtonText,
    syncWasherOverlay,
    flashHighBeam,
    setTargetDriverLabel,
    showPassengerBar,
    showBanner,
    hideOverlaysForRace,
    updateHud,
  };
}