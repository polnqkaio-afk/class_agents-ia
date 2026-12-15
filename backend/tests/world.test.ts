import assert from "node:assert/strict";
import test from "node:test";
import { FarmWorld } from "../src/world.js";

test("the world creates four limited houses and NPC relationships", () => {
  const world = new FarmWorld();
  assert.equal(world.village_map.locations.filter((item) => item.type === "house").length, 4);
  assert.equal(world.npcs.length, 5);
});

test("the selected AI provider is retained when restoring a world snapshot", () => {
  const source = new FarmWorld("ollama");
  const world = new FarmWorld("copilot");

  world.restore(source.snapshot());

  assert.equal(world.state().npcs[0].provider, "copilot");
});

test("custom agents appear in the catalog and can control residents", () => {
  const world = new FarmWorld();
  world.configureCustomAgents([{
    id: "workspace-copilot-peeta",
    name: "Peeta",
    description: "Ajuda os moradores.",
    scope: "workspace",
    source: "Workspace · Copilot",
    configured: true,
  }]);

  assert.ok(world.state().agents.some((agent) => agent.id === "workspace-copilot-peeta"));
  assert.ok(world.state().controller_options.some((agent) => agent.id === "workspace-copilot-peeta"));
  assert.equal(world.state().agents.find((agent) => agent.id === "map-agent")?.can_control, false);
});

test("a positive talk decision updates both residents", () => {
  const world = new FarmWorld();
  world.applyDecision(world.findNpc("claude")!, {
    thought: "Vou conhecer melhor Liora.",
    action: "talk",
    emotion: "curioso",
    emotion_intensity: 0.8,
    current_goal: "Conhecer Liora",
    future_goal: "Criar um mapa",
    next_action: "Conversar com Liora",
    memory: "Conversei com Liora.",
    importance: 4,
    interaction_target_id: "liora",
    dialogue: "Como podemos mapear a vila juntos?",
    relationship_effect: "positive",
    research_topic: null,
    research_question: null,
    research_finding: null,
    research_progress: 0,
  });

  const claude = world.findNpc("claude")!;
  const liora = world.findNpc("liora")!;
  assert.ok(claude.mind.relationships.some((item) => item.npc_id === "liora" && item.affinity === 2));
  assert.ok(liora.mind.relationships.some((item) => item.npc_id === "claude" && item.affinity === 2));
});
