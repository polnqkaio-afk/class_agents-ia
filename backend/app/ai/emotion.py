from app.ai.models import AgentMind


class EmotionSystem:
    def apply(self, mind: AgentMind, emotion: str, intensity: float) -> None:
        mind.emotion = emotion
        mind.emotion_intensity = max(0.0, min(1.0, intensity))
