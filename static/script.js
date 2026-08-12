/* ===== MediCare AI – Frontend Script ===== */

const messagesContainer = document.getElementById('messagesContainer');
const messageInput       = document.getElementById('messageInput');
const sendBtn            = document.getElementById('sendBtn');
const clearBtn           = document.getElementById('clearBtn');
const newChatBtn         = document.getElementById('newChatBtn');
const emergencyBanner    = document.getElementById('emergencyBanner');
const menuToggle         = document.getElementById('menuToggle');
const sidebar            = document.getElementById('sidebar');
const welcomeCard        = document.getElementById('welcomeCard');

// Generate a simple session ID per browser tab
let sessionId = 'sess_' + Math.random().toString(36).substr(2, 9);
let isLoading = false;

// Emergency keywords that trigger the banner
const EMERGENCY_KEYWORDS = [
  'chest pain', 'can\'t breathe', 'cannot breathe', 'difficulty breathing',
  'stroke', 'heart attack', 'unconscious', 'not breathing', 'overdose',
  'severe bleeding', 'suicidal', 'suicide', 'seizure', 'anaphylaxis',
  'allergic reaction', 'choking', '911', 'emergency'
];

/* ===== Sidebar Toggle (Mobile) ===== */
const overlay = document.createElement('div');
overlay.className = 'sidebar-overlay';
document.body.appendChild(overlay);

menuToggle.addEventListener('click', () => {
  sidebar.classList.toggle('open');
  overlay.classList.toggle('active');
});
overlay.addEventListener('click', closeSidebar);
function closeSidebar() {
  sidebar.classList.remove('open');
  overlay.classList.remove('active');
}

/* ===== Auto-resize textarea ===== */
messageInput.addEventListener('input', () => {
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 160) + 'px';
});

/* ===== Send on Enter (Shift+Enter = newline) ===== */
messageInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});
sendBtn.addEventListener('click', sendMessage);

/* ===== Quick Topic Chips ===== */
document.querySelectorAll('.topic-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const msg = chip.getAttribute('data-msg');
    messageInput.value = msg;
    messageInput.dispatchEvent(new Event('input'));
    sendMessage();
    closeSidebar();
  });
});

/* ===== New Chat ===== */
newChatBtn.addEventListener('click', () => {
  sessionId = 'sess_' + Math.random().toString(36).substr(2, 9);
  clearMessages();
  closeSidebar();
  fetch('/clear', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId })
  }).catch(() => {});
});

/* ===== Clear History ===== */
clearBtn.addEventListener('click', async () => {
  try {
    await fetch('/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId })
    });
  } catch (_) {}
  clearMessages();
  closeSidebar();
});

/* ===== Core: Send Message ===== */
async function sendMessage() {
  const text = messageInput.value.trim();
  if (!text || isLoading) return;

  // Hide welcome card on first message
  if (welcomeCard) welcomeCard.style.display = 'none';

  // Check for emergency keywords
  checkEmergency(text);

  appendMessage('user', text);
  messageInput.value = '';
  messageInput.style.height = 'auto';

  const typingEl = showTyping();
  setLoading(true);

  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, session_id: sessionId })
    });

    const data = await res.json();
    removeTyping(typingEl);

    if (res.ok) {
      appendMessage('assistant', data.response);
    } else {
      appendMessage('assistant', `⚠️ Error: ${data.error || 'Something went wrong. Please try again.'}`, true);
    }
  } catch (err) {
    removeTyping(typingEl);
    appendMessage('assistant', '⚠️ Unable to connect to the server. Please make sure the backend is running.', true);
  } finally {
    setLoading(false);
  }
}

/* ===== Append Message Bubble ===== */
function appendMessage(role, content, isError = false) {
  const row = document.createElement('div');
  row.className = `message-row ${role}`;

  const avatar = document.createElement('div');
  avatar.className = `avatar ${role === 'user' ? 'user-av' : 'bot-av'}`;
  avatar.textContent = role === 'user' ? '👤' : '🏥';

  const bubble = document.createElement('div');
  bubble.className = `bubble ${role}`;
  if (isError) bubble.style.borderColor = 'rgba(255,78,78,0.4)';

  if (role === 'assistant') {
    bubble.innerHTML = formatMarkdown(content);
  } else {
    bubble.textContent = content;
  }

  row.appendChild(avatar);
  row.appendChild(bubble);
  messagesContainer.appendChild(row);
  scrollToBottom();
}

/* ===== Markdown-like Formatter ===== */
function formatMarkdown(text) {
  // Escape HTML
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Bold: **text**
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // Italic: *text*
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

  // Code inline: `code`
  html = html.replace(/`([^`]+)`/g, '<code style="background:rgba(79,172,254,0.12);padding:1px 5px;border-radius:4px;font-size:0.85em;">$1</code>');

  // Unordered lists: lines starting with - or •
  html = html.replace(/^[\-•]\s+(.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, (match) => `<ul>${match}</ul>`);

  // Numbered lists
  html = html.replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>');

  // Line breaks → paragraphs
  const blocks = html.split(/\n\n+/);
  html = blocks.map(block => {
    block = block.trim();
    if (!block) return '';
    if (block.startsWith('<ul>') || block.startsWith('<ol>') || block.startsWith('<li>')) {
      return block.startsWith('<li>') ? `<ul>${block}</ul>` : block;
    }
    // Convert single newlines within a paragraph
    block = block.replace(/\n/g, '<br/>');
    return `<p>${block}</p>`;
  }).join('');

  return html;
}

/* ===== Typing Indicator ===== */
function showTyping() {
  const wrap = document.createElement('div');
  wrap.className = 'typing-indicator';
  wrap.id = 'typingIndicator';

  const avatar = document.createElement('div');
  avatar.className = 'avatar bot-av';
  avatar.textContent = '🏥';

  const bubble = document.createElement('div');
  bubble.className = 'typing-bubble';
  bubble.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div>';

  wrap.appendChild(avatar);
  wrap.appendChild(bubble);
  messagesContainer.appendChild(wrap);
  scrollToBottom();
  return wrap;
}

function removeTyping(el) {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

/* ===== Emergency Detection ===== */
function checkEmergency(text) {
  const lower = text.toLowerCase();
  const found = EMERGENCY_KEYWORDS.some(kw => lower.includes(kw));
  if (found) {
    emergencyBanner.style.display = 'flex';
    setTimeout(() => emergencyBanner.style.display = 'none', 12000);
  }
}

/* ===== Helpers ===== */
function setLoading(state) {
  isLoading = state;
  sendBtn.disabled = state;
  messageInput.disabled = state;
}

function scrollToBottom() {
  messagesContainer.scrollTo({ top: messagesContainer.scrollHeight, behavior: 'smooth' });
}

function clearMessages() {
  // Remove everything except the welcome card
  Array.from(messagesContainer.children).forEach(child => {
    if (child.id !== 'welcomeCard') messagesContainer.removeChild(child);
  });
  if (welcomeCard) welcomeCard.style.display = 'flex';
  emergencyBanner.style.display = 'none';
}

/* ===== Focus input on load ===== */
window.addEventListener('load', () => messageInput.focus());
