/**
 * BAUA Chatbot — Frontend Logic
 *
 * Handles: sending messages, rendering bubbles, conversation history,
 * typing indicator, auto-scroll, error display, mobile sidebar toggle,
 * and session resets.
 */

// ---------------------------------------------------------------------------
// DOM Elements
// ---------------------------------------------------------------------------
const chatMessages   = document.getElementById('chat-messages');
const chatInput      = document.getElementById('chat-input');
const sendBtn        = document.getElementById('send-btn');
const typingEl       = document.getElementById('typing-indicator');
const errorToast     = document.getElementById('error-toast');
const welcomeScreen  = document.getElementById('welcome-screen');
const sidebar        = document.getElementById('sidebar');
const sidebarToggle  = document.getElementById('sidebar-toggle');
const newChatBtn     = document.getElementById('new-chat-btn');
const clearHistoryBtn = document.getElementById('clear-history-btn');
const chatHistory    = document.getElementById('chat-history');

// Create mobile overlay dynamically
const overlay = document.createElement('div');
overlay.className = 'sidebar-overlay';
document.body.appendChild(overlay);

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const STORAGE_KEY = 'baua_chat_sessions';
let conversationHistory = [];
let sessions = [];
let activeSessionId = null;
let isWaiting = false;

// ---------------------------------------------------------------------------
// Session Storage
// ---------------------------------------------------------------------------
function persistSessions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    return true;
  } catch (err) {
    // A full or disabled localStorage must not break an otherwise successful
    // chat response. The current in-memory conversation can still continue.
    console.warn('Failed to save chat sessions:', err);
    return false;
  }
}

function normalizeSession(raw, index) {
  const session = typeof raw === 'object' && raw !== null ? raw : {};
  const id = typeof session.id === 'string' ? session.id : `session-${index}-${Date.now()}`;
  const title = typeof session.title === 'string' ? session.title : 'New conversation';

  let history = [];
  if (Array.isArray(session.history)) {
    history = session.history;
  } else if (typeof session.history === 'string') {
    try {
      const parsed = JSON.parse(session.history);
      if (Array.isArray(parsed)) history = parsed;
    } catch {
      history = [];
    }
  }

  history = history
    .filter((msg) => typeof msg === 'object' && msg !== null)
    .map((msg) => ({
      role: msg.role === 'user' ? 'user' : msg.role === 'assistant' ? 'assistant' : 'assistant',
      content: typeof msg.content === 'string' ? msg.content : String(msg.content ?? ''),
    }));

  return { id, title, history };
}

function loadSessions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const loaded = JSON.parse(raw);
    if (!Array.isArray(loaded)) return [];
    return loaded.map(normalizeSession);
  } catch (err) {
    console.warn('Failed to load saved sessions:', err);
    return [];
  }
}

function getSessionById(id) {
  return sessions.find((session) => session.id === id) || null;
}

function truncateText(text, max = 28) {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function createChatIcon() {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('width', '16');
  icon.setAttribute('height', '16');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '2');

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z');
  icon.appendChild(path);

  return icon;
}

function renderSidebar() {
  chatHistory.replaceChildren();

  if (sessions.length === 0) {
    const item = document.createElement('div');
    item.className = 'history-item active';

    const label = document.createElement('span');
    label.textContent = 'New conversation';

    item.append(createChatIcon(), label);
    chatHistory.appendChild(item);
    return;
  }

  sessions.forEach((session) => {
    const item = document.createElement('div');
    item.className = `history-item${session.id === activeSessionId ? ' active' : ''}`;

    const label = document.createElement('span');
    label.textContent = truncateText(session.title);

    item.append(createChatIcon(), label);
    item.addEventListener('click', () => {
      if (session.id !== activeSessionId) {
        setActiveSession(session.id);
      }
    });
    chatHistory.appendChild(item);
  });
}

function clearChatArea() {
  const messages = Array.from(chatMessages.querySelectorAll('.message-row'));
  messages.forEach((msg) => msg.remove());
}

function renderSession(session) {
  clearChatArea();

  if (!session || session.history.length === 0) {
    showWelcome();
  } else {
    hideWelcome();
    session.history
      .filter((msg) => msg && (msg.role === 'user' || msg.role === 'assistant') && typeof msg.content === 'string')
      .forEach((msg) => {
        const element = createMessageEl(msg.role, msg.content);
        chatMessages.insertBefore(element, typingEl);
      });
    scrollToBottom();
  }

  setTyping(false);
}

function setActiveSession(id) {
  const session = getSessionById(id);
  if (!session) return;

  activeSessionId = id;
  conversationHistory = session.history.slice();
  renderSidebar();
  renderSession(session);
}

