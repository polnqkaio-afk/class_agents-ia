export type AgentAction = "talk" | "research" | "work" | "explore" | "rest";
export type AiProviderName = "ollama" | "copilot";

export interface AgentDecision {
  thought: string;
  action: AgentAction;
  emotion: string;
  emotion_intensity: number;
  current_goal: string;
  future_goal: string | null;
  next_action: string;
  memory: string;
  importance: number;
  interaction_target_id: string | null;
  dialogue: string | null;
  relationship_effect: "positive" | "neutral" | "negative";
  research_topic: string | null;
  research_question: string | null;
  research_finding: string | null;
  research_progress: number;
}

export interface AiProviderStatus {
  provider: AiProviderName;
  base_url?: string;
  model: string;
  available: boolean;
  service_available: boolean;
  error: string | null;
}
