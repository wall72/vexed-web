const { test, expect } = require('@playwright/test');
const L = require('../logic.js');

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.VEXED_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(() => {
    expect(test.info().errors).toEqual([]);
});

async function clickCell(page, index, cols, rows) {
    const box = await page.locator('#board').boundingBox();
    const x = box.x + (index % cols + 0.5) / cols * box.width;
    const y = box.y + (Math.floor(index / cols) + 0.5) / rows * box.height;
    await page.mouse.click(x, y);
}

test('deals a normal puzzle: 28 blocks, par 14, v1 shell cache', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.block')).toHaveCount(28);
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('#par')).toHaveText('14');
    await expect(page.locator('#blocksLeft')).toHaveText('28');
    await expect(page.locator('#time')).toHaveText('0:00');
    const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
    expect(sw).toContain("'vexed-v1'");
    expect(sw).toContain('apple-touch-icon.png');
});

test('hint highlights a block, arrow button moves it, undo restores', async ({ page }) => {
    await page.goto('/');
    // Tap a block to select it, tap again to deselect.
    const firstIndex = await page.locator('.block').first()
        .evaluate(el => Number(el.dataset.index));
    await clickCell(page, firstIndex, 8, 8);
    await expect(page.locator('.block.selected')).toHaveCount(1);
    await clickCell(page, firstIndex, 8, 8);
    await expect(page.locator('.block.selected')).toHaveCount(0);
    await page.locator('#hintBtn').click();
    await expect(page.locator('.block.hint')).toHaveCount(1);
    await expect(page.locator('.hint-arrow')).toHaveCount(1);
    const notice = await page.locator('#notice').textContent();
    await page.locator(notice.includes('left') ? '#moveLeftBtn' : '#moveRightBtn').click();
    await expect(page.locator('#moves')).toHaveText('1');
    // A solution move clears at least one pair.
    await expect.poll(async () => Number(await page.locator('#blocksLeft').textContent()),
        { timeout: 5000 }).toBeLessThan(28);
    await expect(page.locator('#undoBtn')).toBeEnabled({ timeout: 5000 });
    await page.locator('#undoBtn').click();
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('.block')).toHaveCount(28);
});

test('hard mode redeals 8x9 with 40 blocks and par 20', async ({ page }) => {
    await page.goto('/');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('.block')).toHaveCount(40);
    await expect(page.locator('#par')).toHaveText('20');
    await expect(page.locator('#blocksLeft')).toHaveText('40');
    const types = await page.locator('.block').evaluateAll(els =>
        [...new Set(els.map(el => el.className.match(/block-(\d)/)[1]))]);
    expect(types.length).toBeGreaterThanOrEqual(4);
});

test('seeded save restores after reload; hint then final move clears and records', async ({ page }) => {
    // Build a real puzzle and a save one solution move from winning.
    const puzzle = L.generatePuzzle('normal', L.mulberry32(2026));
    const spec = L.MODES.normal;
    let board = puzzle.board;
    for (const move of puzzle.solution.slice(0, -1)) {
        board = L.applyMove(board, spec.cols, spec.rows, move).board;
    }
    const lastMove = puzzle.solution[puzzle.solution.length - 1];
    const save = {
        version: 1, mode: 'normal',
        initialBoard: puzzle.board, board,
        solution: puzzle.solution,
        moves: puzzle.solution.length - 1, seconds: 37,
        history: []
    };
    await page.goto('/');
    await page.evaluate(s => localStorage.setItem('vexed-save', JSON.stringify(s)), save);
    await page.reload();
    await expect(page.locator('#moves')).toHaveText(String(save.moves));
    await expect(page.locator('.block')).toHaveCount(2);

    // Hint on the restored board points at the final move.
    await page.locator('#hintBtn').click();
    await expect(page.locator('.block.hint')).toHaveCount(1);
    const hintIndex = await page.locator('.block.hint').evaluate(el => Number(el.dataset.index));
    expect(hintIndex).toBe(lastMove.from);

    // The hint already selected the block; slide it with the arrow button.
    await page.locator(lastMove.dir < 0 ? '#moveLeftBtn' : '#moveRightBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#resultTitle')).toHaveText('Cleared!');
    await expect(page.locator('#finalMoves')).toHaveText(String(puzzle.solution.length));
    await page.locator('#playerName').fill('테스터');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('#leaderboardEntries')).toContainText('테스터');
    await expect(page.locator('#leaderboardEntries')).toContainText(`${puzzle.solution.length} moves`);
});

test('records screen, language toggle, and how-to-play dialog', async ({ page }) => {
    await page.goto('/');
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await page.locator('#continueBtn').click();
    await expect(page.locator('#gameScreen')).toBeVisible();
    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('.mode-btn[data-mode="normal"]')).toHaveText('보통');
    await expect(page.locator('#undoBtn')).toHaveText('되돌리기');
    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await expect(page.locator('#howToPlayDialog')).toContainText('한 번의 이동');
    await page.locator('#howToPlayClose').click();
    await expect(page.locator('#howToPlayDialog')).toBeHidden();
});
