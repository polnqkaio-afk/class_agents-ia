import { createServer } from "node:http";

export const ANIMATIONS = Object.freeze({
    idle: {
        label: "Respirar",
        loop: true,
        frames: [
            { bob: 0, step: 0, arm: 0, effect: 0 },
            { bob: -1, step: 0, arm: 0, effect: 0 },
            { bob: 0, step: 0, arm: 1, effect: 0 },
            { bob: 1, step: 0, arm: 0, effect: 0 },
        ],
    },
    walk: {
        label: "Caminhar",
        loop: true,
        frames: [
            { bob: 0, step: -2, arm: 1, effect: 0 },
            { bob: -1, step: 0, arm: 0, effect: 0 },
            { bob: 0, step: 2, arm: -1, effect: 0 },
            { bob: -1, step: 0, arm: 0, effect: 0 },
        ],
    },
    run: {
        label: "Correr",
        loop: true,
        frames: [
            { bob: -1, step: -3, arm: 2, effect: 0 },
            { bob: 1, step: 0, arm: 0, effect: 0 },
            { bob: -1, step: 3, arm: -2, effect: 0 },
            { bob: 1, step: 0, arm: 0, effect: 0 },
        ],
    },
    attack: {
        label: "Golpear",
        loop: false,
        frames: [
            { bob: 0, step: 0, arm: -1, effect: 0 },
            { bob: 1, step: 1, arm: 0, effect: 0 },
            { bob: -1, step: 2, arm: 2, effect: 1 },
            { bob: 0, step: 0, arm: 0, effect: 2 },
        ],
    },
    cast: {
        label: "Lançar magia",
        loop: false,
        frames: [
            { bob: 0, step: 0, arm: -1, effect: 0 },
            { bob: -1, step: 0, arm: -2, effect: 1 },
            { bob: 0, step: 0, arm: -2, effect: 2 },
            { bob: 1, step: 0, arm: -1, effect: 3 },
        ],
    },
});

const servers = new Map();
const defaultState = Object.freeze({ animation: "idle", fps: 5, playing: true });
const allowedUpdateKeys = new Set(["animation", "fps", "playing"]);
const maxBodyBytes = 2048;

export function isAnimationUpdate(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    if (Object.getPrototypeOf(value) !== Object.prototype) return false;
    if (Object.keys(value).some((key) => !allowedUpdateKeys.has(key))) return false;
    if (!Object.hasOwn(value, "animation") || !Object.hasOwn(ANIMATIONS, value.animation)) return false;
    if (Object.hasOwn(value, "fps") && (!Number.isInteger(value.fps) || value.fps < 1 || value.fps > 12)) return false;
    if (Object.hasOwn(value, "playing") && typeof value.playing !== "boolean") return false;
    return true;
}

export function updateCanvasState(instanceId, update) {
    const entry = servers.get(instanceId);
    if (!entry || !isAnimationUpdate(update)) return null;
    entry.state = {
        animation: update.animation,
        fps: update.fps ?? entry.state.fps,
        playing: update.playing ?? entry.state.playing,
    };
    return { ...entry.state };
}

export function getCanvasState(instanceId) {
    const entry = servers.get(instanceId);
    return entry ? { ...entry.state } : undefined;
}

function sendJson(response, status, value) {
    response.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
    });
    response.end(JSON.stringify(value));
}

