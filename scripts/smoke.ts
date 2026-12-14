import { chromium, type Page } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import { createConnection } from 'node:net';

const BASE = 'http://127.0.0.1:4173/';
const OUT = 'shots';
await mkdir(OUT, { recursive: true });

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function isServerUp(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port: 4173 });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

let server: ReturnType<typeof Bun.spawn> | null = null;
if (!(await isServerUp())) {
  server = Bun.spawn(
    [
      process.execPath,
      'node_modules/vite/bin/vite.js',
      'preview',
      '--port',
      '4173',
      '--host',
      '127.0.0.1',
      '--strictPort',
    ],
    { stdout: 'ignore', stderr: 'ignore' },
  );
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (await isServerUp()) break;
    await Bun.sleep(150);
  }
  assert(await isServerUp(), 'Preview server failed to start on :4173');
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  async function settle(target: Page = page, ms = 550) {
    await target.waitForTimeout(ms);
    await target.waitForLoadState('networkidle').catch(() => undefined);
  }

  async function shot(name: string, fullPage = false) {
    await settle();
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  }

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await shot('01-empty-mobile', true);
  assert(
    (await page.locator('h1').first().innerText()) === 'Tournaments',
    'empty heading should be Tournaments',
  );

  // Nav brand emblem must not apply a tighter CSS border-radius that crops its SVG border.
  const brandRadius = await page
    .locator('header a svg')
    .first()
    .evaluate((el) => getComputedStyle(el).borderRadius);
  assert(brandRadius === '0px', `brand mark should not clip SVG corners (got ${brandRadius})`);

  await page.getByRole('link', { name: /Create your first tournament/i }).click();
  await page.waitForURL(/tournaments\/new/);
  await shot('02-new-event-mobile', true);

  await page.getByLabel('Event name').fill('Friday Night Locals');
  await page.getByLabel('Format').fill('Locals');
  await page.getByLabel('Location').fill('Grand Line Games');
  await page.getByLabel('Final placing').fill('1');
  await page.getByLabel('Total players').fill('32');
  await page.getByLabel('Event notes').fill('Swapped in 2x Red Roc for the mirror.');
  await page.getByRole('button', { name: /Choose a leader/i }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByLabel('Search leaders').fill('Monkey D. Luffy');
  await settle();
  await page.screenshot({ path: `${OUT}/03-leader-picker-mobile.png`, fullPage: true });
  await page.getByRole('dialog').getByRole('button', { name: /Monkey D\. Luffy/ }).first().click();
  await page.getByRole('button', { name: /Create tournament/i }).click();
  await page.waitForURL(/tournaments\/[0-9a-f-]+$/);
  await shot('04-event-empty-mobile', true);

  // Verify hero card uses real 63:88 TCG proportions (0.7159) and subtle real-card corner radius.
  const heroCardBox = await page
    .locator('main section img')
    .first()
    .evaluate((img) => {
      const parent = img.parentElement!;
      const rect = parent.getBoundingClientRect();
      return {
        ratio: rect.width / rect.height,
        radius: getComputedStyle(parent).borderRadius,
      };
    });
  assert(
    Math.abs(heroCardBox.ratio - 63 / 88) < 0.02,
    `hero card aspect ratio should match 63:88 (got ${heroCardBox.ratio.toFixed(4)})`,
  );

  // Verify tied rounds are disallowed and no Draw quick score exists.
  await page.getByRole('link', { name: /Add (match|round)|Add first match/i }).first().click();
  await page.waitForURL(/matches\/new/);
  await settle(page, 350);
  assert(
    (await page.getByRole('button', { name: /^Draw$/i }).count()) === 0,
    'Draw quick-score button should be removed',
  );
  await page.getByRole('button', { name: /Choose a leader/i }).click();
  await page.getByRole('dialog').getByLabel('Search leaders').fill('Roronoa Zoro');
  await page.getByRole('dialog').getByRole('button', { name: /Roronoa Zoro/ }).first().click();
  await page.getByRole('group', { name: 'Who won the dice?' }).getByRole('button', { name: 'Me', exact: true }).click();
  await page.getByRole('button', { name: /Add one game to Your games/i }).click();
  await page.getByRole('button', { name: /Add one game to Opponent games/i }).click();
  await page.getByRole('button', { name: /Save round/i }).click();
  await settle(page, 200);
  assert(
    (await page.getByText(/cannot end in a tie/i).count()) === 1,
    'submitting a tied 1–1 score should show validation error',
  );

  async function addMatch(options: {
    opponent: string;
    score: string;
    dice: 'Me' | 'Opponent';
    first?: 'Me' | 'Opponent';
    opponentName?: string;
    notes?: string;
    saveAnother?: boolean;
    alreadyOnForm?: boolean;
  }) {
    if (!options.alreadyOnForm) {
      await page.getByRole('link', { name: /Add (match|round)|Add first match/i }).first().click();
      await page.waitForURL(/matches\/new/);
      await settle(page, 350);
    }
    if (options.opponentName) {
      await page.getByLabel('Opponent name').fill(options.opponentName);
    }
    await page.getByRole('button', { name: /Choose a leader/i }).click();
    await page.getByRole('dialog').getByLabel('Search leaders').fill(options.opponent);
    await page
      .getByRole('dialog')
      .getByRole('button', {
        name: new RegExp(options.opponent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      })
      .first()
      .click();
    await page
      .getByRole('group', { name: 'Who won the dice?' })
      .getByRole('button', { name: options.dice, exact: true })
      .click();
    if (options.first) {
      await page
        .getByRole('group', { name: 'Who played first?' })
        .getByRole('button', { name: options.first, exact: true })
        .click();
    }
    await page.getByRole('button', { name: options.score, exact: true }).click();
    if (options.notes) await page.getByLabel('Match notes').fill(options.notes);
    if (options.saveAnother) {
      await page.getByRole('button', { name: /Save & add another/i }).click();
    } else {
      await page.getByRole('button', { name: /Save round/i }).click();
      await page.waitForURL(/tournaments\/[0-9a-f-]+$/);
    }
    await settle();
  }

  // Finish round 1 with decisive 2–1 score on the already-open form.
  await page.getByLabel('Opponent name').fill('Alice');
  await page.getByRole('button', { name: '2–1', exact: true }).click();
  await page.getByLabel('Match notes').fill('Close game, won the last roll.');
  await page.getByRole('button', { name: /Save round/i }).click();
  await page.waitForURL(/tournaments\/[0-9a-f-]+$/);
  await shot('05-event-one-match-mobile', true);

  await addMatch({
    opponent: 'Kaido',
    score: '0–2',
    dice: 'Opponent',
    opponentName: 'Ben',
    saveAnother: true,
  });
  await shot('06-match-form-reset-mobile');

  await addMatch({
    opponent: 'Charlotte Katakuri',
    score: '2–0',
    dice: 'Opponent',
    first: 'Me',
    opponentName: 'Cara',
    notes: 'Went first after losing the dice.',
    alreadyOnForm: true,
  });
  await shot('07-event-three-matches-mobile', true);

  // Log a bye: no opponent, dice, or score needed.
  await page.getByRole('link', { name: /Add (match|round)|Add first match/i }).first().click();
  await page.waitForURL(/matches\/new/);
  await settle(page, 350);
  await page.getByRole('button', { name: /Bye win/i }).click();
  assert(
    (await page.getByLabel('Opponent name').count()) === 0 &&
      (await page.getByRole('button', { name: /Choose a leader/i }).count()) === 0,
    'bye toggle should hide opponent and leader fields',
  );
  await page.getByRole('button', { name: /Save round/i }).click();
  await page.waitForURL(/tournaments\/[0-9a-f-]+$/);
  await shot('07b-event-with-bye-mobile', true);

  // Verify minimalist round rows (gradient result, dice state, 1st/2nd slot, no pill labels).
  const eventText = await page.locator('main').innerText();
  assert(eventText.includes('Bye') && eventText.includes('4 rounds'), 'bye should be logged');
  assert(!eventText.includes('Dice:'), 'round rows should not use verbose Dice: labels');
  assert(!eventText.includes('First:'), 'round rows should not use verbose First: labels');
  assert((await page.locator('[data-result="win"]').count()) === 2, 'should have 2 win rows');
  assert((await page.locator('[data-result="loss"]').count()) === 1, 'should have 1 loss row');
  assert((await page.locator('[data-result="bye"]').count()) === 1, 'should have 1 bye row');
  assert((await page.locator('[data-dice="won"]').count()) === 1, 'should have 1 won-dice icon');
  assert((await page.locator('[data-dice="lost"]').count()) === 2, 'should have 2 lost-dice icons');
  assert((await page.locator('[data-turn="first"]').count()) === 2, 'should have 2 first-turn markers');
  assert((await page.locator('[data-turn="second"]').count()) === 1, 'should have 1 second-turn marker');

  // Verify 1st and 2nd turn markers share identical visual weight (neither highlighted over the other).
  const firstStyle = await page
    .locator('[data-turn="first"]')
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return `${s.color}|${s.fontWeight}`;
    });
  const secondStyle = await page
    .locator('[data-turn="second"]')
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return `${s.color}|${s.fontWeight}`;
    });
  assert(
    firstStyle === secondStyle,
    `1st and 2nd turn markers should have equal styling (${firstStyle} vs ${secondStyle})`,
  );

  // Verify tournament stats are unified inside the hero card (no duplicate Games/Match record stat cards).
  assert(
    (await page.getByText(/^MATCH RECORD$/i).count()) === 0,
    'tournament page should not duplicate match record in a separate stat-card row',
  );
  assert(
    eventText.includes('GOING 1ST') && eventText.includes('GOING 2ND'),
    'tournament hero should show both Going 1st and Going 2nd splits',
  );
  assert(
    (await page.locator('[data-placing-tone="gold"]').count()) === 1,
    '1st/32 finish should display a gold placing plaque on the event hero',
  );

  await page.getByRole('link', { name: 'Stats', exact: true }).click();
  await page.waitForURL(/stats/);
  await shot('08-stats-mobile', true);
  const statsText = await page.locator('main').innerText();
  assert(statsText.includes('75%'), 'stats should show 75% match win rate');
  assert(!/\bDRAWS\b/i.test(statsText), 'stats should not display Draws card or legend');

  await page.reload({ waitUntil: 'networkidle' });
  await settle();
  assert(
    (await page.locator('main').innerText()).includes('75%'),
    'data should persist after reload',
  );

  await page.getByRole('link', { name: 'Data', exact: true }).click();
  await page.waitForURL(/data/);
  await shot('09-data-mobile', true);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download JSON/i }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  const backupText = downloadPath ? await readFile(downloadPath, 'utf8') : '';
  const parsed = JSON.parse(backupText);
  assert(
    parsed.data.tournaments.length === 1 && parsed.data.matches.length === 4,
    'backup should export 1 tournament and 4 rounds',
  );

  // Clear, then restore from the exported file.
  await page.getByRole('button', { name: /Clear all data/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Clear everything/i }).click();
  await settle();
  assert(
    (await page.locator('main').innerText()).includes('0\nROUNDS'),
    'clear should reset rounds to 0',
  );

  await page.locator('input[type=file]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backupText),
  });
  await page.getByRole('dialog').getByRole('button', { name: /Replace & import/i }).click();
  await settle();
  assert(
    (await page.locator('main').innerText()).includes('4\nROUNDS'),
    'import should restore 4 rounds',
  );

  await page.getByRole('link', { name: 'Tournaments', exact: true }).click();
  await page.waitForURL(/#\/$|#\/$/);
  await shot('10-list-mobile', true);

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(BASE, { waitUntil: 'networkidle' });
  const snapshot = await page.evaluate(() =>
    localStorage.getItem('grand-line-ledger:data:v1'),
  );
  await desktopPage.evaluate((value) => {
    if (value) localStorage.setItem('grand-line-ledger:data:v1', value);
  }, snapshot);
  await desktopPage.reload({ waitUntil: 'networkidle' });
  await settle(desktopPage);
  await desktopPage.screenshot({ path: `${OUT}/11-list-desktop.png`, fullPage: true });
  await desktopPage.getByRole('link', { name: /Friday Night Locals/i }).first().click();
  await desktopPage.waitForURL(/tournaments\//);
  await desktopPage.getByRole('heading', { name: 'Friday Night Locals' }).waitFor();
  await settle(desktopPage);
  await desktopPage.screenshot({ path: `${OUT}/12-event-desktop.png`, fullPage: true });

  // Verify compact PNG image export renders, previews, and downloads a valid PNG.
  await desktopPage.getByRole('button', { name: /Export results image/i }).click();
  const exportDialog = desktopPage.getByRole('dialog');
  await exportDialog.waitFor();
  await exportDialog.locator('img').waitFor({ timeout: 15000 });
  await settle(desktopPage, 300);
  await desktopPage.screenshot({ path: `${OUT}/14-export-modal-desktop.png` });
  const imgDownloadPromise = desktopPage.waitForEvent('download');
  await exportDialog.getByRole('button', { name: /Download PNG/i }).click();
  const imgDownload = await imgDownloadPromise;
  assert(
    imgDownload.suggestedFilename().endsWith('.png'),
    `exported file should be .png (got ${imgDownload.suggestedFilename()})`,
  );
  const imgPath = await imgDownload.path();
  assert(imgPath, 'exported PNG path should exist');
  const pngBytes = await readFile(imgPath);
  assert(
    pngBytes.length > 10_000 &&
      pngBytes[0] === 0x89 &&
      pngBytes[1] === 0x50 &&
      pngBytes[2] === 0x4e &&
      pngBytes[3] === 0x47,
    `exported file should be a valid non-empty PNG (${pngBytes.length} bytes)`,
  );
  await Bun.write(`${OUT}/14-exported-card.png`, pngBytes);
  await exportDialog.getByRole('button', { name: /Close dialog/i }).click();
  await settle(desktopPage, 200);

  await desktopPage.getByRole('link', { name: 'Stats', exact: true }).click();
  await desktopPage.waitForURL(/stats/);
  await settle(desktopPage);
  await desktopPage.screenshot({ path: `${OUT}/13-stats-desktop.png`, fullPage: true });

  assert(errors.length === 0, `unexpected browser errors: ${errors.join('; ')}`);
  console.log('All E2E smoke assertions passed with 0 errors.');
} finally {
  await browser.close();
  server?.kill();
}
