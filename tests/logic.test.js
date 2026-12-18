const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const { MODES, EMPTY } = L;

// Builds a board from rows of digits ('.' = empty), top row first.
function boardFrom(rows) {
    return rows.flatMap(row => [...row].map(ch => (ch === '.' ? EMPTY : Number(ch))));
}

for (const mode of ['normal', 'hard']) {
    test(`generatePuzzle (${mode}): 1,000 puzzles are settled, match-free and solvable in par`, () => {
        const spec = MODES[mode];
        const parMoves = [];
        for (let i = 0; i < 1000; i++) {
            const puzzle = L.generatePuzzle(mode, L.mulberry32(i * 31 + 7));
            assert.equal(puzzle.par, spec.pairs);
            assert.equal(puzzle.solution.length, spec.pairs);
            assert.equal(L.countBlocks(puzzle.board), spec.pairs * 2);
            assert.ok(L.isSettled(puzzle.board, spec.cols, spec.rows), 'settled');
            assert.equal(L.findGroups(puzzle.board, spec.cols, spec.rows).cells.length, 0,
                'no initial groups');
            assert.ok(L.hasLegalMove(puzzle.board, spec.cols, spec.rows), 'has a legal move');
            // Replay the recorded solution: every move legal, board ends empty.
            let board = puzzle.board;
            for (const move of puzzle.solution) {
                const result = L.applyMove(board, spec.cols, spec.rows, move);
                assert.ok(result, `solution move legal: ${JSON.stringify(move)}`);
                board = result.board;
            }
            assert.equal(L.countBlocks(board), 0, 'solution clears the board');
            parMoves.push(puzzle.solution.length);
        }
        assert.ok(parMoves.every(n => n === spec.pairs), 'par is exactly the pair count');
    });
}

test('applyMove slides into an empty cell, falls, and clears the pair', () => {
    // 4x3: type 0 at bottom-left, type 0 one column over on a type-1 block.
    const board = boardFrom([
        '....',
        '..0.',
        '0.1.'
    ]);
    // Slide the raised 0 left: it falls beside the other 0 and both clear.
    const result = L.applyMove(board, 4, 3, { from: 6, dir: -1 });
    assert.ok(result);
    assert.equal(result.clearedCount, 2);
    assert.equal(result.chains, 1);
    assert.deepEqual(result.board, boardFrom(['....', '....', '..1.']));
});

test('applyMove rejects illegal slides', () => {
    const board = boardFrom([
        '....',
        '..0.',
        '010.'
    ]);
    assert.equal(L.applyMove(board, 4, 3, { from: 8, dir: 1 }), null, 'into occupied cell');
    assert.equal(L.applyMove(board, 4, 3, { from: 8, dir: -1 }), null, 'off the board');
    assert.equal(L.applyMove(board, 4, 3, { from: 0, dir: 1 }), null, 'empty cell');
    assert.equal(L.applyMove(board, 4, 3, { from: 9, dir: 0 }), null, 'dir must be -1 or 1');
    assert.equal(L.applyMove(board, 4, 3, null), null);
});

test('chains: a clear drops blocks into a second pair for free', () => {
    // Slide the raised 0 left onto the 3: it pairs with the middle 0 and
    // clears, then the top 1 falls onto the bottom 1 and clears too.
    const board = boardFrom([
        '.1...',
        '.0.0.',
        '.132.'
    ]);
    assert.equal(L.findGroups(board, 5, 3).cells.length, 0, 'no initial groups');
    assert.ok(L.isSettled(board, 5, 3));
    const result = L.applyMove(board, 5, 3, { from: 8, dir: -1 });
    assert.ok(result);
    assert.equal(result.chains, 2);
    assert.equal(result.clearedCount, 4);
    assert.equal(L.countBlocks(result.board), 2, 'only the 3 and 2 remain');
});

test('gravity preserves column order and settle is idempotent', () => {
    const board = boardFrom([
        '0..',
        '...',
        '1..',
        '2..'
    ]);
    const settled = L.settle(board, 3, 4);
    assert.deepEqual(settled, boardFrom(['...', '0..', '1..', '2..']));
    assert.ok(L.isSettled(settled, 3, 4));
    assert.ok(!L.isSettled(board, 3, 4));
});

test('legalMoves only offers slides into empty cells', () => {
    const board = boardFrom([
        '....',
        '....',
        '0123'
    ]);
    assert.equal(L.legalMoves(board, 4, 3).length, 0, 'full bottom row: dead end');
    const open = boardFrom([
        '....',
        '....',
        '01.3'
    ]);
    const moves = L.legalMoves(open, 4, 3);
    assert.deepEqual(moves.sort((a, b) => a.from - b.from || a.dir - b.dir),
        [{ from: 9, dir: 1 }, { from: 11, dir: -1 }]);
});

