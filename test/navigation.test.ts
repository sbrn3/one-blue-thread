import { beforeEach, describe, expect, it } from 'vitest';
import { Log, meta } from '../src/log/log';
import { logicalDate } from '../src/log/time';
import { migrate } from '../src/log/schema';
import {
  closedSettings,
  createDayWatch,
  dueBadge,
  dueTotal,
  initialNav,
  onBack,
  reduceRoute,
  reduceSettings,
  routeStep,
  SETTINGS_PAGES,
  type NavAction,
  type NavState,
  type SettingsAction,
  type SettingsNav,
} from '../src/state/navigation';
import { useSession } from '../src/state/session';
import type { TextProvider, Verse } from '../src/text/provider';
import { openTestDb } from './util/testDb';

// interface-audit S10 — the edition's routes: Read, Memory and Library each
// keep their own stack, with one contextual sheet and the focused review on
// top. Pure reducer tests, after test/session.test.ts.

const DAY = '2026-07-14';

function run(state: NavState, ...actions: NavAction[]): NavState {
  return actions.reduce(reduceRoute, state);
}

function fakeText(): TextProvider {
  return {
    async getChapter(book: string, ch: number): Promise<Verse[]> {
      return [{ book, chapter: ch, verse: 1, text: `${book} ${ch}:1` }];
    },
    attribution: () => null,
  };
}

function setup(now: () => number = () => Date.parse('2026-07-14T12:00:00Z')) {
  const db = openTestDb();
  migrate(db);
  const log = new Log({ db, buildSha: 'test-sha', now });
  return { db, log, text: fakeText() };
}

beforeEach(() => {
  useSession.setState({
    status: 'loading',
    error: null,
    book: 'genesis',
    chapter: 1,
    sittingIndex: 0,
    sittings: [],
    portionChapters: [],
    sealedToday: false,
    attribution: null,
    daysInBook: 1,
    justFinishedBook: null,
    nextBookNeeded: false,
  });
});

describe('navigation — each practice keeps its own stack', () => {
  it('starts on Read at its root, with nothing open and nothing to return to', () => {
    const s = initialNav(DAY);
    expect(s.tab).toBe('read');
    expect(s.stacks).toEqual({ read: [{ key: 'read' }], memory: [{ key: 'memory' }], pray: [{ key: 'pray' }], library: [{ key: 'library' }] });
    expect(s.sheet).toBeNull();
    expect(s.review).toBeNull();
    expect(s.dirty).toBe(false);
    expect(onBack(s).handled).toBe(false); // the system takes Back at Read's root
  });

  it('Read → Memory → Read keeps both stacks and remembers who called', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: s.generation });
    s = run(s, { type: 'tab', tab: 'memory' }, { type: 'tab', tab: 'library' });
    expect(s.stacks.library.map((f) => f.key)).toEqual(['library', 'book']);
    expect(s.callers.library).toBe('memory');
    s = run(s, { type: 'tab', tab: 'read' });
    expect(s.tab).toBe('read');
    expect(s.stacks.read).toEqual([{ key: 'read' }]);
  });

  it('pressing the selected tab again returns it to its root', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'mark' }, generation: s.generation });
    s = run(s, { type: 'tab', tab: 'library' });
    expect(s.stacks.library).toEqual([{ key: 'library' }]);
    expect(s.focus).toBe('pane:library');
  });

  it('Back pops the child first, then closes the context, then returns to the caller', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'psalms' }, generation: s.generation });
    s = run(s, { type: 'sheet', sheet: { key: 'chapter', id: '2026-07-01' }, caller: 'headnote:2026-07-01', generation: s.generation });

    let r = onBack(s);
    expect(r.handled).toBe(true);
    expect(r.state.sheet).toBeNull();
    expect(r.state.stacks.library).toHaveLength(2);

    r = onBack(r.state);
    expect(r.state.stacks.library).toEqual([{ key: 'library' }]);

    r = onBack(r.state);
    expect(r.handled).toBe(true);
    expect(r.state.tab).toBe('read');
    expect(r.state.callers.library).toBeNull();

    expect(onBack(r.state).handled).toBe(false);
  });

  // interface-audit S13: the Library's pages share one stack, unwound innermost first.
  it('the Library stack unwinds innermost first, and a next chapter replaces its page', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    const g = s.generation;
    s = run(
      s,
      { type: 'push', frame: { key: 'history' }, generation: g },
      { type: 'push', frame: { key: 'chapter', id: 'history:2026-07-01' }, generation: g },
      { type: 'replace', frame: { key: 'chapter', id: 'browse:john:4' }, generation: g },
    );
    expect(s.stacks.library.map((f) => f.key)).toEqual(['library', 'history', 'chapter']);
    expect(s.stacks.library[2].id).toBe('browse:john:4');
    expect(s.focus).toBe('heading');
    // A stale response never replaces, and a dirty draft holds the page.
    expect(run(s, { type: 'replace', frame: { key: 'chapter', id: 'browse:john:5' }, generation: g - 1 })).toBe(s);
    expect(run(s, { type: 'dirty', dirty: true }, { type: 'replace', frame: { key: 'book', id: 'john' }, generation: g }).stacks.library[2].id).toBe('browse:john:4');

    s = run(s, { type: 'push', frame: { key: 'article', id: 'shepherd' }, generation: g });
    for (const top of ['chapter', 'history', 'library']) {
      s = onBack(s).state;
      expect(s.stacks.library[s.stacks.library.length - 1].key).toBe(top);
      expect(s.tab).toBe('library');
    }
    expect(onBack(s).state.tab).toBe('read');
  });

  it('the focused review sits over Memory with no tab switch, and Back leaves it for Memory', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'memory' }, { type: 'review', open: true });
    expect(s.review).toEqual({ caller: 'memory' });
    expect(run(s, { type: 'tab', tab: 'read' }).tab).toBe('memory');
    const r = onBack(s);
    expect(r.state.review).toBeNull();
    expect(r.state.tab).toBe('memory');
    expect(r.state.focus).toBe('memory:review');
  });
});

