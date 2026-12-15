import type { AiProviderStatus, AgentDecision } from "../types.js";
import { AiProviderError, withAgentGuidance } from "./DecisionProvider.js";
import type { AgentGuidance } from "./DecisionProvider.js";
import type { DecisionProvider } from "./DecisionProvider.js";

export class OllamaError extends AiProviderError {}
export class OllamaUnavailableError extends OllamaError {}
export class OllamaModelUnavailableError extends OllamaError {}
export class OllamaTimeoutError extends OllamaError {}
export class OllamaResponseError extends OllamaError {}

export class OllamaService implements DecisionProvider {
  readonly provider = "ollama" as const;

  constructor(
    private readonly baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
    readonly model = process.env.OLLAMA_MODEL ?? "qwen3:latest",
    private readonly timeoutSeconds = Number(process.env.OLLAMA_TIMEOUT_SECONDS ?? 120),
  ) {
    const url = new URL(baseUrl);
    if (!["http:", "https:"].includes(url.protocol) ||
        !["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
      throw new Error("O Ollama deve usar um endereco local.");
    }
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async status(): Promise<AiProviderStatus> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw new OllamaUnavailableError("O Ollama local indisponivel.");
      const payload = await response.json() as { models?: Array<{ name?: string }> };
      const names = (payload.models ?? []).map((item) => item.name).filter(Boolean) as string[];
      const available = names.includes(this.model);
      return {
        provider: this.provider,
        base_url: this.baseUrl,
        model: this.model,
        available,
        service_available: true,
        error: available ? null : `Modelo '${this.model}' nao encontrado no Ollama.`,
      };
    } catch (error) {
      if (error instanceof OllamaUnavailableError) throw error;
      throw new OllamaUnavailableError(
        `Nao foi possivel conectar ao Ollama local em ${this.baseUrl}.`,
      );
    }
  }

  async decide(context: unknown, agent?: AgentGuidance): Promise<AgentDecision> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutSeconds * 1000);
    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          stream: false,
          format: "json",
          messages: [
            {
              role: "system",
              content: withAgentGuidance(
                "Voce e a mente autonoma de um morador em uma vila viva. Decida com base " +
                "na personalidade, objetivos, emocoes, relacoes e memorias. A rotina e uma " +
                "preferencia, nao um roteiro. Nao invente eventos passados e produza dialogos " +
                "originais. Retorne JSON com: thought, action (talk|research|work|explore|rest), " +
                "emotion, emotion_intensity (0-1), current_goal, future_goal, next_action, memory, " +
                "importance (1-5), interaction_target_id, dialogue, relationship_effect " +
                "(positive|neutral|negative), research_topic, research_question, research_finding, " +
                "research_progress (0-1).",
                agent,
              ),
            },
            { role: "user", content: JSON.stringify(context) },
          ],
          options: { temperature: 0.7, num_predict: 500 },
        }),
        signal: controller.signal,
      });
      if (response.status === 404) {
        throw new OllamaModelUnavailableError(
          `O modelo '${this.model}' nao esta disponivel no Ollama local.`,
        );
      }
      if (!response.ok) {
        throw new OllamaError(`O Ollama retornou HTTP ${response.status}.`);
      }
      const payload = await response.json() as {
        message?: { content?: string };
        error?: string;
      };
      if (payload.error) throw new OllamaResponseError(payload.error);
      if (!payload.message?.content) {
        throw new OllamaResponseError("A resposta do Ollama nao contem uma decisao.");
      }
      try {
        return JSON.parse(payload.message.content) as AgentDecision;
      } catch {
        throw new OllamaResponseError("A decisao do Ollama nao corresponde a JSON valido.");
      }
    } catch (error) {
      if (error instanceof OllamaError) throw error;
      if (controller.signal.aborted) {
        throw new OllamaTimeoutError(
          `O Ollama excedeu o tempo limite de ${this.timeoutSeconds} segundos.`,
        );
      }
      throw new OllamaUnavailableError(
        `Nao foi possivel conectar ao Ollama local em ${this.baseUrl}.`,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