test('undo history is a pure snapshot stack', () => {
    let history = [];
    history = L.pushHistory(history, { board: [1], moves: 0 });
    history = L.pushHistory(history, { board: [2], moves: 1 });
    const first = L.undoHistory(history);
    assert.deepEqual(first.snapshot, { board: [2], moves: 1 });
    const second = L.undoHistory(first.history);
    assert.deepEqual(second.snapshot, { board: [1], moves: 0 });
    const empty = L.undoHistory(second.history);
    assert.equal(empty.snapshot, null);
    assert.deepEqual(empty.history, []);
});

test('hintFromSolution follows the recorded path and ignores off-path boards', () => {
    const spec = MODES.normal;
    const puzzle = L.generatePuzzle('normal', L.mulberry32(99));
    assert.deepEqual(
        L.hintFromSolution(puzzle.board, spec.cols, spec.rows, puzzle.board, puzzle.solution),
        puzzle.solution[0]);
    const afterFirst = L.applyMove(puzzle.board, spec.cols, spec.rows, puzzle.solution[0]).board;
    assert.deepEqual(
        L.hintFromSolution(afterFirst, spec.cols, spec.rows, puzzle.board, puzzle.solution),
        puzzle.solution[1]);
    const empty = L.emptyBoard(spec.cols, spec.rows);
    assert.equal(
        L.hintFromSolution(empty, spec.cols, spec.rows, puzzle.board, puzzle.solution), null);
});

test('solve finds a clearing sequence on a small board and respects the cap', () => {
    // The lone 1 can never clear, so a full clear is impossible.
    const impossible = boardFrom([
        '....',
        '..0.',
        '010.'
    ]);
    assert.equal(L.solve(impossible, 4, 3), null);

    const clearable = boardFrom([
        '....',
        '..0.',
        '0.1.',
        '1...'
    ]);
    const solution = L.solve(clearable, 4, 4);
    assert.ok(solution, 'small board is solvable');
    let b = clearable;
    for (const move of solution) b = L.applyMove(b, 4, 4, move).board;
    assert.equal(L.countBlocks(b), 0);
    assert.deepEqual(L.solve(L.emptyBoard(4, 4), 4, 4), []);
    assert.equal(L.solve(clearable, 4, 4, 1), null, 'tiny cap gives up');
});

test('isValidSavedGame accepts a real save and rejects tampered ones', () => {
    const puzzle = L.generatePuzzle('hard', L.mulberry32(5));
    const save = {
        version: 1, mode: 'hard',
        initialBoard: puzzle.board, board: puzzle.board,
        solution: puzzle.solution, moves: 3, seconds: 42,
        history: [{ board: puzzle.board, moves: 2 }]
    };
    assert.ok(L.isValidSavedGame(save));
    assert.ok(!L.isValidSavedGame({ ...save, version: 2 }));
    assert.ok(!L.isValidSavedGame({ ...save, mode: 'easy' }));
    assert.ok(!L.isValidSavedGame({ ...save, board: puzzle.board.slice(1) }));
    assert.ok(!L.isValidSavedGame({ ...save, solution: puzzle.solution.slice(1) }));
    assert.ok(!L.isValidSavedGame({ ...save, moves: -1 }));
    assert.ok(!L.isValidSavedGame(null));
});

test('leaderboard ranks by moves, then seconds, then newest; 20 per mode', () => {
    const entry = (name, mode, moves, seconds, timestamp) =>
        ({ name, mode, moves, seconds, date: '', timestamp });
    const entries = [
        entry('a', 'normal', 14, 90, 1),
        entry('b', 'normal', 12, 200, 2),
        entry('c', 'normal', 14, 60, 3),
        entry('d', 'normal', 14, 60, 4),
        entry('h', 'hard', 20, 300, 5),
        entry('x', 'easy', 1, 1, 6),
        entry('bad', 'normal', 0, 10, 7),
        null, 'junk'
    ];
    assert.deepEqual(L.entriesForMode(entries, 'normal').map(e => e.name),
        ['b', 'd', 'c', 'a']);
    let all = [];
    for (let i = 0; i < 30; i++) all = L.addLeaderboardEntry(all, entry(`p${i}`, 'normal', 30 - i, i, i + 1));
    const kept = L.entriesForMode(all, 'normal');
    assert.equal(kept.length, 20);
    assert.equal(kept[0].moves, 1, 'fewest moves first');
    assert.equal(L.sanitizePlayerName('  ab  c '), 'a b c');
    assert.equal(L.normalizeEntries([entry('', 'normal', 5, 5, 1)])[0].name, '익명');
});

test('formatSeconds renders m:ss', () => {
    assert.equal(L.formatSeconds(0), '0:00');
    assert.equal(L.formatSeconds(65), '1:05');
    assert.equal(L.formatSeconds(600), '10:00');
});
