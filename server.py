"""
Groq Chatbot — FastAPI Backend Server

Serves the chat UI and provides an API endpoint for Groq-powered conversations.

Usage:
    python server.py
    → Opens http://localhost:8000
"""

import os
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

# pyrefly: ignore [missing-import]
from fastapi import FastAPI, HTTPException
# pyrefly: ignore [missing-import]
from fastapi.staticfiles import StaticFiles
# pyrefly: ignore [missing-import]
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
# pyrefly: ignore [missing-import]
from groq import Groq
from dotenv import load_dotenv

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
MODEL_NAME = "openai/gpt-oss-120b"
SYSTEM_PROMPT = """You are BAUA, a helpful and adaptable AI assistant.

Personalize your responses using details the user explicitly shares in the
current conversation:
- If the user states a country, region, language, profession, skill level, or
  preferred role, adapt examples, terminology, tone, and depth accordingly.
- When asked to act as a developer, teacher, interviewer, adviser, or another
  role, perform that role competently while remaining an AI assistant.
- Keep the selected context for later messages until the user changes it.
- For an Indian context, prefer locally relevant examples, conventions, and
  Indian English when useful, but never use cultural stereotypes or assume a
  language, religion, location, or preference the user did not state.
- Ask a brief clarifying question only when the requested persona is ambiguous
  and the missing detail materially affects the answer.

Follow the user's requested style and task when safe. Respond clearly and
concisely unless the user requests more detail."""
REQUEST_TIMEOUT_SECONDS = 30.0
MAX_COMPLETION_TOKENS = 4096
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8000"))
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
RELOAD = os.getenv("UVICORN_RELOAD", "").lower() in {"1", "true", "yes"}

# ---------------------------------------------------------------------------
# Groq client (initialised at startup)
# ---------------------------------------------------------------------------
client: Groq | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown lifecycle for the FastAPI app."""
    global client
    load_dotenv()
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        logger.warning("GROQ_API_KEY is not set. Chat requests will return 503.")
    else:
        client = Groq(
            api_key=api_key,
            timeout=REQUEST_TIMEOUT_SECONDS,
            max_retries=0,
        )
        logger.info("Groq client ready — model: %s", MODEL_NAME)
    yield
    logger.info("Server shutting down.")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(title="BAUA Chatbot", lifespan=lifespan)


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------
class MessageItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[MessageItem] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str


# ---------------------------------------------------------------------------
# API endpoint
# ---------------------------------------------------------------------------
@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Send a message to the Groq model and return the AI response."""
    if not request.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    if client is None:
        raise HTTPException(status_code=503, detail="AI client is not ready.")

    # Build messages list
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for msg in request.history:
        messages.append({"role": msg.role, "content": msg.content})
    messages.append({"role": "user", "content": request.message})

    try:
        response = client.chat.completions.create(
            model=MODEL_NAME,
            messages=messages,
            reasoning_effort="low",
            max_completion_tokens=MAX_COMPLETION_TOKENS,
        )
        reply = response.choices[0].message.content or ""
        if not reply.strip():
            raise ValueError("AI service returned an empty response")
        logger.info("Chat response generated (%d chars)", len(reply))
        return ChatResponse(reply=reply)

    except Exception as exc:
        logger.error("Groq API error: %s", exc)
        raise HTTPException(status_code=502, detail=f"AI service error: {exc}")


# ---------------------------------------------------------------------------
# Serve frontend
# ---------------------------------------------------------------------------
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
async def serve_frontend():
    """Serve the chat UI."""
    return FileResponse(STATIC_DIR / "index.html")


# ---------------------------------------------------------------------------
# Run
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    # pyrefly: ignore [missing-import]
    import uvicorn
    uvicorn.run("server:app", host=HOST, port=PORT, reload=RELOAD)
