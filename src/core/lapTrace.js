/**
 * Telemetry of the laps.
 *
 * The recorder receives the worlds of the simulation steps and collects one
 * sample per step of the running lap. When the lap closes it makes a trace of
 * it and updates two lists: the fastest valid laps and the latest laps.
 *
 * A trace is `{number, time, valid, sectors, exits, recordedAt, dt, offset,
 * distance, speed, throttle}`. The first five fields but `recordedAt` are those
 * of the lap of the timer. `recordedAt` is the date given by the caller for the
 * frame that closed the lap, in whole seconds since the Unix epoch.
 * The three arrays hold integers, one per step: the distance from the finish
 * line along the lane (mm), the speed (mm/s) and the throttle given to the step
 * (hundredths). Sample `i` is at `offset + i * dt` seconds from the start of
 * the lap, where `offset` is the time from the interpolated crossing of the
 * line to the end of the first step. The ends of the lap are not sampled: they
 * are on the line, at time zero and at the lap time.
 *
 * While the car is off the track the distance stays that of the exit point,
 * the speed is that of the sliding car and the throttle is the one given,
 * which the simulation ignores.
 *
 * This module is pure logic: no DOM, no clock, no randomness.
 */

/** Number of traces kept in each list. */
export const TRACE_LIMIT = 10;

/** Lists with no trace: `best` fastest first, `recent` newest first. */
export function createTraceLists() {
  return { best: [], recent: [] };
}

/**
 * Adds a closed lap to the lists. An invalid lap does not enter `best`, and on
 * equal times the older lap comes first. `best` is the same array as before
 * when it does not change.
 * @returns {{best: object[], recent: object[]}} New lists.
 */
export function addTrace(lists, trace) {
  const recent = [trace, ...lists.recent].slice(0, TRACE_LIMIT);
  let { best } = lists;
  if (trace.valid) {
    const slower = best.findIndex((other) => other.time > trace.time);
    const at = slower === -1 ? best.length : slower;
    if (at < TRACE_LIMIT) {
      best = [...best.slice(0, at), trace, ...best.slice(at)].slice(0, TRACE_LIMIT);
    }
  }
  return { best, recent };
}

/**
 * Creates the recorder of the laps driven on one lane. A lap is recorded only
 * if the recorder has seen it from its start.
 * @param {{laneLength: number, dt: number}} options
 */
export function createLapRecorder({ laneLength, dt }) {
  let lists = createTraceLists();
  let running = null;

  /** Starts collecting the lap that began in the step ending with `world`. */
  function start(world) {
    const { lapStart, laps } = world.timer;
    return {
      lapStart,
      number: laps.length + 1,
      // Distance of the line just crossed, which is a multiple of the length.
      origin: Math.round(world.car.distance / laneLength) * laneLength,
      offset: world.time - lapStart,
      distance: [],
      speed: [],
      throttle: [],
    };
  }

  return {
    /**
     * Records the steps of one frame.
     * @param {{steps: object[], throttles: number[], restarted: boolean, recordedAt: number}} frame
     *   `steps`, `throttles` and `restarted` as returned by `game.frame`;
     *   `recordedAt` is the date of the frame in milliseconds since the Unix epoch.
     * @returns {object[]} The traces of the laps closed in the frame, oldest first.
     */
    record({ steps, throttles, restarted, recordedAt }) {
      // The steps of a restart frame are already those of the new race.
      if (restarted) running = null;
      const closed = [];
      steps.forEach((world, i) => {
        const { lapStart, laps } = world.timer;
        if (lapStart !== (running?.lapStart ?? null)) {
          const lap = laps[laps.length - 1];
          if (running !== null && lap?.number === running.number) {
            const trace = {
              number: lap.number,
              time: lap.time,
              valid: lap.valid,
              sectors: lap.sectors,
              exits: lap.exits,
              recordedAt: Math.floor(recordedAt / 1000),
              dt,
              offset: running.offset,
              distance: running.distance,
              speed: running.speed,
              throttle: running.throttle,
            };
            lists = addTrace(lists, trace);
            closed.push(trace);
          }
          // A start older than one step means the beginning of the lap was missed.
          const seen = lapStart !== null && world.time - lapStart <= dt * (1 + 1e-9);
          running = seen ? start(world) : null;
        }
        if (running === null) return;
        const along = Math.min(laneLength, Math.max(0, world.car.distance - running.origin));
        running.distance.push(Math.round(along * 1000));
        running.speed.push(Math.round(world.car.speed * 1000));
        running.throttle.push(Math.round(throttles[i] * 100));
      });
      return closed;
    },

    /** Drops the running lap, for example when a new race starts. */
    discard() {
      running = null;
    },

    /** Current lists of traces. */
    get lists() {
      return lists;
    },
  };
}
