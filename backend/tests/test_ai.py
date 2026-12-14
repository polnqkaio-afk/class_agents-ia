import asyncio
import json
import unittest
from io import BytesIO
from unittest.mock import patch
from urllib.error import URLError

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.ai.decision import AgentDecision
from app.ai.autonomy import AutonomyRunner
from app.ai.memory import MemorySystem
from app.ai.models import AgentTask
from app.ai.models import AgentMind
from app.ai.orchestrator import AgentDecisionService
from app.ai.providers.ollama import OllamaProvider
from app.ai.providers.ollama import OllamaResponseError
from app.ai.providers.ollama import OllamaTimeoutError
from app.ai.providers.ollama import OllamaUnavailableError
from app.database.models import Base
from app.database.world_repository import WorldRepository
from app.game.world import FarmWorld


def sample_decision(**overrides):
    values = {
        "thought": "Quero entender como os moradores escolhem o que pesquisar.",
        "action": "talk",
        "emotion": "curioso",
        "emotion_intensity": 0.8,
        "current_goal": "Conhecer as ideias de Liora",
        "future_goal": "Criar um mapa compartilhado da vila",
        "next_action": "Conversar com Liora sobre observações recentes",
        "memory": "Decidi conversar com Liora sobre o céu e os mapas.",
        "importance": 4,
        "interaction_target_id": "liora",
        "dialogue": "Que mudança recente no céu chamou sua atenção?",
        "relationship_effect": "positive",
        "research_topic": None,
        "research_question": None,
        "research_finding": None,
        "research_progress": 0,
    }
    values.update(overrides)
    return values


class AgentMemoryTests(unittest.TestCase):
    def test_important_memories_are_retained_long_term(self):
        mind = AgentMind()
        memory = MemorySystem()

        record = memory.record(
            mind,
            "A vila encontrou uma nova fonte de água.",
            day=3,
            source="discovery",
            importance=5,
        )

        self.assertEqual(mind.short_term_memory[0], record)
        self.assertEqual(mind.long_term_memory[0], record)


class OllamaProviderTests(unittest.TestCase):
    def test_decision_is_parsed_from_local_ollama_response(self):
        response_body = json.dumps(
            {"message": {"content": json.dumps(sample_decision(), ensure_ascii=False)}}
        ).encode("utf-8")
        provider = OllamaProvider()

        with patch(
            "app.ai.providers.ollama.urlopen",
            return_value=BytesIO(response_body),
        ):
            decision = asyncio.run(provider.decide({"npc": {"id": "claude"}}))

        self.assertIsInstance(decision, AgentDecision)
        self.assertEqual(decision.action, "talk")
        self.assertEqual(decision.interaction_target_id, "liora")

    def test_status_surfaces_missing_local_ollama(self):
        provider = OllamaProvider()

        with patch(
            "app.ai.providers.ollama.urlopen",
            side_effect=URLError("connection refused"),
        ):
            with self.assertRaises(OllamaUnavailableError):
                asyncio.run(provider.status())

    def test_slow_local_model_reports_a_timeout_separately(self):
        provider = OllamaProvider(timeout_seconds=1)

        with patch(
            "app.ai.providers.ollama.urlopen",
            side_effect=TimeoutError("model generation is still running"),
        ):
            with self.assertRaises(OllamaTimeoutError):
                asyncio.run(provider.decide({"npc": {"id": "claude"}}))

    def test_provider_rejects_non_local_endpoint(self):
        with self.assertRaises(ValueError):
            OllamaProvider(base_url="https://example.invalid")


