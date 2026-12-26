import { SURAH_METADATAList, getVerseRangeForPage } from './quranPageMapping';

export interface OldPageRange {
  start: number;
  end: number;
}

export interface OldVerseRange {
  surah: string;
  start: number;
  end: number;
}

export type CoverageStatus = 'none' | 'partial' | 'full';

export interface OldMemCoverage {
  /** Exact merged ayah intervals covered per surah name. */
  verseMap: Record<string, { start: number; end: number }[]>;
  /** Coverage status for every surah in the Quran. */
  surahStatus: Record<string, CoverageStatus>;
  /** Coverage status for every Juz (1..30). */
  juzStatus: Record<number, CoverageStatus>;
  /** Names of surahs covered 100% (1..endVerse). */
  fullSurahs: string[];
  /** Merged ayah intervals for surahs covered only partially. */
  partialVerseRanges: OldVerseRange[];
  /** Juz numbers covered 100%. */
  fullJuzs: number[];
  /** Pages (1..604) where ALL ayahs on the page are covered. */
  fullPages: number[];
  /** Contiguous [start, end] ranges derived from fullPages. */
  fullPageRanges: OldPageRange[];
  /** Exact ayah ranges NOT already covered by fullJuzs (lossless carryover for Juz tab). */
  remainderVerseRangesForJuz: OldVerseRange[];
  /** Exact ayah ranges NOT already covered by fullPages (lossless carryover for Range tab). */
  remainderVerseRangesForRange: OldVerseRange[];
}

const SURAH_BY_NAME = new Map(SURAH_METADATAList.map((s) => [s.name, s]));

