const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs is a plain script; load its pure helpers into a sandbox (Apps Script globals are not needed for them).
const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'apps-script', 'Code.gs'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);

const valid = { name: ' 민수 ', mode: 'normal', moves: 14, seconds: 95 };

test('validateSubmission_ accepts a good record and cleans the name', () => {
    assert.deepEqual({ ...sandbox.validateSubmission_(valid) },
        { name: '민수', mode: 'normal', moves: 14, seconds: 95 });
    assert.equal(sandbox.validateSubmission_({ ...valid, name: '' }).name, '익명');
    assert.equal(sandbox.validateSubmission_({ ...valid, name: 'x'.repeat(40) }).name.length, 12);
    assert.ok(sandbox.validateSubmission_({ ...valid, mode: 'hard' }));
    assert.ok(sandbox.validateSubmission_({ ...valid, moves: 1, seconds: 0 }));
    assert.ok(sandbox.validateSubmission_({ ...valid, moves: 500, seconds: 86400 }));
});

test('validateSubmission_ rejects bad modes, moves and seconds', () => {
    for (const bad of [{ mode: 'easy' }, { mode: undefined }, { moves: 0 }, { moves: 501 },
        { moves: 1.5 }, { moves: '14' }, { moves: undefined },
        { seconds: -1 }, { seconds: 86401 }, { seconds: 1.5 }, { seconds: undefined }]) {
        assert.equal(sandbox.validateSubmission_({ ...valid, ...bad }), null, JSON.stringify(bad));
    }
});

test('topEntries_ orders by moves asc, seconds asc, newest first, per mode, keeps 20 per mode', () => {
    const row = (timestamp, name, mode, moves, seconds) => [timestamp, name, mode, moves, seconds];
    const rows = [row(1, 'a', 'normal', 14, 90), row(2, 'b', 'normal', 12, 200),
        row(3, 'c', 'normal', 14, 60), row(4, 'd', 'normal', 14, 60),
        row(5, 'h', 'hard', 20, 300), row(6, 'x', 'easy', 1, 1), ['bad']];
    const result = sandbox.topEntries_(rows);
    assert.deepEqual(Array.from(result, e => e.name), ['b', 'd', 'c', 'a', 'h']);
    assert.equal(result[0].moves, 12);

    const many = Array.from({ length: 30 }, (_, i) => row(i + 1, `p${i}`, 'normal', 30 - i, i));
    const top = sandbox.topEntries_(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29', 'fewest moves first');
});
