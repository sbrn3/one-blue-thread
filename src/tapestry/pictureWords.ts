// tapestry-art S12 — verse pictures for the other books: the frozen v1 word
// map (docs/plans/tapestry-art/word-map.json, reviewed) and the matcher.
//
// A verse proposes a picture only through a concrete word or phrase in its
// bundled WEB text: whole words (a hyphenated word is one word), the reviewed
// literal inflections listed here and nothing else. No substring matches, no
// inference and no ranking of verses. When a verse holds several matches the
// longest phrase wins, then the fixed catalogue order below. A stop phrase is
// a reviewed literal that must never propose a picture (the temple's bronze
// "sea" is a basin): it consumes its words, so the shorter word inside it
// never matches there.
//
// The mapping is a pure function of the frozen bundled WEB text and this
// frozen list, so a saved verse's picture never changes: a translation
// switch, a later release or a later bespoke book (James and Ecclesiastes
// keep their curated lists, choices.ts) never re-maps it. Changing a released
// entry needs a new WORD_MAP_VERSION and a reviewed plan.

import type { DetailSymbol } from './details';

/** Frozen v1 word-map identifier. Never mutate released entries in place. */
export const WORD_MAP_VERSION = 1;

export interface WordEntry {
  readonly symbol: DetailSymbol;
  readonly phrases: readonly string[];
}

const entry = (symbol: DetailSymbol, phrases: readonly string[]): WordEntry => Object.freeze({ symbol, phrases: Object.freeze([...phrases]) });

/**
 * Frozen v1 catalogue order (word-map.json's, the quill and inkwell last).
 * Every association was reviewed before freezing; WORD_DROPS lists the ones
 * removed and why.
 */
export const WORD_MAP_V1: readonly WordEntry[] = Object.freeze([
  entry('waves', ['wave', 'waves', 'sea', 'seas']),
  entry('flowers', ['flower', 'flowers', 'blossom', 'blossoms']),
  entry('crown', []),
  entry('ring', ['gold ring', 'golden ring', 'signet ring']),
  entry('wheat', ['grain', 'wheat', 'barley']),
  entry('boat', ['ship', 'ships', 'boat', 'boats']),
  entry('fire', []),
  entry('songbird', ['sparrow', 'sparrows', 'dove', 'doves']),
  entry('olive', ['olive', 'olives', 'olive tree', 'olive trees']),
  entry('village', ['city', 'cities', 'village', 'villages']),
  entry('mist', ['mist', 'fog']),
  entry('moths', ['moth', 'moths', 'moth-eaten']),
  entry('door', ['door', 'doors', 'doorway']),
  entry('flask', ['flask', 'flasks', 'jar', 'jars', 'oil']),
  entry('rain', ['rain', 'rains', 'rainfall', 'showers']),
  entry('gleam', ['sunrise', 'daybreak', 'dawn']),
  entry('current', ['stream', 'streams', 'river', 'rivers', 'waters']),
  entry('grapes', ['grapes', 'vineyard', 'vineyards', 'grapevine']),
  entry('autumn', ['autumn', 'falling leaves']),
  entry('stones', ['stone', 'stones']),
  entry('wind', ['wind', 'winds', 'breeze']),
  entry('cord', ['cord', 'rope', 'ropes']),
  entry('stars', ['star', 'stars']),
  entry('shadow', []),
  entry('light', ['bright light']),
  entry('rays', ['sun', 'sunlight', 'sunshine']),
  entry('fish', ['fish', 'fishes']),
  entry('birds', ['bird', 'birds', 'fowl']),
  entry('almond', ['almond', 'almonds', 'almond tree', 'almond trees']),
  entry('silver', ['silver cord']),
  entry('pen', ['ink and pen', 'paper and ink', 'writing pen', 'inkhorn']),
]);

/** Reviewed literals that never propose a picture: each consumes its words. */
export const STOP_PHRASES: readonly string[] = Object.freeze(['molten sea', 'bronze sea']);

