from dataclasses import dataclass
from dataclasses import field


class GameRuleError(ValueError):
    pass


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
        return 9 <= hour < 17 and self.current_task_id is None

    def activity_at(self, hour: int, tasks_by_id: dict[str, WorkTask]) -> str:
        if self.current_task_id:
            task = tasks_by_id[self.current_task_id]
            return f"Trabalhando: {task.title}"

        for start, end, activity in self.routine:
            if start <= hour < end:
                return activity

        return "Dormindo"

    def to_dict(self, hour: int, tasks_by_id: dict[str, WorkTask]) -> dict:
        task = tasks_by_id.get(self.current_task_id) if self.current_task_id else None
        return {
            "id": self.id,
            "name": self.name,
            "provider": self.provider,
            "role": self.role,
            "activity": self.activity_at(hour, tasks_by_id),
            "available": self.is_available(hour),
            "current_task": task.title if task else None,
            "integration": "simulated",
            "live_execution_enabled": False,
        }


class FarmWorld:
    def __init__(self) -> None:
        self.day = 1
        self.hour = 9
        self.weather = "Ensolarado"
        self.coins = 30
        self.seeds = 5
        self.plots = [FarmPlot(f"plot-{number}") for number in range(1, 4)]
        self.npcs = [
            AIWorkerNPC(
                id="claude",
                name="Claude",
                provider="Claude",
                role="Planejamento e apoio à fazenda",
            )
        ]
        self.tasks: list[WorkTask] = []
        self._next_task_number = 1
        self.notice = "Um novo dia começa. Plante, cuide da horta e converse com Claude."

    def state(self) -> dict:
        tasks_by_id = {task.id: task for task in self.tasks}
        return {
            "day": self.day,
            "time": f"{self.hour:02d}:00",
            "weather": self.weather,
            "coins": self.coins,
            "seeds": self.seeds,
            "plots": [plot.to_dict() for plot in self.plots],
            "npcs": [
                npc.to_dict(self.hour, tasks_by_id)
                for npc in self.npcs
            ],
            "tasks": [task.to_dict() for task in self.tasks],
            "notice": self.notice,
        }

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
        return self.state()

    def water(self, plot_id: str) -> dict:
        plot = self._find_plot(plot_id)
        if not plot.crop:
            raise GameRuleError("Plante algo antes de regar este canteiro.")
        if plot.watered_today:
            raise GameRuleError("Este canteiro já foi regado hoje.")

        plot.watered_today = True
        self.notice = f"{plot.crop} regado. Continue cuidando dele a cada dia."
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
        self.notice = (
            f"{npc.name} recebeu a tarefa. A execução é simulada localmente; "
            "nenhum serviço de IA externo foi chamado."
        )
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


world = FarmWorld()
