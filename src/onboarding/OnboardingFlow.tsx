import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import type { Services } from '../services';
import { releaseSplash } from '../startup/splash';
import { initialiseReading } from './initialise';
import { BooksScreen } from './screens/BooksScreen';
import { PremiseScreen } from './screens/PremiseScreen';
import { EMPTY_DRAFT, type OnboardingDraft } from './types';

interface OnboardingFlowProps {
  services: Services;
  onDone: () => void;
}

type Step = 'title' | 'book' | 'chapter';

const PREVIOUS: Record<Exclude<Step, 'title'>, Step> = { book: 'title', chapter: 'book' };

/**
 * interface-audit S16 — the first reading: title page, choose a book, choose
 * its chapter, open it in the bundled WEB. Back returns a step and keeps the
 * draft. Nothing is written until Open, and then only by initialiseReading,
 * in one transaction once the chapter loads. Routine, reminder, translation,
 * partner and backup are set up later in Settings, so first run never asks for
 * a permission or saves a value the reader did not choose.
 */
export function OnboardingFlow({ services, onDone }: OnboardingFlowProps) {
  useEffect(() => releaseSplash(), []); // first run has no launch weave
  const [step, setStep] = useState<Step>('title');
  const [draft, setDraft] = useState<OnboardingDraft>(EMPTY_DRAFT);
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

  const open = () => {
    if (opening.current) return; // a second tap while the first is still finishing
    opening.current = true;
    const result = initialiseReading(
      { db: services.db, log: services.log },
      { book: draft.book, chapter: draft.chapter, nextBook: draft.nextBook },
    );
    if (!result.ok) {
      opening.current = false;
      setError(result.message);
      return;
    }
    onDone();
  };

  switch (step) {
    case 'title':
      return <PremiseScreen onNext={() => setStep('book')} />;

    case 'book':
    case 'chapter':
      return (
        <BooksScreen
          phase={step}
          book={draft.book}
          chapter={draft.chapter}
          onBook={(book) =>
            setDraft((d) => (d.book === book ? d : { ...d, book, chapter: 1, nextBook: d.nextBook === book ? null : d.nextBook }))
          }
          onChapter={(chapter) => {
            setError(null);
            setDraft((d) => ({ ...d, chapter }));
          }}
          onNext={step === 'book' ? () => setStep('chapter') : open}
          onBack={back}
          error={error}
        />
      );
  }
}
