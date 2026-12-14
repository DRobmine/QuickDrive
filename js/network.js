import { playHornSound } from "./rng.js";

export function createNetworkClient(ctx, callbacks) {
  let ws = null;

  function send(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function applyPrankToMe(prank) {
    if (prank === "honk") {
      playHornSound();
    } else if (prank === "high_beam") {
      callbacks.onHighBeam();
    } else if (prank === "washer") {
      ctx.playerState.washerAlpha = Math.min(1, ctx.playerState.washerAlpha + 0.85);
      callbacks.onWasherChanged();
    }
  }

  function connect() {
    if (!ctx.wsUrl || ctx.wsUrl.includes("example.com")) {
      callbacks.onStartLocalRace(ctx.currentSeed);
      return;
    }
    try {
      ws = new WebSocket(ctx.wsUrl);
    } catch (_) {
      callbacks.onStartLocalRace(ctx.currentSeed);
      return;
    }

    ws.onerror = () => {
      if (!ctx.raceActive && !ctx.inLobby) {
        callbacks.onStartLocalRace(ctx.currentSeed);
      }
    };

    ws.onopen = () => {
      send({
        type: "join",
        room: ctx.roomCode,
        user_id: ctx.userId,
        name: ctx.userName,
        seed: ctx.initialSeed,
      });
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === "room_state") {
        ctx.roomPlayers = (msg.players || []).map((p) => ({
          ...p,
          best_distance_m: p.best_distance_m ?? p.distance_m ?? 0,
        }));
        if (msg.seed && msg.seed !== ctx.currentSeed) {
          ctx.currentSeed = msg.seed;
          callbacks.onResetWorld(ctx.currentSeed);
        }

        if (!ctx.raceActive && !ctx.roundEnded) {
          if (ctx.roomPlayers.length <= 1) {
            ctx.inLobby = false;
            callbacks.onLobbyChanged();
            callbacks.onStartLocalRace(ctx.currentSeed);
          } else {
            ctx.inLobby = true;
            callbacks.onLobbyChanged();
          }
        } else if (ctx.inLobby) {
          callbacks.onLobbyChanged();
        }
      } else if (msg.type === "player_pos") {
        const target = ctx.roomPlayers.find((p) => p.user_id === msg.user_id);
        if (target) {
          target.x = msg.x;
          target.distance_m = msg.distance_m;
          if (target.role === "driver") {
            target.best_distance_m = Math.max(target.best_distance_m || 0, msg.distance_m || 0);
          }
        }
      } else if (msg.type === "race_started") {
        ctx.inLobby = false;
        callbacks.onLobbyChanged();
        callbacks.onStartLocalRace(msg.seed || ctx.currentSeed);
      } else if (msg.type === "player_crashed") {
        const target = ctx.roomPlayers.find((p) => p.user_id === msg.user_id);
        if (target) {
          target.role = "passenger";
          if (typeof msg.distance_m === "number") {
            target.best_distance_m = msg.distance_m;
          }
        }
        callbacks.onCheckWinner();
      } else if (msg.type === "prank_received") {
        applyPrankToMe(msg.prank);
      } else if (msg.type === "race_finished") {
        callbacks.onFinishRound(
          msg.winner_name ? `Победитель (1 место): ${msg.winner_name}` : "Раунд окончен!"
        );
      }
    };
  }

  return { connect, send };
}