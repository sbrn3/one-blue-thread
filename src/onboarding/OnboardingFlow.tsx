import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import type { Services } from '../services';
import { releaseSplash } from '../startup/splash';
import { initialiseReading, type FirstReadingChoice } from './initialise';
import { BookListScreen, FirstReadingScreen } from './screens/BooksScreen';
import { PremiseScreen } from './screens/PremiseScreen';
import { EMPTY_DRAFT, type OnboardingDraft } from './types';

interface OnboardingFlowProps {
  services: Services;
  onDone: () => void;
}

type Step = 'title' | 'book' | 'chapter';

const PREVIOUS: Record<Exclude<Step, 'title'>, Step> = { book: 'title', chapter: 'book' };

/** The title page's "Try Psalm 23": the first reading with nothing to choose. */
const SAMPLE: FirstReadingChoice = { book: 'psalms', chapter: 23, nextBook: null };

/**
 * interface-audit S16, edition-fidelity F3 — the first reading: the title
 * page, choose a book (a tap or a reference leads straight on), then the
 * first reading with its starting chapter, opened in the bundled WEB. "Try
 * Psalm 23" on the title page opens Psalm 23 at once. Back returns a step and
 * keeps the draft and the typed query. Nothing is written until Open, and then
 * only by initialiseReading, in one transaction once the chapter loads.
 * Routine, reminder, translation, partner and backup are set up later in
 * Settings, so first run never asks for a permission or saves a value the
 * reader did not choose.
 */
export function OnboardingFlow({ services, onDone }: OnboardingFlowProps) {
  useEffect(() => releaseSplash(), []); // first run has no launch weave
  const [step, setStep] = useState<Step>('title');
  const [draft, setDraft] = useState<OnboardingDraft>(EMPTY_DRAFT);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const opening = useRef(false);

  const back = () => {
    if (step === 'title') return false;
    setError(null);
    setStep(PREVIOUS[step]);
    return true;
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  });

  const open = (choice: FirstReadingChoice) => {
    if (opening.current) return; // a second tap while the first is still finishing
    opening.current = true;
    const result = initialiseReading({ db: services.db, log: services.log }, choice);
    if (!result.ok) {
      opening.current = false;
      setError(result.message);
      return;
    }
    onDone();
  };

  switch (step) {
    case 'title':
      return (
        <PremiseScreen
          onNext={() => {
            setError(null);
            setStep('book');
          }}
          onSample={() => open(SAMPLE)}
          error={error}
        />
      );

    case 'book':
      return (
        <BookListScreen
          query={query}
          onQuery={setQuery}
          onPick={(book, chapter) => {
            setError(null);
            setDraft((d) => ({ ...d, book, chapter, nextBook: d.nextBook === book ? null : d.nextBook }));
            setStep('chapter');
          }}
          onBack={back}
        />
      );

    case 'chapter':
      if (!draft.book) return null;
      return (
        <FirstReadingScreen
          book={draft.book}
          chapter={draft.chapter}
          translation={draft.translation}
          onChapter={(chapter) => {
            setError(null);
            setDraft((d) => ({ ...d, chapter }));
          }}
          onTranslation={(translation) => {
            setError(null);
            setDraft((d) => ({ ...d, translation }));
          }}
          onOpen={() =>
            open({
              book: draft.book,
              chapter: draft.chapter,
              nextBook: draft.nextBook,
              translation: draft.translation,
            })
          }
          onBack={back}
          error={error}
        />
      );
  }
}
