import "dotenv/config";
import http from "node:http";
import express from "express";
import cors from "cors";
import { Server as SocketServer } from "socket.io";
import { PrismaClient } from "@prisma/client";
import { discoverCustomAgents } from "./customAgents.js";
import type { CustomAgentDefinition } from "./customAgents.js";
import { AiProviderError } from "./services/DecisionProvider.js";
import type { DecisionProvider } from "./services/DecisionProvider.js";
import { CopilotService } from "./services/CopilotService.js";
import { OllamaService } from "./services/OllamaService.js";
import type { AgentDecision, AiProviderStatus } from "./types.js";
import { FarmWorld, Npc } from "./world.js";

const app = express();
app.use(cors({ origin: ["http://localhost:5173", "http://127.0.0.1:5173"] }));
app.use(express.json());

const server = http.createServer(app);
const io = new SocketServer(server, { cors: { origin: ["http://localhost:5173", "http://127.0.0.1:5173"] } });

const prisma = new PrismaClient();

function createDecisionProvider(): DecisionProvider {
  const selectedProvider = (process.env.AI_PROVIDER ?? "ollama").trim().toLowerCase();
  if (selectedProvider === "ollama") return new OllamaService();
  if (selectedProvider === "copilot") return new CopilotService();
  throw new Error(`AI_PROVIDER invalido: '${selectedProvider}'. Use 'ollama' ou 'copilot'.`);
}

const decisionProvider = createDecisionProvider();
const world = new FarmWorld(decisionProvider.provider);
let customAgentDefinitions = new Map<string, CustomAgentDefinition>();
let autonomyTimer: NodeJS.Timeout | undefined;
let shutdownPromise: Promise<void> | null = null;

async function getProviderStatus(): Promise<AiProviderStatus> {
  try {
    return await decisionProvider.status();
  } catch (error) {
    return {
      provider: decisionProvider.provider,
      model: decisionProvider.model,
      available: false,
      service_available: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function shutdown(): Promise<void> {
  if (!shutdownPromise) {
    if (autonomyTimer) clearInterval(autonomyTimer);
    shutdownPromise = new Promise<void>((resolve) => io.close(() => resolve()))
      .then(async () => {
        await decisionProvider.stop?.();
        await prisma.$disconnect();
      });
  }
  return shutdownPromise;
}

function registerShutdownHandlers(): void {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void shutdown().catch((error: unknown) => {
        console.error(`Falha ao encerrar o servidor apos ${signal}:`, error);
        process.exitCode = 1;
      });
    });
  }
}

async function saveWorld() {
  await prisma.worldSnapshot.upsert({
    where: { id: "main" },
    update: { payload: world.snapshot() },
    create: { id: "main", payload: world.snapshot() },
  });
  io.emit("world-state", world.state());
}

async function reloadCustomAgents() {
  const customAgents = await discoverCustomAgents();
  customAgentDefinitions = new Map(customAgents.map((agent) => [agent.id, agent]));
  world.configureCustomAgents(customAgents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    description: agent.description,
    scope: agent.scope,
    source: agent.source,
    configured: agent.configured,
  })));
}

function stateResponse() {
  return world.state();
}

function gameError(action: () => unknown) {
  try {
    const result = action();
    void saveWorld();
    return result;
  } catch (error) {
    throw error;
  }
}

app.get("/", (_req, res) => res.json({ status: "running", game: "/game/state", ai_control_center: "/ai/status", debug: "/debug/health" }));
app.get("/game/state", (_req, res) => res.json(stateResponse()));
app.post("/agents/reload", async (_req, res) => {
  try {
    await reloadCustomAgents();
    await saveWorld();
    res.json(stateResponse());
  } catch (error) {
    console.error("Falha ao carregar os agentes personalizados:", error);
    res.status(500).json({
      detail: error instanceof Error ? error.message : "Falha ao carregar os agentes personalizados.",
    });
  }
});
app.post("/game/time/advance", (_req, res) => { world.advanceTime(); res.json(gameError(() => stateResponse())); });
app.post("/game/plots/:plotId/plant", (req, res) => {
  const plot = world.plots.find((item) => item.id === req.params.plotId);
  if (!plot) { res.status(409).json({ detail: "Canteiro nao encontrado." }); return; }
  if (plot.crop) { res.status(409).json({ detail: "Esse canteiro ja tem uma plantacao." }); return; }
  if (world.seeds <= 0) { res.status(409).json({ detail: "Voce nao tem sementes." }); return; }
  plot.crop = "Nabo"; plot.days_to_harvest = 3; world.seeds -= 1;
  world.notice = `Nabo plantado em ${plot.id}.`; world.addEvent("plant", world.notice, []);
  res.json(gameError(() => stateResponse()));
});
app.post("/game/plots/:plotId/water", (req, res) => {
  const plot = world.plots.find((item) => item.id === req.params.plotId);
  if (!plot) { res.status(409).json({ detail: "Canteiro nao encontrado." }); return; }
  if (!plot.crop) { res.status(409).json({ detail: "Esse canteiro esta vazio." }); return; }
  plot.watered_today = true; world.notice = `${plot.id} foi irrigado.`; world.addEvent("water", world.notice, []);
  res.json(gameError(() => stateResponse()));
});
app.post("/game/plots/:plotId/harvest", (req, res) => {
  const plot = world.plots.find((item) => item.id === req.params.plotId);
  if (!plot) { res.status(409).json({ detail: "Canteiro nao encontrado." }); return; }
  if (!plot.crop || plot.days_to_harvest !== 0) { res.status(409).json({ detail: "Essa plantacao ainda nao esta pronta." }); return; }
  plot.crop = null; plot.days_to_harvest = null; plot.watered_today = false; world.coins += 8;
  world.notice = "Colheita realizada."; world.addEvent("harvest", world.notice, []);
  res.json(gameError(() => stateResponse()));
});
app.post("/game/npcs/:npcId/tasks", (req, res) => {
  const npc = world.findNpc(req.params.npcId);
  const title = String(req.body?.title ?? "").trim();
  if (!npc) { res.status(404).json({ detail: "Morador nao encontrado." }); return; }
  if (!title || title.length > 160) { res.status(409).json({ detail: "Informe um titulo valido." }); return; }
  world.tasks.push({ id: `task-${world.next_task_number++}`, title, npc_id: npc.id, status: "in_progress" });
  npc.current_task_id = `task-${world.next_task_number - 1}`;
  world.notice = `${npc.name} recebeu a tarefa: ${title}.`;
  res.json(gameError(() => stateResponse()));
});
app.put("/game/npcs/:npcId/controller", (req, res) => {
  const npc = world.findNpc(req.params.npcId);
  const agentId = String(req.body?.agent_id ?? "").trim();
  if (!npc) { res.status(404).json({ detail: "Morador nao encontrado." }); return; }
  if (!agentId) { res.status(409).json({ detail: "Informe um agente controlador." }); return; }
  const controller = world.controller_options.find((agent) => agent.id === agentId);
  if (!controller) { res.status(404).json({ detail: "Agente controlador nao encontrado." }); return; }
  npc.controller_agent_id = agentId;
  world.notice = `${npc.name} foi integrado ao agente ${controller.name}.`;
  res.json(gameError(() => stateResponse()));
});
app.put("/game/observer", (req, res) => {
  world.observer_enabled = Boolean(req.body?.enabled);
  world.notice = world.observer_enabled ? "Modo observador ativado." : "Modo observador pausado.";
  res.json(gameError(() => stateResponse()));
});
app.post("/game/tasks/:taskId/complete", (req, res) => {
  const task = world.tasks.find((item) => item.id === req.params.taskId);
  if (!task) { res.status(404).json({ detail: "Tarefa nao encontrada." }); return; }
  task.status = "done";
  const npc = world.findNpc(task.npc_id);
  if (npc?.current_task_id === task.id) npc.current_task_id = null;
  world.notice = `Tarefa concluida: ${task.title}.`;
  res.json(gameError(() => stateResponse()));
});