function createNewSession() {
  const session = {
    id: `session-${Date.now()}`,
    title: 'New conversation',
    history: [],
  };

  sessions.push(session);
  activeSessionId = session.id;
  conversationHistory = session.history.slice();
  persistSessions();
  renderSidebar();
  renderSession(session);
}

function updateSessionTitleFromMessage(text, sessionId = activeSessionId) {
  const session = getSessionById(sessionId);
  if (!session) return;

  if (session.title === 'New conversation' || session.title === 'new conversation') {
    session.title = truncateText(text);
    persistSessions();
    renderSidebar();
  }
}

function initializeSessionState() {
  sessions = loadSessions();
  if (sessions.length > 0) {
    activeSessionId = sessions[sessions.length - 1].id;
    conversationHistory = getSessionById(activeSessionId)?.history.slice() || [];
  } else {
    createNewSession();
  }
  renderSidebar();
  const activeSession = getSessionById(activeSessionId);
  if (activeSession) renderSession(activeSession);
}

// ---------------------------------------------------------------------------
// API Interaction
// ---------------------------------------------------------------------------
async function sendMessage(message, history = conversationHistory) {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      history,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Unknown error' }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }

  const data = await res.json();
  return data.reply;
}

// ---------------------------------------------------------------------------
// Rendering Helper Functions
// ---------------------------------------------------------------------------

/** Convert basic markdown format (bold, italic, code, list items) to clean HTML */
function renderMarkdown(text) {
  // First escape HTML tags to prevent injected HTML breaking the layout
  let lines = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .split('\n');

  let html = [];
  let inCodeBlock = false;
  let inUl = false;
  let inOl = false;
  let codeBlockLang = '';
  let codeLines = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Handle code blocks
    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        // Close code block
        html.push(`<pre><code class="language-${escapeAttribute(codeBlockLang)}">${codeLines.join('\n')}</code></pre>`);
        codeLines = [];
        inCodeBlock = false;
      } else {
        // Open code block
        inCodeBlock = true;
        codeBlockLang = line.trim().slice(3).trim();
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    // Identify list items
    let isUlItem = line.match(/^[-*•]\s+(.+)$/);
    let isOlItem = line.match(/^\d+\.\s+(.+)$/);

    // Close list tags if current line is not matching
    if (inUl && !isUlItem) {
      html.push('</ul>');
      inUl = false;
    }
    if (inOl && !isOlItem) {
      html.push('</ol>');
      inOl = false;
    }

    // Process matching formats
    if (isUlItem) {
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li>${inlineMarkdown(isUlItem[1])}</li>`);
    } else if (isOlItem) {
      if (!inOl) {
        html.push('<ol>');
        inOl = true;
      }
      html.push(`<li>${inlineMarkdown(isOlItem[1])}</li>`);
    } else {
      let trimmed = line.trim();
      if (trimmed !== '') {
        html.push(`<p>${inlineMarkdown(line)}</p>`);
      }
    }
  }

  // Close remaining open tags
  if (inCodeBlock) {
    html.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
  }
  if (inUl) html.push('</ul>');
  if (inOl) html.push('</ol>');

  return html.join('\n');
}

function escapeAttribute(value) {
  return String(value).replace(/[^\w-]/g, '');
}

/** Helper function for inline markdown elements */
function inlineMarkdown(text) {
  // Inline code: `code`
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold: **bold**
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic: *italic*
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  return text;
}

/** Create message elements with matching classes */
function createMessageEl(role, content) {
  // API and stored history use "assistant", while older UI calls used "ai".
  // Treat both as assistant messages so a restored chat is rendered exactly
  // like the response was when it first appeared.
  const isUser = role === 'user';

  const row = document.createElement('div');
  row.className = `message-row ${isUser ? 'user' : 'ai'}`;

  const avatar = document.createElement('div');
  avatar.className = `msg-avatar ${isUser ? 'user-avatar' : 'ai-avatar'}`;
  
  if (isUser) {
    avatar.textContent = 'U';
  } else {
    avatar.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 2L2 7l10 5 10-5-10-5z"/>
        <path d="M2 17l10 5 10-5"/>
        <path d="M2 12l10 5 10-5"/>
      </svg>
    `;
  }

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  if (isUser) {
    const p = document.createElement('p');
    p.textContent = content;
    bubble.appendChild(p);
  } else {
    bubble.innerHTML = renderMarkdown(content);
  }

  row.appendChild(avatar);
  row.appendChild(bubble);
  return row;
}

/** Scroll chat scrollable container to bottom */
function scrollToBottom() {
  requestAnimationFrame(() => {
    const scrollContainer = chatMessages.closest('.chat-scroll');
    if (scrollContainer) {
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
    }
  });
}

/** Show or hide typing indicator bubble */
function setTyping(visible) {
  // Move typing indicator to bottom of message list before showing
  if (visible) {
    chatMessages.appendChild(typingEl);
  }
  typingEl.classList.toggle('visible', visible);
  scrollToBottom();
}

