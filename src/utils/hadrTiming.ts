export interface AyahTimingSegment {
  ayah: number;
  startSec: number;
  /** null means play to the natural end of the surah MP3 file (last ayah of the surah) */
  endSec: number | null;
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
