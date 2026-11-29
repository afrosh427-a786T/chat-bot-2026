(() => {
  'use strict';

  const STORAGE_KEYS = {
    conversations: 'my_chatbot_conversations_v1',
    activeId: 'my_chatbot_active_conversation_v1',
    questionCounts: 'my_chatbot_question_counts_v1'
  };

  // Curated starter & popular questions selected strictly from the supplied Q1-Q200 dataset
  const DATASET_SUGGESTED_QUESTIONS = [
    'What is a Programming Language?',
    'What is DSA?',
    'Who is the Prime Minister of India?',
    'What is Artificial Intelligence (AI)?',
    'How can a fresher get their first job in the IT industry?',
    'What is the full form of ISRO, and what does it mean?'
  ];

  const DATASET_POPULAR_QUESTIONS = [
    'What is a Programming Language?',
    'What is Python?',
    'What is DSA?',
    'Who is the Prime Minister of India?',
    'What is the capital of India?',
    'What is Artificial Intelligence (AI)?',
    'How can a fresher get their first job in the IT industry?',
    'What is the full form of ISRO, and what does it mean?'
  ];

  // App state
  const state = {
    activeView: 'chat',
    conversations: [],
    activeConversationId: null,
    sessionQuestionsAsked: 0,
    questionAskCounts: {},
    allQuestions: [],
    matcher: null,
    useApi: false,
    dbReadyPromise: null,
    isLoading: false
  };

  // DOM references
  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const openSidebarBtn = document.getElementById('openSidebarBtn');
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');
  const brandLink = document.getElementById('brandLink');

  const navItems = document.querySelectorAll('.nav-item[data-view]');
  const views = {
    chat: document.getElementById('chatView'),
    dashboard: document.getElementById('dashboardView'),
    history: document.getElementById('historyView'),
    about: document.getElementById('aboutView')
  };

  const viewTitle = document.getElementById('viewTitle');
  const viewSubtitle = document.getElementById('viewSubtitle');
  const dbStatusPill = document.getElementById('dbStatusPill');
  const historyBadge = document.getElementById('historyBadge');

  const newChatBtn = document.getElementById('newChatBtn');
  const dashNewChatBtn = document.getElementById('dashNewChatBtn');
  const historyNewChatBtn = document.getElementById('historyNewChatBtn');
  const clearChatBtn = document.getElementById('clearChatBtn');

  const messagesContainer = document.getElementById('messagesContainer');
  const welcomeState = document.getElementById('welcomeState');
  const suggestedQuestionsEl = document.getElementById('suggestedQuestions');
  const messagesList = document.getElementById('messagesList');

  const chatForm = document.getElementById('chatForm');
  const messageInput = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');
  const inputError = document.getElementById('inputError');

  // Dashboard elements
  const statTotalQuestions = document.getElementById('statTotalQuestions');
  const statConversations = document.getElementById('statConversations');
  const statSessionQuestions = document.getElementById('statSessionQuestions');
  const popularQuestionsList = document.getElementById('popularQuestionsList');
  const dbSearchInput = document.getElementById('dbSearchInput');
  const dbCategorySelect = document.getElementById('dbCategorySelect');
  const dbFilterCount = document.getElementById('dbFilterCount');
  const dbQuestionsList = document.getElementById('dbQuestionsList');

  // History elements
  const historyList = document.getElementById('historyList');

  // Modal elements
  const confirmModal = document.getElementById('confirmModal');
  const cancelClearBtn = document.getElementById('cancelClearBtn');
  const confirmClearBtn = document.getElementById('confirmClearBtn');

  function generateId() {
    return 'conv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function formatTime(isoString) {
    try {
      return new Date(isoString).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }

  function formatDateTime(isoString) {
    try {
      return new Date(isoString).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }

  function loadStorage() {
    try {
      const savedConvs = JSON.parse(localStorage.getItem(STORAGE_KEYS.conversations) || '[]');
      state.conversations = Array.isArray(savedConvs) ? savedConvs : [];
      state.activeConversationId = localStorage.getItem(STORAGE_KEYS.activeId);
      const savedCounts = JSON.parse(localStorage.getItem(STORAGE_KEYS.questionCounts) || '{}');
      state.questionAskCounts = savedCounts && typeof savedCounts === 'object' ? savedCounts : {};
    } catch {
      state.conversations = [];
      state.activeConversationId = null;
      state.questionAskCounts = {};
    }

    // Ensure an active conversation exists (or create a fresh empty draft)
    if (!state.activeConversationId || !getConversation(state.activeConversationId)) {
      const fresh = createConversationRecord();
      state.conversations.unshift(fresh);
      state.activeConversationId = fresh.id;
      saveStorage();
    }
  }

  function saveStorage() {
    try {
      localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(state.conversations));
      if (state.activeConversationId) {
        localStorage.setItem(STORAGE_KEYS.activeId, state.activeConversationId);
      }
      localStorage.setItem(STORAGE_KEYS.questionCounts, JSON.stringify(state.questionAskCounts));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  function createConversationRecord() {
    const now = new Date().toISOString();
    return {
      id: generateId(),
      title: 'New Chat',
      createdAt: now,
      updatedAt: now,
      messages: []
    };
  }

  function getConversation(id) {
    return state.conversations.find((c) => c.id === id) || null;
  }

  function getActiveConversation() {
    return getConversation(state.activeConversationId);
  }

  function getSavedNonEmptyConversations() {
    return state.conversations.filter((c) => c.messages.length > 0);
  }

  function openSidebar() {
    sidebar.classList.add('open');
    sidebarBackdrop.classList.add('open');
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarBackdrop.classList.remove('open');
  }

  function switchView(viewName) {
    state.activeView = viewName;
    for (const [key, el] of Object.entries(views)) {
      const isActive = key === viewName;
      el.hidden = !isActive;
      el.classList.toggle('active', isActive);
    }

    navItems.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    const headerMeta = {
      chat: ['My Chatbot', 'Database-driven Q&A assistant'],
      dashboard: ['Dashboard', 'Live dataset metrics & searchable questions'],
      history: ['Chat History', 'Revisit your previous conversations'],
      about: ['About My Chatbot', 'Rule-based architecture & overview']
    };
    const [title, sub] = headerMeta[viewName] || headerMeta.chat;
    viewTitle.textContent = title;
    viewSubtitle.textContent = sub;

    if (viewName === 'dashboard') {
      renderDashboard();
    } else if (viewName === 'history') {
      renderHistory();
    } else if (viewName === 'chat') {
      renderChat();
      messageInput.focus();
    }

    closeSidebar();
  }

  function updateBadgesAndStats() {
    const convCount = getSavedNonEmptyConversations().length;
    historyBadge.textContent = String(convCount);
    statTotalQuestions.textContent = String(state.allQuestions.length);
    statConversations.textContent = String(convCount);
    statSessionQuestions.textContent = String(state.sessionQuestionsAsked);
    dbStatusPill.textContent = `${state.allQuestions.length} Q&As Loaded`;
  }

  function renderSuggestedQuestions() {
    suggestedQuestionsEl.innerHTML = '';
    for (const q of DATASET_SUGGESTED_QUESTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggested-chip';
      btn.textContent = q;
      btn.addEventListener('click', () => submitQuestion(q));
      suggestedQuestionsEl.appendChild(btn);
    }
  }

  function createCopyButton(textToCopy) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="9" y="9" width="13" height="13" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </svg>
      <span>Copy</span>
    `;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(textToCopy);
        btn.classList.add('copied');
        btn.querySelector('span').textContent = 'Copied!';
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.querySelector('span').textContent = 'Copy';
        }, 1800);
      } catch {
        // Fallback copy method
        const ta = document.createElement('textarea');
        ta.value = textToCopy;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        btn.classList.add('copied');
        btn.querySelector('span').textContent = 'Copied!';
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.querySelector('span').textContent = 'Copy';
        }, 1800);
      }
    });
    return btn;
  }

  function renderChat() {
    const conv = getActiveConversation();
    messagesList.innerHTML = '';

    if (!conv || conv.messages.length === 0) {
      welcomeState.hidden = false;
    } else {
      welcomeState.hidden = true;
      for (const msg of conv.messages) {
        appendMessageElement(msg);
      }
    }

    if (state.isLoading) {
      appendLoadingIndicator();
    }

    scrollToLatest();
    updateBadgesAndStats();
  }

  function appendMessageElement(msg) {
    const row = document.createElement('div');
    row.className = `message-row ${msg.role}`;
    if (msg.role === 'bot' && msg.matched === false) {
      row.classList.add('no-match');
    }

    const meta = document.createElement('div');
    meta.className = 'message-meta';
    const senderLabel = msg.role === 'user' ? 'You' : 'My Chatbot';
    meta.textContent = `${senderLabel} • ${formatTime(msg.timestamp)}`;

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.textContent = msg.text;

    row.appendChild(meta);
    row.appendChild(bubble);

    if (msg.role === 'bot') {
      const actions = document.createElement('div');
      actions.className = 'message-actions';
      actions.appendChild(createCopyButton(msg.text));
      row.appendChild(actions);
    }

    messagesList.appendChild(row);
  }

  function appendLoadingIndicator() {
    const existing = document.getElementById('typingIndicatorRow');
    if (existing) existing.remove();

    const row = document.createElement('div');
    row.id = 'typingIndicatorRow';
    row.className = 'message-row bot';
    row.innerHTML = `
      <div class="typing-indicator" role="status" aria-label="Searching database">
        <span class="typing-dots" aria-hidden="true">
          <span></span><span></span><span></span>
        </span>
        <span>Searching database...</span>
      </div>
    `;
    messagesList.appendChild(row);
  }

  function scrollToLatest() {
    requestAnimationFrame(() => {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    });
  }

  function startNewChat() {
    const current = getActiveConversation();
    // Reuse current conversation if it's already empty
    if (current && current.messages.length === 0) {
      switchView('chat');
      return;
    }
    const fresh = createConversationRecord();
    state.conversations.unshift(fresh);
    state.activeConversationId = fresh.id;
    saveStorage();
    switchView('chat');
  }

  function showClearConfirmModal() {
    const conv = getActiveConversation();
    if (!conv || conv.messages.length === 0) {
      showInputError('There are no messages in the current chat to clear.');
      switchView('chat');
      return;
    }
    confirmModal.hidden = false;
    confirmClearBtn.focus();
  }

  function hideClearConfirmModal() {
    confirmModal.hidden = true;
  }

  function clearCurrentChat() {
    const conv = getActiveConversation();
    if (conv) {
      conv.messages = [];
      conv.title = 'New Chat';
      conv.updatedAt = new Date().toISOString();
      saveStorage();
    }
    hideClearConfirmModal();
    renderChat();
    switchView('chat');
  }

  function showInputError(msg) {
    inputError.textContent = msg;
    inputError.hidden = false;
  }

  function clearInputError() {
    inputError.textContent = '';
    inputError.hidden = true;
  }

  function autoResizeInput() {
    messageInput.style.height = 'auto';
    messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + 'px';
  }

  async function submitQuestion(rawText) {
    if (state.isLoading) return;

    const text = (rawText ?? messageInput.value).trim();
    if (!text) {
      showInputError('Please enter a question before sending.');
      messageInput.focus();
      return;
    }

    if (text.length > 500) {
      showInputError('Question is too long. Please keep it under 500 characters.');
      messageInput.focus();
      return;
    }

    clearInputError();

    if (state.activeView !== 'chat') {
      switchView('chat');
    }

    const conv = getActiveConversation();
    if (!conv) return;

    const now = new Date().toISOString();
    if (conv.messages.length === 0) {
      conv.title = text.length > 56 ? text.slice(0, 56) + '…' : text;
    }

    conv.messages.push({
      role: 'user',
      text,
      timestamp: now
    });
    conv.updatedAt = now;

    state.sessionQuestionsAsked += 1;
    const normalizedKey = text.toLowerCase().replace(/\s+/g, ' ');
    state.questionAskCounts[normalizedKey] = (state.questionAskCounts[normalizedKey] || 0) + 1;

    messageInput.value = '';
    autoResizeInput();
    state.isLoading = true;
    sendBtn.disabled = true;
    saveStorage();
    renderChat();

    try {
      if (state.dbReadyPromise) {
        await state.dbReadyPromise;
      }

      let data;
      if (state.useApi) {
        const response = await fetch('api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text })
        });

        data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Unable to process your question right now.');
        }
      } else if (state.matcher) {
        await new Promise((resolve) => setTimeout(resolve, 120));
        data = state.matcher.match(text);
      } else {
        throw new Error('Question database is unavailable. Please reload the page.');
      }

      conv.messages.push({
        role: 'bot',
        text: data.answer,
        matched: Boolean(data.matched),
        timestamp: new Date().toISOString()
      });
      conv.updatedAt = new Date().toISOString();
    } catch (err) {
      conv.messages.push({
        role: 'bot',
        text: err.message || 'Unable to process your question right now. Please try again.',
        matched: false,
        timestamp: new Date().toISOString()
      });
    } finally {
      state.isLoading = false;
      sendBtn.disabled = false;
      saveStorage();
      renderChat();
      messageInput.focus();
    }
  }

  function renderDashboard() {
    updateBadgesAndStats();

    // Render popular questions (strictly from dataset, showing real ask count when asked)
    popularQuestionsList.innerHTML = '';
    const popularItems = DATASET_POPULAR_QUESTIONS.map((q) => {
      const key = q.toLowerCase().replace(/\s+/g, ' ');
      return { question: q, count: state.questionAskCounts[key] || 0 };
    }).sort((a, b) => b.count - a.count);

    for (const item of popularItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'popular-item';

      const textSpan = document.createElement('span');
      textSpan.textContent = item.question;
      btn.appendChild(textSpan);

      if (item.count > 0) {
        const badge = document.createElement('span');
        badge.className = 'popular-count';
        badge.textContent = `Asked ${item.count}×`;
        btn.appendChild(badge);
      }

      btn.addEventListener('click', () => submitQuestion(item.question));
      popularQuestionsList.appendChild(btn);
    }

    renderDatabaseQuestions();
  }

  function renderDatabaseQuestions() {
    const search = dbSearchInput.value.trim().toLowerCase();
    const category = dbCategorySelect.value;

    const filtered = state.allQuestions.filter((item) => {
      const matchesCategory = category === 'all' || item.category === category;
      const matchesSearch =
        !search ||
        item.question.toLowerCase().includes(search) ||
        item.category.toLowerCase().includes(search);
      return matchesCategory && matchesSearch;
    });

    dbFilterCount.textContent =
      filtered.length === state.allQuestions.length
        ? `Showing all ${state.allQuestions.length} questions`
        : `Showing ${filtered.length} of ${state.allQuestions.length} questions`;

    dbQuestionsList.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state-box';
      empty.textContent = 'No questions match your search filter.';
      dbQuestionsList.appendChild(empty);
      return;
    }

    for (const item of filtered) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'db-question-row';

      const qSpan = document.createElement('span');
      qSpan.className = 'db-question-text';
      qSpan.textContent = item.question;

      const catSpan = document.createElement('span');
      catSpan.className = 'db-category-tag';
      catSpan.textContent = item.category;

      row.appendChild(qSpan);
      row.appendChild(catSpan);
      row.addEventListener('click', () => submitQuestion(item.question));
      dbQuestionsList.appendChild(row);
    }
  }

  function renderHistory() {
    updateBadgesAndStats();
    const saved = getSavedNonEmptyConversations();
    historyList.innerHTML = '';

    if (saved.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state-box';
      empty.innerHTML = '<p>No saved conversations yet. Start a chat to see your history here.</p>';
      historyList.appendChild(empty);
      return;
    }

    for (const conv of saved) {
      const card = document.createElement('article');
      card.className = 'history-card';

      const info = document.createElement('div');
      info.className = 'history-info';

      const title = document.createElement('h3');
      title.className = 'history-title';
      title.textContent = conv.title;

      const meta = document.createElement('div');
      meta.className = 'history-meta';
      const userMsgs = conv.messages.filter((m) => m.role === 'user').length;
      meta.textContent = `${userMsgs} question${userMsgs === 1 ? '' : 's'} • Last updated ${formatDateTime(conv.updatedAt)}`;

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn-primary';
      openBtn.textContent = conv.id === state.activeConversationId ? 'Resume' : 'Open';
      openBtn.addEventListener('click', () => {
        state.activeConversationId = conv.id;
        saveStorage();
        switchView('chat');
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn-secondary';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', () => {
        state.conversations = state.conversations.filter((c) => c.id !== conv.id);
        if (state.activeConversationId === conv.id) {
          const next = state.conversations[0] || createConversationRecord();
          if (!state.conversations.length) state.conversations.push(next);
          state.activeConversationId = next.id;
        }
        saveStorage();
        renderHistory();
      });

      actions.appendChild(openBtn);
      actions.appendChild(deleteBtn);

      card.appendChild(info);
      card.appendChild(actions);
      historyList.appendChild(card);
    }
  }

  async function loadQuestionsDatabase() {
    try {
      // Static / GitHub Pages mode: load local JSON database directly via relative path
      const staticRes = await fetch('./data/qa-database.json');
      const contentType = staticRes.headers.get('content-type') || '';
      if (staticRes.ok && contentType.includes('json') && window.MyChatbotMatcher) {
        const entries = await staticRes.json();
        state.matcher = new window.MyChatbotMatcher.QAMatcher(entries);
        state.allQuestions = state.matcher.getAllQuestions();
        state.useApi = false;
      } else {
        // Local Express server mode
        const res = await fetch('api/questions');
        if (!res.ok) throw new Error('Failed to load questions');
        const data = await res.json();
        state.allQuestions = Array.isArray(data.questions) ? data.questions : [];
        state.useApi = true;
      }

      // Populate categories dropdown
      const categories = Array.from(new Set(state.allQuestions.map((q) => q.category)));
      dbCategorySelect.innerHTML = '<option value="all">All Categories</option>';
      for (const cat of categories) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        dbCategorySelect.appendChild(opt);
      }

      updateBadgesAndStats();
      if (state.activeView === 'dashboard') {
        renderDashboard();
      }
    } catch {
      dbStatusPill.textContent = 'Database unavailable';
    }
  }

  function bindEvents() {
    openSidebarBtn.addEventListener('click', openSidebar);
    closeSidebarBtn.addEventListener('click', closeSidebar);
    sidebarBackdrop.addEventListener('click', closeSidebar);

    brandLink.addEventListener('click', (e) => {
      e.preventDefault();
      switchView('chat');
    });

    navItems.forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    newChatBtn.addEventListener('click', startNewChat);
    dashNewChatBtn.addEventListener('click', startNewChat);
    historyNewChatBtn.addEventListener('click', startNewChat);

    clearChatBtn.addEventListener('click', showClearConfirmModal);
    cancelClearBtn.addEventListener('click', hideClearConfirmModal);
    confirmClearBtn.addEventListener('click', clearCurrentChat);

    confirmModal.addEventListener('click', (e) => {
      if (e.target === confirmModal) hideClearConfirmModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !confirmModal.hidden) {
        hideClearConfirmModal();
      }
    });

    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      submitQuestion();
    });

    messageInput.addEventListener('input', () => {
      clearInputError();
      autoResizeInput();
    });

    messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitQuestion();
      }
    });

    dbSearchInput.addEventListener('input', renderDatabaseQuestions);
    dbCategorySelect.addEventListener('change', renderDatabaseQuestions);
  }

  // Initialize app
  loadStorage();
  renderSuggestedQuestions();
  bindEvents();
  renderChat();
  state.dbReadyPromise = loadQuestionsDatabase();
})();
