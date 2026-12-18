// Vexed logic: pure board rules, solvable-by-construction puzzle generation,
// a bounded BFS solver for hints, and leaderboard entry handling.
// No DOM here; game.js renders and animates what these functions return.
// One move = sliding one block one cell left or right into an empty cell.
// After the slide the block falls, groups of 2+ orthogonally adjacent
// same-type blocks clear, and gravity + clears repeat (chains) for free.
(function (root) {
    'use strict';

    const MODES = {
        normal: { cols: 8, rows: 8, types: 5, pairs: 14 },
        hard: { cols: 8, rows: 9, types: 6, pairs: 20 }
    };
    const DEFAULT_PLAYER_NAME = '익명';
    const NAME_MAX = 12;
    const LEADERBOARD_LIMIT = 20; // per mode
    const MAX_MOVES = 500;
    const MAX_SECONDS = 86400;
    const SOLVE_STATE_CAP = 200000;
    const EMPTY = -1;

    const idx = (cols, r, c) => r * cols + c;
    const rowOf = (cols, i) => Math.floor(i / cols);
    const colOf = (cols, i) => i % cols;

    // Deterministic RNG for tests/simulations; the game passes Math.random.
    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function emptyBoard(cols, rows) {
        return new Array(cols * rows).fill(EMPTY);
    }

    function countBlocks(board) {
        let n = 0;
        for (const cell of board) if (cell !== EMPTY) n++;
        return n;
    }

    function boardsEqual(a, b) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
        return true;
    }

    // Gravity: every column compacts downward, preserving block order.
    function settle(board, cols, rows) {
        const next = emptyBoard(cols, rows);
        for (let c = 0; c < cols; c++) {
            let write = rows - 1;
            for (let r = rows - 1; r >= 0; r--) {
                const value = board[idx(cols, r, c)];
                if (value !== EMPTY) next[idx(cols, write--, c)] = value;
            }
        }
        return next;
    }

    function isSettled(board, cols, rows) {
        return boardsEqual(board, settle(board, cols, rows));
    }

    // Connected groups (orthogonal) of same-type blocks with size >= 2.
    // Returns { cells: [...indices], groups: [[...indices], ...] }.
    function findGroups(board, cols, rows) {
        const seen = new Array(board.length).fill(false);
        const cells = [];
        const groups = [];
        for (let i = 0; i < board.length; i++) {
            if (board[i] === EMPTY || seen[i]) continue;
            const type = board[i];
            const group = [];
            const stack = [i];
            seen[i] = true;
            while (stack.length) {
                const cur = stack.pop();
                group.push(cur);
                const r = rowOf(cols, cur), c = colOf(cols, cur);
                const neighbours = [
                    r > 0 ? cur - cols : -1,
                    r < rows - 1 ? cur + cols : -1,
                    c > 0 ? cur - 1 : -1,
                    c < cols - 1 ? cur + 1 : -1
                ];
                for (const nb of neighbours) {
                    if (nb >= 0 && !seen[nb] && board[nb] === type) {
                        seen[nb] = true;
                        stack.push(nb);
                    }
                }
            }
            if (group.length >= 2) {
                groups.push(group);
                cells.push(...group);
            }
        }
        return { cells, groups };
    }

    // After a slide (or any disturbance): settle, clear every group, settle,
    // repeat while chains keep forming. Input board is not mutated.
    // steps: [{ level, cells, boardBefore, cleared, boardAfter }] for animation,
    // where boardBefore is the settled board the groups were found on and
    // cleared is that board with the group cells emptied (before gravity).
    function resolveBoard(board, cols, rows) {
        let current = settle(board, cols, rows);
        const steps = [];
        let clearedCount = 0;
        for (let level = 1; ; level++) {
            const { cells } = findGroups(current, cols, rows);
            if (!cells.length) break;
            const cleared = current.slice();
            cells.forEach(i => { cleared[i] = EMPTY; });
            const boardAfter = settle(cleared, cols, rows);
            steps.push({ level, cells, boardBefore: current, cleared, boardAfter });
            clearedCount += cells.length;
            current = boardAfter;
        }
        return { board: current, steps, clearedCount, chains: steps.length };
    }

    // A legal move slides one block one cell left/right into an empty cell.
    // Blocks above the moved block simply fall afterwards (gravity).
    function isLegalMove(board, cols, rows, move) {
        if (!move || !Number.isInteger(move.from) || (move.dir !== -1 && move.dir !== 1)) return false;
        const { from, dir } = move;
        if (from < 0 || from >= board.length || board[from] === EMPTY) return false;
        const c = colOf(cols, from) + dir;
        if (c < 0 || c >= cols) return false;
        return board[from + dir] === EMPTY;
    }

    function legalMoves(board, cols, rows) {
        const moves = [];
        for (let i = 0; i < board.length; i++) {
            if (board[i] === EMPTY) continue;
            for (const dir of [-1, 1]) {
                const move = { from: i, dir };
                if (isLegalMove(board, cols, rows, move)) moves.push(move);
            }
        }
        return moves;
    }

    function hasLegalMove(board, cols, rows) {
        return legalMoves(board, cols, rows).length > 0;
    }

    // Applies one move. Returns null when illegal, otherwise the resolved
    // result plus `slid`: the board right after the horizontal slide,
    // before gravity, so the UI can animate slide -> fall -> clear.
    function applyMove(board, cols, rows, move) {
        if (!isLegalMove(board, cols, rows, move)) return null;
        const slid = board.slice();
        slid[move.from + move.dir] = slid[move.from];
        slid[move.from] = EMPTY;
        const resolved = resolveBoard(slid, cols, rows);
        return { ...resolved, slid, move: { from: move.from, dir: move.dir } };
    }

    function columnHeight(board, cols, rows, c) {
        let height = 0;
        for (let r = 0; r < rows; r++) {
            if (board[idx(cols, r, c)] !== EMPTY) height++;
        }
        return height;
    }

    // Reverse construction, so every dealt puzzle is solvable by design:
    // start empty and add one pair at a time on top of two different
    // columns. A step is accepted only when the new board is settled with
    // no groups AND one forward move of an added block returns exactly to
    // the previous board. Replaying the recorded moves in reverse order
    // therefore clears the final board in exactly `pairs` moves (par).
    function generatePuzzle(mode, rng = Math.random) {
        const spec = MODES[mode];
        if (!spec) throw new Error(`unknown mode: ${mode}`);
        const { cols, rows, types, pairs } = spec;

        for (let restart = 0; restart < 200; restart++) {
            let board = emptyBoard(cols, rows);
            const recorded = []; // recorded[i] takes board i+1 back to board i
            let stuck = false;
            for (let pair = 0; pair < pairs && !stuck; pair++) {
                let accepted = false;
                for (let attempt = 0; attempt < 4000 && !accepted; attempt++) {
                    const type = Math.floor(rng() * types);
                    const c1 = Math.floor(rng() * cols);
                    let c2 = Math.floor(rng() * (cols - 1));
                    if (c2 >= c1) c2++;
                    const h1 = columnHeight(board, cols, rows, c1);
                    const h2 = columnHeight(board, cols, rows, c2);
                    if (h1 >= rows || h2 >= rows) continue;
                    const p1 = idx(cols, rows - 1 - h1, c1);
                    const p2 = idx(cols, rows - 1 - h2, c2);
                    const next = board.slice();
                    next[p1] = type;
                    next[p2] = type;
                    if (findGroups(next, cols, rows).cells.length) continue;
                    // The step must be undoable by one forward move of an
                    // added block, returning exactly to the previous board.
                    let undoMove = null;
                    for (const from of [p1, p2]) {
                        for (const dir of [-1, 1]) {
                            const result = applyMove(next, cols, rows, { from, dir });
                            if (result && boardsEqual(result.board, board)) {
                                undoMove = { from, dir };
                                break;
                            }
                        }
                        if (undoMove) break;
                    }
                    if (!undoMove) continue;
                    recorded.push(undoMove);
                    board = next;
                    accepted = true;
                }
                if (!accepted) stuck = true;
            }
            if (stuck) continue;
            return {
                mode,
                board,
                solution: recorded.slice().reverse(),
                par: pairs
            };
        }
        throw new Error('could not generate a puzzle');
    }

    // Boards along the recorded solution path, starting board first.
    // The last board is empty; path[k] is reached after k solution moves.
    function solutionPath(board, cols, rows, solution) {
        const path = [board.slice()];
        let current = board;
        for (const move of solution) {
            const result = applyMove(current, cols, rows, move);
            if (!result) return path;
            current = result.board;
            path.push(current);
        }
        return path;
    }

    // If `board` sits on the recorded solution path, the next solution move;
    // otherwise null (the caller falls back to the BFS solver).
    function hintFromSolution(board, cols, rows, initialBoard, solution) {
        const path = solutionPath(initialBoard, cols, rows, solution);
        for (let k = 0; k < solution.length; k++) {
            if (boardsEqual(board, path[k])) return { ...solution[k] };
        }
        return null;
    }

    // Bounded breadth-first search for a clearing sequence. Returns the move
    // list, [] for an already-empty board, or null when the state cap is hit
    // or no solution exists within it. Used only for off-path hints, so it
    // runs on compact string boards to stay fast at the 200k-state cap.
    // Cell values are stored as char codes (type + 1, empty = 0).
    function solve(board, cols, rows, cap = SOLVE_STATE_CAP) {
        const size = cols * rows;
        const start = String.fromCharCode(...board.map(v => v + 1));
        if (!/[^\0]/.test(start)) return [];

        // Slide + gravity + group clears + chains on a mutable int array.
        function applyFast(cells, from, dir) {
            const next = cells.slice();
            next[from + dir] = next[from];
            next[from] = EMPTY;
            for (;;) {
                // gravity
                for (let c = 0; c < cols; c++) {
                    let write = rows - 1;
                    for (let r = rows - 1; r >= 0; r--) {
                        const v = next[r * cols + c];
                        if (v !== EMPTY) {
                            next[r * cols + c] = EMPTY;
                            next[write-- * cols + c] = v;
                        }
                    }
                }
                // groups of 2+
                const seen = new Uint8Array(size);
                let clearedAny = false;
                for (let i = 0; i < size; i++) {
                    if (next[i] === EMPTY || seen[i]) continue;
                    const type = next[i];
                    const group = [i];
                    seen[i] = 1;
                    for (let head = 0; head < group.length; head++) {
                        const cur = group[head];
                        const r = (cur / cols) | 0, c = cur % cols;
                        const nbs = [r > 0 ? cur - cols : -1, r < rows - 1 ? cur + cols : -1,
                            c > 0 ? cur - 1 : -1, c < cols - 1 ? cur + 1 : -1];
                        for (const nb of nbs) {
                            if (nb >= 0 && !seen[nb] && next[nb] === type) {
                                seen[nb] = 1;
                                group.push(nb);
                            }
                        }
                    }
                    if (group.length >= 2) {
                        clearedAny = true;
                        for (const cell of group) next[cell] = EMPTY;
                    }
                }
                if (!clearedAny) return next;
            }
        }

        const parent = new Map([[start, null]]);
        const queue = [start];
        let head = 0;
        while (head < queue.length) {
            const key = queue[head++];
            const cells = new Array(size);
            for (let i = 0; i < size; i++) cells[i] = key.charCodeAt(i) - 1;
            const seenResults = new Set();
            for (let from = 0; from < size; from++) {
                if (cells[from] === EMPTY) continue;
                const c = from % cols;
                for (const dir of [-1, 1]) {
                    if (c + dir < 0 || c + dir >= cols || cells[from + dir] !== EMPTY) continue;
                    const resultCells = applyFast(cells, from, dir);
                    const resultKey = String.fromCharCode(...resultCells.map(v => v + 1));
                    if (seenResults.has(resultKey) || parent.has(resultKey)) continue;
                    seenResults.add(resultKey);
                    parent.set(resultKey, { prevKey: key, move: { from, dir } });
                    if (!/[^\0]/.test(resultKey)) {
                        const moves = [];
                        let cursor = resultKey;
                        while (parent.get(cursor)) {
                            moves.push(parent.get(cursor).move);
                            cursor = parent.get(cursor).prevKey;
                        }
                        return moves.reverse();
                    }
                    queue.push(resultKey);
                    if (parent.size > cap) return null;
                }
            }
        }
        return null;
    }

    // Undo history as pure data: a stack of snapshots taken before each move.
    function pushHistory(history, snapshot) {
        return [...history, snapshot];
    }
    function undoHistory(history) {
        if (!history.length) return { history, snapshot: null };
        return { history: history.slice(0, -1), snapshot: history[history.length - 1] };
    }

    function isValidBoard(board, cols, rows, types) {
        return Array.isArray(board) && board.length === cols * rows
            && board.every(cell => Number.isInteger(cell) && cell >= EMPTY && cell < types);
    }

    function isValidMoveShape(move, cols, rows) {
        return Boolean(move) && Number.isInteger(move.from)
            && move.from >= 0 && move.from < cols * rows
            && (move.dir === -1 || move.dir === 1);
    }

    // A saved game is trusted only when every field matches the dealt format.
    function isValidSavedGame(save) {
        if (!save || typeof save !== 'object' || save.version !== 1) return false;
        const spec = MODES[save.mode];
        if (!spec) return false;
        const { cols, rows, types, pairs } = spec;
        return isValidBoard(save.initialBoard, cols, rows, types)
            && isValidBoard(save.board, cols, rows, types)
            && countBlocks(save.initialBoard) === pairs * 2
            && Array.isArray(save.solution) && save.solution.length === pairs
            && save.solution.every(move => isValidMoveShape(move, cols, rows))
            && Number.isInteger(save.moves) && save.moves >= 0 && save.moves <= MAX_MOVES
            && Number.isFinite(save.seconds) && save.seconds >= 0 && save.seconds <= MAX_SECONDS
            && Array.isArray(save.history)
            && save.history.every(snap => snap && isValidBoard(snap.board, cols, rows, types)
                && Number.isInteger(snap.moves) && snap.moves >= 0);
    }

    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
    }

    function isValidLeaderboardEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && Object.prototype.hasOwnProperty.call(MODES, entry.mode)
            && Number.isInteger(entry.moves) && entry.moves >= 1 && entry.moves <= MAX_MOVES
            && Number.isFinite(entry.seconds) && entry.seconds >= 0 && entry.seconds <= MAX_SECONDS
            && Number.isFinite(entry.timestamp) && entry.timestamp > 0;
    }

    // Fewer moves first, then shorter time, then newest first.
    function compareEntries(a, b) {
        return (a.moves - b.moves) || (a.seconds - b.seconds) || (b.timestamp - a.timestamp);
    }

    function normalizeEntries(entries) {
        if (!Array.isArray(entries)) return [];
        return entries.filter(isValidLeaderboardEntry)
            .map(e => ({
                name: sanitizePlayerName(e.name) || DEFAULT_PLAYER_NAME,
                mode: e.mode,
                moves: e.moves,
                seconds: Math.floor(e.seconds),
                date: typeof e.date === 'string' ? e.date : '',
                timestamp: Number(e.timestamp) || 0
            }))
            .sort(compareEntries);
    }

    function entriesForMode(entries, mode) {
        return normalizeEntries(entries).filter(e => e.mode === mode);
    }

    function addLeaderboardEntry(entries, entry) {
        const all = normalizeEntries([...(Array.isArray(entries) ? entries : []), entry]);
        const kept = [];
        for (const mode of Object.keys(MODES)) {
            kept.push(...all.filter(e => e.mode === mode).slice(0, LEADERBOARD_LIMIT));
        }
        return kept.sort(compareEntries);
    }

    function formatSeconds(totalSeconds) {
        const sec = Math.max(0, Math.floor(totalSeconds));
        return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }

    const api = {
        MODES, EMPTY, DEFAULT_PLAYER_NAME, NAME_MAX, LEADERBOARD_LIMIT,
        MAX_MOVES, MAX_SECONDS, SOLVE_STATE_CAP,
        idx, rowOf, colOf, mulberry32,
        emptyBoard, countBlocks, boardsEqual,
        settle, isSettled, findGroups, resolveBoard,
        isLegalMove, legalMoves, hasLegalMove, applyMove, columnHeight,
        generatePuzzle, solutionPath, hintFromSolution, solve,
        pushHistory, undoHistory,
        isValidBoard, isValidSavedGame,
        sanitizePlayerName, isValidLeaderboardEntry, compareEntries,
        normalizeEntries, entriesForMode, addLeaderboardEntry,
        formatSeconds
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.VexedLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
