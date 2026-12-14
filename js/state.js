import { nextSeed } from "./rng.js";

export const DRIVER_SEAT_X = -0.36;
export const PASSENGER_SEAT_X = 0.36;
export const PLAYER_HALF_W = 0.94;
export const PLAYER_HALF_LEN = 2.1;

export function createAppContext() {
  const tg = window.Telegram?.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
  }

  const params = new URLSearchParams(window.location.search);
  const roomCode = (params.get("room") || "DEMO").toUpperCase();
  const initialSeed = Number(params.get("seed") || 424242);
  const wsUrl = params.get("ws") || "";

  const tgUser = tg?.initDataUnsafe?.user;
  const userId = tgUser?.id || Math.floor(100000 + Math.random() * 899999);
  const userName = tgUser?.first_name || `Игрок_${userId}`;

  return {
    roomCode,
    initialSeed,
    wsUrl,
    userId,
    userName,
    currentSeed: initialSeed,
    isNight: true,
    isRain: false,
    roomPlayers: [],
    raceActive: false,
    roundEnded: false,
    inLobby: false,
    steerSmooth: 0,
    headPitch: 0,
    playerState: {
      x: 0,
      vx: 0,
      speed: 0,
      distanceM: 0,
      bestDistanceM: 0,
      role: "driver",
      alive: true,
      washerAlpha: 0,
      targetDriverId: null,
      cameraView: "inside",
      nitroRemaining: 0,
      nitroCooldown: 0,
    },
  };
}

export function isMultiplayerRoom(ctx) {
  return ctx.roomPlayers.length > 1;
}

export function pickRoundSeed(ctx) {
  return isMultiplayerRoom(ctx) ? ctx.currentSeed : nextSeed(ctx.currentSeed);
}

export function computeStandings(ctx) {
  const list = [];

  if (ctx.roomPlayers.length > 0) {
    for (const p of ctx.roomPlayers) {
      const isMe = p.user_id === ctx.userId;
      const alive = isMe ? ctx.playerState.alive : p.role === "driver";
      const dist = isMe
        ? Math.floor(ctx.playerState.bestDistanceM)
        : Math.floor(p.best_distance_m ?? p.distance_m ?? 0);
      list.push({
        user_id: p.user_id,
        name: p.name || `Игрок_${p.user_id}`,
        alive,
        distanceM: dist,
        isMe,
      });
    }
  } else {
    list.push({
      user_id: ctx.userId,
      name: ctx.userName,
      alive: ctx.playerState.alive,
      distanceM: Math.floor(ctx.playerState.bestDistanceM),
      isMe: true,
    });
  }

  list.sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (b.distanceM !== a.distanceM) return b.distanceM - a.distanceM;
    return a.user_id - b.user_id;
  });

  return list.map((item, idx) => ({ ...item, place: idx + 1 }));
}