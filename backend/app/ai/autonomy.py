import asyncio
import logging

from app.ai.orchestrator import AgentDecisionService
from app.ai.providers.ollama import OllamaError
from app.database.world_repository import WorldRepository


logger = logging.getLogger(__name__)


class AutonomyRunner:
    def __init__(
        self,
        world,
        decision_service: AgentDecisionService,
        repository: WorldRepository,
        interval_seconds: float,
    ) -> None:
        self.world = world
        self.decision_service = decision_service
        self.repository = repository
        self.interval_seconds = interval_seconds
        self._round_succeeded = True

    async def run(self) -> None:
        while True:
            await asyncio.sleep(self.interval_seconds)
            await self.tick()

    async def tick(self) -> None:
        if not self.world.observer_enabled or not self.world.npcs:
            return

        npc = self.world.npcs[self.world.npc_cursor % len(self.world.npcs)]
        self.world.npc_cursor = (self.world.npc_cursor + 1) % len(self.world.npcs)
        if not npc.manually_integrated or npc.controller_agent_id:
            try:
                await self.decision_service.advance(self.world, npc)
            except OllamaError as error:
                self._round_succeeded = False
                self.world.notice = f"{npc.name}: {error}"
                logger.warning("Ollama decision failed for NPC %s: %s", npc.id, error)
            else:
                self.world.notice = f"{npc.name} tomou uma decisão autônoma."

        if self.world.npc_cursor == 0:
            if self._round_succeeded:
                self.world.advance_time()
            self._round_succeeded = True
        self.repository.save(self.world.snapshot())

    async def advance_npc(self, npc_id: str) -> dict:
        npc = self.world.find_npc(npc_id)
        if npc.manually_integrated and not npc.controller_agent_id:
            raise ValueError(f"{npc.name} ainda aguarda integração.")
        try:
            await self.decision_service.advance(self.world, npc)
        except OllamaError:
            self.repository.save(self.world.snapshot())
            raise
        self.repository.save(self.world.snapshot())
        return self.world.state()