class AgentDecisionServiceTests(unittest.TestCase):
    def test_autonomous_conversation_updates_both_memories_and_relationships(self):
        class FakeProvider:
            async def decide(self, context):
                return AgentDecision.model_validate(sample_decision())

        world = FarmWorld()
        service = AgentDecisionService(FakeProvider())

        asyncio.run(service.advance(world, world.find_npc("claude")))

        claude = world.find_npc("claude")
        liora = world.find_npc("liora")
        self.assertEqual(claude.mind.provider_status, "online")
        self.assertEqual(
            claude.mind.future_goals[0].description,
            "Criar um mapa compartilhado da vila",
        )
        self.assertEqual(claude.mind.relationships[0].npc_id, "liora")
        self.assertEqual(claude.mind.relationships[0].affinity, 2)
        self.assertTrue(any("Liora" in item.text for item in claude.mind.short_term_memory))
        self.assertTrue(any("Claude" in item.text for item in liora.mind.short_term_memory))
        self.assertEqual(world.events[0]["type"], "conversation")

    def test_research_decision_updates_research_and_active_task(self):
        class FakeProvider:
            async def decide(self, context):
                return AgentDecision.model_validate(
                    sample_decision(
                        action="research",
                        interaction_target_id=None,
                        dialogue=None,
                        current_goal="Investigar a qualidade do solo",
                        next_action="Comparar os registros de solo",
                        research_topic="Composição do solo",
                        research_question="Como a umidade afeta a composição?",
                        research_finding="Os registros recentes mostram maior retenção em solo argiloso.",
                        research_progress=1,
                    )
                )

        world = FarmWorld()
        service = AgentDecisionService(FakeProvider())

        asyncio.run(service.advance(world, world.find_npc("claude")))

        mind = world.find_npc("claude").mind
        self.assertEqual(mind.research.topic, "Composição do solo")
        self.assertEqual(mind.research.progress, 20)
        self.assertEqual(mind.current_task.action, "research")

    def test_invalid_conversation_target_is_not_applied(self):
        class FakeProvider:
            async def decide(self, context):
                return AgentDecision.model_validate(
                    sample_decision(interaction_target_id="missing")
                )

        world = FarmWorld()
        service = AgentDecisionService(FakeProvider())

        with self.assertRaisesRegex(OllamaResponseError, "morador que não existe"):
            asyncio.run(service.advance(world, world.find_npc("claude")))

        self.assertEqual(world.events, [])

    def test_unavailable_ollama_does_not_fall_back_to_a_scripted_decision(self):
        class FakeProvider:
            async def decide(self, context):
                raise OllamaUnavailableError("Ollama local indisponível.")

        world = FarmWorld()
        claude = world.find_npc("claude")
        original_thought = claude.mind.thought
        service = AgentDecisionService(FakeProvider())

        with self.assertRaises(OllamaUnavailableError):
            asyncio.run(service.advance(world, claude))

        self.assertEqual(claude.mind.thought, original_thought)
        self.assertEqual(claude.mind.provider_status, "unavailable")
        self.assertEqual(claude.mind.provider_error, "Ollama local indisponível.")


class WorldPersistenceTests(unittest.TestCase):
    def test_world_snapshot_restores_agent_state(self):
        engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(bind=engine)
        repository = WorldRepository(sessionmaker(bind=engine))
        world = FarmWorld()
        world.assign_controller("liora", "character-agent")
        world.find_npc("liora").mind.thought = "Lembro do mapa da vila."
        MemorySystem().record(
            world.find_npc("liora").mind,
            "Conversei sobre o mapa.",
            day=2,
            source="conversation",
            importance=5,
        )
        world.find_npc("liora").mind.current_task = AgentTask(
            title="Pesquisar caminhos",
            action="research",
            status="in_progress",
            started_day=2,
            updated_day=2,
        )
        repository.save(world.snapshot())

        restored = FarmWorld()
        restored.restore(repository.load())

        liora = restored.find_npc("liora")
        self.assertEqual(liora.controller_agent_id, "character-agent")
        self.assertEqual(liora.mind.thought, "Lembro do mapa da vila.")
        self.assertEqual(liora.mind.short_term_memory[0].text, "Conversei sobre o mapa.")
        self.assertEqual(liora.mind.current_task.title, "Pesquisar caminhos")
        self.assertEqual(restored.village_map["limits"]["hotel_rooms"], 8)
        engine.dispose()


class AutonomyRunnerTests(unittest.TestCase):
    def test_observer_advances_world_after_a_successful_agent_round(self):
        class FakeProvider:
            async def decide(self, context):
                return AgentDecision.model_validate(
                    sample_decision(
                        action="rest",
                        interaction_target_id=None,
                        dialogue=None,
                    )
                )

        class FakeRepository:
            def __init__(self):
                self.saved = None

            def save(self, payload):
                self.saved = payload

        world = FarmWorld()
        for npc in world.npcs:
            if npc.manually_integrated:
                world.assign_controller(npc.id, "character-agent")
        repository = FakeRepository()
        runner = AutonomyRunner(
            world,
            AgentDecisionService(FakeProvider()),
            repository,
            interval_seconds=1,
        )

        async def run_round():
            for _ in world.npcs:
                await runner.tick()

        asyncio.run(run_round())

        self.assertEqual(world.hour, 10)
        self.assertEqual(
            sum(event["type"] == "rest" for event in world.events),
            len(world.npcs),
        )
        self.assertEqual(world.events[0]["type"], "time")
        self.assertIsNotNone(repository.saved)


if __name__ == "__main__":
    unittest.main()
