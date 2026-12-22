// tapestry-art S09 speed — weave each cloth once.
//
// Weaving a cloth (tapestryCloth) is the slowest pure step in the app, and
// after a seal the same history was woven again and again: by the journal's
// picture, the pick state, every offer's thumbnail, the save check and the
// reload after a pick. A scene is a pure function of the history snapshot and
// the panel's chapter and is never changed once built, so one bounded,
// in-memory cache serves them all. Nothing is ever written anywhere.

import { applyDetailsToScene, type ResolvedDetail } from './details';
import type { Scene, WeaveSnapshot } from './scene';
import { tapestryCloth } from './valley';

/** The most woven scenes kept at once (a replay walks a few histories). */
export const MAX_WOVEN = 8;
const woven = new Map<string, Scene | null>();
const detailed = new WeakMap<Scene, Map<string, Scene>>();

/** The scene for this history on this chapter's panel, woven once and reused (same commands as tapestryCloth). */
export function wovenCloth(snapshot: WeaveSnapshot, chapter = 1): Scene | null {
  // The whole snapshot is the key: anything that could change the drawing changes it.
  const key = JSON.stringify([chapter, snapshot]);
  if (woven.has(key)) {
    const hit = woven.get(key)!;
    woven.delete(key);
    woven.set(key, hit);
    return hit;
  }
  const scene = tapestryCloth(snapshot, chapter);
  woven.set(key, scene);
  while (woven.size > MAX_WOVEN) woven.delete(woven.keys().next().value!);
  return scene;
}

/**
 * The cached cloth with committed details laid on it: the same scene
 * applyDetailsToScene(tapestryCloth(...), details) builds, but the cloth is
 * never rewoven and each detail set is laid once per cloth.
 */
export function wovenWithDetails(
  snapshot: WeaveSnapshot,
  chapter = 1,
  details?: readonly ResolvedDetail[],
): Scene | null {
  const base = wovenCloth(snapshot, chapter);
  if (!base || !details || details.length === 0) return base;
  let byDetails = detailed.get(base);
  if (!byDetails) detailed.set(base, (byDetails = new Map()));
  const key = JSON.stringify(details.map((d) => d.previewKey));
  const hit = byDetails.get(key);
  if (hit) return hit;
  const scene = applyDetailsToScene(base, details);
  byDetails.set(key, scene);
  return scene;
}

/** Forget every woven scene (tests, or memory pressure). */
export function clearWovenCloths(): void {
  woven.clear();
}
