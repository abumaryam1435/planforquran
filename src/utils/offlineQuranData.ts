import { SURAH_METADATAList } from './quranPageMapping';

export interface OfflineAyah {
  s: string; // Surah name (with diacritics e.g. "سُورَةُ ٱلْفَاتِحَةِ")
  n: number; // Verse number in surah
  p: number; // Page number (1-604)
  t: string; // Simple text without diacritics
  u: string; // Uthmani text with diacritics
}

let cachedAllQuranData: OfflineAyah[] | null = null;
let loadPromise: Promise<OfflineAyah[]> | null = null;
const rawSurahNameToNumberMap: Record<string, number> = {};

function normalizeArabicSurahName(name: string): string {
  return name
    .replace('سُورَةُ ', '')
    .replace('سورة ', '')
    .replace(/[\u0617-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآاٱ]/g, 'ا')
    .replace(/[ةه]/g, 'ه')
    .replace(/[ىي]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    .replace(/\uFEFF/g, '')
    .trim();
}

const normalizedMetaNames: string[] = SURAH_METADATAList.map((meta) =>
  normalizeArabicSurahName(meta.name)
);

export async function getOfflineQuranData(): Promise<OfflineAyah[]> {
  if (cachedAllQuranData && cachedAllQuranData.length > 0) {
    return cachedAllQuranData;
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    try {
      const chunkPromises = Array.from({ length: 6 }, (_, i) => {
        const chunkIndex = i + 1;
        const urls = [
          `/quran-chunk-${chunkIndex}.json`,
          `./quran-chunk-${chunkIndex}.json`,
          `quran-chunk-${chunkIndex}.json`
        ];

        return (async () => {
          for (const url of urls) {
            try {
              const res = await fetch(url);
              if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                  return data as OfflineAyah[];
                }
              }
            } catch (err) {
              // Try next URL fallback
            }
          }
          return [] as OfflineAyah[];
        })();
      });

      const chunks = await Promise.all(chunkPromises);
      const combined = chunks.flat();

      if (combined.length > 0) {
        // Build exact 1..114 canonical map from ordered Mushaf data
        let currentSurahNum = 0;
        let lastRawName = '';
        for (const item of combined) {
          if (item.s !== lastRawName) {
            currentSurahNum++;
            lastRawName = item.s;
            if (currentSurahNum <= 114) {
              rawSurahNameToNumberMap[item.s] = currentSurahNum;
            }
          }
        }
        cachedAllQuranData = combined;
        return combined;
      }
    } catch (err) {
      console.warn('Could not load offline Quran chunks:', err);
    }
    loadPromise = null;
    return [];
  })();

  return loadPromise;
}

export function getSurahNumberFromName(surahName: string): number {
  if (rawSurahNameToNumberMap[surahName]) {
    return rawSurahNameToNumberMap[surahName];
  }

  const clean = normalizeArabicSurahName(surahName);
  const cleanNoAl = clean.startsWith('ال') ? clean.slice(2) : clean;

  // 1. Exact normalized match first (prevents short names like ص or ق from matching longer names)
  for (let i = 0; i < normalizedMetaNames.length; i++) {
    const metaClean = normalizedMetaNames[i];
    const metaNoAl = metaClean.startsWith('ال') ? metaClean.slice(2) : metaClean;
    if (metaClean === clean || metaNoAl === cleanNoAl) {
      return i + 1;
    }
  }

  // 2. Fallback substring match for longer names only
  if (clean.length >= 3) {
    for (let i = 0; i < normalizedMetaNames.length; i++) {
      const metaClean = normalizedMetaNames[i];
      if (metaClean.includes(clean) || clean.includes(metaClean)) {
        return i + 1;
      }
    }
  }
  return 1;
}

export interface OfflinePageAyah {
  numberInSurah: number;
  text: string;
  page: number;
  surah: {
    number: number;
    name: string;
  };
}

export async function getAyahsForPageOffline(page: number): Promise<OfflinePageAyah[]> {
  const allData = await getOfflineQuranData();
  const pageVerses = allData.filter((item) => item.p === page);

  return pageVerses.map((item) => {
    const surahNum = getSurahNumberFromName(item.s);
    const surahMeta = SURAH_METADATAList[surahNum - 1];
    return {
      numberInSurah: item.n,
      text: item.u || item.t,
      page: item.p,
      surah: {
        number: surahNum,
        name: surahMeta ? surahMeta.name : item.s.replace('سُورَةُ ', '').replace('سورة ', '')
      }
    };
  });
}

export async function getAyahsByPagesOffline(pages: number[]): Promise<Map<number, OfflinePageAyah[]>> {
  const result = new Map<number, OfflinePageAyah[]>();
  const allData = await getOfflineQuranData();
  if (allData.length === 0) return result;

  const pageSet = new Set(pages);
  for (const item of allData) {
    if (!pageSet.has(item.p)) continue;
    const surahNum = getSurahNumberFromName(item.s);
    const surahMeta = SURAH_METADATAList[surahNum - 1];
    const entry: OfflinePageAyah = {
      numberInSurah: item.n,
      text: item.u || item.t,
      page: item.p,
      surah: {
        number: surahNum,
        name: surahMeta ? surahMeta.name : item.s.replace('سُورَةُ ', '').replace('سورة ', '')
      }
    };
    const existing = result.get(item.p);
    if (existing) {
      existing.push(entry);
    } else {
      result.set(item.p, [entry]);
    }
  }

  return result;
}

export async function getVersesRangeText(surah: number, startAyah: number, endAyah: number): Promise<string> {
  const allData = await getOfflineQuranData();
  const verses = allData
    .filter(item => {
      const sNum = getSurahNumberFromName(item.s);
      return sNum === surah && item.n >= startAyah && item.n <= endAyah;
    })
    .sort((a, b) => a.n - b.n);

  if (verses.length === 0) return '';
  return verses.map(v => `${v.u || v.t} ﴿${v.n}﴾`).join(' ');
}
