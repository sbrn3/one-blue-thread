// §07 — the text layer is a provider with a single method. Ship with
// the public-domain text bundled (Path B) so the app ALWAYS works;
// the licensed NIV rides on top via API.Bible (Path A) when a key is
// present, with WEB as the offline floor.

export interface Verse {
  book: string;
  chapter: number;
  verse: number;
  text: string;
  /** True when this verse opens a paragraph — sittings never split mid-thought. */
  paragraphStart?: boolean;
}

export interface TextProvider {
  getChapter(book: string, ch: number): Promise<Verse[]>;
  /** Rendered under every chapter if non-null. For NIV this notice is a licence condition, not a nicety. */
  attribution(): string | null;
  /** Translation id of the text this provider serves ('WEB', 'NIV', 'ESV'). Optional so simple fakes stay valid. */
  readonly sourceId?: string;
  /** Self-contained result; providers that can serve from more than one source implement this. */
  resolveChapter?(book: string, ch: number): Promise<ChapterResult>;
}

/** Source id given to a provider that never declared one (simple fakes). Never guessed from preferences. */
export const UNLABELLED_SOURCE = 'unlabelled';

/**
 * One chapter, self-contained: the verses together with the source that
 * actually served them and the notice that must render under them. All
 * three are captured from the same provider in the same request, so a
 * concurrent request can never relabel them. Render `attribution` with
 * these verses; never pair them with another result's notice.
 */
export interface ChapterResult {
  book: string;
  chapter: number;
  verses: Verse[];
  /** Translation id of the provider that served `verses`, e.g. 'NIV', 'ESV', 'WEB'. */
  source: string;
  /** Notice for exactly these verses; null for public-domain text. */
  attribution: string | null;
}

/** Per-chapter provenance without the verses — what a multi-chapter portion carries. */
export type ChapterSource = Pick<ChapterResult, 'chapter' | 'source' | 'attribution'>;

/**
 * Resolve a chapter with its source and notice. Uses the provider's own
 * resolveChapter when it has one; otherwise wraps getChapter and reads the
 * notice as soon as this request settles. An empty response is a failure,
 * never a result.
 */
export async function resolveChapter(text: TextProvider, book: string, ch: number): Promise<ChapterResult> {
  if (text.resolveChapter) return text.resolveChapter(book, ch);
  const verses = await text.getChapter(book, ch);
  const attribution = text.attribution();
  if (verses.length === 0) throw new Error(`No verses for ${book} ${ch}`);
  return { book, chapter: ch, verses, source: text.sourceId ?? UNLABELLED_SOURCE, attribution };
}

export interface PassageOk {
  status: 'ok';
  chapter: ChapterResult;
  /** Only the requested range, all from `chapter.source`. */
  verses: Verse[];
}

/**
 * A range that could not be served whole. `offer`, when present, is the
 * entire range from the offline floor: show it visibly as that
 * translation, never splice it into the licensed text.
 */
export interface PassageUnavailable {
  status: 'incomplete' | 'failed';
  reason: 'empty' | 'hole' | 'error';
  /** Source that served the incomplete chapter; null when nothing was served. */
  source: string | null;
  message: string;
  offer: PassageOk | null;
}

export type PassageResult = PassageOk | PassageUnavailable;

/**
 * One complete verse range from one translation. The range is complete
 * when the serving chapter has verses at or beyond both ends of it; a number
 * skipped inside the chapter is allowed, even at an end of the range,
 * because licensed translations omit some verses by design.
 * `floor` is consulted only to build a whole-range offer.
 */
export async function resolvePassage(
  text: TextProvider,
  book: string,
  ch: number,
  fromVerse: number,
  toVerse: number,
  floor?: TextProvider,
): Promise<PassageResult> {
  const first = await attemptPassage(text, book, ch, fromVerse, toVerse);
  if (first.status === 'ok' || !floor) return first;
  const fallback = await attemptPassage(floor, book, ch, fromVerse, toVerse);
  return { ...first, offer: fallback.status === 'ok' ? fallback : null };
}