app.get("/ai/status", async (_req, res) => {
  res.json(await getProviderStatus());
});
app.get("/ai/npcs", (_req, res) => res.json(world.state().npcs));
app.get("/ai/npcs/:npcId", (req, res) => {
  const npc = world.state().npcs.find((item) => item.id === req.params.npcId);
  if (!npc) { res.status(404).json({ detail: "NPC nao encontrado." }); return; }
  res.json(npc);
});
app.get("/ai/events", (_req, res) => res.json(world.events.slice(0, 100)));

async function advanceNpc(npcId: string) {
  const npc = world.findNpc(npcId);
  if (!npc) throw new Error("Morador nao encontrado.");
  if (npc.manually_integrated && !npc.controller_agent_id) throw new Error(`${npc.name} ainda aguarda integracao.`);
  let decision: AgentDecision;
  try {
    const agent = npc.controller_agent_id
      ? customAgentDefinitions.get(npc.controller_agent_id)
      : undefined;
    decision = await decisionProvider.decide(world.context(npc), agent);
  } catch (error) {
    npc.mind.provider_status = "unavailable";
    npc.mind.provider_error = error instanceof Error ? error.message : String(error);
    await saveWorld();
    throw error;
  }
  world.applyDecision(npc, decision);
  await saveWorld();
  return world.state();
}

app.post("/ai/npcs/:npcId/think", async (req, res) => {
  try { res.json(await advanceNpc(req.params.npcId)); }
  catch (error) {
    if (error instanceof AiProviderError) { res.status(503).json({ detail: error.message }); return; }
    if (error instanceof Error && /aguar|encontrado|indicou/.test(error.message)) {
      res.status(error.message.includes("encontrado") ? 404 : 409).json({ detail: error.message });
      return;
    }
    res.status(409).json({ detail: error instanceof Error ? error.message : "Decisao invalida." });
  }
});
app.get("/debug/health", async (_req, res) => {
  res.json({
    service: "running",
    agents: world.npcs.length,
    observer_enabled: world.observer_enabled,
    ai_provider: await getProviderStatus(),
  });
});

async function autonomyTick() {
  if (!world.observer_enabled || world.npcs.length === 0) return;
  const npc = world.npcs[world.npc_cursor % world.npcs.length];
  world.npc_cursor = (world.npc_cursor + 1) % world.npcs.length;
  if (npc.controller_agent_id) {
    try {
      await advanceNpc(npc.id);
      world.notice = `${npc.name} tomou uma decisao autonoma.`;
    } catch (error) {
      world.notice = `${npc.name}: ${error instanceof Error ? error.message : "Falha ao pensar."}`;
    }
  }
  if (world.npc_cursor === 0) world.advanceTime();
  await saveWorld();
}

io.on("connection", (socket) => socket.emit("world-state", world.state()));

async function start() {
  const snapshot = await prisma.worldSnapshot.findUnique({ where: { id: "main" } });
  if (snapshot) world.restore(snapshot.payload);
  await reloadCustomAgents();
  await saveWorld();
  const interval = Number(process.env.AI_TICK_INTERVAL_SECONDS ?? 10) * 1000;
  autonomyTimer = setInterval(() => void autonomyTick(), interval);
  const port = Number(process.env.PORT ?? 8000);
  server.listen(port, "0.0.0.0", () => {
    console.log(`AI World Server listening on http://localhost:${port}`);
    registerShutdownHandlers();
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
