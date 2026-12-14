from dataclasses import dataclass
from dataclasses import field

from app.ai.models import AgentGoal
from app.ai.models import AgentMind
from app.ai.memory import MemorySystem


class GameRuleError(ValueError):
    pass


class VillageMapAgent:
    id = "map-agent"
    name = "Agente Cartógrafo"
    role = "Organiza o mapa da vila e respeita os limites de construção."

    def create_map(self) -> dict:
        locations = [
            {"id": "house-1", "name": "Casa do Carvalho", "type": "house", "x": 1, "y": 1},
            {"id": "house-2", "name": "Casa do Arroio", "type": "house", "x": 2, "y": 1},
            {"id": "house-3", "name": "Casa da Colina", "type": "house", "x": 3, "y": 1},
            {"id": "house-4", "name": "Casa do Prado", "type": "house", "x": 1, "y": 2},
            {"id": "farm-1", "name": "Fazenda do Vale", "type": "farm", "x": 2, "y": 2},
            {"id": "farm-2", "name": "Fazenda das Pedras", "type": "farm", "x": 3, "y": 2},
            {"id": "farm-3", "name": "Fazenda do Bosque", "type": "farm", "x": 1, "y": 3},
            {"id": "farm-4", "name": "Fazenda das Flores", "type": "farm", "x": 2, "y": 3},
            {
                "id": "hotel",
                "name": "Hotel das Estações",
                "type": "hotel",
                "x": 3,
                "y": 3,
                "rooms": 8,
            },
        ]
        return {
            "width": 3,
            "height": 3,
            "designer": self.name,
            "limits": {"houses": 4, "farms": 4, "hotel_rooms": 8},
            "locations": locations,
        }


class CharacterAgent:
    id = "character-agent"
    name = "Agente de Personagens"
    role = "Cria moradores originais com rotinas e personalidades próprias."

    def create_characters(self) -> list["AIWorkerNPC"]:
        residents = (
            (
                "liora",
                "Liora Vento",
                "Observadora do céu que mapeia trilhas e ajuda a planejar os plantios.",
                ((6, 9, "Observando o céu no mirante"), (9, 12, "Disponível para o trabalho"),
                 (12, 14, "Almoçando perto do pomar"), (14, 17, "Desenhando mapas da região"),
                 (17, 21, "Conversando na praça"), (21, 24, "Indo dormir")),
                27,
                "Cartógrafa",
                {"curiosidade": 0.9, "sociabilidade": 0.7, "cautela": 0.5},
                "Registrar mudanças no céu e no terreno da vila",
            ),
            (
                "bento",
                "Bento Raiz",
                "Cuida de sementes, aprende sobre o solo e compartilha dicas de cultivo.",
                ((6, 9, "Cuidando das sementes"), (9, 12, "Disponível para o trabalho"),
                 (12, 13, "Almoçando em casa"), (13, 17, "Avaliando o solo da vila"),
                 (17, 21, "Descansando no jardim"), (21, 24, "Indo dormir")),
                41,
                "Agricultor e pesquisador do solo",
                {"curiosidade": 0.7, "sociabilidade": 0.6, "cautela": 0.8},
                "Descobrir como a qualidade do solo afeta as colheitas",
            ),
            (
                "nemi",
                "Nemi Caldeira",
                "Inventora curiosa que conserta ferramentas e cria pequenos mecanismos.",
                ((6, 8, "Organizando a oficina"), (8, 12, "Consertando ferramentas"),
                 (12, 13, "Almoçando"), (13, 17, "Disponível para o trabalho"),
                 (17, 21, "Testando invenções"), (21, 24, "Indo dormir")),
                23,
                "Inventora",
                {"curiosidade": 1.0, "sociabilidade": 0.4, "cautela": 0.2},
                "Criar uma ferramenta que reduza o desperdício de água",
            ),
            (
                "dara",
                "Dara Junco",
                "Cozinheira viajante que prepara refeições e acolhe quem chega à vila.",
                ((6, 9, "Preparando o café da manhã"), (9, 12, "Disponível para o trabalho"),
                 (12, 14, "Servindo o almoço no hotel"), (14, 17, "Conhecendo os viajantes"),
                 (17, 21, "Contando histórias na praça"), (21, 24, "Indo dormir")),
                34,
                "Cozinheira e anfitriã",
                {"curiosidade": 0.6, "sociabilidade": 0.95, "cautela": 0.4},
                "Reunir receitas e histórias de quem visita a vila",
            ),
        )
        return [
            AIWorkerNPC(
                id=resident_id,
                name=name,
                provider="ollama",
                role=description,
                routine=routine,
                manually_integrated=True,
                home_id=f"house-{index}",
                mind=AgentMind(
                    age=age,
                    profession=profession,
                    personality=personality,
                    current_goals=[AgentGoal(description=goal)],
                    future_goals=[
                        AgentGoal(
                            description=f"Compartilhar conhecimentos sobre {profession.casefold()}",
                            horizon="future",
                        )
                    ],
                    inventory={"caderno": 1},
                ),
            )
            for index, (
                resident_id,
                name,
                description,
                routine,
                age,
                profession,
                personality,
                goal,
            ) in enumerate(residents, start=1)
        ]


