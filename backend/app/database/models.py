from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import Column
from sqlalchemy import String
from sqlalchemy import DateTime
from sqlalchemy import Text
from sqlalchemy import JSON
from sqlalchemy import func


class Base(DeclarativeBase):
    pass


class Agent(Base):
    __tablename__ = "agents"

    id = Column(String, primary_key=True)

    name = Column(String(200))
    description = Column(Text)

    provider = Column(String(100))
    model = Column(String(100))

    workdir = Column(Text)

    startup_command = Column(Text)

    status = Column(String(50))

    created_at = Column(
        DateTime,
        server_default=func.now()
    )


class GameWorldSnapshot(Base):
    __tablename__ = "game_world_snapshots"

    id = Column(String(64), primary_key=True)
    payload = Column(JSON, nullable=False)
    updated_at = Column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )