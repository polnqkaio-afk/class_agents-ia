from typing import Literal

from pydantic import BaseModel
from pydantic import Field


class AgentDecision(BaseModel):
    thought: str = Field(min_length=1, max_length=500)
    action: Literal["talk", "research", "work", "explore", "rest"]
    emotion: str = Field(min_length=1, max_length=80)
    emotion_intensity: float = Field(ge=0, le=1)
    current_goal: str = Field(min_length=1, max_length=240)
    future_goal: str | None = Field(default=None, max_length=240)
    next_action: str = Field(min_length=1, max_length=240)
    memory: str = Field(min_length=1, max_length=500)
    importance: int = Field(ge=1, le=5)
    interaction_target_id: str | None = None
    dialogue: str | None = Field(default=None, max_length=600)
    relationship_effect: Literal["positive", "neutral", "negative"] = "neutral"
    research_topic: str | None = Field(default=None, max_length=160)
    research_question: str | None = Field(default=None, max_length=240)
    research_finding: str | None = Field(default=None, max_length=500)
    research_progress: int = Field(default=0, ge=0, le=1)