@dataclass
class FarmPlot:
    id: str
    crop: str | None = None
    days_to_harvest: int | None = None
    watered_today: bool = False

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "crop": self.crop,
            "days_to_harvest": self.days_to_harvest,
            "watered_today": self.watered_today,
            "harvestable": self.crop is not None and self.days_to_harvest == 0,
        }


@dataclass
class WorkTask:
    id: str
    title: str
    npc_id: str
    status: str = "in_progress"

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "title": self.title,
            "npc_id": self.npc_id,
            "status": self.status,
        }


@dataclass
class AIWorkerNPC:
    id: str
    name: str
    provider: str
    role: str
    current_task_id: str | None = None
    controller_agent_id: str | None = None
    manually_integrated: bool = False
    home_id: str | None = None
    mind: AgentMind = field(default_factory=AgentMind)
    routine: tuple[tuple[int, int, str], ...] = field(
        default=(
            (6, 8, "Cuidando da horta"),
            (8, 9, "Tomando café da manhã"),
            (9, 12, "Disponível para o trabalho"),
            (12, 13, "Almoçando"),
            (13, 17, "Disponível para o trabalho"),
            (17, 21, "Descansando na praça"),
            (21, 24, "Indo dormir"),
        )
    )

    def is_available(self, hour: int) -> bool:
        return (
            self.controller_agent_id is not None
            and 9 <= hour < 17
            and self.current_task_id is None
        )

    def activity_at(self, hour: int, tasks_by_id: dict[str, WorkTask]) -> str:
        if self.current_task_id:
            task = tasks_by_id[self.current_task_id]
            return f"Trabalhando: {task.title}"
        if self.manually_integrated and self.controller_agent_id is None:
            return "Aguardando integração"
        if self.mind.provider_status == "unavailable":
            return "Aguardando conexão com Ollama"
        return self.mind.current_activity

    def to_dict(
        self,
        hour: int,
        tasks_by_id: dict[str, WorkTask],
        agent_names: dict[str, str],
    ) -> dict:
        task = tasks_by_id.get(self.current_task_id) if self.current_task_id else None
        return {
            "id": self.id,
            "name": self.name,
            "provider": self.provider,
            "role": self.role,
            "activity": self.activity_at(hour, tasks_by_id),
            "available": self.is_available(hour),
            "current_task": task.title if task else None,
            "controller_agent_id": self.controller_agent_id,
            "controller_agent_name": agent_names.get(self.controller_agent_id),
            "integration_status": (
                "automatic"
                if not self.manually_integrated
                else "integrated" if self.controller_agent_id else "pending"
            ),
            "home_id": self.home_id,
            "age": self.mind.age,
            "profession": self.mind.profession,
            "personality": self.mind.personality,
            "short_term_memory": [
                memory.__dict__ for memory in self.mind.short_term_memory
            ],
            "long_term_memory": [
                memory.__dict__ for memory in self.mind.long_term_memory
            ],
            "emotion": self.mind.emotion,
            "emotion_intensity": self.mind.emotion_intensity,
            "current_goals": [
                goal.__dict__ for goal in self.mind.current_goals
            ],
            "future_goals": [
                goal.__dict__ for goal in self.mind.future_goals
            ],
            "relationships": [
                relationship.__dict__ for relationship in self.mind.relationships
            ],
            "inventory": self.mind.inventory,
            "agent_task": (
                self.mind.current_task.__dict__
                if self.mind.current_task
                else None
            ),
            "task_history": [
                task.__dict__ for task in self.mind.task_history
            ],
            "thought": self.mind.thought,
            "next_action": self.mind.next_action,
            "current_activity": self.mind.current_activity,
            "research": self.mind.research.__dict__ if self.mind.research else None,
            "history": self.mind.history,
            "provider_status": self.mind.provider_status,
            "provider_error": self.mind.provider_error,
            "last_decision_at": self.mind.last_decision_at,
            "integration": self.mind.provider_status,
            "live_execution_enabled": self.mind.provider_status == "online",
        }

    def to_persisted_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "provider": self.provider,
            "role": self.role,
            "current_task_id": self.current_task_id,
            "controller_agent_id": self.controller_agent_id,
            "manually_integrated": self.manually_integrated,
            "home_id": self.home_id,
            "routine": [list(item) for item in self.routine],
            "mind": self.mind.to_dict(),
        }

    @classmethod
    def from_persisted_dict(cls, data: dict) -> "AIWorkerNPC":
        return cls(
            id=str(data["id"]),
            name=str(data["name"]),
            provider=str(data["provider"]),
            role=str(data["role"]),
            current_task_id=data.get("current_task_id"),
            controller_agent_id=data.get("controller_agent_id"),
            manually_integrated=bool(data.get("manually_integrated", False)),
            home_id=data.get("home_id"),
            mind=AgentMind.from_dict(data.get("mind", {})),
            routine=tuple(
                (int(start), int(end), str(activity))
                for start, end, activity in data.get("routine", [])
            ),
        )


