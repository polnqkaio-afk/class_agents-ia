from fastapi import FastAPI

from app.api.routes.agents import router as agents_router


app = FastAPI(
    title="AI Agent Command Center"
)

app.include_router(agents_router)


@app.get("/")
async def root():
    return {
        "status": "running"
    }