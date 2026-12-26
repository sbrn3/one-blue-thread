import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef } from 'react';
import { showInApp, tapDecision, tapKey } from '../notify/cards';
import type { Tab } from '../state/navigation';

/**
 * memory-reminders S02 — a tapped notification opens its tab.
 *
 * - In the app, only the short wait shows, and only while Memory is not on
 *   screen (`showInApp`): banner and list, no sound or badge.
 * - A tap that launched the app (`getLastNotificationResponse` on mount) and a
 *   tap while it runs (the listener) are handed to the root once each, by the
 *   notification's identifier and delivery time (`tapDecision`); only the
 *   default action (the tap itself) routes. The key handed over is kept by the
 *   caller across JS reloads, because Android replays a launch's response to
 *   every new listener for the life of the process.
 * - The response is held until the root has routed or refused the tab, which
 *   then calls `settle(key)`: that clears it, so a later launch doesn't route
 *   again. A response that routes nowhere is cleared at once.
 */
export function useNotificationRoutes({
  onRoute,
  memoryVisible,
  handled,
}: {
  /** The root takes the tab as its one pending target. */
  onRoute: (tab: Tab, key: string) => void;
  /** Whether Memory is on screen now, read when a notification arrives. */
  memoryVisible: () => boolean;
  /** The last tap handed over, kept across JS reloads (EditionRoot: a meta key). */
  handled: { get: () => string | null; set: (key: string) => void };
}): { settle: (key: string) => void } {
  const routeRef = useRef(onRoute);
  routeRef.current = onRoute;
  const visibleRef = useRef(memoryVisible);
  visibleRef.current = memoryVisible;
  const handledRef = useRef(handled);
  handledRef.current = handled;

  // Clears only the response that was routed: a newer tap stays for its own settle.
  const settle = useCallback((key: string) => {
    const last = Notifications.getLastNotificationResponse();
    if (last && tapKey(last) === key) Notifications.clearLastNotificationResponse();
  }, []);

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const show = showInApp(notification.request.identifier, visibleRef.current());
        return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: false };
      },
    });

    const take = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const decision = tapDecision(response, Notifications.DEFAULT_ACTION_IDENTIFIER, handledRef.current.get());
      if (decision.kind === 'skip') return;
      handledRef.current.set(decision.key);
      if (decision.kind === 'refuse') {
        settle(decision.key); // routes nowhere
        return;
      }
      routeRef.current(decision.tab, decision.key); // the root settles it once routed or refused
    };

    take(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(take);
    return () => {
      sub.remove();
      Notifications.setNotificationHandler(null);
    };
  }, [settle]);

  return { settle };
}