describe('navigation — focus target and restored source', () => {
  it('a closed sheet returns focus to the control that opened it', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'sheet', sheet: { key: 'chapter', id: '2026-07-02' }, caller: 'headnote:2026-07-02', generation: s.generation });
    expect(s.focus).toBe('heading');
    expect(run(s, { type: 'dismiss' }).focus).toBe('headnote:2026-07-02');
  });

  it('popping a page restores its source: the anchor it was scrolled to and the row that opened the child', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'anchor', anchor: 'book:ruth' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: s.generation });
    expect(s.focus).toBe('heading');
    const r = onBack(s);
    expect(r.state.stacks.library).toEqual([{ key: 'library', anchor: 'book:ruth' }]);
    expect(r.state.focus).toBe('book:ruth');
  });

  it('returning to the caller restores the caller pane as the focus target', () => {
    const s = run(initialNav(DAY), { type: 'tab', tab: 'memory' });
    expect(s.focus).toBe('pane:memory');
    expect(onBack(s).state.focus).toBe('pane:read');
  });
});

describe('navigation — protected drafts', () => {
  it('a dirty draft holds Back and tab switches until the reader chooses', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: s.generation }, { type: 'dirty', dirty: true });

    const r = onBack(s);
    expect(r.handled).toBe(true);
    expect(r.state.confirm).toBe('discard');
    expect(r.state.stacks.library).toHaveLength(2); // nothing popped

    expect(run(s, { type: 'tab', tab: 'library' }).stacks.library).toHaveLength(2);
    expect(run(s, { type: 'tab', tab: 'library' }).confirm).toBe('discard');

    const kept = run(r.state, { type: 'stay' });
    expect(kept.confirm).toBeNull();
    expect(kept.dirty).toBe(true);

    const gone = run(r.state, { type: 'discard' });
    expect(gone.dirty).toBe(false);
    expect(gone.confirm).toBeNull();
    expect(gone.stacks.library).toEqual([{ key: 'library' }]);
  });

  // S12: the headnote and note sheet rises over Read. Its owner closes it, so
  // discarding its draft closes only the sheet: no route under it moves.
  it('discarding a draft in a sheet over Read closes only that sheet', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'tab', tab: 'read' });
    s = run(s, { type: 'dirty', dirty: true, overlay: true }, { type: 'back' });
    expect(s.confirm).toBe('discard');
    const gone = run(s, { type: 'discard' });
    expect(gone.tab).toBe('read'); // Read's caller (Library) is not popped to
    expect(gone.callers.read).toBe('library');
    expect(gone.dirty).toBe(false);
    expect(gone.overlay).toBe(false);
  });

  it('a tab switch held by a draft goes ahead on Discard, and Keep editing stays put', () => {
    let s = run(initialNav(DAY), { type: 'dirty', dirty: true, overlay: true }, { type: 'tab', tab: 'memory' });
    expect(s.tab).toBe('read');
    expect(s.confirm).toBe('discard');
    const kept = run(s, { type: 'stay' });
    expect(kept.tab).toBe('read');
    expect(kept.dirty).toBe(true);
    expect(kept.held).toBeNull();
    const gone = run(s, { type: 'discard' });
    expect(gone.tab).toBe('memory');
    expect(gone.dirty).toBe(false);
  });

  it('a held Discard from Pray\'s form pops the form, then switches tab', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'pray' });
    s = run(s, { type: 'push', frame: { key: 'prayers', id: 'all' }, generation: 0 }, { type: 'push', frame: { key: 'prayer', id: '7' }, generation: 0 });
    s = run(s, { type: 'dirty', dirty: true }, { type: 'tab', tab: 'library' });
    expect(s.confirm).toBe('discard');
    const gone = run(s, { type: 'discard' });
    expect(gone.tab).toBe('library');
    expect(gone.stacks.pray.map((f) => f.key)).toEqual(['pray', 'prayers']);
    expect(gone.dirty).toBe(false);
  });

  it('a held Discard on another tab pops none of its pages', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'JHN' }, generation: 0 });
    s = run(s, { type: 'dirty', dirty: true }, { type: 'tab', tab: 'read' });
    const gone = run(s, { type: 'discard' });
    expect(gone.tab).toBe('read');
    expect(gone.stacks.library).toEqual([{ key: 'library' }, { key: 'book', id: 'JHN' }]);
    // Nor a Pray page that is not the form.
    let p = run(initialNav(DAY), { type: 'tab', tab: 'pray' }, { type: 'push', frame: { key: 'prayers', id: 'past' }, generation: 0 });
    p = run(p, { type: 'dirty', dirty: true }, { type: 'tab', tab: 'memory' }, { type: 'discard' });
    expect(p.tab).toBe('memory');
    expect(p.stacks.pray.map((f) => f.key)).toEqual(['pray', 'prayers']);
  });

  it('a draft saved or emptied releases the hold without a prompt', () => {
    let s = run(initialNav(DAY), { type: 'dirty', dirty: true, overlay: true }, { type: 'back' });
    s = run(s, { type: 'dirty', dirty: false });
    expect(s.confirm).toBeNull();
    expect(s.overlay).toBe(false);
    expect(onBack(s).handled).toBe(false);
  });

  it('a day change never drops a dirty draft or its sheet', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'sheet', sheet: { key: 'chapter', id: '2026-07-03' }, caller: 'x', generation: s.generation }, { type: 'dirty', dirty: true });
    const next = run(s, { type: 'day', day: '2026-07-15' });
    expect(next.sheet).toEqual(s.sheet);
    expect(next.dirty).toBe(true);
  });
});

