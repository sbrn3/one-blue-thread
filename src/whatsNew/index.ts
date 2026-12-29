/**
 * "What's new" release notes, bundled in the binary. The native version is
 * always 1.0.0 and BUILD_SHA changes every build, so this list — keyed by
 * release tag — is the only version source the card needs.
 *
 * Newest first. A tag that changes anything a reader can notice adds one
 * entry: 1–3 plain operational lines, each ≤120 characters (AGENTS.md).
 */

export interface Release {
  /** The release tag, `vX.Y.Z`. */
  id: string;
  lines: string[];
}

export const RELEASES: readonly Release[] = [
  {
    id: 'v0.14.19',
    lines: [
      'Changing phone text size, display size or TalkBack while reading no longer interrupts the app with an error.',
      'Daily reminders and memory-card reminders now resume on the next launch after Force stop.',
      "Sealing today's reading moves into the journal more smoothly.",
    ],
  },
  {
    id: 'v0.14.18',
    lines: [
      'Tap a verse and its study note opens over the page, then follows you as you read.',
      'Small marks show which verses have a note. Aa now holds every reading option.',
      'Library chapters have the same notes.',
    ],
  },
  {
    id: 'v0.14.16',
    lines: ['When you finish a book, Thread asks what to read next, with a few suggestions.', 'Nothing opens until you choose. The closing screen is simpler too.'],
  },
  {
    id: 'v0.14.14',
    lines: ["When cards you're learning come back in a few minutes, you'll get one quiet notification.", 'Your daily reminder now mentions memory cards that are ready.'],
  },
  {
    id: 'v0.14.13',
    lines: ['Hold to seal and follow the swallow, or choose two taps in Settings › Reading.', 'After you seal, the journal opens right inside Read.'],
  },
  {
    id: 'v0.14.12',
    lines: ['Pages now slide as you move between them, and buttons show when you press them.', 'While the app opens, the swallow carries the loading.'],
  },
  {
    id: 'v0.14.11',
    lines: ["Switch books from a book's page in the Library, or from Settings › Change book."],
  },
  {
    id: 'v0.14.10',
    lines: ["Add to Memory now takes one tap, with Undo if you didn't mean it."],
  },
  {
    id: 'v0.14.9',
    lines: ['Later is now part of Bookmarks: the verse menu has one Save bookmark.', 'Everything you saved for later is in Library › Saved.'],
  },
  {
    id: 'v0.14.8',
    lines: [
      'Each book you read now becomes a woven tapestry: a band for each chapter, plain linen for days away.',
      'After you seal, you can choose a verse picture to weave in, or skip it.',
      'See your finished pieces in Library › Tapestries.',
    ],
  },
  {
    id: 'v0.14.7',
    lines: ['Prayer points can now repeat on the days you choose, like Sundays or weekdays.'],
  },
  {
    id: 'v0.14.6',
    lines: ['Look for the swallow carrying a blue thread on your home screen.'],
  },
  {
    id: 'v0.14.5',
    lines: ["After an update, what changed now appears once when you open the app; every note stays in Settings › What's new."],
  },
  {
    id: 'v0.14.4',
    lines: ['Chapters and book introductions opened from the Library now follow Night and the other reading lights.'],
  },
  {
    id: 'v0.14.3',
    lines: [
      'A new Pray tab keeps your prayer points: one line each, every morning, for a while, up to a date or monthly.',
      'Prayer points are in your backups and recovery snapshots, and Erase and start over removes them.',
      'Encrypted backups and snapshots now restore on Android; before, they failed with an error.',
    ],
  },
  {
    id: 'v0.14.2',
    lines: [
      'Settings opens as a full page with a back arrow and an icon on every row.',
      'After you seal, the Reading journal shows your woven sky; dictionary words are tinted, not underlined.',
      'Memory card pages, the review rating bar and the dictionary now match the edition.',
    ],
  },
  {
    id: 'v0.14.1',
    lines: [
      'Night light now colours every tab, the tab bar, Library, Memory, Settings and sheets.',
      'Psalm 23 and chapter openings show the drop cap; the left rail and floating gear are gone.',
      'Settings opens from each tab header and now holds Suggested batch size; Memory adds the due band.',
    ],
  },
  {
    id: 'v0.14.0',
    lines: [
      'Choose your sitting length in Settings → Reading: short, standard, long or the whole chapter.',
      "Your reminder is now a time you set, and it fires only if you haven't read.",
      'The research experiments, check-ins and the next-day probe are gone.',
    ],
  },
  {
    id: 'v0.13.2',
    lines: [
      'Titles, buttons and labels now use the illustrated edition’s own fonts and shapes.',
      'Start from any book or reference, such as Mark 4:39, or try Psalm 23 straight away.',
      'Study notes open as a page, and each book in the Library has its own cover.',
    ],
  },
  {
    id: 'v0.13.0',
    lines: [
      'Three tabs: Read, Memory and Library. The reader reopens at the line you left.',
      'Memory schedules reviews with FSRS: rate each one Again, Hard, Good or Easy.',
      'Your earlier copy is kept under Settings › Safekeeping as "Before the illustrated edition".',
    ],
  },
  {
    id: 'v0.12.0',
    lines: [
      "The app opens on linen, without the white screen, and today's reading is ready in about two seconds.",
      'Holding to seal pulls the line taut as soon as you touch it, and seals before you let go.',
      'Sheets slide in and out, and tapping a verse opens its notes straight away.',
    ],
  },
  {
    id: 'v0.11.0',
    lines: [
      "A new book opens with a link to BibleProject's video overview, and it comes back when you finish.",
      "After you seal, you can keep one line about the day — a headnote. It's optional.",
      'Finishing a book shows its contents, your headnotes in chapter order. Reading history keeps them.',
    ],
  },
  {
    id: 'v0.10.0',
    lines: [
      'After an update, a short note like this one says what changed.',
      "Every note stays in the knot, under More › About › What's new.",
    ],
  },
];

/** `meta` key holding the newest release id the reader has dismissed or was onboarded at. */
export const WHATS_NEW_SEEN_KEY = 'whats_new_seen';

export function latestReleaseId(releases: readonly Release[]): string | null {
  return releases[0]?.id ?? null;
}

/**
 * The releases the reader hasn't seen, newest first. No marker means the
 * reader upgraded from a build before this feature (onboarding sets it), so
 * they get the newest note only, not a backlog; an unknown marker is treated
 * the same way.
 */
export function unseenReleases(releases: readonly Release[], seenId: string | null): Release[] {
  if (releases.length === 0) return [];
  const seenAt = seenId === null ? -1 : releases.findIndex((r) => r.id === seenId);
  if (seenAt === -1) return [releases[0]];
  return releases.slice(0, seenAt);
}
