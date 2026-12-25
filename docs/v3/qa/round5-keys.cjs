// A full turn with the keyboard alone: nothing here uses the pointer.
// Start the game first: npm run build && npx vite preview --port 4173 --strictPort. Another address: URL=http://localhost:5173
const { open, start, turnOf, passCard } = require('./helpers.cjs');

const problems = [];
const check = (name, ok, more = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? `: ${more}` : ''}`);
  if (!ok) problems.push(name);
};

const focused = page => page.evaluate(() => {
  const el = document.activeElement;
  return !el || el === document.body ? '' : (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90);
});

/** Tabs until the control with the focus has a name that fits. */
const tabTo = async (page, name, most = 60) => {
  for (let i = 0; i < most; i++) {
    await page.keyboard.press('Tab');
    if (name.test(await focused(page)) && await page.evaluate(() => !document.activeElement.disabled)) return true;
  }
  return false;
};

const actionsLeft = page => page.locator('.pips').first().getAttribute('aria-label').then(t => Number(/^(\d+)/.exec(t)[1]));
const dialogs = page => page.locator('.dlg').count();

/** Answers whatever is open with Tab and Enter, and closes the rest with Escape. */
const passDialogs = async page => {
  for (let i = 0; i < 25 && await dialogs(page); i++) {
    const before = await page.locator('.dlg__body').first().getAttribute('aria-label');
    if (/Crisis|Nuclear/.test(before)) {
      await page.keyboard.press('Tab');
      await page.keyboard.press('Space');
      await tabTo(page, /^(Confirm|Decide|Continue|Do it|Go|Choose)/i, 12);
      await page.keyboard.press('Enter');
    } else await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
  }
  return await dialogs(page) === 0;
};

(async () => {
  // Normal speed, and the question about unspent points left on, as a new player has them.
  const { browser, page, problems: seen } = await open({ width: 1440, height: 900, instant: false });
  await start(page, 'usa', { difficulty: 'Observer', guided: false });
  await page.locator('.act-card').waitFor({ timeout: 5000 });
  check('the first act opens with its card, and a key closes it', await passCard(page) !== null);
  await page.waitForTimeout(600);
  check('the greeting is closed with Escape', await passDialogs(page));
  const turn = await turnOf(page);

  await page.keyboard.press('?');
  await page.locator('.keys').waitFor();
  check('? opens the list of shortcuts', true);
  await page.keyboard.press('e');
  await page.waitForTimeout(200);
  check('E does nothing while a dialog is open', await turnOf(page) === turn && await page.locator('.keys').count() === 1);
  await page.keyboard.press('Escape');
  await page.locator('.dlg').waitFor({ state: 'detached' });

  await page.keyboard.press('Control+e');
  await page.waitForTimeout(200);
  check('Ctrl+E is left to the browser', await turnOf(page) === turn && await dialogs(page) === 0);

  await page.keyboard.press('4');
  await page.locator('.dlg').waitFor();
  check('4 opens the economy', /Economy/.test(await page.locator('.dlg__body').getAttribute('aria-label')));
  await page.keyboard.press('Escape');
  await page.locator('.dlg').waitFor({ state: 'detached' });
  await page.keyboard.press('3');
  await page.waitForTimeout(300);
  check('3 opens the log', await page.getByRole('tab', { name: 'Log' }).getAttribute('aria-selected') === 'true');
  await page.keyboard.press('1');
  await page.waitForTimeout(300);
  check('1 opens the actions', await page.getByRole('tab', { name: /Actions/ }).getAttribute('aria-selected') === 'true');

  const music = () => page.locator('.audio-toggle').getAttribute('aria-label');
  const heard = await music();
  await page.keyboard.press('m');
  await page.waitForTimeout(400);
  check('M turns the music on or off', await music() !== heard, `${heard} is now ${await music()}`);
  await page.keyboard.press('m');

  await page.keyboard.press('n');
  await page.waitForTimeout(700);
  const first = await focused(page);
  check('N selects a zone and moves the focus to its orders', /^Orders for/.test(first), first);
  await page.keyboard.press('n');
  await page.waitForTimeout(700);
  const second = await focused(page);
  check('N goes on to another zone', second !== first && /^Orders for/.test(second), second);
  await page.keyboard.press('Shift+N');
  await page.waitForTimeout(700);
  check('Shift+N goes back', await focused(page) === first);

  // Any order that costs a point will do. Look for one zone after another.
  const points = await actionsLeft(page);
  let ordered = '';
  for (let i = 0; i < 8 && !ordered; i++) {
    if (await tabTo(page, /^(Claim|Fortify|Survey|Extract|Campaign|Patrol)/i, 14)) {
      const name = await focused(page);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(700);
      if (await actionsLeft(page) < points) ordered = name;
    }
    if (!ordered) {
      await page.keyboard.press('n');
      await page.waitForTimeout(500);
    }
  }
  check('an order is given with Tab and Enter', !!ordered, ordered);
  await passDialogs(page);

  await page.keyboard.press('p');
  await page.locator('.photo').waitFor();
  await page.keyboard.press('e');
  await page.waitForTimeout(200);
  const quiet = await dialogs(page) === 0 && await page.locator('.playback').count() === 0;
  await page.keyboard.press('Escape');
  await page.locator('.photo').waitFor({ state: 'detached' });
  await page.waitForTimeout(200);
  check('E does nothing in photo mode', quiet && await turnOf(page) === turn);
  check('photo mode gives the focus back to its button', await focused(page) === 'Photo mode', await focused(page));

  check('nothing has been said about the turn yet', await page.locator('.turn-voice').innerText() === '');
  await page.keyboard.press('e');
  await page.waitForTimeout(500);
  if (await page.locator('.dlg').count()) {
    check('E asks about unspent points', /End turn/.test(await page.locator('.dlg__body').getAttribute('aria-label')));
    await tabTo(page, /^End turn$/, 10);
    await page.keyboard.press('Enter');
  } else check('E asks about unspent points', false);
  await page.locator('.playback').waitFor({ timeout: 5000 }).catch(() => problems.push('no film'));
  await page.keyboard.press('e');
  await page.keyboard.press('Escape');
  await page.locator('.dlg').first().waitFor({ timeout: 45000 });
  // The words follow the window by a frame, or by more on a busy machine.
  await page.waitForFunction(() => document.querySelector('.turn-voice')?.textContent, null, { timeout: 3000 }).catch(() => undefined);
  const spoken = await page.locator('.turn-voice').textContent();
  check('the turn is spoken once it has been shown', spoken.startsWith(`Turn ${turn + 1}: `), spoken);
  check('the briefing and what follows are passed', await passDialogs(page));
  check('the next turn has begun', await turnOf(page) === turn + 1);
  check('the words were not said again', await page.locator('.turn-voice').textContent() === spoken);

  await page.reload();
  await page.locator('.title-item--continue').focus();
  await page.keyboard.press('Enter');
  await page.locator('.shell').waitFor();
  check('a loaded match says nothing', await page.locator('.turn-voice').textContent() === '');

  problems.push(...seen);
  console.log('problems', problems.length ? problems : 'none');
  await browser.close();
  process.exit(problems.length ? 1 : 0);
})();