describe('navigation — Pray keeps its own stack (prayer-list S03)', () => {
  function onForm(from: 'read' | 'library' = 'read'): NavState {
    let s = run(initialNav(DAY), { type: 'tab', tab: from }, { type: 'tab', tab: 'pray' });
    s = run(s, { type: 'push', frame: { key: 'prayers', id: 'all' }, generation: s.generation });
    return run(s, { type: 'push', frame: { key: 'prayer', id: 'p1' }, generation: s.generation });
  }

  it('Pray keeps its pages while another tab shows', () => {
    let s = onForm();
    s = run(s, { type: 'tab', tab: 'library' }, { type: 'tab', tab: 'pray' });
    expect(s.stacks.pray).toEqual([{ key: 'pray' }, { key: 'prayers', id: 'all' }, { key: 'prayer', id: 'p1' }]);
    expect(s.stacks.library).toEqual([{ key: 'library' }]);
  });

  it('selecting Pray again returns to its root', () => {
    const s = run(onForm(), { type: 'tab', tab: 'pray' });
    expect(s.stacks.pray).toEqual([{ key: 'pray' }]);
    expect(s.focus).toBe('pane:pray');
  });

  it('Back pops to the row that opened the page, then at the root returns to the caller', () => {
    let s = onForm('library');
    s = onBack(s).state;
    expect(s.focus).toBe('prayer:p1');
    s = onBack(s).state;
    expect(s.focus).toBe('prayers:all');
    const r = onBack(s);
    expect(r.handled).toBe(true);
    expect(r.state.tab).toBe('library');
    expect(r.state.focus).toBe('pane:library');
  });

  it('popping the new-point form returns focus to Add', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'pray' });
    s = run(s, { type: 'push', frame: { key: 'prayer', id: 'new' }, generation: s.generation });
    expect(onBack(s).state.focus).toBe('prayer:new');
  });

  it('a dirty prayer page holds Back and tabs until the reader chooses', () => {
    const s = run(onForm(), { type: 'dirty', dirty: true });
    const back = onBack(s);
    expect(back.state.confirm).toBe('discard');
    expect(back.state.stacks.pray).toHaveLength(3);
    const held = run(s, { type: 'tab', tab: 'memory' });
    expect(held.tab).toBe('pray');
    expect(held.confirm).toBe('discard');
    expect(held.held).toBe('memory');
  });

  it('Discard on a held tab pops the form, then switches', () => {
    const s = run(onForm(), { type: 'dirty', dirty: true }, { type: 'tab', tab: 'memory' }, { type: 'discard' });
    expect(s.tab).toBe('memory');
    expect(s.dirty).toBe(false);
    expect(s.stacks.pray).toEqual([{ key: 'pray' }, { key: 'prayers', id: 'all' }]);
  });

  it('a day change keeps the Pray stack and bumps the generation', () => {
    const s = onForm();
    const next = run(s, { type: 'day', day: '2026-07-15' });
    expect(next.stacks.pray).toEqual(s.stacks.pray);
    expect(next.generation).toBe(s.generation + 1);
  });
});