/** Display temporary error notification toast */
function showError(message) {
  errorToast.textContent = `⚠️ ${message}`;
  errorToast.classList.add('visible');
  setTimeout(() => errorToast.classList.remove('visible'), 5000);
}

/** Hide welcome screen when conversation starts */
function hideWelcome() {
  if (welcomeScreen) {
    welcomeScreen.style.display = 'none';
  }
}

/** Show welcome screen if resetting */
function showWelcome() {
  if (welcomeScreen) {
    welcomeScreen.style.display = 'flex';
  }
}

// ---------------------------------------------------------------------------
// Chat Flow Operations
// ---------------------------------------------------------------------------
async function handleSend() {
  const text = chatInput.value.trim();
  if (!text || isWaiting) return;

  // Keep the request tied to the chat where it started. A user may open a
  // different conversation before the network response arrives.
  const requestSessionId = activeSessionId;
  const requestHistory = conversationHistory.slice();

  hideWelcome();
  
  // Create user bubble
  const userMsg = createMessageEl('user', text);
  // Insert before the typing indicator
  chatMessages.insertBefore(userMsg, typingEl);
  scrollToBottom();

  // Clear inputs & resize textarea
  chatInput.value = '';
  autoResizeInput();

  isWaiting = true;
  sendBtn.disabled = true;
  clearHistoryBtn.disabled = true;
  setTyping(true);

  try {
    const reply = await sendMessage(text, requestHistory);

    const updatedHistory = [
      ...requestHistory,
      { role: 'user', content: text },
      { role: 'assistant', content: reply },
    ];

    const session = getSessionById(requestSessionId);
    if (session) {
      session.history = updatedHistory;
      persistSessions();
    }

    // Hide the shared indicator, then update the originating conversation.
    setTyping(false);
    if (activeSessionId === requestSessionId) {
      conversationHistory = updatedHistory.slice();

      // If the user left and reopened this chat while waiting, its original
      // temporary user element no longer exists, so rebuild the complete view.
      if (userMsg.isConnected && userMsg.parentNode === chatMessages) {
        const aiMsg = createMessageEl('assistant', reply);
        chatMessages.insertBefore(aiMsg, typingEl);
        scrollToBottom();
      } else if (session) {
        renderSession(session);
      }
    }

    // Update sidebar dynamically with the first message if it's the start
    if (updatedHistory.length === 2) {
      updateSessionTitleFromMessage(text, requestSessionId);
    }
  } catch (err) {
    setTyping(false);
    showError(err.message);
  } finally {
    isWaiting = false;
    sendBtn.disabled = false;
    clearHistoryBtn.disabled = false;
    chatInput.focus();
  }
}

// ---------------------------------------------------------------------------
// Sidebar Management
// ---------------------------------------------------------------------------
function startNewChat() {
  if (activeSessionId) {
    const session = getSessionById(activeSessionId);
    if (session) {
      session.history = conversationHistory.slice();
      persistSessions();
    }
  }

  createNewSession();
  chatInput.value = '';
  autoResizeInput();
  chatInput.focus();
  closeSidebar();
}

function clearAllHistory() {
  if (isWaiting) {
    showError('Please wait for the current response before clearing history.');
    return;
  }

  const hasHistory = sessions.some((session) => session.history.length > 0);
  if (hasHistory && !window.confirm('Clear all saved chats? This cannot be undone.')) {
    return;
  }

  sessions = [];
  activeSessionId = null;
  conversationHistory = [];
  createNewSession();

  // Keep the fresh empty chat in memory, but leave storage completely clear
  // until the user sends another message.
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear persisted chat sessions:', err);
  }

  chatInput.value = '';
  autoResizeInput();
  chatInput.focus();
  closeSidebar();
}

function toggleSidebar() {
  sidebar.classList.toggle('open');
  overlay.classList.toggle('visible');
}

function closeSidebar() {
  sidebar.classList.remove('open');
  overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Input Control
// ---------------------------------------------------------------------------
function autoResizeInput() {
  chatInput.style.height = 'auto';
  chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + 'px';
}

function useSuggestion(text) {
  chatInput.value = text;
  autoResizeInput();
  chatInput.focus();
}

window.useSuggestion = useSuggestion;

// ---------------------------------------------------------------------------
// Listeners
// ---------------------------------------------------------------------------
sendBtn.addEventListener('click', handleSend);

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
});

chatInput.addEventListener('input', autoResizeInput);
sidebarToggle.addEventListener('click', toggleSidebar);
overlay.addEventListener('click', closeSidebar);
newChatBtn.addEventListener('click', startNewChat);
clearHistoryBtn.addEventListener('click', clearAllHistory);

// Initialize setup
window.addEventListener('load', () => {
  initializeSessionState();
  chatInput.focus();
});