async function attemptPassage(
  text: TextProvider,
  book: string,
  ch: number,
  fromVerse: number,
  toVerse: number,
): Promise<PassageResult> {
  let chapter: ChapterResult;
  try {
    chapter = await resolveChapter(text, book, ch);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { status: 'failed', reason: 'error', source: null, message, offer: null };
  }
  const verses = chapter.verses.filter((v) => v.verse >= fromVerse && v.verse <= toVerse);
  const ref = `${book} ${ch}:${fromVerse}-${toVerse}`;
  if (verses.length === 0) {
    return { status: 'incomplete', reason: 'empty', source: chapter.source, message: `No verses in ${ref}`, offer: null };
  }
  // A verse number the chapter skips while holding verses on both sides of
  // it is a deliberate omission (NIV/ESV print no Matthew 17:21). Missing
  // with nothing beyond it, or nothing before it, means truncated text.
  const nums = chapter.verses.map((v) => v.verse);
  const first = Math.min(...nums);
  const last = Math.max(...nums);
  const truncated = fromVerse < first || toVerse > last;
  if (truncated) {
    return { status: 'incomplete', reason: 'hole', source: chapter.source, message: `Incomplete ${ref}`, offer: null };
  }
  return { status: 'ok', chapter, verses };
}

// ── Bundled (Path B) ─────────────────────────────────────────────
// Slim on-disk shape: books.<id> = chapters[][] of { v, t, p? }.
// Generated by scripts/build-bible.mjs into /assets/bible/web.json.

export interface BundledVerse {
  v: number;
  t: string;
  p?: 1;
}

export interface BundledBible {
  translation: string;
  attribution: string | null;
  books: Record<string, BundledVerse[][]>;
}

export class BundledProvider implements TextProvider {
  readonly sourceId: string;

  constructor(private readonly data: BundledBible) {
    this.sourceId = data.translation;
  }

  async getChapter(book: string, ch: number): Promise<Verse[]> {
    const chapters = this.data.books[book];
    const verses = chapters?.[ch - 1];
    if (!verses) throw new Error(`No such chapter: ${book} ${ch}`);
    return verses.map((x) => ({
      book,
      chapter: ch,
      verse: x.v,
      text: x.t,
      ...(x.p ? { paragraphStart: true } : {}),
    }));
  }

  attribution(): string | null {
    return this.data.attribution;
  }

  chapterCount(book: string): number {
    return this.data.books[book]?.length ?? 0;
  }
}

// ── Chained (Path A over Path B) ─────────────────────────────────
// Try providers in order; first success wins. NIV first when a key
// exists, bundled WEB as the floor that cannot fail offline.

/** A provider with the source id it serves, passed explicitly so attribution never depends on inference. */
export interface LabelledProvider {
  id: string;
  provider: TextProvider;
}

export class ChainedProvider implements TextProvider {
  private readonly entries: LabelledProvider[];
  /** Compatibility only, for attribution(). The resolver never reads it. */
  private lastUsed: TextProvider | null = null;

  constructor(providers: Array<TextProvider | LabelledProvider>) {
    if (providers.length === 0) throw new Error('ChainedProvider needs at least one provider');
    this.entries = providers.map((p) =>
      'provider' in p ? p : { id: p.sourceId ?? UNLABELLED_SOURCE, provider: p },
    );
  }

  /** First provider to return a non-empty chapter wins; its id and notice are captured in this same request. */
  async resolveChapter(book: string, ch: number): Promise<ChapterResult> {
    let lastError: unknown;
    for (const { id, provider } of this.entries) {
      try {
        const verses = await provider.getChapter(book, ch);
        const attribution = provider.attribution();
        if (verses.length === 0) throw new Error(`${id} returned no verses for ${book} ${ch}`);
        this.lastUsed = provider;
        return { book, chapter: ch, verses, source: id, attribution };
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError;
  }

  async getChapter(book: string, ch: number): Promise<Verse[]> {
    return (await this.resolveChapter(book, ch)).verses;
  }

  /**
   * Attribution of whichever provider served the most recent chapter.
   * Racy under concurrent requests: prefer resolveChapter(), whose result
   * carries its own notice.
   */
  attribution(): string | null {
    return (this.lastUsed ?? this.entries[this.entries.length - 1].provider).attribution();
  }
}