describe('navigation — stale responses and the logical day', () => {
  it('a response from an older generation never routes', () => {
    const s = initialNav(DAY);
    const stale = s.generation;
    const moved = run(s, { type: 'day', day: '2026-07-15' });
    expect(moved.generation).toBe(stale + 1);
    expect(run(moved, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: stale })).toBe(moved);
    expect(run(moved, { type: 'sheet', sheet: { key: 'chapter', id: 'x' }, caller: 'y', generation: stale })).toBe(moved);
  });

  it('the same day reported twice is one change (foreground and the 4 AM timer racing)', () => {
    const s = run(initialNav(DAY), { type: 'day', day: '2026-07-15' });
    expect(run(s, { type: 'day', day: '2026-07-15' })).toBe(s);
  });

  it('the day watch runs the day-change work once per changed logical day, at the 4 AM boundary', () => {
    let now = Date.parse('2026-07-15T03:59:00Z');
    const today = () => logicalDate(now, 'UTC');
    const changes: string[] = [];
    const watch = createDayWatch(today(), (day, previous) => changes.push(`${previous}→${day}`), today);
    expect(watch.day).toBe('2026-07-14');

    expect(watch.check()).toBeNull(); // 3:59 still counts for the 14th
    now = Date.parse('2026-07-15T04:00:00Z');
    expect(watch.check()).toBe('2026-07-15'); // the live transition
    expect(watch.check()).toBeNull(); // the foreground arriving second
    expect(changes).toEqual(['2026-07-14→2026-07-15']);
    expect(watch.day).toBe('2026-07-15');
  });

  it('two overlapping session loads (foreground and timer) leave only the newest day', async () => {
    const { db, log, text } = setup();
    meta.set(db, 'current_book', 'ruth');
    meta.set(db, 'current_chapter', '1');
    meta.set(db, 'current_sitting', '0');
    meta.set(db, 'book_started_local_date', DAY);
    const first = useSession.getState().load(db, log, text, DAY);
    const second = useSession.getState().load(db, log, text, '2026-07-15');
    await Promise.all([first, second]);
    expect(useSession.getState().status).toBe('ready');
    expect(useSession.getState().book).toBe('ruth');
    // Neither load writes a reading or an app open: only a real boot does.
    expect(db.all("SELECT * FROM events WHERE type IN ('app_open', 'reading_start')")).toHaveLength(0);
  });

  it('a launch after a seal starts on Read with the day already sealed and no stale route', async () => {
    const { db, log, text } = setup();
    meta.set(db, 'current_book', 'ruth');
    meta.set(db, 'current_chapter', '1');
    meta.set(db, 'current_sitting', '0');
    meta.set(db, 'book_started_local_date', DAY);
    await useSession.getState().load(db, log, text, DAY);
    await useSession.getState().seal(db, log, text, DAY);
    await useSession.getState().load(db, log, text, DAY); // the next launch, same day
    expect(useSession.getState().sealedToday).toBe(true);
    const s = initialNav(DAY);
    expect(s.tab).toBe('read');
    expect(s.sheet).toBeNull();
    expect(s.callers).toEqual({ read: null, memory: null, pray: null, library: null });
  });
});

describe('navigation — the Memory badge agrees with Memory', () => {
  const counts = { new: 1, learning: 1, review: 1 };

  it('counts what Memory counts as due, and only once reviews are ready', () => {
    expect(dueTotal(counts)).toBe(3);
    expect(dueBadge('ready', counts)).toBe(3);
    expect(dueBadge('ready', { new: 0, learning: 0, review: 0 })).toBeUndefined(); // never a zero
    expect(dueBadge('pending', counts)).toBeUndefined(); // getting ready: no count that disagrees
    expect(dueBadge('failed', counts)).toBeUndefined();
  });
});

// interface-audit S15 — Settings is one index and one page at a time, inside
// the gear's one modal. Pure reducer tests; test/ui-contracts.test.ts checks
// that every page is rendered.
function settings(state: SettingsNav, ...actions: SettingsAction[]): SettingsNav {
  return actions.reduce(reduceSettings, state);
}

