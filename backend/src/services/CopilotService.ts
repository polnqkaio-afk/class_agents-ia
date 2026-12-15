import {
  CopilotClient,
  RuntimeConnection,
} from "@microsoft/copilot-sdk";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AiProviderStatus, AgentDecision } from "../types.js";
import { AiProviderError, withAgentGuidance } from "./DecisionProvider.js";
import type { AgentGuidance } from "./DecisionProvider.js";
import type { DecisionProvider } from "./DecisionProvider.js";

export class CopilotError extends AiProviderError {}
export class CopilotUnavailableError extends CopilotError {}
export class CopilotResponseError extends CopilotError {}

interface CopilotSession {
  sendAndWait(
    options: { prompt: string },
    timeout?: number,
  ): Promise<{ data: { content?: string } } | undefined>;
  disconnect(): Promise<void>;
}

interface CopilotRuntimeClient {
  start(): Promise<void>;
  stop(): Promise<Error[]>;
  getAuthStatus(): Promise<{ isAuthenticated: boolean; statusMessage?: string }>;
  createSession(options: {
    model: string;
    systemMessage: { mode: "replace"; content: string };
  }): Promise<CopilotSession>;
}

const decisionInstructions =
  "Voce e a mente autonoma de um morador em uma vila viva. Use a personalidade, " +
  "objetivos, emocoes, relacoes e memorias recebidos. A rotina e uma preferencia, " +
  "nao um roteiro. Nao invente eventos passados. Retorne somente um objeto JSON " +
  "valido com thought, action (talk|research|work|explore|rest), emotion, " +
  "emotion_intensity (0-1), current_goal, future_goal (texto ou null), next_action, " +
  "memory, importance (1-5), interaction_target_id (texto ou null), dialogue " +
  "(texto ou null), relationship_effect (positive|neutral|negative), research_topic, " +
  "research_question e research_finding (texto ou null), e research_progress (0-1).";

function createClient(): CopilotRuntimeClient {
  const token = process.env.COPILOT_GITHUB_TOKEN;
  return new CopilotClient({
    mode: "empty",
    runtime: RuntimeConnection.forSpawnedStdio({
      baseDirectory: process.env.COPILOT_HOME ?? join(homedir(), ".copilot"),
    }),
    ...(token ? { github: { token } } : {}),
  });
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isAgentDecision(value: unknown): value is AgentDecision {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const decision = value as Record<string, unknown>;
  return (
    typeof decision.thought === "string" &&
    ["talk", "research", "work", "explore", "rest"].includes(String(decision.action)) &&
    typeof decision.emotion === "string" &&
    typeof decision.emotion_intensity === "number" &&
    decision.emotion_intensity >= 0 && decision.emotion_intensity <= 1 &&
    typeof decision.current_goal === "string" &&
    isStringOrNull(decision.future_goal) &&
    typeof decision.next_action === "string" &&
    typeof decision.memory === "string" &&
    Number.isInteger(decision.importance) &&
    Number(decision.importance) >= 1 && Number(decision.importance) <= 5 &&
    isStringOrNull(decision.interaction_target_id) &&
    isStringOrNull(decision.dialogue) &&
    ["positive", "neutral", "negative"].includes(String(decision.relationship_effect)) &&
    isStringOrNull(decision.research_topic) &&
    isStringOrNull(decision.research_question) &&
    isStringOrNull(decision.research_finding) &&
    typeof decision.research_progress === "number" &&
    decision.research_progress >= 0 && decision.research_progress <= 1
  );
}

function parseDecision(content: string): AgentDecision {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    throw new CopilotResponseError("A decisao do Copilot nao corresponde a JSON valido.");
  }

  if (!isAgentDecision(value)) {
    throw new CopilotResponseError("A decisao do Copilot nao corresponde ao formato esperado.");
  }
  return value;
}

export class CopilotService implements DecisionProvider {
  readonly provider = "copilot" as const;
  readonly model: string;
  private readonly timeoutSeconds: number;
  private readonly client: CopilotRuntimeClient;
  private startPromise: Promise<void> | null = null;

  constructor(
    model = process.env.COPILOT_MODEL ?? "auto",
    timeoutSeconds = Number(process.env.COPILOT_TIMEOUT_SECONDS ?? 120),
    client: CopilotRuntimeClient = createClient(),
  ) {
    this.model = model;
    this.timeoutSeconds = timeoutSeconds;
    this.client = client;
  }

  async status(): Promise<AiProviderStatus> {
    await this.ensureStarted();
    try {
      const auth = await this.client.getAuthStatus();
      return {
        provider: this.provider,
        model: this.model,
        available: auth.isAuthenticated,
        service_available: true,
        error: auth.isAuthenticated
          ? null
          : auth.statusMessage ?? "Entre no GitHub Copilot para habilitar as decisoes dos agentes.",
      };
    } catch (error) {
      throw new CopilotUnavailableError(
        `Nao foi possivel consultar a autenticacao do Copilot: ${errorMessage(error)}`,
      );
    }
  }

  async decide(context: unknown, agent?: AgentGuidance): Promise<AgentDecision> {
    await this.ensureStarted();
    let session: CopilotSession | undefined;
    try {
      session = await this.client.createSession({
        model: this.model,
        systemMessage: {
          mode: "replace",
          content: withAgentGuidance(decisionInstructions, agent),
        },
      });
      const response = await session.sendAndWait(
        { prompt: JSON.stringify(context) },
        this.timeoutSeconds * 1000,
      );
      if (typeof response?.data.content !== "string" || !response.data.content.trim()) {
        throw new CopilotResponseError("A resposta do Copilot nao contem uma decisao.");
      }
      return parseDecision(response.data.content);
    } catch (error) {
      if (error instanceof CopilotError) throw error;
      throw new CopilotUnavailableError(
        `Nao foi possivel obter uma decisao do GitHub Copilot: ${errorMessage(error)}`,
      );
    } finally {
      if (session) await session.disconnect();
    }
  }

  async stop(): Promise<void> {
    if (!this.startPromise) return;
    await this.startPromise;
    const errors = await this.client.stop();
    this.startPromise = null;
    if (errors.length > 0) {
      throw new CopilotUnavailableError(
        `O runtime do Copilot encontrou erros ao encerrar: ${errors.map(errorMessage).join("; ")}`,
      );
    }
  }

  private async ensureStarted(): Promise<void> {
    if (!this.startPromise) {
      this.startPromise = this.client.start().catch((error: unknown) => {
        this.startPromise = null;
        throw new CopilotUnavailableError(
          `Nao foi possivel iniciar o runtime do Copilot: ${errorMessage(error)}`,
        );
      });
    }
    await this.startPromise;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
