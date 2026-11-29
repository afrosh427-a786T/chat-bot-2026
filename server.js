const express = require('express');
const path = require('path');
const { QAMatcher, NO_MATCH_MESSAGE } = require('./lib/matcher');

const app = express();
const PORT = process.env.PORT || 3000;

let matcher;
try {
  matcher = new QAMatcher(path.join(__dirname, 'data', 'qa-database.json'));
} catch (err) {
  console.error('Failed to load Q&A database:', err.message);
  process.exit(1);
}

app.use(express.json({ limit: '16kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    totalQuestions: matcher.getTotalCount()
  });
});

// Return searchable dataset questions (without Q1/Q2 numbering or answers exposed unnecessarily)
app.get('/api/questions', (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const allQuestions = matcher.getAllQuestions();
  const filtered = search
    ? allQuestions.filter(
        (item) =>
          item.question.toLowerCase().includes(search) ||
          item.category.toLowerCase().includes(search)
      )
    : allQuestions;

  res.json({
    total: allQuestions.length,
    count: filtered.length,
    questions: filtered.map(({ question, category }) => ({
      question,
      category
    }))
  });
});

// Rule-based chat endpoint
app.post('/api/chat', (req, res) => {
  const { message } = req.body || {};

  if (typeof message !== 'string') {
    return res.status(400).json({
      error: 'Invalid request. Please provide a text question.'
    });
  }

  const trimmed = message.trim();
  if (!trimmed) {
    return res.status(400).json({
      error: 'Please enter a question before sending.'
    });
  }

  if (trimmed.length > 500) {
    return res.status(400).json({
      error: 'Question is too long. Please keep it under 500 characters.'
    });
  }

  const result = matcher.match(trimmed);
  return res.json({
    matched: result.matched,
    answer: result.answer || NO_MATCH_MESSAGE
  });
});

// Malformed JSON error handler
app.use((err, _req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }
  return next(err);
});

// Fallback for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Serve frontend for all other routes
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`My Chatbot server running at http://localhost:${PORT}`);
    console.log(`Loaded ${matcher.getTotalCount()} Q&A entries from local database.`);
  });
}

module.exports = { app, matcher };