describe('navigation — Settings (interface-audit S15)', () => {
  it('opens on the index; a row opens its page; Back returns focus to that row, then closes', () => {
    const index = settings(closedSettings, { type: 'show' });
    expect(index).toMatchObject({ open: true, page: null, dirty: false, confirm: null });
    const page = settings(index, { type: 'open', page: 'backup' });
    expect(page.page).toBe('backup');
    expect(page.focus).toBe('heading');
    const back = settings(page, { type: 'back' });
    expect(back).toMatchObject({ open: true, page: null, focus: 'settings:backup' });
    expect(settings(back, { type: 'back' })).toEqual(closedSettings);
    // Close from a page closes the whole sheet, and the next open starts on the index.
    expect(settings(page, { type: 'close' })).toEqual(closedSettings);
    expect(settings(page, { type: 'close' }, { type: 'show' }).page).toBeNull();
  });

  it('a dirty page holds Back and Close until the reader chooses', () => {
    const dirty = settings(closedSettings, { type: 'show' }, { type: 'open', page: 'reminder' }, { type: 'dirty', dirty: true });
    const asking = settings(dirty, { type: 'back' });
    expect(asking).toMatchObject({ page: 'reminder', dirty: true, confirm: 'back' });
    // No other page opens over the draft.
    expect(settings(asking, { type: 'open', page: 'backup' }).page).toBe('reminder');
    // Keep editing stays put with the draft.
    expect(settings(asking, { type: 'stay' })).toMatchObject({ page: 'reminder', dirty: true, confirm: null });
    // Discard on Back returns to the row; Discard on Close closes.
    expect(settings(asking, { type: 'discard' })).toMatchObject({ page: null, dirty: false, confirm: null, focus: 'settings:reminder' });
    const closing = settings(dirty, { type: 'close' });
    expect(closing.confirm).toBe('close');
    expect(settings(closing, { type: 'discard' })).toEqual(closedSettings);
    // A draft saved or emptied releases the hold without a prompt.
    expect(settings(dirty, { type: 'dirty', dirty: false }, { type: 'back' }).page).toBeNull();
  });

  it('after a provider change, Settings returns to the Translation row with no draft held', () => {
    const editing = settings(closedSettings, { type: 'show' }, { type: 'open', page: 'translation' }, { type: 'dirty', dirty: true });
    expect(settings(editing, { type: 'changed' })).toMatchObject({ open: true, page: null, dirty: false, confirm: null, focus: 'settings:translation' });
    // A change reported on the index is a no-op.
    const index = settings(closedSettings, { type: 'show' });
    expect(settings(index, { type: 'changed' })).toBe(index);
  });

  it('opens straight at a page (the Memory passphrase guidance opens Safekeeping)', () => {
    const s = settings(closedSettings, { type: 'show', page: 'backup' });
    expect(s).toMatchObject({ open: true, page: 'backup', focus: 'heading' });
    expect(settings(s, { type: 'back' })).toMatchObject({ open: true, page: null, focus: 'settings:backup' });
  });

  it('ignores non-string page values on show so an event passed to onPress opens the index', () => {
    const s = settings(closedSettings, { type: 'show', page: {} as never });
    expect(s).toMatchObject({ open: true, page: null, focus: 'heading' });
  });

  it('names every destination once', () => {
    expect(new Set(SETTINGS_PAGES).size).toBe(SETTINGS_PAGES.length);
    for (const page of ['reminder', 'translation', 'length', 'sealGesture', 'backup', 'reset', 'updates', 'sources', 'origin', 'support']) {
      expect(SETTINGS_PAGES, page).toContain(page);
    }
    // end-of-book S03: Suggested batch size ('memory') is retired.
    for (const retired of ['seal', 'partner', 'adaptive', 'memory']) {
      expect(SETTINGS_PAGES, retired).not.toContain(retired);
    }
  });
});

describe('navigation — restore lockout (interface-audit S15)', () => {
  it('after a restore replaces the data, nothing routes and Back is held until a clean reload', () => {
    const live = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: 0 });
    const locked = run(live, { type: 'restored' });
    expect(locked.locked).toBe(true);
    expect(locked.sheet).toBeNull();
    expect(locked.review).toBeNull();
    expect(locked.dirty).toBe(false);
    for (const a of [
      { type: 'tab', tab: 'read' },
      { type: 'push', frame: { key: 'search' }, generation: 0 },
      { type: 'replace', frame: { key: 'book', id: 'jonah' }, generation: 0 },
      { type: 'sheet', sheet: { key: 'chapter', id: '2026-07-14' }, caller: 'x', generation: 0 },
      { type: 'review', open: true },
      { type: 'dirty', dirty: true },
      { type: 'day', day: '2026-07-15' },
      { type: 'back' },
    ] as NavAction[]) {
      expect(reduceRoute(locked, a), a.type).toBe(locked);
    }
    // Held, not handed to the system: leaving would reopen on stale stores.
    expect(onBack(locked)).toEqual({ state: locked, handled: true });
    expect(initialNav(DAY).locked).toBe(false);
  });
});

