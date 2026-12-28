import { describe, expect, it } from 'vitest';
import { BundledStudyProvider, cueTerms } from '../src/study/provider';
import type { DictionaryIndexEntry, StudyResource } from '../src/study/types';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB = require('../assets/bible/web.json') as {
  books: Record<string, Array<Array<{ v: number; t: string }>>>;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const rawDictIndex = require('../assets/tyndale/dictionary-index.json') as unknown;
const bundledIndex = (
  Array.isArray(rawDictIndex) ? rawDictIndex : (rawDictIndex as { entries: unknown[] }).entries
) as DictionaryIndexEntry[];

const resources: StudyResource[] = [
  { id:'wide', type:'StudyNote', title:'Wide', content:[{t:'p',c:['Wide note']}], sourceOrder:0, refs:[{book:'philippians',startChapter:1,startVerse:1,endChapter:1,endVerse:11}] },
  { id:'exact', type:'StudyNote', title:'Exact', content:[{t:'p',c:['Exact note']}], sourceOrder:1, refs:[{book:'philippians',startChapter:1,startVerse:3,endChapter:1,endVerse:3}] },
  { id:'theme', type:'ThemeNote', title:'Prayer', content:[{t:'p',c:['Theme']}], sourceOrder:2, refs:[{book:'philippians',startChapter:1,startVerse:3,endChapter:1,endVerse:11}] },
];
const index: DictionaryIndexEntry[] = [
  { id:'Prayer', title:'Prayer', aliases:['Prayer'], normalized:'prayer', normalizedAliases:['prayer'], letter:'P' },
  { id:'PrayerOfJesus', title:'Prayer of Jesus', aliases:['Prayer of Jesus'], normalized:'prayer of jesus', normalizedAliases:['prayer of jesus'], letter:'P' },
];
const provider = new BundledStudyProvider({ studyLoader:() => resources, dictionaryLoader:() => [], index });

describe('BundledStudyProvider', () => {
  it('orders exact notes before wider notes and typed resources', () => {
    expect(provider.resourcesForVerse({book:'philippians',chapter:1,verse:3}).map((x) => x.id)).toEqual(['exact','wide','theme']);
  });

  it('ranks dictionary title and alias matches deterministically', () => {
    expect(provider.search('prayer').map((x) => x.id)).toEqual(['Prayer','PrayerOfJesus']);
  });

  it('finds longest exact cue phrases once and caps the sitting', () => {
    const terms = cueTerms([{book:'philippians',chapter:1,verse:3,text:'Prayer of Jesus and prayer bring joy.'}], index, 4);
    expect(terms).toEqual([
      { articleId:'PrayerOfJesus', title:'Prayer of Jesus', verse:3, start:0, end:15 },
      { articleId:'Prayer', title:'Prayer', verse:3, start:20, end:26 },
    ]);
  });

  it('matches normalized Unicode text while returning original string offsets', () => {
    const unicodeIndex=[{id:'EliesHope',title:'Elies Hope',aliases:["Elie's Hope"],normalized:'elies hope',normalizedAliases:['elies hope'],letter:'E'}];
    expect(cueTerms([{book:'x',chapter:1,verse:1,text:'Élie’s Hope remains.'}],unicodeIndex)).toEqual([
      {articleId:'EliesHope',title:'Elies Hope',verse:1,start:0,end:11},
    ]);
  });

  it('cues Lord, Pharisees, Jesus and John, Gospel of on John 4:1 and never "the"', () => {
    const john4v1 = { book: 'john', chapter: 4, verse: 1, text: WEB.books.john[3][0].t };
    const cues = cueTerms([john4v1], bundledIndex, 4);
    expect(cues.map((c) => c.title)).toEqual(['Lord', 'Pharisees', 'Jesus', 'John, Gospel of']);
  });

  it('never cues "the" on John 4:43, still cues "Way, the" by "way", and keeps search("the") untouched', () => {
    const john4v43 = { book: 'john', chapter: 4, verse: 43, text: WEB.books.john[3][42].t };
    const v43Cues = cueTerms([john4v43], bundledIndex, 4);
    expect(v43Cues.every((c) => john4v43.text.slice(c.start, c.end).toLowerCase() !== 'the')).toBe(true);

    const wayCues = cueTerms([{ book: 'acts', chapter: 9, verse: 2, text: 'belonged to the Way' }], bundledIndex, 4);
    expect(wayCues.map((c) => c.title)).toEqual(['Way, the']);

    const bundledProvider = new BundledStudyProvider({ studyLoader: () => [], dictionaryLoader: () => [], index: bundledIndex });
    expect(bundledProvider.search('the').some((e) => e.normalizedAliases.includes('the'))).toBe(true);
  });

  it('prefers an entry whose normalized title equals the matched word over an earlier alias match', () => {
    const tieIndex: DictionaryIndexEntry[] = [
      { id: 'BenSirachJesus', title: 'Ben Sirach*, Jesus', aliases: ['Ben Sirach, Jesus', 'Jesus'], normalized: 'ben sirach jesus', normalizedAliases: ['ben sirach jesus', 'jesus'], letter: 'B' },
      { id: 'Jesus', title: 'Jesus', aliases: ['Jesus'], normalized: 'jesus', normalizedAliases: ['jesus'], letter: 'J' },
    ];
    expect(cueTerms([{ book: 'john', chapter: 4, verse: 2, text: 'Jesus himself' }], tieIndex, 4).map((c) => c.articleId)).toEqual(['Jesus']);
  });

  it('ownNoteVerses returns only span-0 StudyNote refs, honours lookupRefs, and caches per chapter', () => {
    let loads = 0;
    const noteResources: StudyResource[] = [
      { id: 'range', type: 'StudyNote', title: 'Range', content: [], sourceOrder: 0, refs: [{ book: 'john', startChapter: 4, startVerse: 1, endChapter: 4, endVerse: 6 }] },
      { id: 'own2', type: 'StudyNote', title: 'Own 2', content: [], sourceOrder: 1, refs: [{ book: 'john', startChapter: 4, startVerse: 2, endChapter: 4, endVerse: 2 }] },
      { id: 'theme3', type: 'ThemeNote', title: 'Theme 3', content: [], sourceOrder: 2, refs: [{ book: 'john', startChapter: 4, startVerse: 3, endChapter: 4, endVerse: 3 }] },
      {
        id: 'versified',
        type: 'StudyNote',
        title: 'Versified',
        content: [],
        sourceOrder: 3,
        refs: [{ book: 'john', startChapter: 4, startVerse: 4, endChapter: 4, endVerse: 4 }],
        lookupRefs: [{ book: 'john', startChapter: 4, startVerse: 7, endChapter: 4, endVerse: 7 }],
      },
      { id: 'otherCh', type: 'StudyNote', title: 'Ch 5', content: [], sourceOrder: 4, refs: [{ book: 'john', startChapter: 5, startVerse: 1, endChapter: 5, endVerse: 1 }] },
    ];
    const p = new BundledStudyProvider({
      studyLoader: () => {
        loads += 1;
        return noteResources;
      },
      dictionaryLoader: () => [],
      index: [],
    });
    const first = p.ownNoteVerses('john', 4);
    expect([...first].sort((a, b) => a - b)).toEqual([2, 7]);
    expect(p.ownNoteVerses('john', 4)).toBe(first);
    expect(loads).toBe(1);
    expect([...p.ownNoteVerses('john', 5)]).toEqual([1]);
  });
});
