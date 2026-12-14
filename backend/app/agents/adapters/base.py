from abc import ABC
from abc import abstractmethod


class AgentAdapter(ABC):

    @abstractmethod
    def start(self):
        pass

    @abstractmethod
    def stop(self):
        pass

    @abstractmethod
    def restart(self):
        pass

    @abstractmethod
    def send_command(self, command: str):
        pass