import { createContext, useContext } from 'react';

/**
 * seal-flow S03 — whether the page this control sits on may take keyboard focus.
 * Android has no prop that blocks a whole subtree from keyboard (Tab / D-pad) focus
 * (importantForAccessibility only hides it from TalkBack), so a page kept mounted
 * off screen provides false and its Pressables set focusable from it.
 */
export const PaneFocus = createContext(true);

export function usePaneFocusable(): boolean {
  return useContext(PaneFocus);
}
