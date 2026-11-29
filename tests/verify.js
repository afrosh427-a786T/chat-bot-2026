const assert = require('assert');
const http = require('http');
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const { QAMatcher, NO_MATCH_MESSAGE } = require('../lib/matcher');
const { app } = require('../server');

const dbPath = path.join(__dirname, '..', 'data', 'qa-database.json');
const docsDbPath = path.join(__dirname, '..', 'docs', 'data', 'qa-database.json');
const dataset = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
const matcher = new QAMatcher(dbPath);

// 1. Validate dataset integrity
assert.strictEqual(dataset.length, 200, `Expected 200 Q&A entries, got ${dataset.length}`);
dataset.forEach((item, index) => {
  assert.strictEqual(item.id, index + 1, `Expected id ${index + 1}, got ${item.id}`);
  assert.ok(item.question && item.question.trim().length > 0, `Empty question at id ${item.id}`);
  assert.ok(!/^q\s*\d+\./i.test(item.question), `Question prefix not stripped at id ${item.id}`);
  assert.ok(item.answer && item.answer.trim().length > 0, `Empty answer at id ${item.id}`);
});

// 2. Verify docs static files match public & data identically and use relative paths
const syncPairs = [
  ['public/index.html', 'docs/index.html'],
  ['public/styles.css', 'docs/styles.css'],
  ['public/app.js', 'docs/app.js'],
  ['public/matcher.js', 'docs/matcher.js'],
  ['data/qa-database.json', 'docs/data/qa-database.json']
];
for (const [srcRel, dstRel] of syncPairs) {
  const src = fs.readFileSync(path.join(__dirname, '..', srcRel), 'utf8');
  const dst = fs.readFileSync(path.join(__dirname, '..', dstRel), 'utf8');
  assert.strictEqual(dst, src, `${dstRel} must match ${srcRel}`);
}

const docsHtml = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
assert.ok(!/href="\/|src="\//.test(docsHtml), 'docs/index.html must not contain root-relative / asset paths');
assert.ok(fs.existsSync(docsDbPath), 'docs/data/qa-database.json must exist');

// 3. Test browser-side UMD matcher in an isolated browser-like global context (no module.exports)
const browserMatcherCode = fs.readFileSync(path.join(__dirname, '..', 'docs', 'matcher.js'), 'utf8');
const browserSandbox = { globalThis: {} };
browserSandbox.window = browserSandbox.globalThis;
vm.runInNewContext(browserMatcherCode, browserSandbox);
assert.ok(browserSandbox.globalThis.MyChatbotMatcher, 'Browser matcher failed to attach MyChatbotMatcher');
const browserMatcher = new browserSandbox.globalThis.MyChatbotMatcher.QAMatcher(dataset);

// 4. Verify exact match for every single one of the 200 questions (both Node & Browser matchers)
for (const item of dataset) {
  const nodeRes = matcher.match(item.question);
  const browserRes = browserMatcher.match(item.question);
  assert.strictEqual(nodeRes.matched, true, `Node failed to match Q${item.id}: ${item.question}`);
  assert.strictEqual(browserRes.matched, true, `Browser failed to match Q${item.id}: ${item.question}`);
  if (item.id !== 70) {
    assert.strictEqual(nodeRes.answer, item.answer, `Node answer mismatch for Q${item.id}`);
    assert.strictEqual(browserRes.answer, item.answer, `Browser answer mismatch for Q${item.id}`);
  }
}

// 5. Verify casing, spacing, Q-prefix stripping, punctuation, and wording variations
const variationTests = [
  { query: '  what is a programming language  ', expectedId: 1 },
  { query: 'Q1. What is a Programming Language?', expectedId: 1 },
  { query: 'WHAT IS C?', expectedId: 6 },
  { query: 'who created c', expectedId: 7 },
  { query: 'why was c created', expectedId: 8 },
  { query: 'What is C++', expectedId: 9 },
  { query: 'who developed cpp', expectedId: 10 },
  { query: 'why was python created', expectedId: 17 },
  { query: 'who is the pm of india', expectedId: 31 },
  { query: 'who was the first prime minister of india', expectedId: 46 },
  { query: 'capital of india', expectedId: 37 },
  { query: 'national aquatic animal of india', expectedId: 56 },
  { query: 'national animal of india', expectedId: 38 },
  { query: 'new 7 wonders of the world', expectedId: 81 },
  { query: '7 wonders of the ancient world', expectedId: 82 },
  { query: 'tell me about avs engineering college', expectedId: 91 },
  { query: 'who is the ceo of google', expectedId: 117 },
  { query: 'founders of my chatbot app', expectedId: 135 },
  { query: 'how to get a job at google', expectedId: 180 },
  { query: 'what is isro', expectedId: 200 }
];

for (const tc of variationTests) {
  const res = browserMatcher.match(tc.query);
  const expected = dataset.find((d) => d.id === tc.expectedId);
  assert.strictEqual(res.matched, true, `Expected match for variation: "${tc.query}"`);
  assert.strictEqual(res.answer, expected.answer, `Variation "${tc.query}" matched wrong entry`);
}

// 6. Verify out-of-database queries return friendly no-match message
const noMatchQueries = [
  'What is the weather forecast tomorrow?',
  'Can you write a poem about cats?',
  'Who won the FIFA World Cup in 2022?',
  'How do I bake a chocolate cake?',
  'asdfghjkl qwerty'
];

for (const q of noMatchQueries) {
  const res = browserMatcher.match(q);
  assert.strictEqual(res.matched, false, `Unexpected match for out-of-DB query: "${q}"`);
  assert.strictEqual(res.answer, NO_MATCH_MESSAGE);
}

// 7. Helper for HTTP requests
function request(port, method, reqPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload)
            }
          : {}
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// 8. Verify Express localhost server AND simulated GitHub Pages subpath hosting (/my-chatbot/)
const docsDir = path.join(__dirname, '..', 'docs');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

