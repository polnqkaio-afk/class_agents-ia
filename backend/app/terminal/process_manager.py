import subprocess


class ProcessManager:

    def __init__(self):
        self.processes = {}

    def start(
        self,
        agent_id: str,
        command: str,
        cwd: str
    ):
        process = subprocess.Popen(
            command,
            shell=True,
            cwd=cwd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )

        self.processes[agent_id] = process

        return process

    def stop(self, agent_id: str):
        process = self.processes.get(agent_id)

        if process:
            process.kill()