// tapestry-art S13 — My tapestries: the journal (or Library) lands on the
// Library's Tapestries section, optionally with one piece enlarged. No new
// top-level tab; the Library keeps one stack and its usual Back rules.
describe('navigation — My tapestries (tapestry-art S13)', () => {
  it('from the journal: the Library opens on its Tapestries section, and Back returns to Read', () => {
    const s = run(initialNav(DAY), { type: 'tapestries', generation: 0 });
    expect(s.tab).toBe('library');
    expect(s.callers.library).toBe('read');
    expect(s.stacks.library).toEqual([{ key: 'library' }]);
    expect(s.section).toEqual({ section: 'tapestries', seq: 1, generation: 0, piece: null });
    expect(s.focus).toBe('pane:library');
    expect(s.stacks.read).toEqual([{ key: 'read' }]);
    const r = onBack(s);
    expect(r.handled).toBe(true);
    expect(r.state.tab).toBe('read');
    expect(Object.keys(s.stacks).sort()).toEqual(['library', 'memory', 'pray', 'read']);
  });

  it('enlarging the journal’s cloth opens that piece; Back returns to Read where the reader was (check2 item 2)', () => {
    // The reader is mid-journal on Read (its stack and anchor), with Library left on a book page.
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'anchor', anchor: 'book:ruth' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: 0 }, { type: 'tab', tab: 'read' }, { type: 'anchor', anchor: 'journal' });
    const libraryBefore = s.stacks.library;
    const readBefore = s.stacks.read;
    const callerBefore = s.callers.library;
    s = run(s, { type: 'tapestries', piece: 'james:0', generation: 0 });
    expect(s.tab).toBe('library');
    expect(s.stacks.library.map((f) => [f.key, f.id])).toEqual([['library', undefined], ['tapestry', 'james:0']]);
    expect(s.section?.piece).toBe('james:0');
    expect(s.focus).toBe('heading');
    // On-screen Back and system Back share onBack: both go straight back to Read, not to Library › Tapestries.
    const r = onBack(s);
    expect(r.handled).toBe(true);
    expect(r.state.tab).toBe('read');
    expect(r.state.stacks.read).toBe(readBefore);
    expect(r.state.stacks.read[0].anchor).toBe('journal');
    expect(r.state.focus).toBe('pane:read');
    // The Library gets back the stack and caller it had before the journal asked.
    expect(r.state.stacks.library).toEqual(libraryBefore);
    expect(r.state.callers.library).toBe(callerBefore);
    expect(run(s, { type: 'back' }).tab).toBe('read');
  });

  it('S14: the way back to the journal lapses once the reader leaves the Library', () => {
    // journal → enlarge → Memory → Library: the Library as it was before the enlarge (re-review L3), no way back to Read.
    let s = run(initialNav(DAY), { type: 'tapestries', piece: 'james:0', generation: 0 });
    s = run(s, { type: 'tab', tab: 'memory' }, { type: 'tab', tab: 'library' });
    expect(s.stacks.library.some((f) => f.from)).toBe(false);
    expect(s.stacks.library).toEqual([{ key: 'library' }]);
    // The Library's root returns to its caller, Memory, not Read.
    const r = onBack(s);
    expect(r.state.tab).toBe('memory');
    // Leaving straight for Read and coming back is the same.
    const t = run(initialNav(DAY), { type: 'tapestries', piece: 'james:0', generation: 0 }, { type: 'tab', tab: 'read' }, { type: 'tab', tab: 'library' });
    expect(t.stacks.library).toEqual([{ key: 'library' }]);
    expect(JSON.stringify(t.stacks)).not.toMatch(/"from"/);
  });

  it('S14 re-review L3: leaving an enlarge from the journal by a tab gives the Library back its earlier stack', () => {
    // The reader left the Library on Books › Ruth (from Memory), then enlarged the journal's cloth on Read.
    let s = run(initialNav(DAY), { type: 'tab', tab: 'memory' }, { type: 'tab', tab: 'library' }, { type: 'anchor', anchor: 'book:ruth' });
    s = run(s, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: 0 }, { type: 'tab', tab: 'read' });
    const libraryBefore = s.stacks.library;
    const callerBefore = s.callers.library;
    expect(libraryBefore.map((f) => f.key)).toEqual(['library', 'book']);
    s = run(s, { type: 'tapestries', piece: 'james:0', generation: 0 });
    expect(s.stacks.library.map((f) => f.key)).toEqual(['library', 'tapestry']);
    // Away by the ribbon (to Pray): the Library holds Books › Ruth again, its caller as before.
    const away = run(s, { type: 'tab', tab: 'pray' });
    expect(away.tab).toBe('pray');
    expect(away.stacks.library).toEqual(libraryBefore);
    expect(away.callers.library).toBe(callerBefore);
    expect(away.callers.pray).toBe('library');
    // Back in the Library: Ruth's page, then Back to the shelf where the reader was.
    let back = run(away, { type: 'tab', tab: 'library' });
    expect(back.stacks.library.map((f) => [f.key, f.id])).toEqual([['library', undefined], ['book', 'ruth']]);
    back = onBack(back).state;
    expect([back.tab, back.stacks.library]).toEqual(['library', [libraryBefore[0]]]);
    expect(back.focus).toBe('book:ruth');
    // Read's own stack is untouched throughout.
    expect(away.stacks.read).toEqual(s.stacks.read);
  });

  it('S14 re-review L3: a held Discard out of the enlarged piece restores the Library too; a page past the piece is kept', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: 0 }, { type: 'tab', tab: 'read' });
    const libraryBefore = s.stacks.library;
    s = run(s, { type: 'tapestries', piece: 'james:0', generation: 0 }, { type: 'dirty', dirty: true }, { type: 'tab', tab: 'memory' });
    expect(s.confirm).toBe('discard');
    s = run(s, { type: 'discard' });
    expect(s.tab).toBe('memory');
    expect(s.stacks.library).toEqual(libraryBefore);
    // A page the reader opened over the enlarged piece is where they are: leaving keeps it (no marker).
    let t = run(initialNav(DAY), { type: 'tapestries', piece: 'james:0', generation: 0 }, { type: 'push', frame: { key: 'book', id: 'james' }, generation: 0 });
    t = run(t, { type: 'tab', tab: 'memory' });
    expect(t.stacks.library.map((f) => [f.key, f.id])).toEqual([['library', undefined], ['tapestry', 'james:0'], ['book', 'james']]);
    expect(t.stacks.library.some((f) => f.from)).toBe(false);
  });

  it('S14: repeated enlarge-from-journal cycles never nest saved Library stacks', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: 0 }, { type: 'tab', tab: 'read' });
    const libraryBefore = s.stacks.library;
    for (let i = 0; i < 3; i++) {
      s = run(s, { type: 'tapestries', piece: 'james:0', generation: 0 }, { type: 'tab', tab: 'memory' }, { type: 'tab', tab: 'read' });
    }
    s = run(s, { type: 'tapestries', piece: 'james:0', generation: 0 });
    const top = s.stacks.library[s.stacks.library.length - 1];
    expect(top.from?.tab).toBe('read');
    expect(top.from?.library.some((f) => f.from)).toBe(false);
    expect(JSON.stringify(s.stacks).match(/"from"/g)).toHaveLength(1);
    // Straight Back from this fresh enlarge still returns to Read, the Library as the last visit left it.
    const r = onBack(s);
    expect(r.state.tab).toBe('read');
    expect(r.state.stacks.library.some((f) => f.from)).toBe(false);
    // Each lap gave the Library back its own stack (re-review L3), so Back does too.
    expect(r.state.stacks.library).toEqual(libraryBefore);
    expect(libraryBefore.map((f) => f.key)).toEqual(['library', 'book']);
  });

  it('a piece opened inside the Library still steps back to Library › Tapestries', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'push', frame: { key: 'tapestry', id: 'james:0' }, generation: 0 });
    s = onBack(s).state;
    expect(s.tab).toBe('library');
    expect(s.stacks.library).toEqual([{ key: 'library' }]);
    expect(s.focus).toBe('tapestry:james:0');
    // A request made while already in the Library is a Library page too.
    let t = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'tapestries', piece: 'james:0', generation: 0 });
    expect(t.stacks.library).toEqual([{ key: 'library' }, { key: 'tapestry', id: 'james:0' }]);
    t = onBack(t).state;
    expect(t.tab).toBe('library');
    expect(t.stacks.library).toEqual([{ key: 'library' }]);
  });

  it('direct entry inside the Library: a piece is a page in its stack, and each request is a new one-shot', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = run(s, { type: 'push', frame: { key: 'tapestry', id: 'ecclesiastes:0' }, generation: s.generation });
    expect(s.stacks.library.map((f) => f.key)).toEqual(['library', 'tapestry']);
    const first = run(initialNav(DAY), { type: 'tapestries', generation: 0 });
    const again = run(first, { type: 'tab', tab: 'read' }, { type: 'tapestries', generation: 0 });
    expect(again.section?.seq).toBe(2);
    // The root keeps its anchor (the Books shelf's scroll place); pages over it give way to the section.
    let deep = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'anchor', anchor: 'book:ruth' });
    deep = run(deep, { type: 'push', frame: { key: 'book', id: 'ruth' }, generation: 0 }, { type: 'tab', tab: 'read' });
    deep = run(deep, { type: 'tapestries', generation: 0 });
    expect(deep.stacks.library).toEqual([{ key: 'library', anchor: 'book:ruth' }]);
    expect(deep.callers.library).toBe('read');
  });

  it('a dirty draft holds the request; Discard carries it out, Keep editing drops it', () => {
    const s = run(initialNav(DAY), { type: 'dirty', dirty: true, overlay: true }, { type: 'tapestries', piece: 'james:0', generation: 0 });
    expect(s.tab).toBe('read');
    expect(s.confirm).toBe('discard');
    expect(s.section).toBeNull();
    const kept = run(s, { type: 'stay' });
    expect(kept.tab).toBe('read');
    expect(kept.heldTapestries).toBeNull();
    expect(run(kept, { type: 'dirty', dirty: false }).tab).toBe('read');
    const gone = run(s, { type: 'discard' });
    expect(gone.tab).toBe('library');
    expect(gone.dirty).toBe(false);
    expect(gone.heldTapestries).toBeNull();
    expect(gone.stacks.library.map((f) => [f.key, f.id])).toEqual([['library', undefined], ['tapestry', 'james:0']]);
    expect(onBack(gone).state.tab).toBe('read');
    // A draft saved instead releases the hold, and the request goes nowhere.
    const saved = run(s, { type: 'dirty', dirty: false });
    expect(saved.heldTapestries).toBeNull();
    expect(saved.tab).toBe('read');
  });

  it('a request from an older generation never routes, and a day change discards a pending one', () => {
    const moved = run(initialNav(DAY), { type: 'day', day: '2026-07-15' });
    expect(run(moved, { type: 'tapestries', generation: 0 })).toBe(moved);
    const pending = run(initialNav(DAY), { type: 'tapestries', piece: 'ruth:0', generation: 0 });
    const next = run(pending, { type: 'day', day: '2026-07-15' });
    expect(next.section).toBeNull();
    // The page itself holds an id, not the day: it stays, and re-reads its piece.
    expect(next.stacks.library).toEqual(pending.stacks.library);
    // Locked by a restore: nothing routes.
    const locked = run(pending, { type: 'restored' });
    expect(run(locked, { type: 'tapestries', generation: 0 })).toBe(locked);
  });

  it('keeps Pray’s pages and draft rules: a visit to My tapestries never pops Pray', () => {
    let s = run(initialNav(DAY), { type: 'tab', tab: 'pray' });
    s = run(s, { type: 'push', frame: { key: 'prayers', id: 'all' }, generation: 0 }, { type: 'push', frame: { key: 'prayer', id: 'p1' }, generation: 0 });
    s = run(s, { type: 'tab', tab: 'read' }, { type: 'tapestries', generation: 0 }, { type: 'tab', tab: 'pray' });
    expect(s.stacks.pray).toEqual([{ key: 'pray' }, { key: 'prayers', id: 'all' }, { key: 'prayer', id: 'p1' }]);
    // A dirty Pray form held by the request: Discard pops only the form, then lands on the section.
    s = run(s, { type: 'dirty', dirty: true }, { type: 'tapestries', generation: 0 });
    expect(s.tab).toBe('pray');
    const gone = run(s, { type: 'discard' });
    expect(gone.tab).toBe('library');
    expect(gone.stacks.pray).toEqual([{ key: 'pray' }, { key: 'prayers', id: 'all' }]);
    // The focused review has no ribbon: no route from under it.
    const review = run(initialNav(DAY), { type: 'tab', tab: 'memory' }, { type: 'review', open: true });
    expect(run(review, { type: 'tapestries', generation: 0 })).toBe(review);
  });
});

