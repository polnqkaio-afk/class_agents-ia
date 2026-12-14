import type { AiProviderName, AiProviderStatus, AgentDecision } from "../types.js";

export abstract class AiProviderError extends Error {}

export interface DecisionProvider {
  readonly provider: AiProviderName;
  readonly model: string;
  status(): Promise<AiProviderStatus>;
  decide(context: unknown): Promise<AgentDecision>;
  stop?(): Promise<void>;
}