class FarmWorld:
    def __init__(self) -> None:
        self.day = 1
        self.hour = 9
        self.weather = "Ensolarado"
        self.coins = 30
        self.seeds = 5
        self.map_agent = VillageMapAgent()
        self.character_agent = CharacterAgent()
        self.village_map = self.map_agent.create_map()
        self.agents = [
            {"id": "claude", "name": "Claude", "role": "Agente existente da fazenda."},
            {"id": self.map_agent.id, "name": self.map_agent.name, "role": self.map_agent.role},
            {
                "id": self.character_agent.id,
                "name": self.character_agent.name,
                "role": self.character_agent.role,
            },
        ]
        self.controller_options = [
            {"id": "claude", "name": "Claude (agente existente)"},
            {"id": self.character_agent.id, "name": self.character_agent.name},
        ]
        self.plots = [FarmPlot(f"plot-{number}") for number in range(1, 4)]
        self.npcs = [
            AIWorkerNPC(
                id="claude",
                name="Claude",
                provider="ollama",
                role="Planejamento e apoio à fazenda",
                controller_agent_id="claude",
                mind=AgentMind(
                    age=38,
                    profession="Organizador comunitário",
                    personality={"curiosidade": 0.7, "sociabilidade": 0.8, "cautela": 0.6},
                    current_goals=[
                        AgentGoal(description="Conhecer as necessidades dos moradores")
                    ],
                    future_goals=[
                        AgentGoal(
                            description="Ajudar a comunidade a planejar projetos coletivos",
                            horizon="future",
                        )
                    ],
                    inventory={"caderno": 1},
                ),
            )
        ] + self.character_agent.create_characters()
        self.tasks: list[WorkTask] = []
        self._next_task_number = 1
        self.events: list[dict] = []
        self.memory_system = MemorySystem()
        self._next_event_number = 1
        self.observer_enabled = True
        self.npc_cursor = 0
        self.notice = (
            "Um novo dia começa. O mapa e os moradores foram preparados; "
            "escolha um agente para integrar cada novo personagem."
        )

    def state(self) -> dict:
        tasks_by_id = {task.id: task for task in self.tasks}
        agent_names = {agent["id"]: agent["name"] for agent in self.agents}
        return {
            "day": self.day,
            "time": f"{self.hour:02d}:00",
            "weather": self.weather,
            "coins": self.coins,
            "seeds": self.seeds,
            "plots": [plot.to_dict() for plot in self.plots],
            "map": self.village_map,
            "agents": self.agents,
            "controller_options": self.controller_options,
            "events": self.events[:100],
            "observer_enabled": self.observer_enabled,
            "npcs": [
                npc.to_dict(self.hour, tasks_by_id, agent_names)
                for npc in self.npcs
            ],
            "tasks": [task.to_dict() for task in self.tasks],
            "notice": self.notice,
        }

    def snapshot(self) -> dict:
        return {
            "schema_version": 1,
            "day": self.day,
            "hour": self.hour,
            "weather": self.weather,
            "coins": self.coins,
            "seeds": self.seeds,
            "plots": [
                {
                    "id": plot.id,
                    "crop": plot.crop,
                    "days_to_harvest": plot.days_to_harvest,
                    "watered_today": plot.watered_today,
                }
                for plot in self.plots
            ],
            "npcs": [npc.to_persisted_dict() for npc in self.npcs],
            "tasks": [task.to_dict() for task in self.tasks],
            "map": self.village_map,
            "agents": self.agents,
            "controller_options": self.controller_options,
            "events": self.events[:1000],
            "next_task_number": self._next_task_number,
            "next_event_number": self._next_event_number,
            "observer_enabled": self.observer_enabled,
            "npc_cursor": self.npc_cursor,
            "notice": self.notice,
        }

    def restore(self, snapshot: dict) -> None:
        if snapshot.get("schema_version", 1) != 1:
            raise ValueError("A versão do snapshot do mundo não é suportada.")
        self.day = int(snapshot["day"])
        self.hour = int(snapshot["hour"])
        self.weather = str(snapshot["weather"])
        self.coins = int(snapshot["coins"])
        self.seeds = int(snapshot["seeds"])
        self.plots = [
            FarmPlot(
                id=str(plot["id"]),
                crop=plot.get("crop"),
                days_to_harvest=plot.get("days_to_harvest"),
                watered_today=bool(plot.get("watered_today", False)),
            )
            for plot in snapshot["plots"]
        ]
        self.npcs = [
            AIWorkerNPC.from_persisted_dict(npc)
            for npc in snapshot["npcs"]
        ]
        self.tasks = [
            WorkTask(
                id=str(task["id"]),
                title=str(task["title"]),
                npc_id=str(task["npc_id"]),
                status=str(task.get("status", "in_progress")),
            )
            for task in snapshot["tasks"]
        ]
        self.village_map = snapshot["map"]
        self.agents = snapshot["agents"]
        self.controller_options = snapshot["controller_options"]
        self.events = snapshot.get("events", [])
        self._next_task_number = int(snapshot.get("next_task_number", 1))
        self._next_event_number = int(snapshot.get("next_event_number", 1))
        self.observer_enabled = bool(snapshot.get("observer_enabled", True))
        self.npc_cursor = int(snapshot.get("npc_cursor", 0))
        self.notice = str(snapshot.get("notice", "O mundo foi restaurado."))

    def add_event(
        self,
        event_type: str,
        description: str,
        participants: list[str],
    ) -> None:
        self.events.insert(
            0,
            {
                "id": f"event-{self._next_event_number}",
                "day": self.day,
                "time": f"{self.hour:02d}:00",
                "type": event_type,
                "description": description,
                "participants": participants,
            },
        )
        self._next_event_number += 1
        del self.events[1000:]

    def set_observer_mode(self, enabled: bool) -> dict:
        self.observer_enabled = enabled
        self.notice = (
            "Modo observador ativado. Os agentes tomarão decisões automaticamente."
            if enabled
            else "Modo observador pausado. O estado atual dos moradores foi preservado."
        )
        return self.state()

    def advance_time(self) -> dict:
        self.hour += 1
        if self.hour == 24:
            self.hour = 6
            self.day += 1
            for plot in self.plots:
                if plot.crop and plot.watered_today and plot.days_to_harvest:
                    plot.days_to_harvest -= 1
                plot.watered_today = False
            self.notice = f"Dia {self.day}: a horta foi atualizada."
        else:
            self.notice = "O tempo passou uma hora."
        self.add_event("time", self.notice, [])
        return self.state()

    def plant(self, plot_id: str) -> dict:
        plot = self._find_plot(plot_id)
        if plot.crop:
            raise GameRuleError("Esse canteiro já tem uma plantação.")
        if self.seeds <= 0:
            raise GameRuleError("Você não tem sementes.")

        plot.crop = "Nabo"
        plot.days_to_harvest = 3
        self.seeds -= 1
        self.notice = f"Nabo plantado em {plot.id}."
        self.add_event("plant", self.notice, [])
        return self.state()

    def water(self, plot_id: str) -> dict:
        plot = self._find_plot(plot_id)
        if not plot.crop:
            raise GameRuleError("Plante algo antes de regar este canteiro.")
        if plot.watered_today:
            raise GameRuleError("Este canteiro já foi regado hoje.")

        plot.watered_today = True
        self.notice = f"{plot.crop} regado. Continue cuidando dele a cada dia."
        self.add_event("water", self.notice, [])
        return self.state()

    def harvest(self, plot_id: str) -> dict:
        plot = self._find_plot(plot_id)
        if not plot.crop or plot.days_to_harvest != 0:
            raise GameRuleError("Esta plantação ainda não está pronta para colher.")

        crop = plot.crop
        plot.crop = None
        plot.days_to_harvest = None
        plot.watered_today = False
        self.coins += 10
        self.notice = f"Colheita de {crop}! Você ganhou 10 moedas."
        self.add_event("harvest", self.notice, [])
        return self.state()

    def assign_task(self, npc_id: str, title: str) -> dict:
        npc = self._find_npc(npc_id)
        clean_title = title.strip()
        if not clean_title:
            raise GameRuleError("Descreva a tarefa antes de enviar.")
        if not npc.is_available(self.hour):
            raise GameRuleError(f"{npc.name} não está disponível para trabalhar agora.")

        task = WorkTask(
            id=f"task-{self._next_task_number}",
            title=clean_title,
            npc_id=npc.id,
        )
        self._next_task_number += 1
        self.tasks.insert(0, task)
        npc.current_task_id = task.id
        self.memory_system.record(
            npc.mind,
            f"O jogador atribuiu a tarefa: {clean_title}",
            self.day,
            source="player_task",
            importance=3,
        )
        self.notice = (
            f"{npc.name} recebeu a tarefa. A execução é simulada localmente; "
            "nenhum serviço de IA externo foi chamado."
        )
        self.add_event("task_assigned", self.notice, [npc.id])
        return self.state()

    def assign_controller(self, npc_id: str, agent_id: str) -> dict:
        npc = self._find_npc(npc_id)
        if not npc.manually_integrated:
            raise GameRuleError(f"{npc.name} já usa a integração automática.")
        if not any(option["id"] == agent_id for option in self.controller_options):
            raise GameRuleError("Agente controlador não encontrado.")
        if npc.current_task_id:
            raise GameRuleError("Conclua a tarefa atual antes de trocar o agente controlador.")

        npc.controller_agent_id = agent_id
        controller_name = next(
            option["name"]
            for option in self.controller_options
            if option["id"] == agent_id
        )
        self.notice = f"{npc.name} agora está integrado com {controller_name}."
        self.memory_system.record(
            npc.mind,
            self.notice,
            self.day,
            source="integration",
            importance=3,
        )
        self.add_event("integration", self.notice, [npc.id])
        return self.state()

    def complete_task(self, task_id: str) -> dict:
        task = next((item for item in self.tasks if item.id == task_id), None)
        if not task:
            raise GameRuleError("Tarefa não encontrada.")
        if task.status != "in_progress":
            raise GameRuleError("Esta tarefa já foi concluída.")

        task.status = "done"
        npc = self._find_npc(task.npc_id)
        npc.current_task_id = None
        self.notice = f"{npc.name} concluiu: {task.title}"
        self.memory_system.record(
            npc.mind,
            self.notice,
            self.day,
            source="task_completed",
            importance=4,
        )
        self.add_event("task_completed", self.notice, [npc.id])
        return self.state()

    def _find_plot(self, plot_id: str) -> FarmPlot:
        plot = next((item for item in self.plots if item.id == plot_id), None)
        if not plot:
            raise GameRuleError("Canteiro não encontrado.")
        return plot

    def _find_npc(self, npc_id: str) -> AIWorkerNPC:
        npc = next((item for item in self.npcs if item.id == npc_id), None)
        if not npc:
            raise GameRuleError("NPC não encontrado.")
        return npc

    def find_npc(self, npc_id: str) -> AIWorkerNPC:
        return self._find_npc(npc_id)


world = FarmWorld()
