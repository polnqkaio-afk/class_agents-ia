from abc import ABC
from abc import abstractmethod

from app.ai.decision import AgentDecision


class DecisionProvider(ABC):
    model: str

    @abstractmethod
    async def status(self) -> dict:
        raise NotImplementedError

    @abstractmethod
    async def decide(self, context: dict) -> AgentDecision:
        raise NotImplementedError
