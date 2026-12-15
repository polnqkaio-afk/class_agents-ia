import assert from "node:assert/strict";
import test from "node:test";
import {
  CopilotResponseError,
  CopilotService,
} from "../src/services/CopilotService.js";
import type { AgentDecision } from "../src/types.js";

const sampleDecision: AgentDecision = {
  thought: "Quero conversar com Liora sobre o mapa.",
  action: "talk",
  emotion: "curioso",
  emotion_intensity: 0.8,
  current_goal: "Conhecer as observacoes de Liora",
  future_goal: "Criar um mapa compartilhado",
  next_action: "Conversar com Liora",
  memory: "Decidi conversar sobre as trilhas.",
  importance: 4,
  interaction_target_id: "liora",
  dialogue: "O que voce descobriu nas trilhas?",
  relationship_effect: "positive",
  research_topic: null,
  research_question: null,
  research_finding: null,
  research_progress: 0,
};

test("Copilot decisions start one runtime and always disconnect their session", async () => {
  let startCalls = 0;
  let disconnectCalls = 0;
  let receivedModel = "";
  let receivedInstructions = "";
  const client = {
    start: async () => { startCalls += 1; },
    stop: async () => [],
    getAuthStatus: async () => ({ isAuthenticated: true }),
    createSession: async (options: {
      model: string;
      systemMessage: { mode: "replace"; content: string };
    }) => {
      receivedModel = options.model;
      receivedInstructions = options.systemMessage.content;
      return {
        sendAndWait: async () => ({ data: { content: JSON.stringify(sampleDecision) } }),
        disconnect: async () => { disconnectCalls += 1; },
      };
    },
  };
  const provider = new CopilotService("auto", 10_000, client);

  assert.equal((await provider.status()).available, true);
  assert.deepEqual(await provider.decide(
    { npc: { id: "claude" } },
    {
      name: "Peeta",
      description: "Ajuda os moradores.",
      instructions: "Priorize o bem-estar da comunidade.",
    },
  ), sampleDecision);
  assert.equal(startCalls, 1);
  assert.equal(receivedModel, "auto");
  assert.match(receivedInstructions, /Priorize o bem-estar da comunidade/);
  assert.equal(disconnectCalls, 1);
});

test("Copilot rejects invalid decision JSON and disconnects the session", async () => {
  let disconnectCalls = 0;
  const client = {
    start: async () => {},
    stop: async () => [],
    getAuthStatus: async () => ({ isAuthenticated: true }),
    createSession: async () => ({
      sendAndWait: async () => ({ data: { content: '{"action":"delete"}' } }),
      disconnect: async () => { disconnectCalls += 1; },
    }),
  };
  const provider = new CopilotService("auto", 10_000, client);

  await assert.rejects(provider.decide({}), CopilotResponseError);
  assert.equal(disconnectCalls, 1);
});
