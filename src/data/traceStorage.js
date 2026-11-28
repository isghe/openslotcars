/**
 * Archive of the fastest lap traces of one circuit and configuration, apart
 * from the timing archive. Blocked, full or damaged browser storage never stops
 * driving: the traces then last for this visit only.
 */
import { SECTOR_COUNT } from '../core/lapTimer.js';
import { TRACE_LIMIT } from '../core/lapTrace.js';

function positive(value) {
  return Number.isFinite(value) && value > 0;
}

function count(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function samples(values, length, max = Number.MAX_SAFE_INTEGER) {
  return Array.isArray(values) && values.length === length
    && values.every((value) => count(value) && value <= max);
}

function readTrace(value) {
  const length = value?.distance?.length;
  if (!(length > 0)
    || !count(value.number) || value.number === 0
    || !positive(value.time)
    || !Array.isArray(value.sectors) || value.sectors.length !== SECTOR_COUNT
    || !value.sectors.every(positive)
    || !count(value.recordedAt)
    || !positive(value.dt)
    || !Number.isFinite(value.offset) || value.offset < 0 || value.offset > value.dt
    || !samples(value.distance, length)
    || !samples(value.speed, length)
    || !samples(value.throttle, length, 100)) {
    throw new TypeError('Invalid lap trace');
  }
  return value;
}

function readArchive(raw, signature) {
  const data = JSON.parse(raw);
  if (data?.version !== 1 || data.signature !== signature || !Array.isArray(data.best)
    || data.best.length > TRACE_LIMIT) {
    throw new TypeError('Incompatible lap trace archive');
  }
  const best = data.best.map(readTrace);
  if (best.some((trace, i) => i > 0 && trace.time < best[i - 1].time)) {
    throw new TypeError('Lap traces out of order');
  }
  return best;
}

/** One circuit/configuration archive, with an in-memory fallback for this visit. */
export function createTraceStorage({ getStorage, circuitId, signature }) {
  const key = `openslotcars:telemetry:v1:${circuitId}:${encodeURIComponent(signature)}`;
  let cached = null;
  return {
    /** The saved traces, fastest first; empty if there are none to read. */
    load() {
      if (cached === null) {
        try {
          cached = readArchive(getStorage().getItem(key), signature);
        } catch {
          cached = [];
        }
      }
      return cached;
    },
    /** Saves the list if it is not the one last loaded or saved. */
    save(best) {
      if (cached === best || (best.length === 0 && cached?.length === 0)) return;
      cached = best;
      try {
        getStorage().setItem(key, JSON.stringify({ version: 1, signature, best }));
      } catch {
        // Keep the traces usable even when persistence is unavailable.
      }
    },
    /** Removes the saved traces. Returns false if the storage refuses. */
    clear() {
      try {
        getStorage().removeItem(key);
        cached = [];
        return true;
      } catch {
        return false;
      }
    },
  };
}