/** The review: every association dropped from word-map.json before freezing, and why. */
export interface WordDrop {
  readonly symbol: DetailSymbol;
  readonly phrases: readonly string[];
  readonly reason: string;
}
export const WORD_DROPS: readonly WordDrop[] = Object.freeze(([
  { symbol: 'crown', phrases: ['crown', 'crowns'], reason: 'mostly figurative (crown of glory, of life) or the crown of the head' },
  { symbol: 'wheat', phrases: ['harvest'], reason: 'commonly figurative (the harvest is plentiful)' },
  { symbol: 'wheat', phrases: ['sow', 'sows', 'reap'], reason: 'figurative (reap what you sow); a sow is also a pig (2 Peter 2:22)' },
  { symbol: 'fire', phrases: ['fire', 'flame', 'flames'], reason: 'commonly judgement or simile (eyes like a flame of fire, the tongue is a fire)' },
  { symbol: 'mist', phrases: ['vapor'], reason: 'commonly figurative for a short life' },
  { symbol: 'door', phrases: ['house', 'houses'], reason: 'usually a household, dynasty or the temple (house of Israel, house of the LORD)' },
  { symbol: 'stones', phrases: ['rock', 'rocks'], reason: 'commonly a title of God (my rock)' },
  { symbol: 'cord', phrases: ['cords'], reason: 'commonly figurative (the cords of death, of Sheol)' },
  { symbol: 'shadow', phrases: ['shadow', 'shadows', 'shade'], reason: 'commonly figurative (shadow of death, of your wings)' },
  { symbol: 'light', phrases: ['light'], reason: 'commonly figurative (light of the world), and also means not heavy' },
  { symbol: 'waves', phrases: ['molten sea', 'bronze sea'], reason: 'the temple basin, not water: kept as stop phrases' },
] as WordDrop[]).map((d) => Object.freeze({ ...d, phrases: Object.freeze([...d.phrases]) })));

/** A word of a verse: lower case, letters with inner hyphens ("moth-eaten" is one word). */
const WORD = /[a-z]+(?:-[a-z]+)*/g;

interface Token {
  readonly w: string;
  readonly at: number;
  readonly end: number;
}

function tokens(text: string): Token[] {
  const lower = text.toLowerCase();
  const out: Token[] = [];
  for (const m of lower.matchAll(WORD)) out.push({ w: m[0], at: m.index!, end: m.index! + m[0].length });
  return out;
}

interface Phrase {
  readonly words: readonly string[];
  readonly length: number;
  /** Catalogue index; -1 for a stop phrase. */
  readonly rank: number;
  readonly symbol: DetailSymbol | null;
  readonly text: string;
}

/** Every phrase, longest first, then fixed catalogue order (stop phrases before equal-length entries). */
const PHRASES: readonly Phrase[] = Object.freeze(
  [
    ...STOP_PHRASES.map((p) => ({ text: p, rank: -1, symbol: null })),
    ...WORD_MAP_V1.flatMap((e, rank) => e.phrases.map((p) => ({ text: p, rank, symbol: e.symbol }))),
  ]
    .map((p) => ({ ...p, words: p.text.split(' '), length: p.text.length }))
    .sort((a, b) => b.length - a.length || a.rank - b.rank),
);

/** One verse's picture: the winning phrase and its symbol. */
export interface VerseMatch {
  readonly symbol: DetailSymbol;
  readonly phrase: string;
}

/**
 * The picture a verse's own words propose, or null. Phrases are found as
 * whole consecutive words separated only by spaces; longer phrases claim
 * their words first; the winner is the longest phrase, then catalogue order.
 */
export function matchVerse(text: string): VerseMatch | null {
  const toks = tokens(text);
  const taken = new Array<boolean>(toks.length).fill(false);
  let best: Phrase | null = null;
  for (const p of PHRASES) {
    for (let i = 0; i + p.words.length <= toks.length; i++) {
      let ok = true;
      for (let j = 0; j < p.words.length && ok; j++) {
        if (taken[i + j] || toks[i + j].w !== p.words[j]) ok = false;
        else if (j > 0 && !/^ +$/.test(text.slice(toks[i + j - 1].end, toks[i + j].at))) ok = false;
      }
      if (!ok) continue;
      for (let j = 0; j < p.words.length; j++) taken[i + j] = true;
      if (p.symbol && !best) best = p;
    }
  }
  return best && best.symbol ? Object.freeze({ symbol: best.symbol, phrase: best.text }) : null;
}
