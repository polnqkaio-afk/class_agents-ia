from pydantic import BaseModel
from pydantic import Field


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)


class ControllerAssignment(BaseModel):
    agent_id: str = Field(min_length=1, max_length=100)


class ObserverModeUpdate(BaseModel):
    enabled: bool
