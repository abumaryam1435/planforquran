export interface AyahTimingSegment {
  ayah: number;
  startSec: number;
  /** null means play to the natural end of the surah MP3 file (last ayah of the surah) */
  endSec: number | null;
  /** Numeric end timestamp from timing table (useful for progress calculation on the final ayah) */
  nominalEndSec: number;
}

type TimingsBySurah = Record<string, number[]>;

const memoryTimingsMap = new Map<number, TimingsBySurah>();
const inFlightTimingLoads = new Map<number, Promise<TimingsBySurah>>();

export function getGoldenQuranSurahAudioUrl(reciterId: number, surahNumber: number): string {
  return `https://cdn.goldenquran.org/recitations/${reciterId}-${surahNumber}.mp3`;
}

async function importTimingChunk(reciterId: number): Promise<TimingsBySurah> {
  switch (reciterId) {
    case 286: {
      const mod = await import('../data/timings/gq-286.json');
      return (mod.default || mod) as TimingsBySurah;
    }
    case 288: {
      const mod = await import('../data/timings/gq-288.json');
      return (mod.default || mod) as TimingsBySurah;
    }
    case 290: {
      const mod = await import('../data/timings/gq-290.json');
      return (mod.default || mod) as TimingsBySurah;
    }
    default:
      throw new Error(`Unsupported Golden Quran Hadr reciter id: ${reciterId}`);
  }
}

/**
 * Lazily loads and caches the code-split 114-surah ayah timing table for an official Hadr reciter.
 * Each surah array contains the exact END timestamp (in seconds) of each ayah:
 *   Ayah 1 -> [0, ends[0]]
 *   Ayah k -> [ends[k - 2], ends[k - 1]]
 */
export async function loadGoldenQuranTimings(reciterId: number): Promise<TimingsBySurah> {
  const cached = memoryTimingsMap.get(reciterId);
  if (cached) return cached;

  const existing = inFlightTimingLoads.get(reciterId);
  if (existing) return existing;

  const loadPromise = importTimingChunk(reciterId).then((data) => {
    memoryTimingsMap.set(reciterId, data);
    return data;
  });

  inFlightTimingLoads.set(reciterId, loadPromise);

  try {
    return await loadPromise;
  } finally {
    inFlightTimingLoads.delete(reciterId);
  }
}

export async function getGoldenQuranSurahEnds(
  reciterId: number,
  surahNumber: number
): Promise<number[] | null> {
  const timingsBySurah = await loadGoldenQuranTimings(reciterId);
  const surahEnds = timingsBySurah[String(surahNumber)];
  if (!Array.isArray(surahEnds) || surahEnds.length === 0) return null;
  return surahEnds;
}

export function getSegmentFromSurahEnds(
  surahEnds: number[],
  ayahNumber: number
): AyahTimingSegment | null {
  const idx = ayahNumber - 1;
  if (idx < 0 || idx >= surahEnds.length) return null;

  const startSec = idx === 0 ? 0 : surahEnds[idx - 1];
  const nominalEndSec = surahEnds[idx];
  if (typeof startSec !== 'number' || !isFinite(startSec) || typeof nominalEndSec !== 'number' || !isFinite(nominalEndSec)) {
    return null;
  }

  const isLastAyahOfSurah = idx === surahEnds.length - 1;
  return {
    ayah: ayahNumber,
    startSec,
    endSec: isLastAyahOfSurah ? null : nominalEndSec,
    nominalEndSec: Math.max(startSec + 0.05, nominalEndSec),
  };
}

export async function getGoldenQuranAyahSegment(
  reciterId: number,
  surahNumber: number,
  ayahNumber: number
): Promise<AyahTimingSegment | null> {
  const surahEnds = await getGoldenQuranSurahEnds(reciterId, surahNumber);
  if (!surahEnds) return null;
  return getSegmentFromSurahEnds(surahEnds, ayahNumber);
}
