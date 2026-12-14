from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.agents import router as agents_router
from app.api.routes.debug import router as debug_router
from app.api.routes.game import router as game_router


app = FastAPI(
    title="Vila das Estações",
    description="Simulação de fazenda com NPCs inspirados nos agentes do projeto.",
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
app.include_router(debug_router)


@app.get("/")
async def root():
    return {
        "status": "running",
        "game": "/game/state",
        "debug": "/debug/health",
    }