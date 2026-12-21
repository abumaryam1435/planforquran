import {
  VerseRange,
  getActiveVersesForPageAndTask,
  parseVerseRangesFromArabicText,
  intersectVerseRangesWithPage,
  normalizeSurahKey,
  SURAH_METADATAList
} from './quranPageMapping';
import { getAyahsByPagesOffline, getAyahsForPageOffline } from './offlineQuranData';
import { getSafeCaches } from './safariFixes';

export interface AyahInfo {
  numberInSurah: number;
  text: string;
  page?: number;
  surah: {
    number: number;
    name: string;
  };
}

export function isAyahActive(ayah: AyahInfo, activeSubsets: VerseRange[], hasStrictRestrictions?: boolean): boolean {
  if (activeSubsets.length === 0) {
    return !hasStrictRestrictions;
  }
  
  const surahNameNormalized = normalizeSurahKey(ayah.surah.name);

  for (const sub of activeSubsets) {
    const subSurahStr = String(sub.surah);
    let matchesSurah = false;
    if (/^\d+$/.test(subSurahStr)) {
      matchesSurah = Number(subSurahStr) === ayah.surah.number;
    } else {
      const subSurahNormalized = normalizeSurahKey(subSurahStr);
      const canonicalByNum = SURAH_METADATAList[ayah.surah.number - 1]?.name
        ? normalizeSurahKey(SURAH_METADATAList[ayah.surah.number - 1].name)
        : '';
      matchesSurah = (subSurahNormalized !== '' && (surahNameNormalized === subSurahNormalized || canonicalByNum === subSurahNormalized));
    }

    if (matchesSurah && ayah.numberInSurah >= sub.start && ayah.numberInSurah <= sub.end) {
      return true;
    }
  }
  return false;
}

export async function fetchActiveAyahsForTask(
  pages: number[],
  taskTitle: string,
  explicitVerseRanges?: VerseRange[]
): Promise<AyahInfo[]> {
  let allActive: AyahInfo[] = [];

  const hasExplicitRanges = !!(explicitVerseRanges && explicitVerseRanges.length > 0);
  const hasStrictRestrictions =
    hasExplicitRanges ||
    parseVerseRangesFromArabicText(taskTitle).length > 0 ||
    taskTitle.includes("ربع") ||
    taskTitle.includes("نصف") ||
    taskTitle.includes("الربع") ||
    taskTitle.includes("النصف") ||
    taskTitle.includes("حزب") ||
    taskTitle.includes("الحزب") ||
    taskTitle.includes("جزء") ||
    taskTitle.includes("الجزء");

  // Load local bundled Mushaf data once up-front for instant multi-page playback (e.g. full Mushaf, Juz, Surah)
  const offlinePagesMap = await getAyahsByPagesOffline(pages);

  for (const page of pages) {
    const activeSubsets = hasExplicitRanges
      ? intersectVerseRangesWithPage(page, explicitVerseRanges!)
      : getActiveVersesForPageAndTask(page, taskTitle);
    if (hasStrictRestrictions && activeSubsets.length === 0) {
      continue;
    }
    let pageAyahs: AyahInfo[] = offlinePagesMap.get(page) || [];

    if (pageAyahs.length === 0) {
      try {
        const pageUrl = `https://api.alquran.cloud/v1/page/${page}/quran-uthmani`;
        let data: any = null;

        const safeCaches = getSafeCaches();
        if (safeCaches) {
          try {
            const pageCache = await safeCaches.open('quran-pages-v1');
            const cachedRes = await pageCache.match(pageUrl);
            if (cachedRes) {
              data = await cachedRes.json();
            }
          } catch (cErr) {
            console.warn("Cache match error in ayahFetcher:", cErr);
          }
        }

        if (!data && typeof navigator !== 'undefined' && navigator.onLine) {
          try {
            const response = await fetch(pageUrl);
            if (response.ok) {
              data = await response.json();
              if (data && data.code === 200 && safeCaches) {
                const pageCache = await safeCaches.open('quran-pages-v1');
                await pageCache.put(pageUrl, new Response(JSON.stringify(data)));
              }
            }
          } catch (fetchErr) {
            console.warn("Online fetch error in ayahFetcher:", fetchErr);
          }
        }

        if (data && data.code === 200 && data.data && data.data.ayahs) {
          pageAyahs = data.data.ayahs.map((a: AyahInfo) => ({ ...a, page: a.page ?? page }));
        } else {
          pageAyahs = await getAyahsForPageOffline(page);
        }
      } catch(e) {
        console.warn('Falling back to offline Quran data for page', page, e);
        pageAyahs = await getAyahsForPageOffline(page);
      }
    }

    if (pageAyahs && pageAyahs.length > 0) {
      const filtered = pageAyahs
        .filter(a => isAyahActive(a, activeSubsets, hasStrictRestrictions))
        .map(a => (a.page ? a : { ...a, page }));
      allActive = allActive.concat(filtered);
    }
  }
  return allActive;
}