function normalizeIntervals(intervals: { start: number; end: number }[]): { start: number; end: number }[] {
  if (intervals.length === 0) return [];
  const sorted = intervals
    .map((iv) => ({ start: Math.min(iv.start, iv.end), end: Math.max(iv.start, iv.end) }))
    .filter((iv) => iv.end >= iv.start && iv.start >= 1)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  if (sorted.length === 0) return [];
  const merged: { start: number; end: number }[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur.start <= prev.end + 1) {
      prev.end = Math.max(prev.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function subtractIntervals(
  source: { start: number; end: number }[],
  excluded: { start: number; end: number }[],
): { start: number; end: number }[] {
  if (source.length === 0) return [];
  if (excluded.length === 0) return source.map((iv) => ({ ...iv }));
  const ex = normalizeIntervals(excluded);
  const result: { start: number; end: number }[] = [];
  for (const s of source) {
    let cur = s.start;
    for (const e of ex) {
      if (e.end < cur) continue;
      if (e.start > s.end) break;
      if (e.start > cur) {
        result.push({ start: cur, end: e.start - 1 });
      }
      cur = Math.max(cur, e.end + 1);
      if (cur > s.end) break;
    }
    if (cur <= s.end) {
      result.push({ start: cur, end: s.end });
    }
  }
  return result;
}

function addToVerseMap(
  map: Record<string, { start: number; end: number }[]>,
  surah: string,
  start: number,
  end: number,
) {
  const meta = SURAH_BY_NAME.get(surah);
  if (!meta) return;
  const s = Math.max(1, Math.min(meta.endVerse, Math.min(start, end)));
  const e = Math.max(1, Math.min(meta.endVerse, Math.max(start, end)));
  if (s > e) return;
  if (!map[surah]) map[surah] = [];
  map[surah].push({ start: s, end: e });
}

function getJuzPageVerseRanges(
  juzNum: number,
  page: number,
  juzSet?: Set<number>,
): OldVerseRange[] {
  // Handle the single shared surah boundary between Juz 25 and Juz 26 on Madinah Mushaf page 502.
  if (page === 502) {
    const has25 = juzSet ? juzSet.has(25) : juzNum === 25;
    const has26 = juzSet ? juzSet.has(26) : juzNum === 26;
    if (juzNum === 25 && !has26) {
      return [{ surah: 'الجاثية', start: 33, end: 37 }];
    }
    if (juzNum === 26 && !has25) {
      return [{ surah: 'الأحقاف', start: 1, end: 5 }];
    }
  }
  return getVerseRangeForPage(page);
}

function isRangeFullyCovered(
  covered: { start: number; end: number }[] | undefined,
  start: number,
  end: number,
): boolean {
  if (!covered || covered.length === 0) return false;
  return covered.some((iv) => iv.start <= start && iv.end >= end);
}

function isRangePartiallyCovered(
  covered: { start: number; end: number }[] | undefined,
  start: number,
  end: number,
): boolean {
  if (!covered || covered.length === 0) return false;
  return covered.some((iv) => iv.end >= start && iv.start <= end);
}

function buildContiguousPageRanges(pages: number[]): OldPageRange[] {
  if (pages.length === 0) return [];
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const ranges: OldPageRange[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push({ start, end });
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push({ start, end });
  return ranges;
}

export function getJuzVerseMap(
  juzNum: number,
  juzPages: Record<number, { start: number; end: number }>,
): Record<string, { start: number; end: number }[]> {
  const map: Record<string, { start: number; end: number }[]> = {};
  const jr = juzPages[juzNum];
  if (!jr) return map;
  for (let p = jr.start; p <= jr.end; p++) {
    for (const vr of getJuzPageVerseRanges(juzNum, p)) {
      addToVerseMap(map, vr.surah, vr.start, vr.end);
    }
  }
  for (const name of Object.keys(map)) {
    map[name] = normalizeIntervals(map[name]);
  }
  return map;
}

export function computeOldMemCoverage(
  sourceType: 'range' | 'juz' | 'surah',
  ranges: OldPageRange[],
  selectedJuzs: number[],
  selectedSurahs: string[],
  verseRanges: OldVerseRange[],
  juzPages: Record<number, { start: number; end: number }>,
): OldMemCoverage {
  const rawMap: Record<string, { start: number; end: number }[]> = {};

  if (sourceType === 'range') {
    for (const r of ranges) {
      const s = Math.min(604, Math.max(1, Number(r.start) || 1));
      const e = Math.min(604, Math.max(1, Number(r.end) || 1));
      const minP = Math.min(s, e);
      const maxP = Math.max(s, e);
      for (let p = minP; p <= maxP; p++) {
        for (const vr of getVerseRangeForPage(p)) {
          addToVerseMap(rawMap, vr.surah, vr.start, vr.end);
        }
      }
    }
  } else if (sourceType === 'juz') {
    const juzSet = new Set(selectedJuzs);
    for (const j of selectedJuzs) {
      const jr = juzPages[j];
      if (!jr) continue;
      for (let p = jr.start; p <= jr.end; p++) {
        for (const vr of getJuzPageVerseRanges(j, p, juzSet)) {
          addToVerseMap(rawMap, vr.surah, vr.start, vr.end);
        }
      }
    }
  } else if (sourceType === 'surah') {
    for (const name of selectedSurahs) {
      const meta = SURAH_BY_NAME.get(name);
      if (meta) {
        addToVerseMap(rawMap, meta.name, 1, meta.endVerse);
      }
    }
  }

  // Always union explicit partial/extra verse ranges
  for (const vr of verseRanges) {
    addToVerseMap(rawMap, vr.surah, vr.start, vr.end);
  }

  // Normalize all surah intervals
  const verseMap: Record<string, { start: number; end: number }[]> = {};
  for (const name of Object.keys(rawMap)) {
    const merged = normalizeIntervals(rawMap[name]);
    if (merged.length > 0) {
      verseMap[name] = merged;
    }
  }

  // Surah statuses, fullSurahs, partialVerseRanges
  const surahStatus: Record<string, CoverageStatus> = {};
  const fullSurahs: string[] = [];
  const partialVerseRanges: OldVerseRange[] = [];

  for (const s of SURAH_METADATAList) {
    const ivs = verseMap[s.name];
    if (!ivs || ivs.length === 0) {
      surahStatus[s.name] = 'none';
    } else if (isRangeFullyCovered(ivs, 1, s.endVerse)) {
      surahStatus[s.name] = 'full';
      fullSurahs.push(s.name);
    } else {
      surahStatus[s.name] = 'partial';
      for (const iv of ivs) {
        partialVerseRanges.push({ surah: s.name, start: iv.start, end: iv.end });
      }
    }
  }

  // Juz statuses and fullJuzs
  const juzStatus: Record<number, CoverageStatus> = {};
  const fullJuzs: number[] = [];
  const fullJuzVerseMap: Record<string, { start: number; end: number }[]> = {};

  for (let j = 1; j <= 30; j++) {
    const jr = juzPages[j];
    if (!jr) {
      juzStatus[j] = 'none';
      continue;
    }
    const jMap = getJuzVerseMap(j, juzPages);
    let anyCovered = false;
    let allCovered = true;
    for (const [sName, reqIntervals] of Object.entries(jMap)) {
      const cov = verseMap[sName];
      for (const req of reqIntervals) {
        if (isRangePartiallyCovered(cov, req.start, req.end)) anyCovered = true;
        if (!isRangeFullyCovered(cov, req.start, req.end)) allCovered = false;
      }
    }
    if (allCovered && anyCovered) {
      juzStatus[j] = 'full';
      fullJuzs.push(j);
      for (const [sName, reqIntervals] of Object.entries(jMap)) {
        for (const req of reqIntervals) {
          addToVerseMap(fullJuzVerseMap, sName, req.start, req.end);
        }
      }
    } else if (anyCovered) {
      juzStatus[j] = 'partial';
    } else {
      juzStatus[j] = 'none';
    }
  }

  // Exact remainder outside fullJuzs
  const remainderVerseRangesForJuz: OldVerseRange[] = [];
  for (const s of SURAH_METADATAList) {
    const cov = verseMap[s.name];
    if (!cov || cov.length === 0) continue;
    const rem = subtractIntervals(cov, fullJuzVerseMap[s.name] || []);
    for (const iv of rem) {
      remainderVerseRangesForJuz.push({ surah: s.name, start: iv.start, end: iv.end });
    }
  }

  // Full pages (all ayahs on page are covered) and remainder outside fullPages
  const fullPages: number[] = [];
  const fullPageVerseMap: Record<string, { start: number; end: number }[]> = {};
  for (let p = 1; p <= 604; p++) {
    const pRanges = getVerseRangeForPage(p);
    if (pRanges.length === 0) continue;
    let allCovered = true;
    for (const vr of pRanges) {
      if (!isRangeFullyCovered(verseMap[vr.surah], vr.start, vr.end)) {
        allCovered = false;
        break;
      }
    }
    if (allCovered) {
      fullPages.push(p);
      for (const vr of pRanges) {
        addToVerseMap(fullPageVerseMap, vr.surah, vr.start, vr.end);
      }
    }
  }

  const fullPageRanges = buildContiguousPageRanges(fullPages);
  const remainderVerseRangesForRange: OldVerseRange[] = [];
  for (const s of SURAH_METADATAList) {
    const cov = verseMap[s.name];
    if (!cov || cov.length === 0) continue;
    const rem = subtractIntervals(cov, fullPageVerseMap[s.name] || []);
    for (const iv of rem) {
      remainderVerseRangesForRange.push({ surah: s.name, start: iv.start, end: iv.end });
    }
  }

  return {
    verseMap,
    surahStatus,
    juzStatus,
    fullSurahs,
    partialVerseRanges,
    fullJuzs,
    fullPages,
    fullPageRanges,
    remainderVerseRangesForJuz,
    remainderVerseRangesForRange,
  };
}

/** Remove all covered intervals falling inside a given Juz from a verse range list. */
export function removeJuzFromVerseRanges(
  verseRanges: OldVerseRange[],
  juzNum: number,
  juzPages: Record<number, { start: number; end: number }>,
): OldVerseRange[] {
  const jMap = getJuzVerseMap(juzNum, juzPages);
  const next: OldVerseRange[] = [];
  for (const vr of verseRanges) {
    const rem = subtractIntervals([{ start: Math.min(vr.start, vr.end), end: Math.max(vr.start, vr.end) }], jMap[vr.surah] || []);
    for (const iv of rem) {
      next.push({ surah: vr.surah, start: iv.start, end: iv.end });
    }
  }
  return next;
}

/** Format a surah's covered ayah intervals succinctly in Arabic (e.g. "١-٣٣" or "47-54"). */
export function formatSurahIntervalsShort(intervals: { start: number; end: number }[]): string {
  return intervals.map((iv) => (iv.start === iv.end ? `${iv.start}` : `${iv.start}-${iv.end}`)).join('، ');
}
