"""
BAUA Chatbot launcher.

Features:
    - Starts the web application by default
    - Optional interactive terminal mode with ``--cli``
    - Multi-turn conversation history
    - Graceful error handling for API/network failures
    - Input validation
    - Logging support
"""

import os
import sys
import logging
import argparse
# pyrefly: ignore [missing-import]
from groq import Groq
from dotenv import load_dotenv

# ---------------------------------------------------------------------------
# Logging setup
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
EXIT_COMMANDS = {"exit", "quit", "bye"}


def load_api_key() -> str:
    """Load and validate the Groq API key from environment variables."""
    load_dotenv()
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        logger.error("GROQ_API_KEY is not set. Please add it to your .env file.")
        sys.exit(1)
    logger.info("API key loaded successfully.")
    return api_key


def build_messages(history: list[dict], user_input: str) -> list[dict]:
    """Build the messages list for the API call, including conversation history."""
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend(history)
    messages.append({"role": "user", "content": user_input})
    return messages


def get_ai_response(client: Groq, messages: list[dict]) -> str:
    """Send the conversation to the Groq API and return the assistant's reply."""
    response = client.chat.completions.create(
        model=MODEL_NAME,
        messages=messages,
        reasoning_effort="low",
        max_completion_tokens=MAX_COMPLETION_TOKENS,
    )
    reply = response.choices[0].message.content or ""
    if not reply.strip():
        raise ValueError("AI service returned an empty response")
    return reply


def chat_loop(client: Groq) -> None:
    """Run the interactive chat loop with conversation history."""
    history: list[dict] = []
    print("\n💬  Groq Chatbot (type 'exit' or 'quit' to stop)\n")

    while True:
        try:
            user_input = input("You: ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nGoodbye!")
            break

        # --- Input validation ---
        if not user_input:
            print("⚠️  Empty input — please type something.\n")
            continue

        if user_input.lower() in EXIT_COMMANDS:
            print("Goodbye! 👋")
            break

        # --- API call with error handling ---
        try:
            messages = build_messages(history, user_input)
            reply = get_ai_response(client, messages)
        except Exception as exc:
            logger.error("API call failed: %s", exc)
            print(f"❌  Something went wrong: {exc}\n")
            continue

        # --- Display & store ---
        print(f"AI: {reply}\n")
        history.append({"role": "user", "content": user_input})
        history.append({"role": "assistant", "content": reply})
        logger.info("Turn completed — history length: %d messages", len(history))


def run_cli() -> None:
    """Validate the environment and start the optional terminal chatbot."""
    api_key = load_api_key()
    client = Groq(
        api_key=api_key,
        timeout=REQUEST_TIMEOUT_SECONDS,
        max_retries=0,
    )
    logger.info("Groq client initialised with model '%s'.", MODEL_NAME)
    chat_loop(client)


def run_web() -> None:
    """Start the FastAPI web application."""
    # Imported lazily so CLI mode remains independent of the web server.
    # pyrefly: ignore [missing-import]
    import uvicorn
    from server import HOST, PORT, RELOAD

    print(f"\nBAUA Chatbot is running at http://localhost:{PORT}\n", flush=True)
    uvicorn.run("server:app", host=HOST, port=PORT, reload=RELOAD)


def main() -> None:
    """Launch the web interface by default, or the CLI when requested."""
    parser = argparse.ArgumentParser(description="Launch the BAUA chatbot")
    parser.add_argument(
        "--cli",
        action="store_true",
        help="run the terminal chatbot instead of the web interface",
    )
    args = parser.parse_args()

    if args.cli:
        run_cli()
    else:
        run_web()


if __name__ == "__main__":
    main()
