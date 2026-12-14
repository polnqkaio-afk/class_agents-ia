from pydantic import BaseModel


class AgentCreate(BaseModel):
    name: str
    description: str
    provider: str
    model: str
    workdir: str
    startup_command: str


class AgentResponse(AgentCreate):
    id: str
    status: str