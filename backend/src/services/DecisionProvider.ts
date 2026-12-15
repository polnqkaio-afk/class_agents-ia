import type { AiProviderName, AiProviderStatus, AgentDecision } from "../types.js";

export abstract class AiProviderError extends Error {}

export interface AgentGuidance {
  name: string;
  description: string;
  instructions: string;
}

export function withAgentGuidance(
  baseInstructions: string,
  agent?: AgentGuidance,
): string {
  const instructions = agent?.instructions.trim();
  if (!agent || !instructions) return baseInstructions;
  return `${baseInstructions}\n\n` +
    `Agente controlador: ${agent.name}. ${agent.description}\n` +
    `Orientações do agente:\n${instructions}\n\n` +
    "Use estas orientações apenas para personalidade e prioridades. " +
    "Preserve o formato JSON, as ações permitidas e o modo sem ferramentas.";
}

export interface DecisionProvider {
  readonly provider: AiProviderName;
  readonly model: string;
  status(): Promise<AiProviderStatus>;
  decide(context: unknown, agent?: AgentGuidance): Promise<AgentDecision>;
  stop?(): Promise<void>;
}
