import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.ai.autonomy import AutonomyRunner
from app.ai.orchestrator import AgentDecisionService
from app.ai.providers.ollama import OllamaProvider
from app.api.routes.ai import router as ai_router
from app.api.routes.agents import router as agents_router
from app.api.routes.debug import router as debug_router
from app.api.routes.game import router as game_router
from app.core.config import settings
from app.database.models import Base
from app.database.session import engine
from app.database.world_repository import WorldRepository
from app.game.world import world


repository = WorldRepository()
ollama_provider = OllamaProvider(
    base_url=settings.OLLAMA_BASE_URL,
    model=settings.OLLAMA_MODEL,
    timeout_seconds=settings.OLLAMA_TIMEOUT_SECONDS,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    persisted_world = repository.load()
    if persisted_world:
        world.restore(persisted_world)
    else:
        repository.save(world.snapshot())

    decision_service = AgentDecisionService(ollama_provider)
    autonomy_runner = AutonomyRunner(
        world=world,
        decision_service=decision_service,
        repository=repository,
        interval_seconds=settings.AI_TICK_INTERVAL_SECONDS,
    )
    app.state.world_repository = repository
    app.state.ai_decision_service = decision_service
    app.state.autonomy_runner = autonomy_runner
    runner_task = asyncio.create_task(autonomy_runner.run())
    try:
        yield
    finally:
        runner_task.cancel()
        try:
            await runner_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Vila das Estações",
    description="Simulação de habitantes autônomos com estado persistente e IA local.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(agents_router)
app.include_router(game_router)
app.include_router(ai_router)
app.include_router(debug_router)


@app.get("/")
async def root():
    return {
        "status": "running",
        "game": "/game/state",
        "ai_control_center": "/ai/status",
        "debug": "/debug/health",
    }