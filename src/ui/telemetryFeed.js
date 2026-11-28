/**
 * Hands the lap lists of the game page to the telemetry windows opened from it.
 * A window reads the feed through `window.opener` and subscribes to it, so the
 * traces are passed as they are, with no copy.
 */

/** Name under which the game page offers its feed on `window`. */
export const FEED_NAME = 'openSlotCarsTelemetry';

export function createTelemetryFeed() {
  const listeners = new Set();
  let state = null;

  /** A window that fails, for example a closed one, must not stop the game. */
  function tell(listener, value) {
    try {
      listener(value);
    } catch {
      listeners.delete(listener);
    }
  }

  return {
    /**
     * @param {{lists: object, laneLength: number, circuitName: string}} next
     *   Call it only when the lists change.
     */
    publish(next) {
      state = next;
      for (const listener of listeners) tell(listener, state);
    },

    /**
     * Calls `listener` with the current state, then at every change, and with
     * `null` when the game page goes away.
     * @returns {Function} Ends the subscription.
     */
    subscribe(listener) {
      listeners.add(listener);
      if (state) tell(listener, state);
      return () => listeners.delete(listener);
    },

    /** Tells the windows that no more changes will come. */
    close() {
      for (const listener of listeners) tell(listener, null);
      listeners.clear();
    },
  };
}
