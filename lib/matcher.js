const fs = require('fs');
const path = require('path');
const {
  QAMatcher: CoreQAMatcher,
  NO_MATCH_MESSAGE,
  stripQuestionNumber,
  basicNormalize
} = require('../public/matcher');

/**
 * Node.js QAMatcher wrapper that loads entries from a local JSON file path
 * (or accepts an already-parsed array directly).
 */
class QAMatcher extends CoreQAMatcher {
  constructor(dataSource = path.join(__dirname, '..', 'data', 'qa-database.json')) {
    let entries;
    if (Array.isArray(dataSource)) {
      entries = dataSource;
    } else {
      const raw = fs.readFileSync(dataSource, 'utf8');
      entries = JSON.parse(raw);
    }
    super(entries);
  }
}

module.exports = {
  QAMatcher,
  NO_MATCH_MESSAGE,
  stripQuestionNumber,
  basicNormalize
};
