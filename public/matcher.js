(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MyChatbotMatcher = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const NO_MATCH_MESSAGE =
    'Sorry, I couldn’t find an answer to that question in my database. Please try asking it another way.';

  const STOPWORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'am', 'do', 'does', 'did', 'has', 'have', 'had', 'will', 'would',
    'should', 'could', 'can', 'may', 'might', 'shall', 'must',
    'of', 'in', 'to', 'for', 'with', 'on', 'at', 'by', 'from', 'as',
    'into', 'about', 'through', 'between', 'under', 'after', 'before',
    'and', 'or', 'but', 'if', 'while', 'than', 'then',
    'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'his', 'she', 'her',
    'it', 'its', 'they', 'their', 'them', 'this', 'that', 'these', 'those',
    'tell', 'please', 'give', 'know', 'want', 'need', 'get', 'some', 'many',
    'what', 'which', 'who', 'whom', 'whose', 'when', 'where', 'why', 'how',
    'there', 'here', 'called', 'known', 'used'
  ]);

  const STEM_AND_SYNONYMS = {
    cpp: 'cplusplus',
    js: 'javascript',
    govt: 'government',
    ml: 'machinelearning',
    ww1: 'firstworldwar',
    wwi: 'firstworldwar',
    ww2: 'secondworldwar',
    wwii: 'secondworldwar',
    '7': 'seven',
    '10': 'ten',
    '1st': 'first',
    '2nd': 'second',
    languages: 'language',
    programs: 'program',
    programmes: 'program',
    programme: 'program',
    programming: 'program',
    developers: 'developer',
    develop: 'create',
    developed: 'create',
    created: 'create',
    creating: 'create',
    invented: 'create',
    invent: 'create',
    made: 'create',
    make: 'create',
    designed: 'create',
    built: 'build',
    founded: 'founder',
    founders: 'founder',
    found: 'founder',
    released: 'release',
    started: 'begin',
    begin: 'begin',
    began: 'begin',
    ended: 'end',
    companies: 'company',
    jobs: 'job',
    careers: 'career',
    roles: 'role',
    skills: 'skill',
    courses: 'course',
    branches: 'course',
    hostels: 'hostel',
    internships: 'internship',
    students: 'student',
    salaries: 'salary',
    package: 'salary',
    packages: 'salary',
    pay: 'salary',
    wonders: 'wonder',
    exams: 'exam',
    examinations: 'exam',
    examination: 'exam',
    applications: 'application',
    opportunities: 'opportunity',
    advantages: 'advantage',
    benefits: 'advantage',
    differences: 'difference',
    types: 'type',
    kinds: 'type',
    categories: 'type',
    uses: 'use',
    usage: 'use',
    useful: 'use',
    purpose: 'use',
    biggest: 'largest',
    tallest: 'highest',
    populated: 'population',
    populous: 'population',
    explain: 'define',
    meaning: 'define',
    definition: 'define',
    describe: 'define',
    celebrated: 'celebrate',
    located: 'location',
    situated: 'location',
    established: 'found',
    affiliated: 'affiliate',
    affiliation: 'affiliate',
    recruits: 'recruit',
    recruiting: 'recruit',
    recruiters: 'recruit',
    buses: 'bus',
    transport: 'bus',
    transportation: 'bus',
    fresher: 'fresher',
    freshers: 'fresher',
    graduates: 'graduate',
    graduated: 'graduate',
    projects: 'project',
    interviews: 'interview',
    tests: 'test',
    stages: 'stage',
    steps: 'stage',
    tools: 'tool',
    apps: 'app',
    models: 'model',
    structures: 'structure',
    algorithms: 'algorithm',
    institutions: 'institution',
    colleges: 'college',
    states: 'state',
    countries: 'country',
    oceans: 'ocean',
    rivers: 'river',
    mountains: 'mountain',
    deserts: 'desert',
    islands: 'island',
    continents: 'continent',
    facilities: 'facility',
    events: 'event',
    clubs: 'club',
    hours: 'hour',
    timings: 'hour'
  };

  const DISTINGUISHING_MODIFIERS = new Set([
    'first', 'current', 'aquatic', 'astra', 'vice', 'ceo', 'founder',
    'salary', 'hostel', 'bus', 'postgraduate', 'nonit', 'area', 'population',
    'ancient', 'new', 'hot', 'state', 'central', 'cplusplus', 'c', 'java',
    'javascript', 'python', 'google', 'microsoft', 'ibm', 'accenture',
    'cognizant', 'wipro', 'tcs', 'capgemini', 'amazon', 'infosys', 'openai',
    'tesla', 'twitter', 'instagram', 'linkedin', 'leetcode', 'github', 'gemini',
    'chatgpt', 'isro', 'dsa', 'array', 'stack', 'queue', 'linked', 'list',
    'searching', 'sorting', 'compiler', 'interpreter', 'bpo', 'mnc', 'skilledge',
    'elite', 'naac', 'chairman', 'principal', 'trust', 'btech', 'be_degree'
  ]);

  /**
   * Strip leading question numbering (e.g., "Q1.", "Q2:", "Q12 ") from text.
   */
  function stripQuestionNumber(text) {
    if (typeof text !== 'string') return '';
    return text.replace(/^\s*q\s*\d+\s*[\.\:\)\-]?\s*/i, '').trim();
  }

  /**
   * Normalize raw text while preserving special tokens like C++, C#, B.Tech, B.E., Non-IT.
   */
  function basicNormalize(text) {
    return stripQuestionNumber(text)
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/c\+\+/g, ' cplusplus ')
      .replace(/c#/g, ' csharp ')
      .replace(/non[\s-]+it/g, ' nonit ')
      .replace(/\bb\.?\s*tech\b/g, ' btech ')
      .replace(/\bb\.e\.?(?=\s|$|[,?])/g, ' be_degree ')
      .replace(/\bpm\b/g, ' prime minister ')
      .replace(/\bcm\b/g, ' chief minister ')
      .replace(/\bai\b/g, ' artificial intelligence ')
      .replace(/\bdsa\b/g, ' data structures algorithms ')
      .replace(/world\s+war\s+(?:i|1)\b/g, ' first world war ')
      .replace(/world\s+war\s+(?:ii|2)\b/g, ' second world war ')
      .replace(/'s\b/g, '')
      .replace(/[^a-z0-9_\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Detect high-level question intent.
   */
  function detectIntent(rawText) {
    const s = stripQuestionNumber(rawText).toLowerCase().trim();
    if (/^(who|whom|whose)\b/.test(s) || /\b(who is|who was|who are|who founded|who created|who developed|who discovered)\b/.test(s)) {
      return 'WHO';
    }
    if (/^when\b/.test(s) || /\b(when did|when was|when is)\b/.test(s)) {
      return 'WHEN';
    }
    if (/^where\b/.test(s) || /\b(where is|where are)\b/.test(s)) {
      return 'WHERE';
    }
    if (/^why\b/.test(s) || /\b(why was|why were|why is|why are|why do|why should)\b/.test(s)) {
      return 'WHY';
    }
    if (/^how\b/.test(s) || /\b(how can|how to|how do|how should|how many|how might)\b/.test(s)) {
      return 'HOW';
    }
    if (/^(does|do|did|is|are|was|were|will|can)\b/.test(s)) {
      return 'YES_NO';
    }
    if (/^(which)\b/.test(s)) {
      return 'WHICH';
    }
    if (/^(what|tell|define|explain|describe)\b/.test(s)) {
      return 'WHAT_IS';
    }
    return 'TOPIC';
  }

  /**
   * Tokenize and canonicalize text into content tokens and bigrams.
   */
  function extractFeatures(text) {
    const norm = basicNormalize(text);
    const rawTokens = norm ? norm.split(' ') : [];
    const contentTokens = [];

    for (const tok of rawTokens) {
      if (!tok) continue;
      if (STOPWORDS.has(tok)) continue;
      const stemmed = STEM_AND_SYNONYMS[tok] || tok;
      if (!STOPWORDS.has(stemmed)) {
        contentTokens.push(stemmed);
      }
    }

    const uniqueTokens = Array.from(new Set(contentTokens));
    const bigrams = new Set();
    for (let i = 0; i < contentTokens.length - 1; i++) {
      bigrams.add(`${contentTokens[i]}_${contentTokens[i + 1]}`);
    }

    return {
      norm,
      intent: detectIntent(text),
      tokens: uniqueTokens,
      bigrams
    };
  }

  /**
   * Compute Levenshtein edit distance for fuzzy spelling tolerance.
   */
  function editDistance(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > 2) return 99;

    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost
        );
      }
    }
    return dp[m][n];
  }

  function tokenSimilarity(a, b) {
    if (a === b) return 1.0;
    if (a.length < 4 || b.length < 4) return 0;
    const maxLen = Math.max(a.length, b.length);
    const dist = editDistance(a, b);
    if (maxLen <= 6 && dist <= 1) return 0.82;
    if (maxLen >= 7 && dist <= 2) return 0.78;
    return 0;
  }

  class QAMatcher {
    constructor(entries) {
      if (!Array.isArray(entries)) {
        throw new Error('Q&A database must be a JSON array.');
      }

      this.entries = entries.map((item) => {
        const cleanQuestion = stripQuestionNumber(item.question);
        const features = extractFeatures(cleanQuestion);
        return {
          id: item.id,
          category: item.category || 'General',
          question: cleanQuestion,
          answer: String(item.answer || ''),
          features
        };
      });

      const docFreq = new Map();
      const N = this.entries.length;
      for (const entry of this.entries) {
        for (const tok of entry.features.tokens) {
          docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
        }
      }

      this.idf = new Map();
      for (const [tok, df] of docFreq.entries()) {
        let weight = Math.log(1 + N / df);
        if (DISTINGUISHING_MODIFIERS.has(tok)) {
          weight *= 1.35;
        }
        this.idf.set(tok, weight);
      }

      this.defaultIdf = Math.log(1 + N / 1);
    }

    getTokenWeight(tok) {
      return this.idf.get(tok) || this.defaultIdf;
    }

    getAllQuestions() {
      return this.entries.map(({ id, category, question }) => ({
        id,
        category,
        question
      }));
    }

    getTotalCount() {
      return this.entries.length;
    }

    /**
     * Find the single closest reliable match for a user query.
     * Never returns question IDs, question text, or internal scores to the user UI.
     */
    match(rawQuery) {
      if (typeof rawQuery !== 'string') {
        return { matched: false, answer: NO_MATCH_MESSAGE };
      }

      const cleanedInput = stripQuestionNumber(rawQuery);
      if (!cleanedInput) {
        return { matched: false, answer: NO_MATCH_MESSAGE };
      }

      const qFeatures = extractFeatures(cleanedInput);

      // Tier 1: Exact normalized question match
      for (const entry of this.entries) {
        if (qFeatures.norm && qFeatures.norm === entry.features.norm) {
          return {
            matched: true,
            answer: entry.answer
          };
        }
      }

      if (qFeatures.tokens.length === 0) {
        return { matched: false, answer: NO_MATCH_MESSAGE };
      }

      // Tier 2: Weighted token + fuzzy + bigram + intent matching
      let bestEntry = null;
      let bestScore = 0;

      const queryTotalWeight = qFeatures.tokens.reduce(
        (sum, t) => sum + this.getTokenWeight(t),
        0
      );

      for (const entry of this.entries) {
        const eTokens = entry.features.tokens;
        if (eTokens.length === 0) continue;

        let matchedQueryWeight = 0;
        let matchedEntryWeight = 0;
        let exactTokenMatches = 0;
        const entryTotalWeight = eTokens.reduce(
          (sum, t) => sum + this.getTokenWeight(t),
          0
        );

        for (const qt of qFeatures.tokens) {
          let bestTokSim = 0;
          for (const et of eTokens) {
            const sim = tokenSimilarity(qt, et);
            if (sim > bestTokSim) bestTokSim = sim;
            if (sim === 1.0) break;
          }
          if (bestTokSim > 0) {
            matchedQueryWeight += this.getTokenWeight(qt) * bestTokSim;
            if (bestTokSim === 1.0) exactTokenMatches += 1;
          }
        }

        for (const et of eTokens) {
          let bestTokSim = 0;
          for (const qt of qFeatures.tokens) {
            const sim = tokenSimilarity(qt, et);
            if (sim > bestTokSim) bestTokSim = sim;
            if (sim === 1.0) break;
          }
          if (bestTokSim > 0) {
            matchedEntryWeight += this.getTokenWeight(et) * bestTokSim;
          }
        }

        if (matchedQueryWeight === 0 || matchedEntryWeight === 0) continue;

        const recall = matchedQueryWeight / queryTotalWeight;
        const precision = matchedEntryWeight / entryTotalWeight;
        let score = (2 * recall * precision) / (recall + precision);

        // Bigram overlap bonus
        if (qFeatures.bigrams.size > 0 && entry.features.bigrams.size > 0) {
          let sharedBigrams = 0;
          for (const bg of qFeatures.bigrams) {
            if (entry.features.bigrams.has(bg)) sharedBigrams += 1;
          }
          if (sharedBigrams > 0) {
            score += 0.14 * (sharedBigrams / Math.max(qFeatures.bigrams.size, entry.features.bigrams.size));
          }
        }

        // Intent alignment
        const qIntent = qFeatures.intent;
        const eIntent = entry.features.intent;

        if (qIntent === eIntent) {
          score += 0.08;
        } else if (
          (qIntent === 'WHO' && (eIntent === 'WHY' || eIntent === 'WHEN' || eIntent === 'WHAT_IS')) ||
          (qIntent === 'WHY' && (eIntent === 'WHO' || eIntent === 'WHEN' || eIntent === 'WHAT_IS')) ||
          (qIntent === 'WHEN' && (eIntent === 'WHO' || eIntent === 'WHY' || eIntent === 'WHAT_IS')) ||
          (qIntent === 'WHERE' && (eIntent === 'WHO' || eIntent === 'WHEN' || eIntent === 'WHAT_IS')) ||
          ((qIntent === 'WHAT_IS' || qIntent === 'TOPIC') &&
            (eIntent === 'WHO' || eIntent === 'WHEN' || eIntent === 'WHY' || eIntent === 'WHERE'))
        ) {
          score -= 0.16;
        } else if (qIntent === 'TOPIC' && (eIntent === 'WHAT_IS' || eIntent === 'WHICH')) {
          score += 0.06;
        }

        // Guard critical qualifiers that distinguish pairs of questions
        const qSet = new Set(qFeatures.tokens);
        const eSet = new Set(eTokens);
        for (const mod of ['first', 'aquatic', 'astra', 'vice', 'ceo', 'nonit', 'difference', 'ancient', 'new']) {
          const inQ = qSet.has(mod);
          const inE = eSet.has(mod);
          if (inQ !== inE) {
            score -= 0.14;
          }
        }

        // Extra boost when a short topic query matches all entry content tokens
        if (qFeatures.tokens.length <= 3 && recall >= 0.85 && precision >= 0.65 && eIntent === 'WHAT_IS') {
          score += 0.08;
        }

        // Guard against coincidental single generic-word overlap
        if (exactTokenMatches === 0 && score < 0.62) {
          continue;
        }

        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
        }
      }

      if (bestEntry && bestScore >= 0.48) {
        return {
          matched: true,
          answer: bestEntry.answer
        };
      }

      return {
        matched: false,
        answer: NO_MATCH_MESSAGE
      };
    }
  }

  return {
    QAMatcher,
    NO_MATCH_MESSAGE,
    stripQuestionNumber,
    basicNormalize
  };
});