async function readJsonBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > maxBodyBytes) throw new RangeError("Request body is too large");
        chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function html() {
    return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Estúdio de Animações RPG</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #10191a; color: #f5eedb; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: radial-gradient(ellipse at 50% 0, #263c32 0, #10191a 58%); }
    main { width: min(1050px, 100%); margin: 0 auto; padding: 28px clamp(16px, 4vw, 40px) 36px; }
    header { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-bottom: 22px; }
    .eyebrow { color: #e8bc68; font-size: .75rem; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
    h1 { margin: 5px 0 7px; font-size: clamp(1.6rem, 4vw, 2.45rem); letter-spacing: -.04em; }
    header p { margin: 0; max-width: 590px; color: #b6c1b4; line-height: 1.55; }
    .badge { flex: 0 0 auto; border: 1px solid #53634b; border-radius: 999px; padding: 8px 12px; color: #c9d4b0; font-size: .78rem; }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(250px, 300px); gap: 18px; align-items: stretch; }
    .panel { border: 1px solid #35443d; border-radius: 16px; background: #172321; box-shadow: 0 18px 50px #080e0d66; }
    .preview { padding: clamp(12px, 2vw, 20px); }
    .stage { display: grid; min-height: 390px; place-items: center; overflow: hidden; border-radius: 12px; background-color: #54784e; background-image: linear-gradient(45deg, #ffffff08 25%, transparent 25%, transparent 75%, #ffffff08 75%), linear-gradient(45deg, #ffffff08 25%, transparent 25%, transparent 75%, #ffffff08 75%), linear-gradient(#85a96a 1px, transparent 1px), linear-gradient(90deg, #85a96a 1px, transparent 1px); background-position: 0 0, 16px 16px, 0 0, 0 0; background-size: 32px 32px, 32px 32px, 32px 32px, 32px 32px; }
    canvas { width: min(100%, 360px); height: auto; image-rendering: pixelated; }
    .preview-footer { display: flex; justify-content: space-between; gap: 12px; margin-top: 13px; color: #aeb9aa; font-size: .85rem; }
    .controls { display: flex; flex-direction: column; gap: 17px; padding: 19px; }
    .controls h2 { margin: 0; font-size: 1.05rem; }
    .control-group { display: grid; gap: 9px; }
    .label-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; color: #c5d0c2; font-size: .85rem; }
    .buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    button { min-height: 40px; border: 1px solid #4b5c51; border-radius: 9px; background: #23332d; color: #f5eedb; font: inherit; font-size: .84rem; cursor: pointer; transition: background .15s, border-color .15s, transform .15s; }
    button:hover { border-color: #d3ae61; background: #314338; }
    button:active { transform: translateY(1px); }
    button:focus-visible, input:focus-visible { outline: 3px solid #e8bc68; outline-offset: 3px; }
    button[aria-pressed="true"] { border-color: #e8bc68; background: #4b482d; color: #ffe4a3; }
    .play-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .primary { border-color: #bd9850; background: #6a542d; color: #fff1cd; font-weight: 700; }
    input[type="range"] { width: 100%; accent-color: #e8bc68; }
    .frame-strip { display: flex; gap: 8px; margin-top: 13px; }
    .frame-card { flex: 1; min-width: 0; padding: 9px 5px; border: 1px solid #35443d; border-radius: 8px; text-align: center; color: #9eaa9d; font-size: .72rem; }
    .frame-card[aria-current="true"] { border-color: #e8bc68; color: #ffe4a3; background: #3b3928; }
    .help, #status { color: #aeb9aa; font-size: .82rem; line-height: 1.45; }
    #status { min-height: 1.2em; color: #d5c69c; }
    @media (max-width: 720px) { header { flex-direction: column; } .layout { grid-template-columns: 1fr; } .stage { min-height: 320px; } }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; } }
  </style>
</head>
<body>
<main>
  <header>
    <div>
      <div class="eyebrow">Oficina de sprites · projeto original</div>
      <h1>Estúdio de Animações RPG</h1>
      <p>Monte movimentos expressivos em pixel art com clima aconchegante. Escolha uma sequência, ajuste o ritmo e exporte os quadros para continuar no seu jogo.</p>
    </div>
    <div class="badge">24 × 24 px · 5 animações</div>
  </header>
  <div class="layout">
    <section class="panel preview" aria-label="Prévia da animação">
      <div class="stage"><canvas id="sprite" width="240" height="240" role="img" aria-label="Prévia animada de uma aventureira original em pixel art"></canvas></div>
      <div class="preview-footer"><span id="animation-name">Respirar</span><span id="frame-count">Quadro 1 de 4</span></div>
      <div class="frame-strip" id="frame-strip" aria-label="Quadros da animação"></div>
    </section>
    <section class="panel controls" aria-labelledby="controls-title">
      <h2 id="controls-title">Sequência</h2>
      <div class="buttons" id="animation-buttons" role="group" aria-label="Selecionar animação">
        <button type="button" data-animation="idle" aria-pressed="true">Respirar</button>
        <button type="button" data-animation="walk" aria-pressed="false">Caminhar</button>
        <button type="button" data-animation="run" aria-pressed="false">Correr</button>
        <button type="button" data-animation="attack" aria-pressed="false">Golpear</button>
        <button type="button" data-animation="cast" aria-pressed="false">Lançar magia</button>
      </div>
      <div class="control-group">
        <div class="label-row"><label for="speed">Velocidade</label><output id="speed-value" for="speed">5 FPS</output></div>
        <input id="speed" type="range" min="1" max="12" value="5" aria-label="Velocidade em quadros por segundo">
      </div>
      <div class="play-row">
        <button type="button" id="play" class="primary">Pausar</button>
        <button type="button" id="export">Exportar JSON</button>
      </div>
      <p class="help">Ajuste os quadros e salve a sequência como JSON para integrar ao seu projeto.</p>
      <div id="status" role="status" aria-live="polite"></div>
    </section>
  </div>
</main>
<script>
(() => {
  const canvas = document.querySelector("#sprite");
  const ctx = canvas.getContext("2d");
  const status = document.querySelector("#status");
  const speed = document.querySelector("#speed");
  const animationName = document.querySelector("#animation-name");
  const frameCount = document.querySelector("#frame-count");
  const frameStrip = document.querySelector("#frame-strip");
  let animations = {};
  let state = { animation: "idle", fps: 5, playing: true };
  let frameIndex = 0;
  let lastFrameTime = 0;
  let lastStateKey = "";

  function paint(pose) {
    ctx.clearRect(0, 0, 240, 240);
    ctx.fillStyle = "#18271e";
    ctx.beginPath();
    ctx.ellipse(120, 194, 44, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    const bob = pose.bob || 0;
    const step = pose.step || 0;
    const arm = pose.arm || 0;
    const pixel = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x * 10, (y + bob) * 10, w * 10, h * 10);
    };
    const skin = "#e7b184";
    const hair = "#49352e";
    const coat = "#36765e";
    const shade = "#275642";
    const scarf = "#e7b55c";
    const boots = "#71434a";
    pixel(9, 4, 6, 1, hair);
    pixel(8, 5, 8, 3, hair);
    pixel(9, 6, 6, 3, skin);
    pixel(8, 7, 2, 2, hair);
    pixel(14, 7, 2, 2, hair);
    pixel(10, 7, 1, 1, "#352c29");
    pixel(13, 7, 1, 1, "#352c29");
    pixel(11, 9, 3, 1, "#bd795f");
    pixel(8, 10, 8, 6, coat);
    pixel(8, 11, 2, 4, shade);
    pixel(9, 10, 6, 2, scarf);
    pixel(13, 11, 2, 5, "#a35e45");
    pixel(7, 11 + arm, 2, 4, skin);
    pixel(15, 11 - arm, 2, 4, skin);
    pixel(9, 16, 3, 3 + Math.max(0, step), shade);
    pixel(12, 16, 3, 3 + Math.max(0, -step), coat);
    pixel(8, 19 + Math.max(0, step), 4, 1, boots);
    pixel(12, 19 + Math.max(0, -step), 4, 1, boots);
    pixel(7, 10, 2, 5, "#a35e45");

    if (state.animation === "attack" && pose.effect > 0) {
      pixel(16, 12, 5, 1, "#e9e2d0");
      pixel(19, 10, 1, 3, "#e9e2d0");
      pixel(16, 14, 3, 1, "#e9e2d0");
      pixel(16, 13, 1, 1, "#bd9850");
    }
    if (state.animation === "cast" && pose.effect > 0) {
      const spark = pose.effect > 2 ? "#fff0a8" : "#86d9c2";
      pixel(17, 9, 2, 2, spark);
      pixel(20, 7, 1, 1, "#fff0a8");
      pixel(16, 6, 1, 1, "#fff0a8");
      if (pose.effect > 1) pixel(19, 12, 1, 1, "#a3f0d2");
    }
  }

  function updateControls() {
    const animation = animations[state.animation];
    if (!animation) return;
    document.querySelectorAll("[data-animation]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.animation === state.animation));
    });
    animationName.textContent = animation.label;
    speed.value = String(state.fps);
    document.querySelector("#speed-value").textContent = state.fps + " FPS";
    document.querySelector("#play").textContent = state.playing ? "Pausar" : "Reproduzir";
    document.querySelector("#play").setAttribute("aria-pressed", String(state.playing));
    frameIndex %= animation.frames.length;
    frameCount.textContent = "Quadro " + (frameIndex + 1) + " de " + animation.frames.length;
    frameStrip.replaceChildren(...animation.frames.map((_, index) => {
      const item = document.createElement("div");
      item.className = "frame-card";
      item.textContent = "Q" + (index + 1);
      item.setAttribute("aria-current", String(index === frameIndex));
      return item;
    }));
    paint(animation.frames[frameIndex]);
  }

  async function refreshState() {
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível carregar a animação.");
      const next = await response.json();
      const key = JSON.stringify(next);
      if (key !== lastStateKey) {
        const changedAnimation = next.animation !== state.animation;
        state = next;
        if (changedAnimation) frameIndex = 0;
        lastStateKey = key;
        updateControls();
      }
    } catch (error) {
      status.textContent = error.message;
    }
  }

  async function saveState(update) {
    status.textContent = "";
    try {
      const response = await fetch("/api/animation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(update),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível atualizar a animação.");
      state = result;
      lastStateKey = JSON.stringify(result);
      updateControls();
    } catch (error) {
      status.textContent = error.message;
    }
  }

  document.querySelectorAll("[data-animation]").forEach((button) => {
    button.addEventListener("click", () => {
      frameIndex = 0;
      saveState({ animation: button.dataset.animation });
    });
  });
  speed.addEventListener("input", () => {
    document.querySelector("#speed-value").textContent = speed.value + " FPS";
  });
  speed.addEventListener("change", () => {
    saveState({ animation: state.animation, fps: Number(speed.value) });
  });
  document.querySelector("#play").addEventListener("click", () => {
    saveState({ animation: state.animation, playing: !state.playing });
  });
  document.querySelector("#export").addEventListener("click", async () => {
    const data = animations[state.animation];
    const payload = {
      format: "original-rpg-pixel-animation",
      version: 1,
      animation: state.animation,
      label: data.label,
      frameSize: { width: 24, height: 24 },
      fps: state.fps,
      loop: data.loop,
      frames: data.frames,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "rpg-" + state.animation + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
    status.textContent = "Sequência exportada como JSON.";
  });

  function animate(timestamp) {
    const animation = animations[state.animation];
    if (animation && state.playing && timestamp - lastFrameTime >= 1000 / state.fps) {
      lastFrameTime = timestamp;
      if (frameIndex + 1 < animation.frames.length) {
        frameIndex += 1;
      } else if (animation.loop) {
        frameIndex = 0;
      } else {
        frameIndex = animation.frames.length - 1;
        void saveState({ animation: state.animation, playing: false });
      }
      updateControls();
    }
    requestAnimationFrame(animate);
  }

  fetch("/api/animations", { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error("Não foi possível carregar os quadros.");
      return response.json();
    })
    .then((data) => {
      animations = data;
      updateControls();
      refreshState();
      setInterval(refreshState, 700);
      requestAnimationFrame(animate);
    })
    .catch((error) => { status.textContent = error.message; });
})();
</script>
</body>
</html>`;
}

async function handleRequest(instanceId, request, response) {
    try {
        const pathname = new URL(request.url, "http://127.0.0.1").pathname;
        if (request.method === "GET" && pathname === "/") {
            response.writeHead(200, {
                "content-type": "text/html; charset=utf-8",
                "cache-control": "no-store",
                "x-content-type-options": "nosniff",
            });
            response.end(html());
            return;
        }
        if (request.method === "GET" && pathname === "/api/state") {
            const state = getCanvasState(instanceId);
            sendJson(response, state ? 200 : 404, state ?? { error: "canvas_not_open" });
            return;
        }
        if (request.method === "GET" && pathname === "/api/animations") {
            sendJson(response, 200, ANIMATIONS);
            return;
        }
        if (request.method === "POST" && pathname === "/api/animation") {
            const update = await readJsonBody(request);
            if (!isAnimationUpdate(update)) {
                sendJson(response, 400, { error: "invalid_animation_update" });
                return;
            }
            const state = updateCanvasState(instanceId, update);
            sendJson(response, state ? 200 : 404, state ?? { error: "canvas_not_open" });
            return;
        }
        sendJson(response, 404, { error: "not_found" });
    } catch (error) {
        const status = error instanceof RangeError ? 413 : 400;
        sendJson(response, status, { error: status === 413 ? "request_too_large" : "invalid_request" });
    }
}

export async function startCanvasServer(instanceId) {
    const existing = servers.get(instanceId);
    if (existing) {
        await existing.ready;
        return { url: existing.url };
    }

    const entry = { server: undefined, url: undefined, state: { ...defaultState }, ready: undefined };
    const server = createServer((request, response) => {
        void handleRequest(instanceId, request, response);
    });
    entry.server = server;
    entry.ready = new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    }).then(() => {
        const address = server.address();
        if (!address || typeof address === "string") {
            throw new Error("The canvas server did not receive a TCP address.");
        }
        entry.url = `http://127.0.0.1:${address.port}/`;
    });
    servers.set(instanceId, entry);
    try {
        await entry.ready;
    } catch (error) {
        if (servers.get(instanceId) === entry) servers.delete(instanceId);
        if (server.listening) await new Promise((resolve) => server.close(resolve));
        throw error;
    }
    return { url: entry.url };
}

export async function closeCanvasServer(instanceId) {
    const entry = servers.get(instanceId);
    if (!entry) return;
    servers.delete(instanceId);
    await entry.ready;
    await new Promise((resolve, reject) => {
        entry.server.close((error) => error ? reject(error) : resolve());
    });
}
