const {
    MODES, EMPTY, rowOf, colOf, countBlocks, legalMoves, hasLegalMove,
    applyMove, generatePuzzle, hintFromSolution, solve,
    pushHistory, undoHistory, isValidSavedGame,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode,
    addLeaderboardEntry, formatSeconds
} = VexedLogic;

const REMOTE_TIMEOUT_MS = 10000;
const DEFAULT_MODE = 'normal';
const SLIDE_MS = 170;
const CLEAR_MS = 230;
const BLOCK_SYMBOLS = ['●', '▲', '■', '◆', '★', '♥'];

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with sibling game saves.
const STORAGE_PREFIX = 'vexed-';

const I18N = {
    en: {
        moves: 'Moves', par: 'Par', time: 'Time', blocksLeft: 'Blocks',
        mode: 'Mode', modeNormal: 'Normal', modeHard: 'Hard',
        undo: 'Undo', hint: 'Hint', restart: 'Restart', newPuzzle: 'New Puzzle',
        records: 'Records', leaderboard: 'Leaderboard',
        moveLeft: 'Move left', moveRight: 'Move right',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record', saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue', close: 'Close', language: 'Language',
        howToPlay: 'How to Play', boardLabel: 'Vexed board',
        ready: 'Slide a block left or right to pair it up!',
        selectFirst: 'Tap a block first, then ◀ or ▶.',
        cannotMove: 'That block cannot move that way.',
        deadEnd: 'No moves left. Undo or restart the puzzle.',
        hintLeft: 'Hint: move the highlighted block left.',
        hintRight: 'Hint: move the highlighted block right.',
        hintThinking: 'Looking for a hint…',
        noHint: 'No hint found from here. Try undo.',
        cleared: 'Cleared!', inProgress: 'In Progress', noRecords: 'No records yet.',
        confirmNewPuzzle: 'Discard the current puzzle and deal a new one?',
        confirmMode: 'Switching mode discards the current puzzle. Continue?',
        confirmRestart: 'Restart this puzzle from the beginning?',
        status: (moves, blocks) => `${moves} moves, ${blocks} blocks left.`,
        recordLine: (moves, time) => `${moves} moves · ${time}`,
        htpMoveTitle: 'Move —',
        htpMove: 'Tap a block, then tap ◀/▶, swipe it sideways, or use the ←/→ keys. One move slides one block one cell left or right into an empty cell; the block then falls.',
        htpClearTitle: 'Clear —',
        htpClear: 'When 2 or more blocks of the same type touch (up/down/left/right), they vanish. Blocks above fall, and new pairs keep clearing in chains for free.',
        htpGoalTitle: 'Goal —',
        htpGoal: 'Empty the whole board in as few moves as possible. Par is the guaranteed solution length; clever chains can beat it. Records rank by moves, then time.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal: 8x8, 5 block types, 14 pairs (par 14). Hard: 8x9, 6 types, 20 pairs (par 20). Every puzzle is solvable by construction.',
        htpAssistTitle: 'Undo & Hint —',
        htpAssist: 'Undo is unlimited. Hint shows the next move of a known solution when one is available. If no block can move, undo or restart.',
        loading: 'Loading server records…', submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.'
    },
    ko: {
        moves: '이동', par: '파', time: '시간', blocksLeft: '블록',
        mode: '모드', modeNormal: '보통', modeHard: '어려움',
        undo: '되돌리기', hint: '힌트', restart: '다시 시작', newPuzzle: '새 퍼즐',
        records: '기록 보기', leaderboard: '리더보드',
        moveLeft: '왼쪽으로 이동', moveRight: '오른쪽으로 이동',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장', saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기', close: '닫기', language: '언어',
        howToPlay: '게임 방법', boardLabel: '벡스드 보드',
        ready: '블록을 좌우로 밀어 짝을 맞추세요!',
        selectFirst: '블록을 먼저 누른 뒤 ◀/▶를 누르세요.',
        cannotMove: '그 블록은 그쪽으로 움직일 수 없습니다.',
        deadEnd: '더 이상 움직일 수 없습니다. 되돌리거나 다시 시작하세요.',
        hintLeft: '힌트: 강조된 블록을 왼쪽으로 미세요.',
        hintRight: '힌트: 강조된 블록을 오른쪽으로 미세요.',
        hintThinking: '힌트를 찾는 중…',
        noHint: '여기서는 힌트를 찾지 못했습니다. 되돌려 보세요.',
        cleared: '클리어!', inProgress: '진행 중', noRecords: '기록이 없습니다.',
        confirmNewPuzzle: '진행 중인 퍼즐을 버리고 새 퍼즐을 받을까요?',
        confirmMode: '모드를 바꾸면 진행 중인 퍼즐이 사라집니다. 계속할까요?',
        confirmRestart: '이 퍼즐을 처음부터 다시 시작할까요?',
        status: (moves, blocks) => `${moves}번 이동, 블록 ${blocks}개 남음.`,
        recordLine: (moves, time) => `${moves}수 · ${time}`,
        htpMoveTitle: '이동 —',
        htpMove: '블록을 누른 뒤 ◀/▶ 버튼, 좌우 스와이프, 또는 ←/→ 키로 미세요. 한 번의 이동은 블록 하나를 빈칸으로 한 칸 좌우로 미는 것이고, 그 뒤 블록은 떨어집니다.',
        htpClearTitle: '제거 —',
        htpClear: '같은 종류 블록 2개 이상이 상하좌우로 닿으면 사라집니다. 위 블록이 떨어지고, 새 짝이 생기면 연쇄로 계속 사라집니다(추가 이동 없음).',
        htpGoalTitle: '목표 —',
        htpGoal: '가능한 적은 이동으로 보드를 전부 비우세요. 파(par)는 보장된 해법의 이동 수이고, 연쇄를 잘 쓰면 더 줄일 수 있습니다. 기록은 이동 수, 그다음 시간 순입니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통: 8x8, 블록 5종, 14쌍(파 14). 어려움: 8x9, 블록 6종, 20쌍(파 20). 모든 퍼즐은 풀 수 있게 만들어집니다.',
        htpAssistTitle: '되돌리기·힌트 —',
        htpAssist: '되돌리기는 무제한입니다. 힌트는 알려진 해법의 다음 이동을 보여줍니다. 움직일 블록이 없으면 되돌리거나 다시 시작하세요.',
        loading: '서버 기록을 불러오는 중…', submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };
let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try { localStorage.removeItem(STORAGE_PREFIX + key); } catch (e) { /* unavailable */ }
        return null;
    }
}
function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }
    get enabled() { return this.url !== ''; }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data || data.ok !== true) throw new Error('Unexpected leaderboard response');
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, moves, seconds }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, moves, seconds })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }
    load() { return normalizeEntries(readStorage('leaderboard')); }
    addEntry(name, mode, moves, seconds) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode, moves, seconds,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }
    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

class VexedGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.gameStatus = 'playing'; // playing | won
        this.selected = null;
        this.hintMove = null;
        this.busy = false;
        this.submitted = true;
        this.generation = 0;
        this.elapsedBase = 0; // seconds banked before the current run segment
        this.startedAt = null; // timer runs from the first move
        this.timerId = null;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.VEXED_CONFIG || {}).leaderboardApiUrl);
        this.remoteToken = 0;
        this.leaderboardStatusKey = '';
        this.initElements();
        this.initLanguage();
        const save = readStorage('save');
        if (isValidSavedGame(save)) this.restore(save);
        else this.deal(DEFAULT_MODE);
        this.syncModeButtons();
        this.render();
        this.loadRemoteLeaderboard();
    }

    get spec() { return MODES[this.mode]; }

    initElements() {
        const $ = id => document.getElementById(id);
        this.gameScreen = $('gameScreen');
        this.leaderboardScreen = $('leaderboardScreen');
        this.boardElement = $('board');
        this.movesElement = $('moves');
        this.parElement = $('par');
        this.timeElement = $('time');
        this.blocksLeftElement = $('blocksLeft');
        this.statusElement = $('status');
        this.noticeElement = $('notice');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];
        this.resultTitle = $('resultTitle');
        this.finalMode = $('finalMode');
        this.finalMoves = $('finalMoves');
        this.finalTime = $('finalTime');
        this.topRecordsTitle = $('topRecordsTitle');
        this.leaderboardEntries = $('leaderboardEntries');
        this.leaderboardStatus = $('leaderboardStatus');
        this.nameForm = $('nameForm');
        this.playerNameInput = $('playerName');
        this.newGameBtn = $('newGameBtn');
        this.continueBtn = $('continueBtn');
        this.undoBtn = $('undoBtn');
        this.hintBtn = $('hintBtn');

        $('moveLeftBtn').addEventListener('click', () => this.moveSelected(-1));
        $('moveRightBtn').addEventListener('click', () => this.moveSelected(1));
        this.undoBtn.addEventListener('click', () => this.undo());
        this.hintBtn.addEventListener('click', () => this.showHint());
        $('restartBtn').addEventListener('click', () => this.confirmRestart());
        $('newPuzzleBtn').addEventListener('click', () => this.confirmNewPuzzle());
        $('recordsBtn').addEventListener('click', () => this.showResult());
        this.newGameBtn.addEventListener('click', () => this.deal(this.mode));
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitRecord(this.playerNameInput.value);
        });
        $('skipScoreBtn').addEventListener('click', () => this.submitRecord(''));

        // Tap to select; swipe sideways on a block to slide it.
        this.pointerStart = null;
        this.boardElement.addEventListener('pointerdown', event => {
            const cell = this.cellFromEvent(event);
            this.pointerStart = { x: event.clientX, y: event.clientY, cell };
        });
        this.boardElement.addEventListener('pointerup', event => {
            if (!this.pointerStart) return;
            const { x, cell } = this.pointerStart;
            this.pointerStart = null;
            if (cell === null) return;
            const dx = event.clientX - x;
            if (Math.abs(dx) >= 24 && this.board[cell] !== EMPTY) {
                this.selected = cell;
                this.attemptMove({ from: cell, dir: dx > 0 ? 1 : -1 });
                return;
            }
            this.tapCell(cell);
        });

        document.addEventListener('keydown', event => {
            if (this.gameScreen.classList.contains('hidden')) return;
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                this.moveSelected(event.key === 'ArrowLeft' ? -1 : 1);
            } else if (event.key === 'u' || event.key === 'U') {
                this.undo();
            } else if (event.key === 'h' || event.key === 'H') {
                this.showHint();
            }
        });

        this.howToPlayDialog = $('howToPlayDialog');
        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-action="howToPlay"]');
            if (trigger) this.howToPlayDialog.showModal();
        });
        $('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) this.howToPlayDialog.close();
        });
    }

    cellFromEvent(event) {
        const rect = this.boardElement.getBoundingClientRect();
        const c = Math.floor((event.clientX - rect.left) / rect.width * this.spec.cols);
        const r = Math.floor((event.clientY - rect.top) / rect.height * this.spec.rows);
        return r >= 0 && r < this.spec.rows && c >= 0 && c < this.spec.cols
            ? r * this.spec.cols + c : null;
    }

    initLanguage() {
        const saved = readStorage('language');
        language = saved === 'ko' ? 'ko' : DEFAULT_LANGUAGE;
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                language = btn.dataset.lang;
                writeStorage('language', language);
                this.applyLanguage();
            });
        });
        this.applyLanguage();
    }

    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });
        if (this.moves === 0 && this.gameStatus === 'playing') this.noticeElement.textContent = t('ready');
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
        this.render();
    }

    deal(mode) {
        const puzzle = generatePuzzle(mode);
        this.mode = mode;
        this.initialBoard = puzzle.board.slice();
        this.board = puzzle.board.slice();
        this.solution = puzzle.solution;
        this.par = puzzle.par;
        this.resetProgress();
        this.save();
        this.syncModeButtons();
        this.showGameScreen();
        this.noticeElement.textContent = t('ready');
        this.render();
        this.loadRemoteLeaderboard();
    }

    restore(save) {
        this.mode = save.mode;
        this.initialBoard = save.initialBoard.slice();
        this.board = save.board.slice();
        this.solution = save.solution;
        this.par = MODES[save.mode].pairs;
        this.resetProgress();
        this.moves = save.moves;
        this.history = save.history;
        this.elapsedBase = save.seconds;
        if (countBlocks(this.board) === 0) this.gameStatus = 'won';
        this.noticeElement.textContent = this.moves === 0 ? t('ready') : '';
    }

    resetProgress() {
        this.generation++;
        this.moves = 0;
        this.history = [];
        this.gameStatus = 'playing';
        this.selected = null;
        this.hintMove = null;
        this.busy = false;
        this.submitted = true;
        this.elapsedBase = 0;
        this.startedAt = null;
        this.stopTimer();
    }

    save() {
        writeStorage('save', {
            version: 1,
            mode: this.mode,
            initialBoard: this.initialBoard,
            board: this.board,
            solution: this.solution,
            moves: this.moves,
            seconds: Math.floor(this.elapsedSeconds()),
            history: this.history
        });
    }

    elapsedSeconds() {
        return this.elapsedBase + (this.startedAt ? (Date.now() - this.startedAt) / 1000 : 0);
    }

    startTimerIfNeeded() {
        if (this.startedAt || this.gameStatus !== 'playing') return;
        this.startedAt = Date.now();
        this.stopTimer();
        this.timerId = setInterval(() => this.renderTime(), 250);
    }

    stopTimer() {
        if (this.timerId) clearInterval(this.timerId);
        this.timerId = null;
    }

    freezeTimer() {
        this.elapsedBase = this.elapsedSeconds();
        this.startedAt = null;
        this.stopTimer();
    }

    isInProgress() {
        return this.gameStatus === 'playing' && this.moves > 0;
    }
    confirmNewPuzzle() {
        if (this.isInProgress() && !window.confirm(t('confirmNewPuzzle'))) return;
        this.deal(this.mode);
    }
    confirmRestart() {
        if (this.isInProgress() && !window.confirm(t('confirmRestart'))) return;
        this.generation++;
        this.board = this.initialBoard.slice();
        const { mode, initialBoard, solution, par } = this;
        this.resetProgress();
        this.mode = mode; this.initialBoard = initialBoard; this.solution = solution; this.par = par;
        this.save();
        this.noticeElement.textContent = t('ready');
        this.render();
    }
    changeMode(mode) {
        if (mode === this.mode) return;
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) return;
        this.deal(mode);
    }
    syncModeButtons() {
        this.modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === this.mode)));
    }

    tapCell(cell) {
        if (this.gameStatus !== 'playing' || this.busy) return;
        if (this.board[cell] !== EMPTY) {
            this.selected = this.selected === cell ? null : cell;
            this.hintMove = null;
            this.render();
        } else if (this.selected !== null
            && rowOf(this.spec.cols, cell) === rowOf(this.spec.cols, this.selected)
            && Math.abs(cell - this.selected) === 1) {
            // Tapping the empty cell beside the selected block slides it there.
            this.attemptMove({ from: this.selected, dir: cell > this.selected ? 1 : -1 });
        }
    }

    moveSelected(dir) {
        if (this.gameStatus !== 'playing' || this.busy) return;
        if (this.selected === null || this.board[this.selected] === EMPTY) {
            this.noticeElement.textContent = t('selectFirst');
            return;
        }
        this.attemptMove({ from: this.selected, dir });
    }

    // State is applied immediately; CSS animation only decorates each step.
    async attemptMove(move) {
        if (this.gameStatus !== 'playing' || this.busy) return;
        const { cols, rows } = this.spec;
        const result = applyMove(this.board, cols, rows, move);
        if (!result) {
            this.noticeElement.textContent = t('cannotMove');
            this.render();
            return;
        }
        const gen = this.generation;
        this.history = pushHistory(this.history, { board: this.board.slice(), moves: this.moves });
        this.moves++;
        this.selected = null;
        this.hintMove = null;
        this.noticeElement.textContent = '';
        this.startTimerIfNeeded();
        this.busy = true;
        // Slide, then fall/settle, then each clear step.
        this.board = result.slid;
        this.render();
        await delay(SLIDE_MS);
        if (gen !== this.generation) return;
        if (result.steps.length) {
            this.board = result.steps[0].boardBefore;
            this.render({ dropping: true });
            await delay(SLIDE_MS);
            if (gen !== this.generation) return;
        }
        for (const step of result.steps) {
            this.board = step.cleared;
            this.render({ clearing: new Set(step.cells), clearedFrom: step.boardBefore });
            await delay(CLEAR_MS);
            if (gen !== this.generation) return;
            this.board = step.boardAfter;
            this.render({ dropping: true });
            await delay(SLIDE_MS);
            if (gen !== this.generation) return;
        }
        this.board = result.board;
        this.busy = false;
        if (countBlocks(this.board) === 0) {
            this.gameStatus = 'won';
            this.submitted = false;
            this.freezeTimer();
            this.noticeElement.textContent = t('cleared');
            this.save();
            this.render();
            delay(600).then(() => { if (gen === this.generation) this.showResult(); });
            return;
        }
        if (!hasLegalMove(this.board, cols, rows)) {
            this.noticeElement.textContent = t('deadEnd');
        }
        this.save();
        this.render();
    }

    undo() {
        if (this.busy || this.gameStatus !== 'playing') return;
        const { history, snapshot } = undoHistory(this.history);
        if (!snapshot) return;
        this.history = history;
        this.board = snapshot.board.slice();
        this.moves = snapshot.moves;
        this.selected = null;
        this.hintMove = null;
        this.noticeElement.textContent = '';
        this.save();
        this.render();
    }

    async showHint() {
        if (this.gameStatus !== 'playing' || this.busy) return;
        const { cols, rows } = this.spec;
        let hint = hintFromSolution(this.board, cols, rows, this.initialBoard, this.solution);
        if (!hint) {
            // Off the recorded path: bounded BFS. Deferred so the notice paints
            // first; the search itself can take a couple of seconds on Hard.
            const gen = this.generation;
            const boardAtRequest = this.board.slice();
            this.noticeElement.textContent = t('hintThinking');
            await delay(30);
            if (gen !== this.generation) return;
            const moves = solve(boardAtRequest, cols, rows);
            if (gen !== this.generation) return;
            hint = moves && moves.length ? moves[0] : null;
        }
        if (!hint) {
            this.noticeElement.textContent = t('noHint');
            this.statusElement.textContent = t('noHint');
            return;
        }
        this.hintMove = hint;
        this.selected = hint.from;
        const message = t(hint.dir < 0 ? 'hintLeft' : 'hintRight');
        this.noticeElement.textContent = message;
        this.statusElement.textContent = message;
        this.render();
        const gen = this.generation;
        delay(2500).then(() => {
            if (gen === this.generation && this.hintMove === hint) {
                this.hintMove = null;
                this.render();
            }
        });
    }

    async loadRemoteLeaderboard() {
        if (!this.remote.enabled) { this.renderLeaderboard(); return; }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) return;
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) return;
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
    }

    showResult() {
        this.resultTitle.textContent = t(this.gameStatus === 'won' ? 'cleared' : 'inProgress');
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalMoves.textContent = this.moves;
        this.finalTime.textContent = formatSeconds(this.elapsedSeconds());
        this.renderLeaderboard();

        const awaitingName = this.gameStatus === 'won' && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }
        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        this.continueBtn.classList.toggle('hidden', this.gameStatus === 'won');
        if (awaitingName) this.playerNameInput.focus();
        else (this.gameStatus === 'won' ? this.newGameBtn : this.continueBtn).focus();
        this.loadRemoteLeaderboard();
    }

    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) this.leaderboardStatus.textContent = text;
    }

    async submitRecord(rawName) {
        if (this.gameStatus !== 'won' || this.submitted) return;
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name, mode: this.mode,
            moves: this.moves, seconds: Math.floor(this.elapsedSeconds())
        };
        if (name !== DEFAULT_PLAYER_NAME) writeStorage('playerName', name);

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.moves, result.seconds);
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();

        if (!this.remote.enabled) return;
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) this.renderLeaderboard();
    }

    renderLeaderboard() {
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();
        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }
        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;
            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;
            const details = document.createElement('div');
            details.className = 'entry-details';
            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;
            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = t('recordLine', entry.moves, formatSeconds(entry.seconds));
            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = dateStr;
            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
    }

    renderTime() {
        this.timeElement.textContent = formatSeconds(this.elapsedSeconds());
    }

    render(options = {}) {
        if (!this.board) return; // language init renders before the first deal
        const { cols, rows } = this.spec;
        this.boardElement.style.setProperty('--cols', cols);
        this.boardElement.style.setProperty('--rows', rows);
        const pctW = 100 / cols;
        const pctH = 100 / rows;
        const frag = document.createDocumentFragment();
        for (let i = 0; i < cols * rows; i++) {
            const cell = document.createElement('div');
            cell.className = 'cell' + ((rowOf(cols, i) + colOf(cols, i)) % 2 ? ' alt' : '');
            cell.style.left = colOf(cols, i) * pctW + '%';
            cell.style.top = rowOf(cols, i) * pctH + '%';
            cell.style.width = pctW + '%';
            cell.style.height = pctH + '%';
            frag.appendChild(cell);
        }
        // During the clearing step the board holds holes; draw the blocks
        // that are about to vanish from the pre-clear board instead.
        const source = options.clearedFrom || this.board;
        for (let i = 0; i < cols * rows; i++) {
            const type = source[i];
            if (type === EMPTY) continue;
            if (options.clearing && !options.clearing.has(i) && this.board[i] === EMPTY) continue;
            const block = document.createElement('div');
            block.className = `block block-${type}`
                + (i === this.selected ? ' selected' : '')
                + (this.hintMove && i === this.hintMove.from ? ' hint' : '')
                + (options.clearing && options.clearing.has(i) ? ' clearing' : '')
                + (options.dropping ? ' dropping' : '');
            block.dataset.index = i;
            block.style.left = colOf(cols, i) * pctW + '%';
            block.style.top = rowOf(cols, i) * pctH + '%';
            block.style.width = pctW + '%';
            block.style.height = pctH + '%';
            const shape = document.createElement('div');
            shape.className = 'shape';
            shape.textContent = BLOCK_SYMBOLS[type];
            block.appendChild(shape);
            frag.appendChild(block);
        }
        if (this.hintMove) {
            const arrow = document.createElement('div');
            arrow.className = 'hint-arrow';
            arrow.textContent = this.hintMove.dir < 0 ? '◀' : '▶';
            arrow.style.left = (colOf(cols, this.hintMove.from) + 0.5 + this.hintMove.dir * 0.55) * pctW + '%';
            arrow.style.top = (rowOf(cols, this.hintMove.from) + 0.5) * pctH + '%';
            frag.appendChild(arrow);
        }
        this.boardElement.replaceChildren(frag);
        this.movesElement.textContent = this.moves;
        this.parElement.textContent = this.par;
        this.blocksLeftElement.textContent = countBlocks(this.board);
        this.undoBtn.disabled = this.busy || this.history.length === 0 || this.gameStatus !== 'playing';
        this.hintBtn.disabled = this.busy || this.gameStatus !== 'playing';
        this.renderTime();
        this.statusElement.textContent = t('status', this.moves, countBlocks(this.board));
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new VexedGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
