# BAUA Chatbot

BAUA is a Groq-powered AI chatbot with a responsive web interface and an optional command-line mode. It uses the `openai/gpt-oss-120b` model, keeps multi-turn conversation context, and adapts its answers to preferences or roles explicitly provided by the user.

## Features

- Fast AI responses through the Groq API
- Responsive desktop and mobile chat interface
- Multi-turn conversations with context
- Multiple browser chat sessions
- Browser-side session persistence with `localStorage`
- New-chat and clear-history controls
- Suggested prompts on the welcome screen
- Basic Markdown rendering for AI responses:
  - bold and italic text
  - inline code and fenced code blocks
  - ordered and unordered lists
- Typing indicator, automatic scrolling, error toasts, and auto-resizing input
- Safe rendering of user text and escaped AI-generated HTML
- Optional interactive terminal chatbot
- Configurable host, port, and development reload behavior
- Input validation, structured API responses, logging, and API error handling

## Technology Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| AI provider | Groq | Runs the language model and returns responses |
| Model | `openai/gpt-oss-120b` | Generates assistant replies |
| Backend | Python, FastAPI | Serves the UI and exposes the chat API |
| Server | Uvicorn | Runs the ASGI web application |
| Validation | Pydantic | Validates API request and response data |
| Frontend | HTML, CSS, JavaScript | Provides the chat interface and browser behavior |
| Configuration | python-dotenv | Loads the Groq API key from `.env` |
| Storage | Browser `localStorage` | Saves web chat sessions on the current device |

## Project Structure

```text
CHATBOT/
├── First_Api.py       # Main launcher and optional terminal chatbot
├── server.py          # FastAPI server, Groq integration, and API models
├── requirements.txt   # Python dependencies
├── static/
│   ├── index.html     # Web interface structure
│   ├── style.css      # Theme, layout, animations, and responsive styles
│   └── script.js      # Chat flow, rendering, sessions, and API requests
├── TODO.md            # Development instructions and planning notes
├── .env               # Local secret configuration (not committed)
└── .gitignore         # Files and secrets excluded from Git
```

## How the Components Work

### `server.py`

This is the web application's backend.

- Creates the FastAPI application.
- Loads `GROQ_API_KEY` during application startup.
- Initializes one reusable Groq client with a 30-second timeout.
- Defines Pydantic models for chat messages, requests, and responses.
- Validates that messages are not empty and history roles are either `user` or `assistant`.
- Adds the system prompt, previous conversation history, and current message to each model request.
- Calls `openai/gpt-oss-120b` with low reasoning effort and a maximum of 4096 completion tokens.
- Exposes `POST /api/chat` for chat requests.
- Serves `static/index.html` at `/` and static assets under `/static`.
- Reads `HOST`, `PORT`, and `UVICORN_RELOAD` from environment variables.

### `First_Api.py`

This is the recommended project launcher.

- Running it normally starts the FastAPI web application.
- Running it with `--cli` starts an interactive terminal chatbot.
- CLI mode validates the API key, keeps conversation history in memory, and handles empty input, API errors, `Ctrl+C`, and end-of-file.
- Enter `exit`, `quit`, or `bye` to leave CLI mode.

### `static/index.html`

Defines the web interface:

- conversation-history sidebar
- new-chat and clear-all controls
- model and online-status indicators
- welcome screen with example prompts
- chat message area and typing indicator
- message input and send button
- mobile sidebar toggle and error toast

### `static/script.js`

Controls all browser behavior:

- sends JSON requests to `/api/chat`
- displays user and assistant message bubbles
- maintains the active conversation history
- creates, restores, switches, and clears chat sessions
- stores sessions under the `baua_chat_sessions` local-storage key
- safely normalizes older or malformed saved sessions
- renders a small supported subset of Markdown
- prevents raw HTML from AI responses from being injected into the page
- handles slow requests without writing a response into the wrong session
- manages the typing indicator, errors, scrolling, suggestions, keyboard input, and mobile sidebar

Press `Enter` to send a message or `Shift+Enter` to insert a new line.

### `static/style.css`

Provides the visual design, including:

- dark theme and reusable CSS color/spacing tokens
- sidebar and main chat layout
- user and assistant message styling
- code block, list, input, toast, and typing animations
- responsive behavior for screens up to 768 px wide
- mobile sidebar overlay

### `requirements.txt`

Declares the required Python packages:

- `groq` — Groq API client
- `python-dotenv` — `.env` configuration loader
- `fastapi` — backend web framework
- `uvicorn[standard]` — ASGI development server

### `TODO.md`

Contains project-development guidelines and a phased roadmap. It is not required to run the application.

## Request Flow