// memory-reminders S02 — a tapped notification's one pending target, stepped
// the way EditionRoot steps it: Settings closes first, the review is left by
// its own exit, the tab guard asks over a draft, and a restore drops it.
describe('navigation — a tapped notification routes', () => {
  /** EditionRoot's loop, with Settings already gone and the review left as Memory's Back leaves it. */
  function route(state: NavState, target: 'read' | 'memory'): { state: NavState; steps: string[] } {
    const steps: string[] = [];
    let s = state;
    for (let i = 0; i < 5; i++) {
      const step = routeStep(s, target, false);
      steps.push(step);
      if (step === 'review') {
        s = reduceRoute(s, { type: 'review', open: false });
        continue;
      }
      if (step === 'tab') s = reduceRoute(s, { type: 'tab', tab: target });
      return { state: s, steps };
    }
    throw new Error('never settled');
  }

  it('selects the tab; already there does nothing (a second tab press would reset it)', () => {
    const start = initialNav(DAY);
    expect(route(start, 'memory')).toMatchObject({ steps: ['tab'], state: { tab: 'memory', callers: { memory: 'read' } } });
    // Memory on a page of its own: left as it is.
    const deep = run(initialNav(DAY), { type: 'tab', tab: 'library' }, { type: 'push', frame: { key: 'book', id: 'genesis' }, generation: 0 });
    const r = route(deep, 'memory');
    expect(r.steps).toEqual(['tab']);
    const already = route(r.state, 'memory');
    expect(already.steps).toEqual(['done']);
    expect(already.state).toBe(r.state);
    // Read with its stack kept.
    expect(route(run(initialNav(DAY), { type: 'tab', tab: 'memory' }), 'read').state.tab).toBe('read');
  });

  it('a routed tab over an unsaved draft asks before leaving; Discard goes there, Keep editing stays', () => {
    const drafting = run(initialNav(DAY), { type: 'dirty', dirty: true, overlay: true });
    const asked = route(drafting, 'memory').state;
    expect(asked).toMatchObject({ tab: 'read', confirm: 'discard', held: 'memory', dirty: true });
    expect(reduceRoute(asked, { type: 'discard' })).toMatchObject({ tab: 'memory', dirty: false, confirm: null });
    expect(reduceRoute(asked, { type: 'stay' })).toMatchObject({ tab: 'read', dirty: true, confirm: null });
  });

  it('Read from a focused review: the review is left first, then Read shows', () => {
    const reviewing = run(initialNav(DAY), { type: 'tab', tab: 'memory' }, { type: 'review', open: true });
    // The reducer alone ignores a tab under the review.
    expect(reduceRoute(reviewing, { type: 'tab', tab: 'read' })).toBe(reviewing);
    const r = route(reviewing, 'read');
    expect(r.steps).toEqual(['review', 'tab']);
    expect(r.state).toMatchObject({ tab: 'read', review: null });
    // Memory during its own review: already there.
    expect(route(reviewing, 'memory')).toMatchObject({ steps: ['done'], state: reviewing });
  });

  it('Settings showing waits; a restore lock drops the target', () => {
    const start = initialNav(DAY);
    expect(routeStep(start, 'memory', true)).toBe('settings');
    // Already there, Settings still closes first so the tab shows.
    expect(routeStep(start, 'read', true)).toBe('settings');
    const locked = reduceRoute(start, { type: 'restored' });
    expect(routeStep(locked, 'memory', false)).toBe('drop');
    expect(routeStep(locked, 'memory', true)).toBe('drop');
  });
});
