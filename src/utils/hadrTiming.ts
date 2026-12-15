export interface AyahTimingSegment {
  ayah: number;
  startSec: number;
  /** null means play to the natural end of the surah MP3 file (last ayah of the surah) */
  endSec: number | null;
}

const memoryTimingsMap = new Map<number, Record<string, number[]>>();
const inFlightTimingLoads = new Map<number, Promise<Record<string, number[]>>>();

export function getGoldenQuranSurahAudioUrl(reciterId: number, surahNumber: number): string {
  return `https://cdn.goldenquran.org/recitations/${reciterId}-${surahNumber}.mp3`;
}

export function getGoldenQuranTimingJsonUrl(reciterId: number): string {
  return `/timings/gq-${reciterId}.json`;
}

/**
 * Lazily loads and caches the bundled 114-surah ayah timing JSON for an official Hadr reciter.
 */
export async function loadGoldenQuranTimings(
  reciterId: number,
  signal?: AbortSignal
): Promise<Record<string, number[]>> {
  const cached = memoryTimingsMap.get(reciterId);
  if (cached) return cached;

  const existing = inFlightTimingLoads.get(reciterId);
  if (existing && !signal) return existing;

  const url = getGoldenQuranTimingJsonUrl(reciterId);

  const loadPromise = (async (): Promise<Record<string, number[]>> => {
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`Failed to load Hadr timings for reciter ${reciterId} (${res.status})`);
    }
    const data: Record<string, number[]> = await res.json();
    memoryTimingsMap.set(reciterId, data);
    return data;
  })();

  if (!signal) {
    inFlightTimingLoads.set(reciterId, loadPromise);
  }

  try {
    return await loadPromise;
  } finally {
    if (!signal) {
      inFlightTimingLoads.delete(reciterId);
    }
  }
}

export async function getGoldenQuranAyahSegment(
  reciterId: number,
  surahNumber: number,
  ayahNumber: number
): Promise<AyahTimingSegment | null> {
  const timingsBySurah = await loadGoldenQuranTimings(reciterId);
  const surahStarts = timingsBySurah[String(surahNumber)];
  if (!Array.isArray(surahStarts) || surahStarts.length === 0) return null;

  const idx = ayahNumber - 1;
  if (idx < 0 || idx >= surahStarts.length) return null;

  const startSec = surahStarts[idx];
  const endSec = idx + 1 < surahStarts.length ? surahStarts[idx + 1] : null;
  if (typeof startSec !== 'number' || !isFinite(startSec)) return null;

  return {
    ayah: ayahNumber,
    startSec,
    endSec: typeof endSec === 'number' && isFinite(endSec) && endSec > startSec ? endSec : null,
  };
}
