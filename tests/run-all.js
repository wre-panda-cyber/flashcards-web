/* Lance tous les tests : node tests/run-all.js */
'use strict';
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const files = ['test-parser.js', 'test-scheduler.js', 'test-csv.js', 'test-sources.js', 'test-session.js', 'test-qualite.js', 'test-journal.js', 'test-suivi.js', 'test-ipad.js', 'test-reset.js', 'test-decks.js', 'test-qcm.js'];
let failed = 0;
for (const f of files) {
  const p = path.join(__dirname, f);
  console.log('--- ' + f + ' ---');
  try {
    process.stdout.write(execFileSync(process.execPath, [p], { encoding: 'utf8' }));
  } catch (e) {
    failed = 1;
    process.stdout.write(e.stdout || '');
    process.stderr.write(e.stderr || '');
  }
}
process.exit(failed);