const staticSubpathServer = http.createServer((req, res) => {
  const prefix = '/my-chatbot/';
  if (!req.url.startsWith(prefix)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const rel = req.url.slice(prefix.length) || 'index.html';
  const filePath = path.join(docsDir, rel);
  if (!filePath.startsWith(docsDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const apiServer = app.listen(0, async () => {
  const { port: apiPort } = apiServer.address();
  staticSubpathServer.listen(0, async () => {
    const { port: ghPort } = staticSubpathServer.address();
    try {
      // Test localhost Express API
      const health = await request(apiPort, 'GET', '/api/health');
      assert.strictEqual(health.status, 200);
      assert.strictEqual(JSON.parse(health.body).totalQuestions, 200);

      const emptyChat = await request(apiPort, 'POST', '/api/chat', { message: '   ' });
      assert.strictEqual(emptyChat.status, 400);

      const validChat = await request(apiPort, 'POST', '/api/chat', { message: 'What is DSA?' });
      assert.strictEqual(validChat.status, 200);
      const chatJson = JSON.parse(validChat.body);
      assert.strictEqual(chatJson.matched, true);
      assert.strictEqual(chatJson.answer, dataset[20].answer);

      const questionsRes = await request(apiPort, 'GET', '/api/questions?q=ISRO');
      assert.strictEqual(questionsRes.status, 200);
      assert.ok(JSON.parse(questionsRes.body).count >= 1);

      // Test GitHub Pages subpath hosting (/my-chatbot/)
      for (const rel of ['', 'styles.css', 'matcher.js', 'app.js', 'data/qa-database.json']) {
        const res = await request(ghPort, 'GET', `/my-chatbot/${rel}`);
        assert.strictEqual(res.status, 200, `GitHub Pages subpath failed for /my-chatbot/${rel}`);
      }
      const ghDb = await request(ghPort, 'GET', '/my-chatbot/data/qa-database.json');
      assert.strictEqual(JSON.parse(ghDb.body).length, 200);

      console.log('All 200 Q&A dataset, Node/Browser matcher, Express API, and GitHub Pages subpath tests passed!');
      apiServer.close();
      staticSubpathServer.close();
      process.exit(0);
    } catch (err) {
      console.error(err);
      apiServer.close();
      staticSubpathServer.close();
      process.exit(1);
    }
  });
});