```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant FastAPI
    participant Groq

    User->>Browser: Enter a message
    Browser->>FastAPI: POST /api/chat with message and history
    FastAPI->>FastAPI: Validate input and add system prompt
    FastAPI->>Groq: Request model completion
    Groq-->>FastAPI: Assistant reply
    FastAPI-->>Browser: JSON response
    Browser-->>User: Render reply and save session locally
```

In CLI mode, `First_Api.py` communicates directly with Groq instead of using the FastAPI endpoint.

## Prerequisites

- Python 3.10 or newer
- A Groq API key
- Internet access for Groq API requests

## Installation

1. Open a terminal in the project directory:

   ```bash
   cd /Users/anshusonkar067/Desktop/CHATBOT
   ```

2. Create and activate a virtual environment:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

   On Windows PowerShell, activate it with:

   ```powershell
   .venv\Scripts\Activate.ps1
   ```

3. Install the dependencies:

   ```bash
   python3 -m pip install -r requirements.txt
   ```

4. Create a `.env` file in the project root:

   ```env
   GROQ_API_KEY=your_groq_api_key_here
   ```

   Never commit the `.env` file or share the API key. This project already excludes `.env` through `.gitignore`.

## Running the Project

### Web interface

Start the default web application:

```bash
python3 First_Api.py
```

Then open <http://localhost:8000> in a browser.

You can also start the backend directly:

```bash
python3 server.py
```

### Terminal interface

```bash
python3 First_Api.py --cli
```

### Optional server configuration

The following environment variables can change the web server settings:

| Variable | Default | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | none | Required Groq API credential |
| `HOST` | `0.0.0.0` | Network interface used by Uvicorn |
| `PORT` | `8000` | HTTP port used by the application |
| `UVICORN_RELOAD` | disabled | Set to `1`, `true`, or `yes` to enable development reload |

For example, to use port 8001 with automatic reload:

```bash
PORT=8001 UVICORN_RELOAD=true python3 First_Api.py
```

## API Reference

### `POST /api/chat`

Sends the current user message and earlier conversation messages to the assistant.

Example request:

```json
{
  "message": "Explain FastAPI in simple terms.",
  "history": [
    {
      "role": "user",
      "content": "I am learning Python web development."
    },
    {
      "role": "assistant",
      "content": "Great! I will keep the explanation beginner-friendly."
    }
  ]
}
```

Example success response (`200 OK`):

```json
{
  "reply": "FastAPI is a Python framework for building web APIs..."
}
```

Possible errors:

| Status | Meaning |
| --- | --- |
| `400` | The submitted message is empty |
| `422` | The JSON structure or a history role is invalid |
| `502` | The Groq request failed or returned an empty response |
| `503` | The Groq client is unavailable, usually because the API key is missing |

Interactive API documentation is available while the server is running at <http://localhost:8000/docs>.

## Conversation Storage

Web conversations are saved only in the current browser's `localStorage`. They are not stored by FastAPI or in a database. Clearing browser data or selecting **Clear All** removes the saved conversations. CLI history exists only until the terminal program exits.

The entire conversation history is sent with each new message so the model can retain context. Very long chats therefore increase request size and API usage.

## Troubleshooting

### `ModuleNotFoundError`

Activate the virtual environment and reinstall dependencies:

```bash
source .venv/bin/activate
python3 -m pip install -r requirements.txt
```

### Chat requests return `503`

Confirm that `.env` exists in the project root and contains a valid `GROQ_API_KEY`, then restart the server.

### Port 8000 is already in use

Start the application on another port:

```bash
PORT=8001 python3 First_Api.py
```

Then open <http://localhost:8001>.

### Chat requests return `502`

Check the server log for the Groq error. Common causes include an invalid API key, network failure, rate limiting, model availability, or a request timeout.

### Saved chats do not appear

Check whether browser storage is disabled, full, or being cleared automatically. Sessions are specific to the current browser profile and origin; changing the port creates a different storage origin.

## Current Scope and Limitations

- There is no user account or authentication system.
- Chats do not sync between browsers or devices.
- The server has no database, streaming responses, file uploads, or per-user rate limiting.
- Browser history is sent to the backend with every message and should not be treated as secure storage.
- The model name and assistant system prompt are currently configured directly in both Python entry points.

## Security Notes

- Keep `GROQ_API_KEY` only on the server; never add it to frontend JavaScript.
- Do not commit `.env`.
- Add authentication, request-size limits, rate limiting, and restrictive CORS/proxy settings before exposing this application publicly.
- Avoid placing sensitive information in chats unless the deployment and data-handling policy are appropriate for it.

## License

No license file is currently included. Add a license before distributing or reusing the project publicly.
