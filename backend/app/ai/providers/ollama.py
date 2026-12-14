import asyncio
import json
from urllib.error import HTTPError
from urllib.error import URLError
from urllib.parse import urlparse
from urllib.request import Request
from urllib.request import urlopen

from pydantic import ValidationError

from app.ai.providers.base import DecisionProvider
from app.ai.decision import AgentDecision


class OllamaError(RuntimeError):
    pass


class OllamaUnavailableError(OllamaError):
    pass


class OllamaModelUnavailableError(OllamaError):
    pass


class OllamaTimeoutError(OllamaError):
    pass


class OllamaResponseError(OllamaError):
    pass


class OllamaProvider(DecisionProvider):
    def __init__(
        self,
        base_url: str = "http://127.0.0.1:11434",
        model: str = "qwen3:latest",
        timeout_seconds: int = 120,
    ) -> None:
        parsed_url = urlparse(base_url)
        if parsed_url.scheme not in {"http", "https"} or parsed_url.hostname not in {
            "localhost",
            "127.0.0.1",
            "::1",
        }:
            raise ValueError("O Ollama deve usar um endereço local.")
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.timeout_seconds = timeout_seconds

    async def status(self) -> dict:
        return await asyncio.to_thread(self._status)

    async def decide(self, context: dict) -> AgentDecision:
        return await asyncio.to_thread(self._decide, context)

    def _status(self) -> dict:
        request = Request(f"{self.base_url}/api/tags", method="GET")
        try:
            with urlopen(request, timeout=3) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except (URLError, OSError) as error:
            raise OllamaUnavailableError(
                f"Não foi possível conectar ao Ollama local em {self.base_url}."
            ) from error
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise OllamaResponseError("O Ollama retornou uma resposta de status inválida.") from error

        model_names = [
            item.get("name", "")
            for item in payload.get("models", [])
            if isinstance(item, dict)
        ]
        model_available = self.model in model_names
        return {
            "provider": "ollama",
            "base_url": self.base_url,
            "model": self.model,
            "available": model_available,
            "service_available": True,
            "error": None if model_available else f"Modelo '{self.model}' não encontrado no Ollama.",
        }

    def _decide(self, context: dict) -> AgentDecision:
        request_body = {
            "model": self.model,
            "stream": False,
            "format": AgentDecision.model_json_schema(),
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "Você é a mente autônoma de um morador de uma vila de simulação original. "
                        "Decida com base na personalidade, objetivos atuais e futuros, emoções, "
                        "relações e memórias "
                        "fornecidos. Considere a rotina como preferência, não como roteiro obrigatório. "
                        "Não use diálogos predefinidos; produza uma decisão contextual, "
                        "plausível e coerente com o estado atual. Não invente eventos passados. "
                        "Defina um objetivo futuro quando identificar um plano de longo prazo. "
                        "Retorne somente o objeto JSON no formato solicitado. Se escolher talk, "
                        "selecione outro NPC existente e escreva uma fala original. Se escolher "
                        "talk, escolha relationship_effect conforme o impacto provável da conversa. "
                        "Se escolher research, indique tópico, pergunta e progresso. A ação deve ser "
                        "uma das opções permitidas."
                    ),
                },
                {
                    "role": "user",
                    "content": json.dumps(context, ensure_ascii=False),
                },
            ],
            "options": {"temperature": 0.7, "num_predict": 500},
        }
        request = Request(
            f"{self.base_url}/api/chat",
            data=json.dumps(request_body, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urlopen(request, timeout=self.timeout_seconds) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except HTTPError as error:
            if error.code == 404:
                raise OllamaModelUnavailableError(
                    f"O modelo '{self.model}' não está disponível no Ollama local."
                ) from error
            raise OllamaError(f"Ollama retornou HTTP {error.code} ao gerar uma decisão.") from error
        except TimeoutError as error:
            raise OllamaTimeoutError(
                f"O Ollama excedeu o tempo limite de {self.timeout_seconds} segundos."
            ) from error
        except (URLError, OSError) as error:
            raise OllamaUnavailableError(
                f"Não foi possível conectar ao Ollama local em {self.base_url}."
            ) from error
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise OllamaResponseError("O Ollama retornou uma resposta inválida.") from error

        content = payload.get("message", {}).get("content")
        if not isinstance(content, str):
            raise OllamaResponseError("A resposta do Ollama não contém uma decisão.")
        try:
            return AgentDecision.model_validate_json(content)
        except ValidationError as error:
            raise OllamaResponseError(
                "A decisão do Ollama não corresponde ao formato esperado."
            ) from error
