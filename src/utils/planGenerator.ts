import { addDays, format, startOfDay, getDay, isAfter, isSameDay, differenceInCalendarDays } from 'date-fns';
import { DailyAmount, Task, TaskType, QuranPlan, ProgressLog, ReviewTrack } from '../types';
import { getSplitPartsForPage, formatVerseDescForTitle } from './pageSplitter';
import { QURAN_QUARTERS } from './quranQuarters';
import { getPageVerseDescription, getVerseRangeForPage, formatVerseDescription, getPageVerseSubset, getVerseSubsetFromRanges, getVerseRangesForQuarter, getVerseRangesForQuarters, getExactPagesForVerseRanges, intersectVerseRangesWithPage, mergeContiguousVerseRanges, PageSection, SURAH_METADATAList, parseVerseRangesFromArabicText, parseJuzsFromText, getVerseRangesForJuzs, getSurahLineEstimateOnPage, getSurahIndex, getPageForVerse, getPagesForVerseRange, normalizeSurahKey } from './quranPageMapping';

export const parsePlanDate = (dateStr: string | Date | undefined): Date => {
  if (!dateStr) return startOfDay(new Date());
  if (dateStr instanceof Date) return startOfDay(dateStr);
  if (typeof dateStr === 'string') {
    const cleanStr = dateStr.trim();
    if (cleanStr.length >= 10 && cleanStr.includes('-')) {
      const parts = cleanStr.substring(0, 10).split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      }
    }
    return startOfDay(new Date(cleanStr));
  }
  return startOfDay(new Date());
};

export const JUZ_PAGES: Record<number, { start: number; end: number }> = {
  1: { start: 1, end: 21 },
  2: { start: 22, end: 41 },
  3: { start: 42, end: 61 },
  4: { start: 62, end: 81 },
  5: { start: 82, end: 101 },
  6: { start: 102, end: 121 },
  7: { start: 121, end: 141 },
  8: { start: 142, end: 161 },
  9: { start: 162, end: 181 },
  10: { start: 182, end: 201 },
  11: { start: 201, end: 221 },
  12: { start: 222, end: 241 },
  13: { start: 242, end: 261 },
  14: { start: 262, end: 281 },
  15: { start: 282, end: 301 },
  16: { start: 302, end: 321 },
  17: { start: 322, end: 341 },
  18: { start: 342, end: 361 },
  19: { start: 362, end: 381 },
  20: { start: 382, end: 401 },
  21: { start: 402, end: 421 },
  22: { start: 422, end: 441 },
  23: { start: 442, end: 461 },
  24: { start: 462, end: 481 },
  25: { start: 482, end: 502 },
  26: { start: 502, end: 521 },
  27: { start: 522, end: 541 },
  28: { start: 542, end: 561 },
  29: { start: 562, end: 581 },
  30: { start: 582, end: 604 },
};

export const JUZ_NAMES: Record<number, string> = {
  1: "الجزء 1 (الم - الفاتحة والبقرة)",
  2: "الجزء 2 (سيقول السفهاء)",
  3: "الجزء 3 (تلك الرسل)",
  4: "الجزء 4 (لن تنالوا البر)",
  5: "الجزء 5 (والمحصنات)",
  6: "الجزء 6 (لا يحب الله)",
  7: "الجزء 7 (وإذا سمعوا)",
  8: "الجزء 8 (ولو أننا)",
  9: "الجزء 9 (قال الملأ)",
  10: "الجزء 10 (واعلموا)",
  11: "الجزء 11 (يعتذرون)",
  12: "الجزء 12 (وما من دابة)",
  13: "الجزء 13 (وما أبرئ)",
  14: "الجزء 14 (ربما)",
  15: "الجزء 15 (سبحان الذي)",
  16: "الجزء 16 (قال ألم)",
  17: "الجزء 17 (اقترب للناس)",
  18: "الجزء 18 (قد أفلح)",
  19: "الجزء 19 (وقال الذين)",
  20: "الجزء 20 (أمن خلق)",
  21: "الجزء 21 (اتل ما أوحي)",
  22: "الجزء 22 (ومن يقنت)",
  23: "الجزء 23 (وما لي)",
  24: "الجزء 24 (فمن أظلم)",
  25: "الجزء 25 (إليه يرد)",
  26: "الجزء 26 (حم)",
  27: "الجزء 27 (قال فما خطبكم)",
  28: "الجزء 28 (قد سمع الله)",
  29: "الجزء 29 (تبارك الذي)",
  30: "الجزء 30 (عمّ يتساءلون)",
};

interface VerseRange {
  surah: string;
  start: number;
  end: number;
}

const mergeVerseRanges = (ranges: VerseRange[]): VerseRange[] => {
  if (ranges.length === 0) return [];
  const merged: VerseRange[] = [];
  
  for (const r of ranges) {
    if (merged.length === 0) {
      merged.push({ ...r });
    } else {
      const last = merged[merged.length - 1];
      if (last.surah === r.surah) {
        last.start = Math.min(last.start, r.start);
        last.end = Math.max(last.end, r.end);
      } else {
        merged.push({ ...r });
      }
    }
  }
  return merged;
};

const formatDetailedPages = (pages: number[], fractionMode?: 'half' | 'quarter', currentPos?: number, isCumulative?: boolean, allowedSurahs?: string[], plan?: QuranPlan): string => {
  if (pages.length === 0) return "";
  
  const uniquePages = [...new Set(pages)].sort((a, b) => a - b);
  
  if (fractionMode && currentPos !== undefined) {
    const page = uniquePages[0];
    let section: 'first_half' | 'second_half' | 'first_quarter' | 'second_quarter' | 'third_quarter' | 'fourth_quarter';
    let sectionWord = "";
    
    if (fractionMode === 'half') {
      const isFirst = Math.abs(currentPos % 1) < 0.001;
      section = isFirst ? "first_half" : "second_half";
      sectionWord = isFirst ? "النصف الأول" : "النصف الثاني";
    } else { // quarter
      const rem = Math.round((currentPos % 1) * 4) / 4;
      if (rem === 0.25) { section = 'second_quarter'; sectionWord = "الربع الثاني"; }
      else if (rem === 0.5) { section = 'third_quarter'; sectionWord = "الربع الثالث"; }
      else if (rem === 0.75) { section = 'fourth_quarter'; sectionWord = "الربع الرابع"; }
      else { section = 'first_quarter'; sectionWord = "الربع الأول"; }
    }

    const adjRanges = getAdjustedVerseRangeForPage(page, plan, uniquePages);
    const totalVerses = adjRanges.reduce((sum, r) => sum + (r.end - r.start + 1), 0);
    const needsSectionWord = (fractionMode === 'quarter' && totalVerses < 4) || (fractionMode === 'half' && totalVerses < 2);
    const desc = getAdjustedPageVerseDescription(page, plan, uniquePages, section);
    return needsSectionWord ? `ص ${page} ${sectionWord} (${desc})` : `ص ${page} (${desc})`;
  }

  const segments: number[][] = [];
  let currentSegment = [uniquePages[0]];
  for (let i = 1; i < uniquePages.length; i++) {
    if (uniquePages[i] === uniquePages[i - 1] + 1) {
      currentSegment.push(uniquePages[i]);
    } else {
      segments.push(currentSegment);
      currentSegment = [uniquePages[i]];
    }
  }
  segments.push(currentSegment);

  return segments.map(segment => {
    const flatRanges: VerseRange[] = [];
    for (const p of segment) {
      flatRanges.push(...getAdjustedVerseRangeForPage(p, plan, segment));
    }
    
    const filteredRanges = allowedSurahs && allowedSurahs.length > 0 ? flatRanges.filter(r => allowedSurahs.includes(r.surah) || allowedSurahs.includes(r.surah.replace("سورة ", ""))) : flatRanges;
    const merged = mergeVerseRanges(filteredRanges);
    let formattedRanges = "";
    if (isCumulative && merged.length > 0) {
      const first = merged[0];
      const last = merged[merged.length - 1];
      const firstSurah = first.surah.replace(/^(?:سورة|سُورَةُ)\s+/, "").trim();
      const lastSurah = last.surah.replace(/^(?:سورة|سُورَةُ)\s+/, "").trim();
      if (firstSurah === lastSurah) {
        if (first.start === last.end) {
          formattedRanges = `سورة ${firstSurah} الآية ${first.start}`;
        } else {
          formattedRanges = `سورة ${firstSurah} من الآية ${first.start} إلى الآية ${last.end}`;
        }
      } else {
        formattedRanges = `من سورة ${firstSurah} الآية ${first.start} إلى سورة ${lastSurah} الآية ${last.end}`;
      }
    } else {
      formattedRanges = formatVerseDescription(merged);
    }
    
    const minPage = segment[0];
    const maxPage = segment[segment.length - 1];
    
    if (minPage === maxPage) {
      return `ص ${minPage} (${formattedRanges})`;
    }
    return `ص ${minPage}-${maxPage} (${formattedRanges})`;
  }).join('، و');
};

const formatPages = (pages: number[]) => {
  return formatDetailedPages(pages);
};

export interface MemorizationUnit {
  title: string;
  pages: number[];
  verseRanges?: { surah: string; start: number; end: number }[];
  weight: number;
  isSurahUnit?: boolean;
}

interface UnitParsed {
  page: number;
  type: 'quarter' | 'half' | 'full' | 'other';
  index: number; // 1 to 4 for quarter, 1 to 2 for half, 1 for full
  title: string;
}

function parseUnit(u: { title: string; pages: number[] }): UnitParsed {
  const page = u.pages[0] || 0;
  let type: 'quarter' | 'half' | 'full' | 'other' = 'other';
  let index = 1;

  if (u.title.includes("الربع 1")) {
    type = 'quarter';
    index = 1;
  } else if (u.title.includes("الربع 2")) {
    type = 'quarter';
    index = 2;
  } else if (u.title.includes("الربع 3")) {
    type = 'quarter';
    index = 3;
  } else if (u.title.includes("الربع 4")) {
    type = 'quarter';
    index = 4;
  } else if (u.title.includes("النصف 1")) {
    type = 'half';
    index = 1;
  } else if (u.title.includes("النصف 2")) {
    type = 'half';
    index = 2;
  } else if (/^ص\s+\d+/.test(u.title.trim()) && u.pages.length === 1) {
    type = 'full';
    index = 1;
  }

  return { page, type, index, title: u.title };
}

function getVerseRangesForUnit(u: { title: string; pages: number[]; verseRanges?: VerseRange[] }): VerseRange[] {
  if (u.verseRanges && u.verseRanges.length > 0) {
    return u.verseRanges.map(r => ({ ...r }));
  }

  const parsedRanges = parseVerseRangesFromArabicText(u.title);
  if (parsedRanges.length > 0) {
    return parsedRanges;
  }

  const parsedJuzs = parseJuzsFromText(u.title);
  let juzRestrictedRanges: VerseRange[] | null = null;
  if (parsedJuzs.length > 0) {
    juzRestrictedRanges = getVerseRangesForJuzs(parsedJuzs);
  }

  const ranges: VerseRange[] = [];
  for (const p of u.pages) {
    const match = u.title.match(/(سورة\s+[^(]+)\s*\(الآيات\s*(\d+)-(\d+)\)/);
    if (match) {
      ranges.push({
        surah: match[1].trim(),
        start: parseInt(match[2]),
        end: parseInt(match[3])
      });
      continue;
    }
    
    let section: PageSection = "full";
    if (u.title.includes("النصف 1")) section = "first_half";
    else if (u.title.includes("النصف 2")) section = "second_half";
    else if (u.title.includes("الربع 1")) section = "first_quarter";
    else if (u.title.includes("الربع 2")) section = "second_quarter";
    else if (u.title.includes("الربع 3")) section = "third_quarter";
    else if (u.title.includes("الربع 4")) section = "fourth_quarter";
    
    const subsets = getPageVerseSubset(p, section);
    if (juzRestrictedRanges) {
      subsets.forEach(sub => {
        juzRestrictedRanges!.forEach(jr => {
          if (sub.surah === jr.surah) {
            const start = Math.max(sub.start, jr.start);
            const end = Math.min(sub.end, jr.end);
            if (start <= end) {
              ranges.push({ surah: sub.surah, start, end });
            }
          }
        });
      });
    } else {
      ranges.push(...subsets);
    }
  }
  return ranges;
}

export function formatArabicVerseRange(ranges: VerseRange[]): string {
  return formatVerseDescription(ranges);
}

export function formatSurahUnitsTitle(unitsToFormat: { title: string; pages: number[]; verseRanges?: VerseRange[] }[]): string {
  if (unitsToFormat.length === 0) return "";
  if (unitsToFormat.length === 1) return unitsToFormat[0].title;

  const rawRanges = unitsToFormat.flatMap(u => getVerseRangesForUnit(u));
  if (rawRanges.length === 0) {
    return unitsToFormat.map(u => u.title).join(" و");
  }

  const merged: VerseRange[] = [];
  for (const r of rawRanges) {
    const surahClean = r.surah.replace(/^سورة\s+/, "").trim();
    const last = merged[merged.length - 1];
    if (last && last.surah === surahClean) {
      last.start = Math.min(last.start, r.start);
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ surah: surahClean, start: r.start, end: r.end });
    }
  }

  const isFullSurah = (r: VerseRange): boolean => {
    const meta = SURAH_METADATAList.find(s => s.name === r.surah);
    return meta ? (r.start === 1 && r.end >= meta.endVerse) : false;
  };

  const formatSingleRange = (r: VerseRange): string => {
    if (isFullSurah(r)) {
      return `سورة ${r.surah} كاملة (الآيات 1-${r.end})`;
    }
    if (r.start === r.end) {
      return `سورة ${r.surah} (الآية ${r.start})`;
    }
    return `سورة ${r.surah} (الآيات ${r.start}-${r.end})`;
  };

  // Group runs of 3+ full surahs into "من سورة X إلى سورة Y"
  const parts: string[] = [];
  let i = 0;
  while (i < merged.length) {
    if (isFullSurah(merged[i])) {
      let j = i;
      while (j < merged.length && isFullSurah(merged[j])) {
        j++;
      }
      const runLength = j - i;
      if (runLength >= 3) {
        const runSlice = merged.slice(i, j);
        const indices = runSlice
          .map(r => SURAH_METADATAList.findIndex(s => s.name === r.surah))
          .filter(idx => idx !== -1);
        if (indices.length >= 2) {
          const minIdx = Math.min(...indices);
          const maxIdx = Math.max(...indices);
          const startMeta = SURAH_METADATAList[minIdx];
          const endMeta = SURAH_METADATAList[maxIdx];
          parts.push(`من سورة ${startMeta.name} الآية 1 إلى سورة ${endMeta.name} الآية ${endMeta.endVerse}`);
        } else {
          const firstR = merged[i];
          const lastR = merged[j - 1];
          parts.push(`من سورة ${firstR.surah} الآية ${firstR.start} إلى سورة ${lastR.surah} الآية ${lastR.end}`);
        }
        i = j;
        continue;
      }
    }
    parts.push(formatSingleRange(merged[i]));
    i++;
  }

  return parts.join(" و");
}

export function formatUnitsTitle(unitsToFormat: { title: string; pages: number[]; verseRanges?: VerseRange[]; isSurahUnit?: boolean }[]): string {
  if (unitsToFormat.length === 0) return "";
  if (unitsToFormat.some(u => u.isSurahUnit)) {
    return formatSurahUnitsTitle(unitsToFormat);
  }

  // Handle Quarter-Hizb units cleanly without dropping Hizb labels
  const allQuarterHizb = unitsToFormat.every(u => u.title.trim().startsWith("الحزب "));
  if (allQuarterHizb) {
    if (unitsToFormat.length === 1) {
      return unitsToFormat[0].title;
    }
    const allVerses = unitsToFormat.flatMap(u => getVerseRangesForUnit(u));
    const verseRangeText = formatArabicVerseRange(allVerses);
    const extractHizbPrefix = (t: string) => {
      const m = t.match(/^(الحزب\s+\d+\s*\([^)]+\))/);
      return m ? m[1] : t;
    };
    const firstLabel = extractHizbPrefix(unitsToFormat[0].title);
    const lastLabel = extractHizbPrefix(unitsToFormat[unitsToFormat.length - 1].title);
    return verseRangeText ? `من ${firstLabel} إلى ${lastLabel} (${verseRangeText})` : `${firstLabel} إلى ${lastLabel}`;
  }
  
  const parsed = unitsToFormat.map(u => parseUnit(u));
  const allPages = [...new Set(unitsToFormat.flatMap(u => u.pages))].sort((a, b) => a - b);
  const validParsed = parsed.filter(p => p.page > 0);

  let allQuarters = validParsed.length > 0 && validParsed.every(p => p.type === 'quarter');
  let allHalves = validParsed.length > 0 && validParsed.every(p => p.type === 'half');
  let allFullPages = validParsed.length > 0 && validParsed.every(p => p.type === 'full');

  // Keep explicit Quarter/Half labels whenever a page has fewer verses than its split count
  // (e.g. p.48 with 1 verse for halves/quarters, or 3-verse pages like p.106 for quarters)
  const hasFewVersesForSplit = allPages.some(p => {
    const ranges = getVerseRangeForPage(p);
    let total = 0;
    ranges.forEach(r => {
      total += (r.end - r.start + 1);
    });
    if (allQuarters) return total < 4;
    if (allHalves) return total < 2;
    return total <= 2;
  });

  // If every page has enough distinct verses for each quarter/half, omit the quarter/half label
  // and let the exact page + Surah/Ayah range speak clearly
  if (!hasFewVersesForSplit && (allQuarters || allHalves)) {
    allQuarters = false;
    allHalves = false;
    allFullPages = true;
  }
  
  const minPage = allPages[0];
  const maxPage = allPages[allPages.length - 1];
  
  let sectionDesc = "";
  
  if (allQuarters) {
    const quarterWords: Record<number, string> = {
      1: "الربع الأول",
      2: "الربع الثاني",
      3: "الربع الثالث",
      4: "الربع الرابع"
    };
    
    if (minPage === maxPage) {
      const idxs = validParsed.map(p => p.index).sort((a, b) => a - b);
      const startQ = idxs[0];
      const endQ = idxs[idxs.length - 1];
      
      if (startQ === 1 && endQ === 4) {
        sectionDesc = `ص ${minPage}`;
      } else if (startQ === endQ) {
        sectionDesc = `ص ${minPage} ${quarterWords[startQ]}`;
      } else {
        sectionDesc = `ص ${minPage} ${quarterWords[startQ]} إلى ${quarterWords[endQ]}`;
      }
    } else {
      const startPageUnits = validParsed.filter(p => p.page === minPage).sort((a, b) => a.index - b.index);
      const endPageUnits = validParsed.filter(p => p.page === maxPage).sort((a, b) => a.index - b.index);
      const startQ = startPageUnits[0]?.index || 1;
      const endQ = endPageUnits[endPageUnits.length - 1]?.index || 4;
      
      const startLabel = ` ${quarterWords[startQ]}`;
      const endLabel = ` ${quarterWords[endQ]}`;
      
      sectionDesc = `من ص ${minPage}${startLabel} إلى ص ${maxPage}${endLabel}`;
    }
  } else if (allHalves) {
    const halfWords: Record<number, string> = {
      1: "النصف الأول",
      2: "النصف الثاني"
    };
    
    if (minPage === maxPage) {
      const idxs = validParsed.map(p => p.index).sort((a, b) => a - b);
      const startH = idxs[0];
      const endH = idxs[idxs.length - 1];
      
      if (startH === 1 && endH === 2) {
        sectionDesc = `ص ${minPage}`;
      } else if (startH === endH) {
        sectionDesc = `ص ${minPage} ${halfWords[startH]}`;
      } else {
        sectionDesc = `ص ${minPage} ${halfWords[startH]} إلى ${halfWords[endH]}`;
      }
    } else {
      const startPageUnits = validParsed.filter(p => p.page === minPage).sort((a, b) => a.index - b.index);
      const endPageUnits = validParsed.filter(p => p.page === maxPage).sort((a, b) => a.index - b.index);
      const startH = startPageUnits[0]?.index || 1;
      const endH = endPageUnits[endPageUnits.length - 1]?.index || 2;
      
      const startLabel = ` ${halfWords[startH]}`;
      const endLabel = ` ${halfWords[endH]}`;
      
      sectionDesc = `من ص ${minPage}${startLabel} إلى ص ${maxPage}${endLabel}`;
    }
  } else if (allFullPages || allPages.length > 0) {
    if (minPage === maxPage) {
      sectionDesc = `ص ${minPage}`;
    } else {
      // Group contiguous runs in appearance order so descending-by-surah multi-surah spans
      // (e.g. [467..470, 458..460]) never display as a misleading "ص 458 إلى 470".
      const isContiguous = allPages.every((p, idx) => idx === 0 || p === allPages[idx - 1] + 1);
      if (isContiguous) {
        sectionDesc = `ص ${minPage} إلى ${maxPage}`;
      } else {
        const orderedUniquePages: number[] = [];
        for (const u of unitsToFormat) {
          for (const p of u.pages) {
            if (!orderedUniquePages.includes(p)) orderedUniquePages.push(p);
          }
        }
        const runs: { start: number; end: number }[] = [];
        for (const p of orderedUniquePages) {
          const last = runs[runs.length - 1];
          if (last && p === last.end + 1) {
            last.end = p;
          } else {
            runs.push({ start: p, end: p });
          }
        }
        sectionDesc = runs
          .map(r => (r.start === r.end ? `ص ${r.start}` : `ص ${r.start} إلى ${r.end}`))
          .join("، و");
      }
    }
  }
  
  const allVerses: VerseRange[] = [];
  for (const u of unitsToFormat) {
    allVerses.push(...getVerseRangesForUnit(u));
  }
  
  const verseRangeText = formatArabicVerseRange(allVerses);
  
  if (sectionDesc) {
    if (verseRangeText) {
      return `${sectionDesc} (${verseRangeText})`;
    }
    return sectionDesc;
  }
  
  if (verseRangeText) {
    return verseRangeText;
  }
  
  return unitsToFormat.map(u => u.title).join(" و ");
}

export function getAdjustedVerseRangeForPage(page: number, plan?: QuranPlan, contextPages?: number[]): VerseRange[] {
  const originalRanges = getVerseRangeForPage(page);
  
  if (page === 121) {
    if (contextPages) {
      const hasJuz7Pages = contextPages.some(p => p > 121 && p <= 141);
      const hasJuz6Pages = contextPages.some(p => p >= 102 && p < 121);
      if (hasJuz7Pages && !hasJuz6Pages) {
        return [{ surah: "المائدة", start: 82, end: 82 }];
      }
      if (hasJuz6Pages && !hasJuz7Pages) {
        return [{ surah: "المائدة", start: 77, end: 81 }];
      }
    }
    if (plan) {
      const isJuz7 = 
        plan.selectedJuzsToMemorize?.includes(7) ||
        plan.selectedReviewJuzs?.includes(7) ||
        plan.selectedFixationJuzs?.includes(7) ||
        (plan.startPage && Number(plan.startPage) >= 121) ||
        (plan.memorizationTargetPages && plan.memorizationTargetPages.some(p => p > 121 && p <= 141));
        
      const isJuz6 = 
        plan.selectedJuzsToMemorize?.includes(6) ||
        plan.selectedReviewJuzs?.includes(6) ||
        plan.selectedFixationJuzs?.includes(6) ||
        (plan.endPage && Number(plan.endPage) <= 121) ||
        (plan.memorizationTargetPages && plan.memorizationTargetPages.some(p => p >= 102 && p < 121));
        
      if (isJuz7 && !isJuz6) {
        return [{ surah: "المائدة", start: 82, end: 82 }];
      }
      if (isJuz6 && !isJuz7) {
        return [{ surah: "المائدة", start: 77, end: 81 }];
      }
    }
  }
  
  if (page === 201) {
    if (contextPages) {
      const hasJuz11Pages = contextPages.some(p => p > 201 && p <= 221);
      const hasJuz10Pages = contextPages.some(p => p >= 182 && p < 201);
      if (hasJuz11Pages && !hasJuz10Pages) {
        return [{ surah: "التوبة", start: 93, end: 93 }];
      }
      if (hasJuz10Pages && !hasJuz11Pages) {
        return [{ surah: "التوبة", start: 87, end: 92 }];
      }
    }
    if (plan) {
      const isJuz11 = 
        plan.selectedJuzsToMemorize?.includes(11) ||
        plan.selectedReviewJuzs?.includes(11) ||
        plan.selectedFixationJuzs?.includes(11) ||
        (plan.startPage && Number(plan.startPage) >= 201) ||
        (plan.memorizationTargetPages && plan.memorizationTargetPages.some(p => p > 201 && p <= 221));
        
      const isJuz10 = 
        plan.selectedJuzsToMemorize?.includes(10) ||
        plan.selectedReviewJuzs?.includes(10) ||
        plan.selectedFixationJuzs?.includes(10) ||
        (plan.endPage && Number(plan.endPage) <= 201) ||
        (plan.memorizationTargetPages && plan.memorizationTargetPages.some(p => p >= 182 && p < 201));
        
      if (isJuz11 && !isJuz10) {
        return [{ surah: "التوبة", start: 93, end: 93 }];
      }
      if (isJuz10 && !isJuz11) {
        return [{ surah: "التوبة", start: 87, end: 92 }];
      }
    }
  }
  
  if (page === 502) {
    if (contextPages) {
      const hasJuz26Pages = contextPages.some(p => p > 502 && p <= 521);
      const hasJuz25Pages = contextPages.some(p => p >= 482 && p < 502);
      if (hasJuz26Pages && !hasJuz25Pages) {
        return [{ surah: "الأحقاف", start: 1, end: 5 }];
      }
      if (hasJuz25Pages && !hasJuz26Pages) {
        return [{ surah: "الجاثية", start: 33, end: 37 }];
      }
    }
    if (plan) {
      const isJuz26 = 
        plan.selectedJuzsToMemorize?.includes(26) ||
        plan.selectedReviewJuzs?.includes(26) ||
        plan.selectedFixationJuzs?.includes(26) ||
        (plan.startPage && Number(plan.startPage) >= 502) ||
        (plan.memorizationTargetPages && plan.memorizationTargetPages.some(p => p > 502 && p <= 521));
        
      const isJuz25 = 
        plan.selectedJuzsToMemorize?.includes(25) ||
        plan.selectedReviewJuzs?.includes(25) ||
        plan.selectedFixationJuzs?.includes(25) ||
        (plan.endPage && Number(plan.endPage) <= 502) ||
        (plan.memorizationTargetPages && plan.memorizationTargetPages.some(p => p >= 482 && p < 502));
        
      if (isJuz26 && !isJuz25) {
        return [{ surah: "الأحقاف", start: 1, end: 5 }];
      }
      if (isJuz25 && !isJuz26) {
        return [{ surah: "الجاثية", start: 33, end: 37 }];
      }
    }
  }
  
  return originalRanges;
}

export function getAdjustedPageVerseSubset(page: number, plan?: QuranPlan, contextPages?: number[], section?: PageSection): VerseRange[] {
  const adjustedRanges = getAdjustedVerseRangeForPage(page, plan, contextPages);
  return getVerseSubsetFromRanges(adjustedRanges, section);
}

export function getAdjustedPageVerseDescription(page: number, plan?: QuranPlan, contextPages?: number[], section?: PageSection): string {
  const subset = getAdjustedPageVerseSubset(page, plan, contextPages, section);
  if (subset.length === 0) return "";
  return formatVerseDescription(subset);
}

export function getPageUnits(p: number, pagesPerDay: number, plan?: QuranPlan): MemorizationUnit[] {
  const makeSpecialUnit = (title: string, pageNum: number, weight: number, verseRanges: VerseRange[]): MemorizationUnit => ({
    title,
    pages: [pageNum],
    weight,
    verseRanges,
  });

  if (p === 1) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 1 (سورة الفاتحة من الآية 1 إلى الآية 3)", 1, 0.25, [{ surah: "الفاتحة", start: 1, end: 3 }]),
        makeSpecialUnit("ص 1 (سورة الفاتحة من الآية 4 إلى الآية 7)", 1, 0.25, [{ surah: "الفاتحة", start: 4, end: 7 }]),
      ];
    }
    return [makeSpecialUnit("ص 1 (سورة الفاتحة من الآية 1 إلى الآية 7)", 1, 0.5, [{ surah: "الفاتحة", start: 1, end: 7 }])];
  }

  if (p === 2) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 2 (النصف 1 - سورة البقرة من الآية 1 إلى الآية 2)", 2, 0.25, [{ surah: "البقرة", start: 1, end: 2 }]),
        makeSpecialUnit("ص 2 (النصف 2 - سورة البقرة من الآية 3 إلى الآية 5)", 2, 0.25, [{ surah: "البقرة", start: 3, end: 5 }]),
      ];
    }
    return [makeSpecialUnit("ص 2 (سورة البقرة من الآية 1 إلى الآية 5)", 2, 0.5, [{ surah: "البقرة", start: 1, end: 5 }])];
  }

  // Exact Madinah Mushaf Juz 30 multi-surah / short-surah page divisions matching quran_pages.json
  if (p === 587) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 587 (سورة الانفطار من الآية 1 إلى الآية 10)", 587, 0.25, [{ surah: "الانفطار", start: 1, end: 10 }]),
        makeSpecialUnit("ص 587 (سورة الانفطار من الآية 11 إلى الآية 19)", 587, 0.25, [{ surah: "الانفطار", start: 11, end: 19 }]),
        makeSpecialUnit("ص 587 (سورة المطففين من الآية 1 إلى الآية 3)", 587, 0.25, [{ surah: "المطففين", start: 1, end: 3 }]),
        makeSpecialUnit("ص 587 (سورة المطففين من الآية 4 إلى الآية 6)", 587, 0.25, [{ surah: "المطففين", start: 4, end: 6 }]),
      ];
    } else if (pagesPerDay === 0.5) {
      return [
        makeSpecialUnit("ص 587 (سورة الانفطار من الآية 1 إلى الآية 19)", 587, 0.5, [{ surah: "الانفطار", start: 1, end: 19 }]),
        makeSpecialUnit("ص 587 (سورة المطففين من الآية 1 إلى الآية 6)", 587, 0.5, [{ surah: "المطففين", start: 1, end: 6 }]),
      ];
    }
  }

  if (p === 591) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 591 (سورة الطارق من الآية 1 إلى الآية 8)", 591, 0.25, [{ surah: "الطارق", start: 1, end: 8 }]),
        makeSpecialUnit("ص 591 (سورة الطارق من الآية 9 إلى الآية 17)", 591, 0.25, [{ surah: "الطارق", start: 9, end: 17 }]),
        makeSpecialUnit("ص 591 (سورة الأعلى من الآية 1 إلى الآية 8)", 591, 0.25, [{ surah: "الأعلى", start: 1, end: 8 }]),
        makeSpecialUnit("ص 591 (سورة الأعلى من الآية 9 إلى الآية 15)", 591, 0.25, [{ surah: "الأعلى", start: 9, end: 15 }]),
      ];
    } else if (pagesPerDay === 0.5) {
      return [
        makeSpecialUnit("ص 591 (سورة الطارق من الآية 1 إلى الآية 17)", 591, 0.5, [{ surah: "الطارق", start: 1, end: 17 }]),
        makeSpecialUnit("ص 591 (سورة الأعلى من الآية 1 إلى الآية 15)", 591, 0.5, [{ surah: "الأعلى", start: 1, end: 15 }]),
      ];
    }
  }

  if (p === 592) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 592 (سورة الأعلى من الآية 16 إلى الآية 19)", 592, 0.25, [{ surah: "الأعلى", start: 16, end: 19 }]),
        makeSpecialUnit("ص 592 (سورة الغاشية من الآية 1 إلى الآية 8)", 592, 0.25, [{ surah: "الغاشية", start: 1, end: 8 }]),
        makeSpecialUnit("ص 592 (سورة الغاشية من الآية 9 إلى الآية 17)", 592, 0.25, [{ surah: "الغاشية", start: 9, end: 17 }]),
        makeSpecialUnit("ص 592 (سورة الغاشية من الآية 18 إلى الآية 26)", 592, 0.25, [{ surah: "الغاشية", start: 18, end: 26 }]),
      ];
    } else if (pagesPerDay === 0.5) {
      return [
        makeSpecialUnit("ص 592 (من سورة الأعلى الآية 16 إلى سورة الغاشية الآية 11)", 592, 0.5, [
          { surah: "الأعلى", start: 16, end: 19 },
          { surah: "الغاشية", start: 1, end: 11 },
        ]),
        makeSpecialUnit("ص 592 (سورة الغاشية من الآية 12 إلى الآية 26)", 592, 0.5, [{ surah: "الغاشية", start: 12, end: 26 }]),
      ];
    }
  }

  if (p === 594) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 594 (سورة الفجر من الآية 24 إلى الآية 30)", 594, 0.25, [{ surah: "الفجر", start: 24, end: 30 }]),
        makeSpecialUnit("ص 594 (سورة البلد من الآية 1 إلى الآية 7)", 594, 0.25, [{ surah: "البلد", start: 1, end: 7 }]),
        makeSpecialUnit("ص 594 (سورة البلد من الآية 8 إلى الآية 14)", 594, 0.25, [{ surah: "البلد", start: 8, end: 14 }]),
        makeSpecialUnit("ص 594 (سورة البلد من الآية 15 إلى الآية 20)", 594, 0.25, [{ surah: "البلد", start: 15, end: 20 }]),
      ];
    } else if (pagesPerDay === 0.5) {
      return [
        makeSpecialUnit("ص 594 (من سورة الفجر الآية 24 إلى سورة البلد الآية 7)", 594, 0.5, [
          { surah: "الفجر", start: 24, end: 30 },
          { surah: "البلد", start: 1, end: 7 },
        ]),
        makeSpecialUnit("ص 594 (سورة البلد من الآية 8 إلى الآية 20)", 594, 0.5, [{ surah: "البلد", start: 8, end: 20 }]),
      ];
    }
  }

  if (p === 595) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 595 (سورة الشمس من الآية 1 إلى الآية 8)", 595, 0.25, [{ surah: "الشمس", start: 1, end: 8 }]),
        makeSpecialUnit("ص 595 (سورة الشمس من الآية 9 إلى الآية 15)", 595, 0.25, [{ surah: "الشمس", start: 9, end: 15 }]),
        makeSpecialUnit("ص 595 (سورة الليل من الآية 1 إلى الآية 7)", 595, 0.25, [{ surah: "الليل", start: 1, end: 7 }]),
        makeSpecialUnit("ص 595 (سورة الليل من الآية 8 إلى الآية 14)", 595, 0.25, [{ surah: "الليل", start: 8, end: 14 }]),
      ];
    } else if (pagesPerDay === 0.5) {
      return [
        makeSpecialUnit("ص 595 (سورة الشمس من الآية 1 إلى الآية 15)", 595, 0.5, [{ surah: "الشمس", start: 1, end: 15 }]),
        makeSpecialUnit("ص 595 (سورة الليل من الآية 1 إلى الآية 14)", 595, 0.5, [{ surah: "الليل", start: 1, end: 14 }]),
      ];
    }
  }

  if (p === 596) {
    return [
      makeSpecialUnit("ص 596 (سورة الليل من الآية 15 إلى الآية 21)", 596, 0.25, [{ surah: "الليل", start: 15, end: 21 }]),
      makeSpecialUnit("ص 596 (سورة الضحى من الآية 1 إلى الآية 11)", 596, 0.25, [{ surah: "الضحى", start: 1, end: 11 }]),
      makeSpecialUnit("ص 596 (سورة الشرح من الآية 1 إلى الآية 8)", 596, 0.25, [{ surah: "الشرح", start: 1, end: 8 }]),
    ];
  }

  if (p === 597) {
    if (pagesPerDay === 0.25) {
      return [
        makeSpecialUnit("ص 597 (سورة التين من الآية 1 إلى الآية 8)", 597, 0.25, [{ surah: "التين", start: 1, end: 8 }]),
        makeSpecialUnit("ص 597 (سورة العلق من الآية 1 إلى الآية 8)", 597, 0.25, [{ surah: "العلق", start: 1, end: 8 }]),
        makeSpecialUnit("ص 597 (سورة العلق من الآية 9 إلى الآية 19)", 597, 0.25, [{ surah: "العلق", start: 9, end: 19 }]),
      ];
    } else {
      return [
        makeSpecialUnit("ص 597 (سورة التين من الآية 1 إلى الآية 8)", 597, 0.25, [{ surah: "التين", start: 1, end: 8 }]),
        makeSpecialUnit("ص 597 (سورة العلق من الآية 1 إلى الآية 19)", 597, 0.5, [{ surah: "العلق", start: 1, end: 19 }]),
      ];
    }
  }

  if (p === 598) {
    return [
      makeSpecialUnit("ص 598 (سورة القدر من الآية 1 إلى الآية 5)", 598, 0.25, [{ surah: "القدر", start: 1, end: 5 }]),
      makeSpecialUnit("ص 598 (سورة البينة من الآية 1 إلى الآية 7)", 598, 0.25, [{ surah: "البينة", start: 1, end: 7 }]),
    ];
  }

  if (p === 599) {
    return [
      makeSpecialUnit("ص 599 (سورة البينة الآية 8)", 599, 0.25, [{ surah: "البينة", start: 8, end: 8 }]),
      makeSpecialUnit("ص 599 (سورة الزلزلة من الآية 1 إلى الآية 8)", 599, 0.25, [{ surah: "الزلزلة", start: 1, end: 8 }]),
      makeSpecialUnit("ص 599 (سورة العاديات من الآية 1 إلى الآية 9)", 599, 0.25, [{ surah: "العاديات", start: 1, end: 9 }]),
    ];
  }

  if (p === 600) {
    return [
      makeSpecialUnit("ص 600 (سورة العاديات من الآية 10 إلى الآية 11)", 600, 0.25, [{ surah: "العاديات", start: 10, end: 11 }]),
      makeSpecialUnit("ص 600 (سورة القارعة من الآية 1 إلى الآية 11)", 600, 0.25, [{ surah: "القارعة", start: 1, end: 11 }]),
      makeSpecialUnit("ص 600 (سورة التكاثر من الآية 1 إلى الآية 8)", 600, 0.25, [{ surah: "التكاثر", start: 1, end: 8 }]),
    ];
  }

  if (p === 601) {
    return [
      makeSpecialUnit("ص 601 (سورة العصر من الآية 1 إلى الآية 3)", 601, 0.25, [{ surah: "العصر", start: 1, end: 3 }]),
      makeSpecialUnit("ص 601 (سورة الهمزة من الآية 1 إلى الآية 9)", 601, 0.25, [{ surah: "الهمزة", start: 1, end: 9 }]),
      makeSpecialUnit("ص 601 (سورة الفيل من الآية 1 إلى الآية 5)", 601, 0.25, [{ surah: "الفيل", start: 1, end: 5 }]),
    ];
  }

  if (p === 602) {
    return [
      makeSpecialUnit("ص 602 (سورة قريش من الآية 1 إلى الآية 4)", 602, 0.25, [{ surah: "قريش", start: 1, end: 4 }]),
      makeSpecialUnit("ص 602 (سورة الماعون من الآية 1 إلى الآية 7)", 602, 0.25, [{ surah: "الماعون", start: 1, end: 7 }]),
      makeSpecialUnit("ص 602 (سورة الكوثر من الآية 1 إلى الآية 3)", 602, 0.25, [{ surah: "الكوثر", start: 1, end: 3 }]),
    ];
  }

  if (p === 603) {
    return [
      makeSpecialUnit("ص 603 (سورة الكافرون من الآية 1 إلى الآية 6)", 603, 0.25, [{ surah: "الكافرون", start: 1, end: 6 }]),
      makeSpecialUnit("ص 603 (سورة النصر من الآية 1 إلى الآية 3)", 603, 0.25, [{ surah: "النصر", start: 1, end: 3 }]),
      makeSpecialUnit("ص 603 (سورة المسد من الآية 1 إلى الآية 5)", 603, 0.25, [{ surah: "المسد", start: 1, end: 5 }]),
    ];
  }

  if (p === 604) {
    return [
      makeSpecialUnit("ص 604 (سورة الإخلاص من الآية 1 إلى الآية 4)", 604, 0.25, [{ surah: "الإخلاص", start: 1, end: 4 }]),
      makeSpecialUnit("ص 604 (سورة الفلق من الآية 1 إلى الآية 5)", 604, 0.25, [{ surah: "الفلق", start: 1, end: 5 }]),
      makeSpecialUnit("ص 604 (سورة الناس من الآية 1 إلى الآية 6)", 604, 0.25, [{ surah: "الناس", start: 1, end: 6 }]),
    ];
  }

  if (pagesPerDay === 0.5) {
    const h1 = getAdjustedPageVerseSubset(p, plan, [p], 'first_half');
    const h2 = getAdjustedPageVerseSubset(p, plan, [p], 'second_half');
    return [
      { title: `ص ${p} (النصف 1 - ${formatVerseDescription(h1)})`, pages: [p], weight: 0.5, verseRanges: h1 },
      { title: `ص ${p} (النصف 2 - ${formatVerseDescription(h2)})`, pages: [p], weight: 0.5, verseRanges: h2 }
    ];
  } else if (pagesPerDay === 0.25) {
    const q1 = getAdjustedPageVerseSubset(p, plan, [p], 'first_quarter');
    const q2 = getAdjustedPageVerseSubset(p, plan, [p], 'second_quarter');
    const q3 = getAdjustedPageVerseSubset(p, plan, [p], 'third_quarter');
    const q4 = getAdjustedPageVerseSubset(p, plan, [p], 'fourth_quarter');
    return [
      { title: `ص ${p} (الربع 1 - ${formatVerseDescription(q1)})`, pages: [p], weight: 0.25, verseRanges: q1 },
      { title: `ص ${p} (الربع 2 - ${formatVerseDescription(q2)})`, pages: [p], weight: 0.25, verseRanges: q2 },
      { title: `ص ${p} (الربع 3 - ${formatVerseDescription(q3)})`, pages: [p], weight: 0.25, verseRanges: q3 },
      { title: `ص ${p} (الربع 4 - ${formatVerseDescription(q4)})`, pages: [p], weight: 0.25, verseRanges: q4 }
    ];
  } else {
    const full = getAdjustedPageVerseSubset(p, plan, [p], 'full');
    return [
      { title: `ص ${p} (${formatVerseDescription(full)})`, pages: [p], weight: 1.0, verseRanges: full }
    ];
  }
}


export function getQuartersForJuzs(juzs: number[]): number[] {
  const qs: number[] = [];
  juzs.forEach(j => {
    for (let i = (j-1)*8 + 1; i <= j*8; i++) qs.push(i);
  });
  return qs;
}

export function getSevenCastlesJuzForPlan(plan?: Partial<QuranPlan>): number {
  if (!plan) return 29;
  if (plan.juzNumber && plan.juzNumber >= 28 && plan.juzNumber <= 30) {
    return plan.juzNumber;
  }
  const sp = Number(plan.startPage || 562);
  if (sp >= 542 && sp <= 561) return 28;
  if (sp >= 562 && sp <= 581) return 29;
  if (sp >= 582 && sp <= 604) return 30;
  return 29;
}

export function getSevenCastlesJuzSurahUnits(juzNum: number, isDescending: boolean): MemorizationUnit[] {
  const makePart = (
    title: string,
    pages: number[],
    verseRanges: { surah: string; start: number; end: number }[]
  ): MemorizationUnit => ({
    title,
    pages,
    verseRanges,
    weight: 1,
    isSurahUnit: true,
  });

  if (juzNum === 28) {
    // الجزء 28 (قد سمع): 9 سور = 9 أسابيع (4 أيام حفظ لكل سورة = 36 يوم حفظ = 6 قلاع كاملة)
    const weeksAscending: MemorizationUnit[][] = [
      // الأسبوع 1: سورة المجادلة (22 آية، ص 542-545)
      [
        makePart("سورة المجادلة (الآيات 1-6)", [542], [{ surah: "المجادلة", start: 1, end: 6 }]),
        makePart("سورة المجادلة (الآيات 7-11)", [543], [{ surah: "المجادلة", start: 7, end: 11 }]),
        makePart("سورة المجادلة (الآيات 12-16)", [544], [{ surah: "المجادلة", start: 12, end: 16 }]),
        makePart("سورة المجادلة (الآيات 17-22)", [544, 545], [{ surah: "المجادلة", start: 17, end: 22 }]),
      ],
      // الأسبوع 2: سورة الحشر (24 آية، ص 545-548)
      [
        makePart("سورة الحشر (الآيات 1-5)", [545, 546], [{ surah: "الحشر", start: 1, end: 5 }]),
        makePart("سورة الحشر (الآيات 6-9)", [546], [{ surah: "الحشر", start: 6, end: 9 }]),
        makePart("سورة الحشر (الآيات 10-16)", [547], [{ surah: "الحشر", start: 10, end: 16 }]),
        makePart("سورة الحشر (الآيات 17-24)", [548], [{ surah: "الحشر", start: 17, end: 24 }]),
      ],
      // الأسبوع 3: سورة الممتحنة (13 آية، ص 549-551)
      [
        makePart("سورة الممتحنة (الآيات 1-3)", [549], [{ surah: "الممتحنة", start: 1, end: 3 }]),
        makePart("سورة الممتحنة (الآيات 4-6)", [549, 550], [{ surah: "الممتحنة", start: 4, end: 6 }]),
        makePart("سورة الممتحنة (الآيات 7-9)", [550], [{ surah: "الممتحنة", start: 7, end: 9 }]),
        makePart("سورة الممتحنة (الآيات 10-13)", [550, 551], [{ surah: "الممتحنة", start: 10, end: 13 }]),
      ],
      // الأسبوع 4: سورة الصف (14 آية، ص 551-552)
      [
        makePart("سورة الصف (الآيات 1-4)", [551], [{ surah: "الصف", start: 1, end: 4 }]),
        makePart("سورة الصف (الآيات 5-7)", [551, 552], [{ surah: "الصف", start: 5, end: 7 }]),
        makePart("سورة الصف (الآيات 8-11)", [552], [{ surah: "الصف", start: 8, end: 11 }]),
        makePart("سورة الصف (الآيات 12-14)", [552], [{ surah: "الصف", start: 12, end: 14 }]),
      ],
      // الأسبوع 5: سورة الجمعة (11 آية، ص 553-554)
      [
        makePart("سورة الجمعة (الآيات 1-4)", [553], [{ surah: "الجمعة", start: 1, end: 4 }]),
        makePart("سورة الجمعة (الآيات 5-8)", [553], [{ surah: "الجمعة", start: 5, end: 8 }]),
        makePart("سورة الجمعة (الآيات 9-10)", [554], [{ surah: "الجمعة", start: 9, end: 10 }]),
        makePart("سورة الجمعة (الآية 11)", [554], [{ surah: "الجمعة", start: 11, end: 11 }]),
      ],
      // الأسبوع 6: سورة المنافقون (11 آية، ص 554-555)
      [
        makePart("سورة المنافقون (الآيات 1-4)", [554], [{ surah: "المنافقون", start: 1, end: 4 }]),
        makePart("سورة المنافقون (الآيات 5-6)", [555], [{ surah: "المنافقون", start: 5, end: 6 }]),
        makePart("سورة المنافقون (الآيات 7-8)", [555], [{ surah: "المنافقون", start: 7, end: 8 }]),
        makePart("سورة المنافقون (الآيات 9-11)", [555], [{ surah: "المنافقون", start: 9, end: 11 }]),
      ],
      // الأسبوع 7: سورة التغابن (18 آية، ص 556-557)
      [
        makePart("سورة التغابن (الآيات 1-5)", [556], [{ surah: "التغابن", start: 1, end: 5 }]),
        makePart("سورة التغابن (الآيات 6-9)", [556], [{ surah: "التغابن", start: 6, end: 9 }]),
        makePart("سورة التغابن (الآيات 10-13)", [557], [{ surah: "التغابن", start: 10, end: 13 }]),
        makePart("سورة التغابن (الآيات 14-18)", [557], [{ surah: "التغابن", start: 14, end: 18 }]),
      ],
      // الأسبوع 8: سورة الطلاق (12 آية، ص 558-559)
      [
        makePart("سورة الطلاق (الآيات 1-2)", [558], [{ surah: "الطلاق", start: 1, end: 2 }]),
        makePart("سورة الطلاق (الآيات 3-5)", [558], [{ surah: "الطلاق", start: 3, end: 5 }]),
        makePart("سورة الطلاق (الآيات 6-9)", [559], [{ surah: "الطلاق", start: 6, end: 9 }]),
        makePart("سورة الطلاق (الآيات 10-12)", [559], [{ surah: "الطلاق", start: 10, end: 12 }]),
      ],
      // الأسبوع 9: سورة التحريم (12 آية، ص 560-561)
      [
        makePart("سورة التحريم (الآيات 1-4)", [560], [{ surah: "التحريم", start: 1, end: 4 }]),
        makePart("سورة التحريم (الآيات 5-7)", [560], [{ surah: "التحريم", start: 5, end: 7 }]),
        makePart("سورة التحريم (الآيات 8-9)", [561], [{ surah: "التحريم", start: 8, end: 9 }]),
        makePart("سورة التحريم (الآيات 10-12)", [561], [{ surah: "التحريم", start: 10, end: 12 }]),
      ],
    ];
    const orderedWeeks = isDescending ? [...weeksAscending].reverse() : weeksAscending;
    return orderedWeeks.flat();
  }

  if (juzNum === 30) {
    // الجزء 30 (عمّ): تدرج متوازن على 9 أسابيع (36 يوم حفظ = 6 قلاع كاملة)
    // آخر 4 صفحات (601-604): صفحة كاملة (3 سور) في كل يوم حفظ، ثم التدرج (سورتان في اليوم، فسورة، فنصف سورة، فربع سورة للنبأ والنازعات)
    if (!isDescending) {
      const weeksAscending: MemorizationUnit[][] = [
        // الأسبوع 1: سورة النبأ (40 آية، ص 582-583) — 4 أيام حفظ
        [
          makePart("سورة النبأ (الآيات 1-16)", [582], [{ surah: "النبأ", start: 1, end: 16 }]),
          makePart("سورة النبأ (الآيات 17-30)", [582], [{ surah: "النبأ", start: 17, end: 30 }]),
          makePart("سورة النبأ (الآيات 31-36)", [583], [{ surah: "النبأ", start: 31, end: 36 }]),
          makePart("سورة النبأ (الآيات 37-40)", [583], [{ surah: "النبأ", start: 37, end: 40 }]),
        ],
        // الأسبوع 2: سورة النازعات (46 آية، ص 583-584) — 4 أيام حفظ
        [
          makePart("سورة النازعات (الآيات 1-14)", [583], [{ surah: "النازعات", start: 1, end: 14 }]),
          makePart("سورة النازعات (الآيات 15-26)", [584], [{ surah: "النازعات", start: 15, end: 26 }]),
          makePart("سورة النازعات (الآيات 27-39)", [584], [{ surah: "النازعات", start: 27, end: 39 }]),
          makePart("سورة النازعات (الآيات 40-46)", [584], [{ surah: "النازعات", start: 40, end: 46 }]),
        ],
        // الأسبوع 3: سورتا عبس والتكوير (ص 585-586) — كل سورة في يومين
        [
          makePart("سورة عبس (الآيات 1-23)", [585], [{ surah: "عبس", start: 1, end: 23 }]),
          makePart("سورة عبس (الآيات 24-42)", [585], [{ surah: "عبس", start: 24, end: 42 }]),
          makePart("سورة التكوير (الآيات 1-14)", [586], [{ surah: "التكوير", start: 1, end: 14 }]),
          makePart("سورة التكوير (الآيات 15-29)", [586], [{ surah: "التكوير", start: 15, end: 29 }]),
        ],
        // الأسبوع 4: سورتا الانفطار والمطففين (ص 587-589) — كل سورة في يومين
        [
          makePart("سورة الانفطار (الآيات 1-10)", [587], [{ surah: "الانفطار", start: 1, end: 10 }]),
          makePart("سورة الانفطار (الآيات 11-19)", [587], [{ surah: "الانفطار", start: 11, end: 19 }]),
          makePart("سورة المطففين (الآيات 1-17)", [587, 588], [{ surah: "المطففين", start: 1, end: 17 }]),
          makePart("سورة المطففين (الآيات 18-36)", [588, 589], [{ surah: "المطففين", start: 18, end: 36 }]),
        ],
        // الأسبوع 5: سورتا الانشقاق والبروج (ص 589-590) — كل سورة في يومين
        [
          makePart("سورة الانشقاق (الآيات 1-15)", [589], [{ surah: "الانشقاق", start: 1, end: 15 }]),
          makePart("سورة الانشقاق (الآيات 16-25)", [589], [{ surah: "الانشقاق", start: 16, end: 25 }]),
          makePart("سورة البروج (الآيات 1-11)", [590], [{ surah: "البروج", start: 1, end: 11 }]),
          makePart("سورة البروج (الآيات 12-22)", [590], [{ surah: "البروج", start: 12, end: 22 }]),
        ],
        // الأسبوع 6: سور الطارق والأعلى والغاشية والفجر (ص 591-594)
        [
          makePart("من سورة الطارق الآية 1 إلى سورة الأعلى الآية 19", [591, 592], [
            { surah: "الطارق", start: 1, end: 17 },
            { surah: "الأعلى", start: 1, end: 19 },
          ]),
          makePart("سورة الغاشية كاملة (الآيات 1-26)", [592], [{ surah: "الغاشية", start: 1, end: 26 }]),
          makePart("سورة الفجر (الآيات 1-16)", [593], [{ surah: "الفجر", start: 1, end: 16 }]),
          makePart("سورة الفجر (الآيات 17-30)", [593, 594], [{ surah: "الفجر", start: 17, end: 30 }]),
        ],
        // الأسبوع 7: سور البلد والشمس والليل والضحى والشرح (ص 594-596)
        [
          makePart("سورة البلد كاملة (الآيات 1-20)", [594], [{ surah: "البلد", start: 1, end: 20 }]),
          makePart("سورة الشمس كاملة (الآيات 1-15)", [595], [{ surah: "الشمس", start: 1, end: 15 }]),
          makePart("سورة الليل كاملة (الآيات 1-21)", [595, 596], [{ surah: "الليل", start: 1, end: 21 }]),
          makePart("من سورة الضحى الآية 1 إلى سورة الشرح الآية 8", [596], [
            { surah: "الضحى", start: 1, end: 11 },
            { surah: "الشرح", start: 1, end: 8 },
          ]),
        ],
        // الأسبوع 8: من سورة التين إلى سورة التكاثر (ص 597-600) — سورتان في كل يوم حفظ
        [
          makePart("من سورة التين الآية 1 إلى سورة العلق الآية 19", [597], [
            { surah: "التين", start: 1, end: 8 },
            { surah: "العلق", start: 1, end: 19 },
          ]),
          makePart("من سورة القدر الآية 1 إلى سورة البينة الآية 8", [598, 599], [
            { surah: "القدر", start: 1, end: 5 },
            { surah: "البينة", start: 1, end: 8 },
          ]),
          makePart("من سورة الزلزلة الآية 1 إلى سورة العاديات الآية 11", [599, 600], [
            { surah: "الزلزلة", start: 1, end: 8 },
            { surah: "العاديات", start: 1, end: 11 },
          ]),
          makePart("من سورة القارعة الآية 1 إلى سورة التكاثر الآية 8", [600], [
            { surah: "القارعة", start: 1, end: 11 },
            { surah: "التكاثر", start: 1, end: 8 },
          ]),
        ],
        // الأسبوع 9: آخر 4 صفحات من سورة العصر إلى سورة الناس (ص 601-604) — صفحة كاملة (3 سور) في كل يوم حفظ
        [
          makePart("ص 601 (من سورة العصر الآية 1 إلى سورة الفيل الآية 5)", [601], [
            { surah: "العصر", start: 1, end: 3 },
            { surah: "الهمزة", start: 1, end: 9 },
            { surah: "الفيل", start: 1, end: 5 },
          ]),
          makePart("ص 602 (من سورة قريش الآية 1 إلى سورة الكوثر الآية 3)", [602], [
            { surah: "قريش", start: 1, end: 4 },
            { surah: "الماعون", start: 1, end: 7 },
            { surah: "الكوثر", start: 1, end: 3 },
          ]),
          makePart("ص 603 (من سورة الكافرون الآية 1 إلى سورة المسد الآية 5)", [603], [
            { surah: "الكافرون", start: 1, end: 6 },
            { surah: "النصر", start: 1, end: 3 },
            { surah: "المسد", start: 1, end: 5 },
          ]),
          makePart("ص 604 (من سورة الإخلاص الآية 1 إلى سورة الناس الآية 6)", [604], [
            { surah: "الإخلاص", start: 1, end: 4 },
            { surah: "الفلق", start: 1, end: 5 },
            { surah: "الناس", start: 1, end: 6 },
          ]),
        ],
      ];
      return weeksAscending.flat();
    } else {
      // تنازلي للجزء 30 (من سورة الناس إلى سورة النبأ) — 9 أسابيع (6 قلاع)
      const weeksDescending: MemorizationUnit[][] = [
        // الأسبوع 1: آخر 4 صفحات من سورة الناس إلى سورة العصر (ص 604-601) — صفحة كاملة (3 سور) في كل يوم حفظ
        [
          makePart("ص 604 (من سورة الإخلاص الآية 1 إلى سورة الناس الآية 6)", [604], [
            { surah: "الإخلاص", start: 1, end: 4 },
            { surah: "الفلق", start: 1, end: 5 },
            { surah: "الناس", start: 1, end: 6 },
          ]),
          makePart("ص 603 (من سورة الكافرون الآية 1 إلى سورة المسد الآية 5)", [603], [
            { surah: "الكافرون", start: 1, end: 6 },
            { surah: "النصر", start: 1, end: 3 },
            { surah: "المسد", start: 1, end: 5 },
          ]),
          makePart("ص 602 (من سورة قريش الآية 1 إلى سورة الكوثر الآية 3)", [602], [
            { surah: "قريش", start: 1, end: 4 },
            { surah: "الماعون", start: 1, end: 7 },
            { surah: "الكوثر", start: 1, end: 3 },
          ]),
          makePart("ص 601 (من سورة العصر الآية 1 إلى سورة الفيل الآية 5)", [601], [
            { surah: "العصر", start: 1, end: 3 },
            { surah: "الهمزة", start: 1, end: 9 },
            { surah: "الفيل", start: 1, end: 5 },
          ]),
        ],
        // الأسبوع 2: من سورة التكاثر إلى سورة التين (ص 600-597) — سورتان في كل يوم حفظ
        [
          makePart("من سورة القارعة الآية 1 إلى سورة التكاثر الآية 8", [600], [
            { surah: "القارعة", start: 1, end: 11 },
            { surah: "التكاثر", start: 1, end: 8 },
          ]),
          makePart("من سورة الزلزلة الآية 1 إلى سورة العاديات الآية 11", [599, 600], [
            { surah: "الزلزلة", start: 1, end: 8 },
            { surah: "العاديات", start: 1, end: 11 },
          ]),
          makePart("من سورة القدر الآية 1 إلى سورة البينة الآية 8", [598, 599], [
            { surah: "القدر", start: 1, end: 5 },
            { surah: "البينة", start: 1, end: 8 },
          ]),
          makePart("من سورة التين الآية 1 إلى سورة العلق الآية 19", [597], [
            { surah: "التين", start: 1, end: 8 },
            { surah: "العلق", start: 1, end: 19 },
          ]),
        ],
        // الأسبوع 3: سور الشرح والضحى والليل والشمس والبلد (ص 596-594)
        [
          makePart("من سورة الضحى الآية 1 إلى سورة الشرح الآية 8", [596], [
            { surah: "الضحى", start: 1, end: 11 },
            { surah: "الشرح", start: 1, end: 8 },
          ]),
          makePart("سورة الليل كاملة (الآيات 1-21)", [595, 596], [{ surah: "الليل", start: 1, end: 21 }]),
          makePart("سورة الشمس كاملة (الآيات 1-15)", [595], [{ surah: "الشمس", start: 1, end: 15 }]),
          makePart("سورة البلد كاملة (الآيات 1-20)", [594], [{ surah: "البلد", start: 1, end: 20 }]),
        ],
        // الأسبوع 4: سور الفجر والغاشية والأعلى والطارق (ص 594-591)
        [
          makePart("سورة الفجر (الآيات 1-16)", [593], [{ surah: "الفجر", start: 1, end: 16 }]),
          makePart("سورة الفجر (الآيات 17-30)", [593, 594], [{ surah: "الفجر", start: 17, end: 30 }]),
          makePart("سورة الغاشية كاملة (الآيات 1-26)", [592], [{ surah: "الغاشية", start: 1, end: 26 }]),
          makePart("من سورة الطارق الآية 1 إلى سورة الأعلى الآية 19", [591, 592], [
            { surah: "الطارق", start: 1, end: 17 },
            { surah: "الأعلى", start: 1, end: 19 },
          ]),
        ],
        // الأسبوع 5: سورتا البروج والانشقاق (ص 590-589) — كل سورة في يومين
        [
          makePart("سورة البروج (الآيات 1-11)", [590], [{ surah: "البروج", start: 1, end: 11 }]),
          makePart("سورة البروج (الآيات 12-22)", [590], [{ surah: "البروج", start: 12, end: 22 }]),
          makePart("سورة الانشقاق (الآيات 1-15)", [589], [{ surah: "الانشقاق", start: 1, end: 15 }]),
          makePart("سورة الانشقاق (الآيات 16-25)", [589], [{ surah: "الانشقاق", start: 16, end: 25 }]),
        ],
        // الأسبوع 6: سورتا المطففين والانفطار (ص 589-587) — كل سورة في يومين
        [
          makePart("سورة المطففين (الآيات 1-17)", [587, 588], [{ surah: "المطففين", start: 1, end: 17 }]),
          makePart("سورة المطففين (الآيات 18-36)", [588, 589], [{ surah: "المطففين", start: 18, end: 36 }]),
          makePart("سورة الانفطار (الآيات 1-10)", [587], [{ surah: "الانفطار", start: 1, end: 10 }]),
          makePart("سورة الانفطار (الآيات 11-19)", [587], [{ surah: "الانفطار", start: 11, end: 19 }]),
        ],
        // الأسبوع 7: سورتا التكوير وعبس (ص 586-585) — كل سورة في يومين
        [
          makePart("سورة التكوير (الآيات 1-14)", [586], [{ surah: "التكوير", start: 1, end: 14 }]),
          makePart("سورة التكوير (الآيات 15-29)", [586], [{ surah: "التكوير", start: 15, end: 29 }]),
          makePart("سورة عبس (الآيات 1-23)", [585], [{ surah: "عبس", start: 1, end: 23 }]),
          makePart("سورة عبس (الآيات 24-42)", [585], [{ surah: "عبس", start: 24, end: 42 }]),
        ],
        // الأسبوع 8: سورة النازعات (ص 584-583) — 4 أيام حفظ
        [
          makePart("سورة النازعات (الآيات 1-14)", [583], [{ surah: "النازعات", start: 1, end: 14 }]),
          makePart("سورة النازعات (الآيات 15-26)", [584], [{ surah: "النازعات", start: 15, end: 26 }]),
          makePart("سورة النازعات (الآيات 27-39)", [584], [{ surah: "النازعات", start: 27, end: 39 }]),
          makePart("سورة النازعات (الآيات 40-46)", [584], [{ surah: "النازعات", start: 40, end: 46 }]),
        ],
        // الأسبوع 9: سورة النبأ (ص 583-582) — 4 أيام حفظ
        [
          makePart("سورة النبأ (الآيات 1-16)", [582], [{ surah: "النبأ", start: 1, end: 16 }]),
          makePart("سورة النبأ (الآيات 17-30)", [582], [{ surah: "النبأ", start: 17, end: 30 }]),
          makePart("سورة النبأ (الآيات 31-36)", [583], [{ surah: "النبأ", start: 31, end: 36 }]),
          makePart("سورة النبأ (الآيات 37-40)", [583], [{ surah: "النبأ", start: 37, end: 40 }]),
        ],
      ];
      return weeksDescending.flat();
    }
  }

  // Default: الجزء 29 (تبارك): 11 سورة = 11 أسبوعاً (4 أيام حفظ لكل سورة = 44 يوم حفظ)
  const weeksJuz29Ascending: MemorizationUnit[][] = [
    // الأسبوع 1: سورة الملك (30 آية، ص 562-564)
    [
      makePart("سورة الملك (الآيات 1-8)", [562], [{ surah: "الملك", start: 1, end: 8 }]),
      makePart("سورة الملك (الآيات 9-15)", [562, 563], [{ surah: "الملك", start: 9, end: 15 }]),
      makePart("سورة الملك (الآيات 16-23)", [563], [{ surah: "الملك", start: 16, end: 23 }]),
      makePart("سورة الملك (الآيات 24-30)", [563, 564], [{ surah: "الملك", start: 24, end: 30 }]),
    ],
    // الأسبوع 2: سورة القلم (52 آية، ص 564-566)
    [
      makePart("سورة القلم (الآيات 1-15)", [564], [{ surah: "القلم", start: 1, end: 15 }]),
      makePart("سورة القلم (الآيات 16-33)", [565], [{ surah: "القلم", start: 16, end: 33 }]),
      makePart("سورة القلم (الآيات 34-42)", [565], [{ surah: "القلم", start: 34, end: 42 }]),
      makePart("سورة القلم (الآيات 43-52)", [566], [{ surah: "القلم", start: 43, end: 52 }]),
    ],
    // الأسبوع 3: سورة الحاقة (52 آية، ص 566-568)
    [
      makePart("سورة الحاقة (الآيات 1-12)", [566, 567], [{ surah: "الحاقة", start: 1, end: 12 }]),
      makePart("سورة الحاقة (الآيات 13-24)", [567], [{ surah: "الحاقة", start: 13, end: 24 }]),
      makePart("سورة الحاقة (الآيات 25-37)", [567, 568], [{ surah: "الحاقة", start: 25, end: 37 }]),
      makePart("سورة الحاقة (الآيات 38-52)", [568], [{ surah: "الحاقة", start: 38, end: 52 }]),
    ],
    // الأسبوع 4: سورة المعارج (44 آية، ص 568-570)
    [
      makePart("سورة المعارج (الآيات 1-10)", [568], [{ surah: "المعارج", start: 1, end: 10 }]),
      makePart("سورة المعارج (الآيات 11-25)", [569], [{ surah: "المعارج", start: 11, end: 25 }]),
      makePart("سورة المعارج (الآيات 26-39)", [569], [{ surah: "المعارج", start: 26, end: 39 }]),
      makePart("سورة المعارج (الآيات 40-44)", [570], [{ surah: "المعارج", start: 40, end: 44 }]),
    ],
    // الأسبوع 5: سورة نوح (28 آية، ص 570-571)
    [
      makePart("سورة نوح (الآيات 1-7)", [570], [{ surah: "نوح", start: 1, end: 7 }]),
      makePart("سورة نوح (الآيات 8-14)", [570, 571], [{ surah: "نوح", start: 8, end: 14 }]),
      makePart("سورة نوح (الآيات 15-21)", [571], [{ surah: "نوح", start: 15, end: 21 }]),
      makePart("سورة نوح (الآيات 22-28)", [571], [{ surah: "نوح", start: 22, end: 28 }]),
    ],
    // الأسبوع 6: سورة الجن (28 آية، ص 572-573)
    [
      makePart("سورة الجن (الآيات 1-7)", [572], [{ surah: "الجن", start: 1, end: 7 }]),
      makePart("سورة الجن (الآيات 8-13)", [572], [{ surah: "الجن", start: 8, end: 13 }]),
      makePart("سورة الجن (الآيات 14-20)", [573], [{ surah: "الجن", start: 14, end: 20 }]),
      makePart("سورة الجن (الآيات 21-28)", [573], [{ surah: "الجن", start: 21, end: 28 }]),
    ],
    // الأسبوع 7: سورة المزمل (20 آية، ص 574-575)
    [
      makePart("سورة المزمل (الآيات 1-9)", [574], [{ surah: "المزمل", start: 1, end: 9 }]),
      makePart("سورة المزمل (الآيات 10-15)", [574], [{ surah: "المزمل", start: 10, end: 15 }]),
      makePart("سورة المزمل (الآيات 16-19)", [574], [{ surah: "المزمل", start: 16, end: 19 }]),
      makePart("سورة المزمل (الآية 20)", [575], [{ surah: "المزمل", start: 20, end: 20 }]),
    ],
    // الأسبوع 8: سورة المدثر (56 آية، ص 575-577)
    [
      makePart("سورة المدثر (الآيات 1-17)", [575], [{ surah: "المدثر", start: 1, end: 17 }]),
      makePart("سورة المدثر (الآيات 18-31)", [576], [{ surah: "المدثر", start: 18, end: 31 }]),
      makePart("سورة المدثر (الآيات 32-47)", [576], [{ surah: "المدثر", start: 32, end: 47 }]),
      makePart("سورة المدثر (الآيات 48-56)", [577], [{ surah: "المدثر", start: 48, end: 56 }]),
    ],
    // الأسبوع 9: سورة القيامة (40 آية، ص 577-578)
    [
      makePart("سورة القيامة (الآيات 1-10)", [577], [{ surah: "القيامة", start: 1, end: 10 }]),
      makePart("سورة القيامة (الآيات 11-19)", [577], [{ surah: "القيامة", start: 11, end: 19 }]),
      makePart("سورة القيامة (الآيات 20-30)", [578], [{ surah: "القيامة", start: 20, end: 30 }]),
      makePart("سورة القيامة (الآيات 31-40)", [578], [{ surah: "القيامة", start: 31, end: 40 }]),
    ],
    // الأسبوع 10: سورة الإنسان (31 آية، ص 578-580)
    [
      makePart("سورة الإنسان (الآيات 1-8)", [578, 579], [{ surah: "الإنسان", start: 1, end: 8 }]),
      makePart("سورة الإنسان (الآيات 9-16)", [579], [{ surah: "الإنسان", start: 9, end: 16 }]),
      makePart("سورة الإنسان (الآيات 17-25)", [579], [{ surah: "الإنسان", start: 17, end: 25 }]),
      makePart("سورة الإنسان (الآيات 26-31)", [580], [{ surah: "الإنسان", start: 26, end: 31 }]),
    ],
    // الأسبوع 11: سورة المرسلات (50 آية، ص 580-581)
    [
      makePart("سورة المرسلات (الآيات 1-15)", [580], [{ surah: "المرسلات", start: 1, end: 15 }]),
      makePart("سورة المرسلات (الآيات 16-28)", [580, 581], [{ surah: "المرسلات", start: 16, end: 28 }]),
      makePart("سورة المرسلات (الآيات 29-40)", [581], [{ surah: "المرسلات", start: 29, end: 40 }]),
      makePart("سورة المرسلات (الآيات 41-50)", [581], [{ surah: "المرسلات", start: 41, end: 50 }]),
    ],
  ];

  const orderedJuz29 = isDescending ? [...weeksJuz29Ascending].reverse() : weeksJuz29Ascending;
  return orderedJuz29.flat();
}

const TINY_SURAH_REMNANT_LINES = 2.4;

export function isPlanDescending(plan?: Partial<QuranPlan>): boolean {
  if (!plan || plan.planType === 'review') return false;
  return !!plan.isSevenCastlesDescending || (Number(plan.startPage) > Number(plan.endPage));
}

function getPagesPerDayFromPlan(plan?: Partial<QuranPlan>): number {
  if (!plan) return 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) return 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) return 0.5;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) return 2;
  if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) return 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) return 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) return 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) return 5;
  return 1;
}

function splitSingleSurahRangeEvenly(range: VerseRange, parts: number): VerseRange[] {
  const total = range.end - range.start + 1;
  const safeParts = Math.max(1, Math.min(parts, total));
  const result: VerseRange[] = [];
  const baseSize = Math.floor(total / safeParts);
  const remainder = total % safeParts;
  let curr = range.start;
  for (let i = 0; i < safeParts; i++) {
    const size = baseSize + (i < remainder ? 1 : 0);
    result.push({ surah: range.surah, start: curr, end: curr + size - 1 });
    curr += size;
  }
  return result;
}

function mergeRangeIntoUnit(unit: MemorizationUnit, extra: VerseRange, page: number, position: 'prepend' | 'append'): void {
  const nextPages = [...unit.pages];
  if (!nextPages.includes(page)) {
    if (position === 'prepend') nextPages.unshift(page);
    else nextPages.push(page);
  }
  unit.pages = nextPages;

  const existing = unit.verseRanges ? [...unit.verseRanges] : [];
  const combined = position === 'prepend' ? [extra, ...existing] : [...existing, extra];
  unit.verseRanges = mergeContiguousVerseRanges(combined);

  const pageLabel = unit.pages.length === 1 ? `ص ${unit.pages[0]}` : `ص ${Math.min(...unit.pages)}-${Math.max(...unit.pages)}`;
  const verseDesc = formatVerseDescription(unit.verseRanges);
  unit.title = verseDesc ? `${pageLabel} (${verseDesc})` : pageLabel;
}

function getSliceUnitsForSharedPage(
  page: number,
  range: VerseRange,
  pagesPerDay: number,
  totalLinesOnPage: number,
  sliceLines: number,
  plan?: QuranPlan
): MemorizationUnit[] {
  const surahIdx = getSurahIndex(range.surah);
  const meta = surahIdx >= 0 ? SURAH_METADATAList[surahIdx] : undefined;
  const isCompleteShortSurahOnPage = !!(meta && range.start === 1 && range.end >= meta.endVerse);

  // Preserve exact hand-tuned Juz 30 definitions for complete short surahs on pages 587-604
  if (isCompleteShortSurahOnPage && page >= 587 && page <= 604) {
    const rawPageUnits = getPageUnits(page, pagesPerDay, plan);
    const matching = rawPageUnits.filter(u =>
      (u.verseRanges || []).some(vr => vr.surah === range.surah)
    );
    if (matching.length > 0) {
      return matching.map(u => ({
        ...u,
        pages: [...u.pages],
        verseRanges: u.verseRanges ? u.verseRanges.map(vr => ({ ...vr })) : undefined,
      }));
    }
  }

  const share = totalLinesOnPage > 0 ? sliceLines / totalLinesOnPage : 0.5;
  const verseCount = Math.max(1, range.end - range.start + 1);

  if (pagesPerDay === 0.25) {
    const parts = Math.max(1, Math.min(4, Math.min(verseCount, Math.round(share * 4))));
    const subRanges = splitSingleSurahRangeEvenly(range, parts);
    return subRanges.map((vr, idx) => ({
      title: parts === 1
        ? `ص ${page} (${formatVerseDescription([vr])})`
        : `ص ${page} (الربع ${idx + 1} - ${formatVerseDescription([vr])})`,
      pages: [page],
      verseRanges: [vr],
      weight: 0.25,
    }));
  }

  if (pagesPerDay === 0.5) {
    const parts = Math.max(1, Math.min(2, Math.min(verseCount, Math.round(share * 2))));
    const subRanges = splitSingleSurahRangeEvenly(range, parts);
    return subRanges.map((vr, idx) => ({
      title: parts === 1
        ? `ص ${page} (${formatVerseDescription([vr])})`
        : `ص ${page} (النصف ${idx + 1} - ${formatVerseDescription([vr])})`,
      pages: [page],
      verseRanges: [vr],
      weight: 0.5,
    }));
  }

  return [{
    title: `ص ${page} (${formatVerseDescription([range])})`,
    pages: [page],
    verseRanges: [range],
    weight: 1.0,
  }];
}

function getMainSurahIndexForPage(page: number): number {
  const ranges = getVerseRangeForPage(page);
  if (!ranges || ranges.length === 0) return 0;
  if (ranges.length === 1) {
    return Math.max(0, getSurahIndex(ranges[0].surah));
  }
  // If the last surah on a shared page is a tiny 1-2 line start remnant (e.g. الذاريات 1-6 on p.520),
  // anchor the descending start to the preceding main surah on that page (ق).
  const last = ranges[ranges.length - 1];
  const lastLines = getSurahLineEstimateOnPage(page, last.surah);
  if (lastLines !== null && lastLines <= TINY_SURAH_REMNANT_LINES) {
    const prev = ranges[ranges.length - 2];
    const prevIdx = getSurahIndex(prev.surah);
    if (prevIdx >= 0) return prevIdx;
  }
  const lastIdx = getSurahIndex(last.surah);
  return lastIdx >= 0 ? lastIdx : 0;
}

function getExplicitFullOldPages(plan: Partial<QuranPlan>, isSevenCastles: boolean): Set<number> {
  const result = new Set<number>();
  if (!isSevenCastles && !plan.hasOldMemorization) return result;

  const hasVerseRanges = Array.isArray(plan.oldMemVerseRanges) && plan.oldMemVerseRanges.length > 0;
  if (!hasVerseRanges) {
    (plan.oldMemorizedPages || []).forEach(p => result.add(p));
    return result;
  }

  // When partial-surah ayah ranges exist, separate whole-page old memorization from
  // pages that were only added because they touch a partial-surah ayah range.
  const verseOnlyPages = new Set<number>();
  plan.oldMemVerseRanges!.forEach(vr => {
    getPagesForVerseRange(vr.surah, vr.start, vr.end).forEach(p => verseOnlyPages.add(p));
  });

  if (plan.oldMemType === 'range' && plan.oldMemorizationRanges && plan.oldMemorizationRanges.length > 0) {
    plan.oldMemorizationRanges.forEach(r => {
      const minP = Math.max(1, Math.min(r.start, r.end));
      const maxP = Math.min(604, Math.max(r.start, r.end));
      for (let p = minP; p <= maxP; p++) result.add(p);
    });
  } else if (plan.oldMemType === 'surah' && plan.oldMemSurahs && plan.oldMemSurahs.length > 0) {
    plan.oldMemSurahs.forEach(name => {
      const idx = getSurahIndex(name);
      if (idx >= 0) {
        const m = SURAH_METADATAList[idx];
        for (let p = m.startPage; p <= m.endPage; p++) result.add(p);
      }
    });
  } else {
    (plan.oldMemorizedPages || []).forEach(p => {
      if (!verseOnlyPages.has(p)) result.add(p);
    });
  }

  return result;
}

function getNormalizedOldMemVerseRanges(plan: Partial<QuranPlan>): { surahIdx: number; surah: string; start: number; end: number }[] {
  if (!Array.isArray(plan.oldMemVerseRanges) || plan.oldMemVerseRanges.length === 0) return [];
  return plan.oldMemVerseRanges
    .map(vr => {
      const surahIdx = getSurahIndex(vr.surah);
      if (surahIdx < 0) return null;
      const meta = SURAH_METADATAList[surahIdx];
      const start = Math.max(1, Math.min(meta.endVerse, Math.min(Number(vr.start) || 1, Number(vr.end) || meta.endVerse)));
      const end = Math.max(1, Math.min(meta.endVerse, Math.max(Number(vr.start) || 1, Number(vr.end) || meta.endVerse)));
      return { surahIdx, surah: meta.name, start, end };
    })
    .filter((x): x is { surahIdx: number; surah: string; start: number; end: number } => x !== null);
}

function subtractVerseIntervals(range: VerseRange, excludedIntervals: { start: number; end: number }[]): VerseRange[] {
  if (excludedIntervals.length === 0) return [{ ...range }];
  const sorted = [...excludedIntervals].sort((a, b) => a.start - b.start);
  const out: VerseRange[] = [];
  let cursor = range.start;
  for (const ex of sorted) {
    if (ex.end < cursor) continue;
    if (ex.start > range.end) break;
    if (ex.start > cursor) {
      out.push({ surah: range.surah, start: cursor, end: Math.min(range.end, ex.start - 1) });
    }
    cursor = Math.max(cursor, ex.end + 1);
    if (cursor > range.end) break;
  }
  if (cursor <= range.end) {
    out.push({ surah: range.surah, start: cursor, end: range.end });
  }
  return out;
}

/**
 * Builds memorization units ordered DESCENDING by surah order, while ALWAYS keeping
 * each surah's pages and ayahs strictly ASCENDING (from the beginning of the surah to its end).
 *
 * Mid-page surah boundaries, exact starting surah/ayah, and partial-surah old memorization
 * ayah ranges are all handled precisely so shared-page verses (such as الزمر 75 on p.467)
 * are never dropped or mixed with old review.
 */
export function buildDescendingSurahUnits(
  plan: QuranPlan,
  pagesPerDay: number,
  rawPagesOverride?: number[],
  maxWeight?: number
): MemorizationUnit[] {
  const isSevenCastles = !!plan.isSevenCastles && plan.dailyAmount !== DailyAmount.JUZ_PER_PLAN;
  const oldPages = getExplicitFullOldPages(plan, isSevenCastles);
  const oldSurahSet = new Set(
    (isSevenCastles || plan.hasOldMemorization) && Array.isArray(plan.oldMemSurahs)
      ? plan.oldMemSurahs.map(name => getSurahIndex(name)).filter(idx => idx >= 0)
      : []
  );
  const oldVerseRanges = (isSevenCastles || plan.hasOldMemorization)
    ? getNormalizedOldMemVerseRanges(plan)
    : [];
  const hasAnyOldVerseRanges = oldVerseRanges.length > 0;
  const targetWeight = maxWeight !== undefined ? maxWeight : (isSevenCastles ? 42 * pagesPerDay : Infinity);

  const explicitStartSurahIdx = plan.startSurah ? getSurahIndex(plan.startSurah) : -1;
  const hasExplicitStartAyah = explicitStartSurahIdx >= 0 && typeof plan.startAyah === 'number' && plan.startAyah >= 1;
  const explicitStartAyah = hasExplicitStartAyah
    ? Math.max(1, Math.min(SURAH_METADATAList[explicitStartSurahIdx].endVerse, Math.floor(plan.startAyah!)))
    : 1;

  const startPage = hasExplicitStartAyah
    ? getPageForVerse(SURAH_METADATAList[explicitStartSurahIdx].name, explicitStartAyah)
    : Math.max(1, Math.min(604, Number(plan.startPage || 1)));
  const endPage = Math.max(1, Math.min(604, Number(plan.endPage || startPage)));

  const allowedPageSet: Set<number> | null = (() => {
    if (isSevenCastles) return null;
    if (rawPagesOverride && rawPagesOverride.length > 0) return new Set(rawPagesOverride);
    if (plan.memorizationTargetPages && plan.memorizationTargetPages.length > 0) {
      return new Set(plan.memorizationTargetPages);
    }
    const minP = Math.min(startPage, endPage);
    const maxP = Math.max(startPage, endPage);
    const s = new Set<number>();
    for (let p = minP; p <= maxP; p++) s.add(p);
    return s;
  })();

  const startSurahIdx = hasExplicitStartAyah
    ? explicitStartSurahIdx
    : isSevenCastles
      ? getMainSurahIndexForPage(startPage)
      : (() => {
          const pages = allowedPageSet ? [...allowedPageSet] : [startPage];
          let maxIdx = 0;
          for (const p of pages) {
            for (const r of getVerseRangeForPage(p)) {
              const idx = getSurahIndex(r.surah);
              if (idx > maxIdx) maxIdx = idx;
            }
          }
          return maxIdx;
        })();

  const orderedSurahIndices: number[] = [];
  for (let idx = startSurahIdx; idx >= 0; idx--) {
    orderedSurahIndices.push(idx);
  }
  if (isSevenCastles) {
    for (let idx = SURAH_METADATAList.length - 1; idx > startSurahIdx; idx--) {
      orderedSurahIndices.push(idx);
    }
  }

  const allUnits: MemorizationUnit[] = [];
  let accumulatedWeight = 0;

  for (let sPos = 0; sPos < orderedSurahIndices.length; sPos++) {
    if (accumulatedWeight >= targetWeight - 0.001) break;

    const sIdx = orderedSurahIndices[sPos];
    const meta = SURAH_METADATAList[sIdx];
    const isStartingSurah = (isSevenCastles || hasExplicitStartAyah) && sIdx === startSurahIdx;

    if (oldSurahSet.has(sIdx)) continue;

    // Collect excluded ayah intervals for THIS surah from oldMemVerseRanges
    const surahExcludedOldIntervals = oldVerseRanges
      .filter(vr => vr.surahIdx === sIdx)
      .map(vr => ({ start: vr.start, end: vr.end }));

    const isVerseExcludedByOld = (ayah: number): boolean =>
      surahExcludedOldIntervals.some(iv => ayah >= iv.start && ayah <= iv.end);

    // Determine page end bound for the starting surah:
    // - If an explicit startAyah is given, continue ascending to the END of this surah.
    // - If all ayahs/pages before startPage are already old memorized (or startPage itself is old),
    //   continue ascending to the END of this surah (e.g. old=467..470 or غافر 1..33, start=471 -> 471..476).
    // - Otherwise, start from the beginning of this surah ascending up to startPage (e.g. start=470 -> 467..470).
    let surahEndPage = meta.endPage;
    if (isStartingSurah && !hasExplicitStartAyah) {
      const allBeforeMemorized = startPage > meta.startPage && (() => {
        for (let p = meta.startPage; p < startPage; p++) {
          if (oldPages.has(p)) continue;
          const pSlice = getVerseRangeForPage(p).find(r => getSurahIndex(r.surah) === sIdx);
          if (!pSlice) continue;
          for (let a = pSlice.start; a <= pSlice.end; a++) {
            if (!isVerseExcludedByOld(a)) return false;
          }
        }
        return true;
      })();
      const startPageSlice = getVerseRangeForPage(startPage).find(r => getSurahIndex(r.surah) === sIdx);
      const startPageFullyOld = oldPages.has(startPage) || !!(
        startPageSlice && (() => {
          for (let a = startPageSlice.start; a <= startPageSlice.end; a++) {
            if (!isVerseExcludedByOld(a)) return false;
          }
          return true;
        })()
      );
      surahEndPage = (allBeforeMemorized || startPageFullyOld)
        ? meta.endPage
        : Math.min(meta.endPage, startPage);
    }

    const surahPages: number[] = [];
    for (let p = meta.startPage; p <= surahEndPage; p++) {
      if (allowedPageSet && !allowedPageSet.has(p)) continue;

      if (oldPages.has(p)) {
        // Keep a tiny 1-2 line continuation remnant on a shared page when this surah itself
        // is NOT wholly memorized and its adjacent page in the surah is unmemorized.
        const pageRanges = getVerseRangeForPage(p);
        if (pageRanges.length > 1) {
          const sliceRange = pageRanges.find(r => getSurahIndex(r.surah) === sIdx);
          const sliceLines = getSurahLineEstimateOnPage(p, meta.name);
          if (sliceRange && sliceLines !== null && sliceLines <= TINY_SURAH_REMNANT_LINES) {
            const isCompleteShort = sliceRange.start === 1 && sliceRange.end >= meta.endVerse;
            const isEndingRem = !isCompleteShort && sliceRange.end >= meta.endVerse && sliceRange.start > 1;
            const isStartingRem = !isCompleteShort && sliceRange.start === 1 && sliceRange.end < meta.endVerse;
            const prevUnmem = isEndingRem && p - 1 >= meta.startPage && !oldPages.has(p - 1) && (!allowedPageSet || allowedPageSet.has(p - 1));
            const nextUnmem = isStartingRem && p + 1 <= surahEndPage && !oldPages.has(p + 1) && (!allowedPageSet || allowedPageSet.has(p + 1));
            if (prevUnmem || nextUnmem) {
              surahPages.push(p);
              continue;
            }
          }
        }
        continue;
      }

      surahPages.push(p);
    }
    if (surahPages.length === 0) continue;

    // Build excluded ayah intervals combining oldMemVerseRanges + explicit startAyah cutoff
    const excludedIntervalsForSurah = [...surahExcludedOldIntervals];
    if (isStartingSurah && hasExplicitStartAyah && explicitStartAyah > 1) {
      excludedIntervalsForSurah.push({ start: 1, end: explicitStartAyah - 1 });
    }

    const surahUnits: MemorizationUnit[] = [];
    let surahWeight = 0;
    let pendingStartRemnant: { page: number; range: VerseRange } | null = null;

    for (let pIdx = 0; pIdx < surahPages.length; pIdx++) {
      const p = surahPages[pIdx];
      const pageRanges = getVerseRangeForPage(p);
      const isSharedPage = pageRanges.length > 1;
      const originalSlice = pageRanges.find(r => getSurahIndex(r.surah) === sIdx);
      if (!originalSlice) continue;

      const remainingSlices = subtractVerseIntervals(originalSlice, excludedIntervalsForSurah);
      if (remainingSlices.length === 0) continue;

      const isUnmodifiedFullPage =
        !isSharedPage &&
        remainingSlices.length === 1 &&
        remainingSlices[0].start === originalSlice.start &&
        remainingSlices[0].end === originalSlice.end;

      if (isUnmodifiedFullPage) {
        const pageUnits = getPageUnits(p, pagesPerDay, plan);
        for (const u of pageUnits) {
          if (pendingStartRemnant) {
            mergeRangeIntoUnit(u, pendingStartRemnant.range, pendingStartRemnant.page, 'prepend');
            pendingStartRemnant = null;
          }
          surahUnits.push(u);
          surahWeight += u.weight;
          if (accumulatedWeight + surahWeight >= targetWeight - 0.001) break;
        }
        if (accumulatedWeight + surahWeight >= targetWeight - 0.001) break;
        continue;
      }

      // If this page had partial clipping (due to shared page, oldMemVerseRanges, or startAyah),
      // compute proportional estimated lines and handle tiny 1-2 line remnants cleanly.
      const totalLinesOnPage = isSharedPage
        ? pageRanges.reduce((sum, r) => {
            const est = getSurahLineEstimateOnPage(p, r.surah);
            return sum + (est !== null ? est : 6.5);
          }, 0)
        : 15;
      const baseSliceLines = isSharedPage
        ? (getSurahLineEstimateOnPage(p, meta.name) ?? 6.5)
        : 15;
      const fullSliceVerseCount = Math.max(1, originalSlice.end - originalSlice.start + 1);

      for (const sliceRange of remainingSlices) {
        const clippedRatio = Math.max(0.1, (sliceRange.end - sliceRange.start + 1) / fullSliceVerseCount);
        const sliceLines = Number((baseSliceLines * clippedRatio).toFixed(2));
        const isCompleteShortSurahOnPage = sliceRange.start === 1 && sliceRange.end >= meta.endVerse;
        const isEndingRemnant = !isCompleteShortSurahOnPage && sliceRange.end >= meta.endVerse && sliceRange.start > 1;
        const isStartingRemnant = !isCompleteShortSurahOnPage && sliceRange.start === 1 && sliceRange.end < meta.endVerse;

        if (isEndingRemnant && sliceLines <= TINY_SURAH_REMNANT_LINES) {
          if (surahUnits.length > 0) {
            mergeRangeIntoUnit(surahUnits[surahUnits.length - 1], sliceRange, p, 'append');
            continue;
          }
          const fallbackUnit: MemorizationUnit = {
            title: `ص ${p} (${formatVerseDescription([sliceRange])})`,
            pages: [p],
            verseRanges: [sliceRange],
            weight: Math.min(pagesPerDay, 0.25),
          };
          surahUnits.push(fallbackUnit);
          surahWeight += fallbackUnit.weight;
          if (accumulatedWeight + surahWeight >= targetWeight - 0.001) break;
          continue;
        }

        if (isStartingRemnant && sliceLines <= TINY_SURAH_REMNANT_LINES && pIdx < surahPages.length - 1) {
          pendingStartRemnant = { page: p, range: sliceRange };
          continue;
        }

        const sliceUnits = getSliceUnitsForSharedPage(
          p,
          sliceRange,
          pagesPerDay,
          totalLinesOnPage,
          sliceLines,
          plan
        );
        for (const u of sliceUnits) {
          if (pendingStartRemnant) {
            mergeRangeIntoUnit(u, pendingStartRemnant.range, pendingStartRemnant.page, 'prepend');
            pendingStartRemnant = null;
          }
          surahUnits.push(u);
          surahWeight += u.weight;
          if (accumulatedWeight + surahWeight >= targetWeight - 0.001) break;
        }
        if (accumulatedWeight + surahWeight >= targetWeight - 0.001) break;
      }
      if (accumulatedWeight + surahWeight >= targetWeight - 0.001) break;
    }

    if (pendingStartRemnant) {
      if (surahUnits.length > 0) {
        mergeRangeIntoUnit(surahUnits[surahUnits.length - 1], pendingStartRemnant.range, pendingStartRemnant.page, 'append');
      } else {
        const u: MemorizationUnit = {
          title: `ص ${pendingStartRemnant.page} (${formatVerseDescription([pendingStartRemnant.range])})`,
          pages: [pendingStartRemnant.page],
          verseRanges: [pendingStartRemnant.range],
          weight: Math.min(pagesPerDay, 0.25),
        };
        surahUnits.push(u);
        surahWeight += u.weight;
      }
    }

    allUnits.push(...surahUnits);
    accumulatedWeight += surahWeight;
  }

  void hasAnyOldVerseRanges;
  return allUnits;
}

export function getPlanMemorizationTotalUnits(plan: QuranPlan): number {
  const pagesPerDay = getPagesPerDayFromPlan(plan);
  const startPage = Number(plan.startPage || 1);
  const endPage = Number(plan.endPage || 604);
  const isDescending = isPlanDescending(plan);
  let rawPages: number[] = plan.memorizationTargetPages || [];
  if (rawPages.length === 0) {
    rawPages = [];
    for (let p = Math.min(startPage, endPage); p <= Math.max(startPage, endPage); p++) {
      rawPages.push(p);
    }
    if (isDescending) rawPages.reverse();
  }
  return getMemorizationUnits(rawPages, pagesPerDay, plan).length;
}

export function getPlanLastMemorizationDate(plan: QuranPlan): Date | null {
  if (!plan || plan.planType === 'review' || plan.isSevenCastles || plan.isFamiBiShawq) return null;
  const startDate = parsePlanDate(plan.startDate);
  const pagesPerDay = getPagesPerDayFromPlan(plan);
  const startPage = Number(plan.startPage || 1);
  const endPage = Number(plan.endPage || 604);
  const isDescending = isPlanDescending(plan);
  let rawPages: number[] = plan.memorizationTargetPages || [];
  if (rawPages.length === 0) {
    rawPages = [];
    for (let p = Math.min(startPage, endPage); p <= Math.max(startPage, endPage); p++) {
      rawPages.push(p);
    }
    if (isDescending) rawPages.reverse();
  }
  const units = getMemorizationUnits(rawPages, pagesPerDay, plan);
  if (units.length === 0) return null;

  let currentUnitIndex = 0;
  let cursor = new Date(startDate);
  let lastMemDate: Date | null = null;
  const flexibleDayConfigs = plan.flexibleDayConfigs || {};
  for (let iter = 0; iter < 1500; iter++) {
    const realD = getDay(cursor);
    const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;
    const isMemAllowed = !plan.isFlexible || (flexibleDayConfigs[realD]?.hasMemorization !== false);
    if ([0, 1, 2, 3, 4].includes(d) && isMemAllowed && currentUnitIndex < units.length) {
      let accumulatedWeight = 0;
      while (currentUnitIndex < units.length && accumulatedWeight < pagesPerDay) {
        accumulatedWeight += units[currentUnitIndex].weight;
        currentUnitIndex++;
      }
      lastMemDate = new Date(cursor);
      if (currentUnitIndex >= units.length) {
        return lastMemDate;
      }
    }
    cursor = addDays(cursor, 1);
  }
  return lastMemDate;
}

export function getMemorizationUnits(pagesToMemorize: number[], pagesPerDay: number, plan?: QuranPlan): MemorizationUnit[] {
  if (plan?.dailyAmount === DailyAmount.JUZ_PER_PLAN) {
    const juzNum = getSevenCastlesJuzForPlan(plan);
    return getSevenCastlesJuzSurahUnits(juzNum, !!plan.isSevenCastlesDescending);
  }

  if (plan && plan.planType !== 'review' && pagesPerDay !== 2.5 && isPlanDescending(plan)) {
    return buildDescendingSurahUnits(plan, pagesPerDay, pagesToMemorize);
  }

  const allUnits: MemorizationUnit[] = [];

  if (pagesPerDay === 2.5) {
    const isDescending = pagesToMemorize.length >= 2 && pagesToMemorize[0] > pagesToMemorize[1];
    const sortedPages = [...pagesToMemorize].sort((a,b) => a-b);
    
    let matchingQuarters = QURAN_QUARTERS.filter(q => {
      for (let p = q.startPage; p <= q.endPage; p++) {
        if (sortedPages.includes(p)) return true;
      }
      return false;
    });
    
    // Exact Juz boundary filtering to prevent accidental previous Juz overlap
    if (plan && plan.planType === 'juz' && plan.selectedJuzsToMemorize && plan.selectedJuzsToMemorize.length > 0) {
      const allowedQuarters = getQuartersForJuzs(plan.selectedJuzsToMemorize);
      matchingQuarters = matchingQuarters.filter(q => allowedQuarters.includes(q.number));
    } else if (plan && plan.planType === 'review' && plan.reviewAmountType !== 'pages' && !plan.isSpecificReview) {
      // If full review plan, allowed quarters can be restricted if needed, but usually it covers everything anyway.
    }

    if (isDescending) matchingQuarters.reverse();

    matchingQuarters.forEach(q => {
      const overlappingPages: number[] = [];
      for (let p = q.startPage; p <= q.endPage; p++) {
        if (sortedPages.includes(p)) {
          overlappingPages.push(p);
        }
      }
      
      if (overlappingPages.length > 0) {
        if (isDescending) overlappingPages.reverse();
        
        const hizbNum = Math.floor((q.number - 1) / 4) + 1;
        const quarterInHizb = ((q.number - 1) % 4) + 1;
        let quarterLabel = "بداية الحزب";
        if (quarterInHizb === 2) quarterLabel = "ربع الحزب";
        if (quarterInHizb === 3) quarterLabel = "نصف الحزب";
        if (quarterInHizb === 4) quarterLabel = "ثلاثة أرباع الحزب";
        
        const qRanges = getVerseRangesForQuarter(q.number);
        const patternPart = formatVerseDescription(qRanges);
        const title = `الحزب ${hizbNum} (${quarterLabel}) (${patternPart})`;
        
        allUnits.push({
          title,
          pages: overlappingPages,
          verseRanges: qRanges,
          weight: 2.5
        });
      }
    });
    return allUnits;
  }

  const sharedPages = [121, 201, 502];
  let i = 0;
  while (i < pagesToMemorize.length) {
    const p = pagesToMemorize[i];
    
    // Check if this page is a shared page AND is the very first page in our plan's target Juz sequence
    let isSharedJuzStart = false;
    let juzNum = 0;
    if (sharedPages.includes(p) && i + 1 < pagesToMemorize.length && pagesToMemorize[i+1] === p + 1) {
       if (plan && plan.planType === 'juz' && plan.selectedJuzsToMemorize && plan.selectedJuzsToMemorize.length > 0) {
          juzNum = plan.selectedJuzsToMemorize[0];
          if (JUZ_PAGES[juzNum] && JUZ_PAGES[juzNum].start === p && i === 0) {
             isSharedJuzStart = true;
          }
       }
    }
    
    if (isSharedJuzStart) {
       const nextP = pagesToMemorize[i+1];
       const nextUnits = getPageUnits(nextP, pagesPerDay, plan);
       
       if (nextUnits.length > 0) {
           const sharedPageRanges = getAdjustedVerseRangeForPage(p, plan, [p, nextP]);
           const combinedFirstRanges = [...sharedPageRanges, ...(nextUnits[0].verseRanges || getVerseRangesForUnit(nextUnits[0]))];
           nextUnits[0].pages = [p, nextP];
           nextUnits[0].verseRanges = combinedFirstRanges;
           nextUnits[0].title = `ص ${p}-${nextP} (${formatVerseDescription(combinedFirstRanges)}) من الجزء ${juzNum}`;
       }
       allUnits.push(...nextUnits);
       i += 2;
    } else {
       allUnits.push(...getPageUnits(p, pagesPerDay, plan));
       i++;
    }
  }
  allUnits.forEach(u => {
    if (!u.verseRanges || u.verseRanges.length === 0) {
      u.verseRanges = getVerseRangesForUnit(u);
    }
  });

  // For ascending plans with an explicit starting surah + ayah, clip out earlier verses on the starting page
  if (plan && plan.startSurah && plan.startAyah && plan.startAyah > 1 && pagesPerDay !== 2.5) {
    const sIdx = getSurahIndex(plan.startSurah);
    if (sIdx >= 0) {
      const startPageNum = getPageForVerse(plan.startSurah, plan.startAyah);
      const startKey = normalizeSurahKey(plan.startSurah);
      const filtered: MemorizationUnit[] = [];
      let started = false;
      for (const u of allUnits) {
        if (started) {
          filtered.push(u);
          continue;
        }
        const touchesStart = u.pages.includes(startPageNum);
        if (!touchesStart && u.pages[0] < startPageNum) continue;
        const keptRanges: VerseRange[] = [];
        for (const vr of u.verseRanges || []) {
          const vrIdx = getSurahIndex(vr.surah);
          if (vrIdx >= 0 && vrIdx < sIdx) continue;
          if (normalizeSurahKey(vr.surah) === startKey) {
            if (vr.end < plan.startAyah) continue;
            keptRanges.push({ surah: vr.surah, start: Math.max(vr.start, plan.startAyah), end: vr.end });
          } else {
            keptRanges.push({ ...vr });
          }
        }
        if (keptRanges.length === 0) continue;
        started = true;
        const pageLabel = u.pages.length === 1 ? `ص ${u.pages[0]}` : `ص ${Math.min(...u.pages)}-${Math.max(...u.pages)}`;
        const desc = formatVerseDescription(keptRanges);
        filtered.push({
          ...u,
          verseRanges: keptRanges,
          title: desc ? `${pageLabel} (${desc})` : u.title,
        });
      }
      if (filtered.length > 0) return filtered;
    }
  }

  return allUnits;
}

export function getUnitsForMemDay(memDay: number, units: MemorizationUnit[], pagesPerDay: number): MemorizationUnit[] {
  if (memDay < 1) return [];
  const A = pagesPerDay;
  const startWeight = (memDay - 1) * A;
  const endWeight = memDay * A;
  
  let currentWeightAccum = 0;
  const assignedUnits: MemorizationUnit[] = [];
  for (const u of units) {
    const sw = currentWeightAccum;
    currentWeightAccum += u.weight;
    const ew = currentWeightAccum;
    if (sw < endWeight - 0.0001 && ew > startWeight + 0.0001) {
      assignedUnits.push(u);
    }
  }
  return assignedUnits;
}

const generateReviewTaskForTrack = (
  track: ReviewTrack,
  trackIndex: number,
  daysElapsed: number,
  targetDate: Date,
  plan: QuranPlan
): Task | null => {
  const isSpecific = track.reviewRangeMode !== 'full';
  const reviewPages = track.reviewPages || [];

  const reviewAmountType = track.reviewAmountType || 'juz';
  const reviewPageAmount = track.reviewPageAmount || 20;

  const reviewPagesToAssign: number[] = [];
  let reviewTitle = "";
  let juzList: number[] = [];

  if (reviewAmountType === 'quarter_hizb') {
    const quartersPerDay = Math.max(1, Number(track.reviewQuarterHizbAmount) || 1);
    let orderedQuarters: typeof QURAN_QUARTERS = [];

    if (isSpecific) {
      const minPage = reviewPages.length > 0 ? Math.min(...reviewPages) : 1;
      orderedQuarters = QURAN_QUARTERS.filter(q => {
        if (q.startPage < minPage) return false;
        for (let p = q.startPage; p <= q.endPage; p++) {
          if (reviewPages.includes(p)) return true;
        }
        return false;
      });
      if (track.selectedReviewJuzs && track.selectedReviewJuzs.length > 0) {
        const allowedQ = getQuartersForJuzs(track.selectedReviewJuzs);
        orderedQuarters = orderedQuarters.filter(q => allowedQ.includes(q.number));
      }
    } else {
      const startJ = track.startJuz || 1;
      const startQuarterOffset = (startJ - 1) * 8;
      for (let i = 0; i < 240; i++) {
        orderedQuarters.push(QURAN_QUARTERS[(startQuarterOffset + i) % 240]);
      }
    }

    let reviewVerseRanges: VerseRange[] | undefined = undefined;
    if (orderedQuarters.length > 0) {
      const trackCycleDays = Math.max(1, Math.ceil(orderedQuarters.length / quartersPerDay));
      const trackDay = ((daysElapsed % trackCycleDays) + trackCycleDays) % trackCycleDays;
      const startQIdx = trackDay * quartersPerDay;
      const endQIdx = Math.min(startQIdx + quartersPerDay, orderedQuarters.length);
      const quartersToReview = orderedQuarters.slice(startQIdx, endQIdx);
      const qNums = quartersToReview.map(q => q.number);
      const rawRanges = getVerseRangesForQuarters(qNums);
      const exactPages = getExactPagesForVerseRanges(rawRanges);

      if (isSpecific && !(track.selectedReviewJuzs && track.selectedReviewJuzs.length > 0)) {
        for (const p of exactPages) {
          if (reviewPages.includes(p) && !reviewPagesToAssign.includes(p)) {
            reviewPagesToAssign.push(p);
          }
        }
        const clipped: VerseRange[] = [];
        for (const p of reviewPagesToAssign) {
          clipped.push(...intersectVerseRangesWithPage(p, rawRanges));
        }
        if (clipped.length > 0) {
          reviewVerseRanges = mergeContiguousVerseRanges(clipped);
        }
      } else {
        reviewPagesToAssign.push(...exactPages);
        reviewVerseRanges = rawRanges;
      }

      const quarterNames = ["الأول", "الثاني", "الثالث", "الرابع"];
      const firstQNum = quartersToReview[0].number;
      const firstQName = quarterNames[(firstQNum - 1) % 4];
      const firstHizbNum = Math.floor((firstQNum - 1) / 4) + 1;
      const label = quartersToReview.length === 1
        ? `الربع ${firstQName} من الحزب ${firstHizbNum}`
        : quartersToReview.length === 2
          ? `ربعَي حزب (من الربع ${firstQName} الحزب ${firstHizbNum})`
          : `${quartersToReview.length} أرباع (من الربع ${firstQName} الحزب ${firstHizbNum})`;

      if (reviewPagesToAssign.length > 0) {
        const minPage = Math.min(...reviewPagesToAssign);
        const maxPage = Math.max(...reviewPagesToAssign);
        const pageStr = minPage === maxPage ? `ص ${minPage}` : `ص ${minPage}-${maxPage}`;
        const verseDesc = reviewVerseRanges && reviewVerseRanges.length > 0
          ? formatVerseDescription(reviewVerseRanges)
          : "";
        reviewTitle = verseDesc ? `مراجعة ${label} (${pageStr} (${verseDesc}))` : `مراجعة ${label} (${pageStr})`;
      } else {
        reviewTitle = `مراجعة ${label}`;
      }
    } else {
      reviewTitle = "مراجعة المحفوظ";
    }

    return {
      id: trackIndex === 0 ? `rev-${format(targetDate, 'yyyyMMdd')}` : `rev-${format(targetDate, 'yyyyMMdd')}-${track.id || trackIndex}`,
      title: reviewTitle,
      type: TaskType.REVIEW,
      completed: false,
      targetCount: 1,
      currentCount: 0,
      pages: reviewPagesToAssign,
      verseRanges: reviewVerseRanges,
    };
  }

  if (reviewAmountType === 'pages') {
    const allPagesToReview: number[] = [];
    if (isSpecific) {
      allPagesToReview.push(...reviewPages);
    } else {
      const startJ = track.startJuz || 1;
      const startPageOfJuz = JUZ_PAGES[startJ]?.start || 1;
      const minPage = startJ === 1 ? 2 : startPageOfJuz;
      for (let p = minPage; p <= 604; p++) {
        allPagesToReview.push(p);
      }
      for (let p = 2; p < minPage; p++) {
        allPagesToReview.push(p);
      }
    }

    if (allPagesToReview.length > 0) {
      const trackCycleDays = Math.max(1, Math.ceil(allPagesToReview.length / reviewPageAmount));
      const trackDay = ((daysElapsed % trackCycleDays) + trackCycleDays) % trackCycleDays;
      const startIdx = trackDay * reviewPageAmount;
      const endIdx = Math.min(startIdx + reviewPageAmount, allPagesToReview.length);
      for (let i = startIdx; i < endIdx; i++) {
        reviewPagesToAssign.push(allPagesToReview[i]);
      }
    }

    if (reviewPagesToAssign.length > 0) {
      const formattedPages = formatDetailedPages(reviewPagesToAssign, undefined, undefined, true, undefined, plan);
      reviewTitle = `مراجعة ${formattedPages}`;
    } else {
      reviewTitle = "مراجعة المحفوظ";
    }
  } else {
    const reviewJuzAmount = track.reviewJuzAmount || 3;

    if (isSpecific) {
      let includedJuzs: number[] = [];
      if (track.selectedReviewJuzs && track.selectedReviewJuzs.length > 0) {
        includedJuzs = [...track.selectedReviewJuzs].sort((a,b) => a-b);
      } else {
        for (let j = 1; j <= 30; j++) {
          const range = JUZ_PAGES[j];
          if (range) {
            let hasOverlap = false;
            for (let p = range.start; p <= range.end; p++) {
              if (reviewPages.includes(p)) {
                hasOverlap = true;
                break;
              }
            }
            if (hasOverlap) {
              includedJuzs.push(j);
            }
          }
        }
      }

      const totalIncludedJuzs = includedJuzs.length;
      if (totalIncludedJuzs > 0) {
        const trackCycleDays = Math.max(1, Math.ceil(totalIncludedJuzs / reviewJuzAmount));
        const trackDay = ((daysElapsed % trackCycleDays) + trackCycleDays) % trackCycleDays;
        const startJuzIdx = trackDay * reviewJuzAmount;
        const endJuzIdx = Math.min(startJuzIdx + reviewJuzAmount, totalIncludedJuzs);
        for (let i = startJuzIdx; i < endJuzIdx; i++) {
          juzList.push(includedJuzs[i]);
        }
      }
    } else {
      const startJ = track.startJuz || 1;
      const fullJuzList: number[] = [];
      for (let i = 0; i < 30; i++) {
        fullJuzList.push(((startJ - 1 + i) % 30) + 1);
      }
      const trackCycleDays = Math.max(1, Math.ceil(30 / reviewJuzAmount));
      const trackDay = ((daysElapsed % trackCycleDays) + trackCycleDays) % trackCycleDays;
      const startJuzIdx = trackDay * reviewJuzAmount;
      const endJuzIdx = Math.min(startJuzIdx + reviewJuzAmount, 30);
      for (let i = startJuzIdx; i < endJuzIdx; i++) {
        juzList.push(fullJuzList[i]);
      }
    }

    if (juzList.length > 0) {
      if (juzList.length > 2) {
        const sortedJuzList = [...juzList].sort((a, b) => a - b);
        let isContiguous = true;
        for (let i = 1; i < sortedJuzList.length; i++) {
          if (sortedJuzList[i] !== sortedJuzList[i-1] + 1) {
            isContiguous = false;
            break;
          }
        }
        if (isContiguous) {
          reviewTitle = `مراجعة الجزء ${sortedJuzList[0]} إلى ${sortedJuzList[sortedJuzList.length - 1]}`;
        } else {
          reviewTitle = `مراجعة الأجزاء: ${juzList.join('، ')}`;
        }
      } else {
        reviewTitle = `مراجعة الأجزاء: ${juzList.join('، ')}`;
      }
    } else {
      reviewTitle = "مراجعة المحفوظ";
    }
  }

  let reviewVerseRanges: VerseRange[] | undefined = undefined;

  if (reviewAmountType !== 'pages') {
    const juzRanges = getVerseRangesForJuzs(juzList);
    const useExactJuzRanges = juzRanges.length > 0 && (!isSpecific || (track.selectedReviewJuzs && track.selectedReviewJuzs.length > 0));

    if (useExactJuzRanges) {
      const exactPages = getExactPagesForVerseRanges(juzRanges);
      reviewPagesToAssign.push(...exactPages);
      reviewVerseRanges = juzRanges;
    } else {
      juzList.forEach(juz => {
        const range = JUZ_PAGES[juz];
        if (range) {
          for (let p = range.start; p <= range.end; p++) {
            if (isSpecific) {
              if (reviewPages.includes(p) && !reviewPagesToAssign.includes(p)) {
                reviewPagesToAssign.push(p);
              }
            } else if (!reviewPagesToAssign.includes(p)) {
              reviewPagesToAssign.push(p);
            }
          }
        }
      });
      if (juzRanges.length > 0 && reviewPagesToAssign.length > 0) {
        const clipped: VerseRange[] = [];
        reviewPagesToAssign.forEach(p => {
          clipped.push(...intersectVerseRangesWithPage(p, juzRanges));
        });
        if (clipped.length > 0) {
          reviewVerseRanges = mergeContiguousVerseRanges(clipped);
        }
      }
    }

    if (reviewPagesToAssign.length > 0) {
      if (reviewVerseRanges && reviewVerseRanges.length > 0) {
        const minPage = Math.min(...reviewPagesToAssign);
        const maxPage = Math.max(...reviewPagesToAssign);
        const pageStr = minPage === maxPage ? `ص ${minPage}` : `ص ${minPage}-${maxPage}`;
        const verseDesc = formatVerseDescription(reviewVerseRanges);
        reviewTitle += ` (${pageStr} (${verseDesc}))`;
      } else {
        const formattedPages = formatDetailedPages(reviewPagesToAssign, undefined, undefined, true, undefined, plan);
        reviewTitle += ` (${formattedPages})`;
      }
    }
  }

  return {
    id: trackIndex === 0 ? `rev-${format(targetDate, 'yyyyMMdd')}` : `rev-${format(targetDate, 'yyyyMMdd')}-${track.id || trackIndex}`,
    title: reviewTitle,
    type: TaskType.REVIEW,
    completed: false,
    targetCount: 1,
    currentCount: 0,
    pages: reviewPagesToAssign,
    verseRanges: reviewVerseRanges,
    trackIndex: trackIndex,
  };
};

export interface FamiBiShawqDayInfo {
  dayIndex: number;
  letter: string;
  name: string;
  surahsText: string;
  surahsCount: string;
  startSurah: string;
  endSurah: string;
  startAyah: number;
  endAyah: number;
  startPage: number;
  endPage: number;
  pageCount: number;
  description: string;
}

export const FAMI_BI_SHAWQ_DAYS: FamiBiShawqDayInfo[] = [
  {
    dayIndex: 0,
    letter: "ف",
    name: "الفاتحة",
    surahsText: "الفاتحة، البقرة، آل عمران، النساء",
    surahsCount: "٣ سور طوال بعد الفاتحة (٤ سور)",
    startSurah: "الفاتحة",
    endSurah: "النساء",
    startAyah: 1,
    endAyah: 176,
    startPage: 1,
    endPage: 106,
    pageCount: 106,
    description: "من سورة الفاتحة إلى نهاية سورة النساء (ص ١ - ١٠٦)",
  },
  {
    dayIndex: 1,
    letter: "م",
    name: "المائدة",
    surahsText: "المائدة، الأنعام، الأعراف، الأنفال، التوبة",
    surahsCount: "٥ سور",
    startSurah: "المائدة",
    endSurah: "التوبة",
    startAyah: 1,
    endAyah: 129,
    startPage: 106,
    endPage: 207,
    pageCount: 102,
    description: "من سورة المائدة إلى نهاية سورة التوبة (ص ١٠٦ - ٢٠٧)",
  },
  {
    dayIndex: 2,
    letter: "ي",
    name: "يونس",
    surahsText: "يونس، هود، يوسف، الرعد، إبراهيم، الحجر، النحل",
    surahsCount: "٧ سور",
    startSurah: "يونس",
    endSurah: "النحل",
    startAyah: 1,
    endAyah: 128,
    startPage: 208,
    endPage: 281,
    pageCount: 74,
    description: "من سورة يونس إلى نهاية سورة النحل (ص ٢٠٨ - ٢٨١)",
  },
  {
    dayIndex: 3,
    letter: "ب",
    name: "بني إسرائيل (الإسراء)",
    surahsText: "الإسراء، الكهف، مريم، طه، الأنبياء، الحج، المؤمنون، النور، الفرقان",
    surahsCount: "٩ سور",
    startSurah: "الإسراء",
    endSurah: "الفرقان",
    startAyah: 1,
    endAyah: 77,
    startPage: 282,
    endPage: 366,
    pageCount: 85,
    description: "من سورة الإسراء (بني إسرائيل) إلى نهاية سورة الفرقان (ص ٢٨٢ - ٣٦٦)",
  },
  {
    dayIndex: 4,
    letter: "ش",
    name: "الشعراء",
    surahsText: "الشعراء، النمل، القصص، العنكبوت، الروم، لقمان، السجدة، الأحزاب، سبأ، فاطر، يس",
    surahsCount: "١١ سورة",
    startSurah: "الشعراء",
    endSurah: "يس",
    startAyah: 1,
    endAyah: 83,
    startPage: 367,
    endPage: 445,
    pageCount: 79,
    description: "من سورة الشعراء إلى نهاية سورة يس (ص ٣٦٧ - ٤٤٥)",
  },
  {
    dayIndex: 5,
    letter: "و",
    name: "والصافات",
    surahsText: "الصافات، ص، الزمر، غافر، فصلت، الشورى، الزخرف، الدخان، الجاثية، الأحقاف، محمد، الفتح، الحجرات",
    surahsCount: "١٣ سورة",
    startSurah: "الصافات",
    endSurah: "الحجرات",
    startAyah: 1,
    endAyah: 18,
    startPage: 446,
    endPage: 517,
    pageCount: 72,
    description: "من سورة الصافات إلى نهاية سورة الحجرات (ص ٤٤٦ - ٥١٧)",
  },
  {
    dayIndex: 6,
    letter: "ق",
    name: "ق (المفصل)",
    surahsText: "من سورة ق إلى سورة الناس (٦٥ سورة)",
    surahsCount: "حزب المفصل (٦٥ سورة)",
    startSurah: "ق",
    endSurah: "الناس",
    startAyah: 1,
    endAyah: 6,
    startPage: 518,
    endPage: 604,
    pageCount: 87,
    description: "من سورة ق إلى نهاية سورة الناس (حزب المفصل ص ٥١٨ - ٦٠٤)",
  },
];

export const getFamiBiShawqTasksForDate = (date: Date, plan: QuranPlan): Task[] => {
  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  if (targetDate < startDate) return [];

  const daysElapsed = differenceInCalendarDays(targetDate, startDate);
  const startOffset = plan.famiStartDay || 0;
  const dayIndex = ((daysElapsed + startOffset) % 7 + 7) % 7;
  const portion = FAMI_BI_SHAWQ_DAYS[dayIndex];
  const dateStr = format(targetDate, 'yyyyMMdd');

  const pages: number[] = [];
  for (let p = portion.startPage; p <= portion.endPage; p++) {
    pages.push(p);
  }

  // مراجعة القسيم مرة واحدة بدون تكرار يومي
  return [{
    id: `fami-rev-${dateStr}`,
    title: `مراجعة حزب [${portion.letter}] (${portion.name}): من سورة ${portion.startSurah} الآية ${portion.startAyah} إلى سورة ${portion.endSurah} الآية ${portion.endAyah} (ص ${portion.startPage}-${portion.endPage})`,
    type: TaskType.REVIEW,
    completed: false,
    targetCount: 1,
    currentCount: 0,
    pages: pages,
  }];
};

/**
 * Returns the exact number of days in ONE complete cycle of any review plan
 * (used for single-period PDF/booklet export and stats, while daily tasks repeat indefinitely).
 */
export const getReviewPlanCycleDays = (plan: QuranPlan): number => {
  if (plan.isFamiBiShawq) return 7;

  const getQuartersPerDay = (t: string) => {
    switch (t) {
      case 'juz': return 8;
      case 'hizb': return 4;
      case 'half_hizb': return 2;
      case 'quarter_hizb': return 1;
      default: return 0;
    }
  };

  const isSpecific = !!(plan.isSpecificReview && plan.reviewPages && plan.reviewPages.length > 0);
  const reviewPages = isSpecific ? plan.reviewPages! : [];
  const isSpecificFix = !!(plan.isSpecificFixation && plan.fixationPages && plan.fixationPages.length > 0);
  const baseFixationPages = isSpecificFix ? plan.fixationPages! : (isSpecific ? reviewPages : []);
  const useSpecificFixationLogic = isSpecificFix || isSpecific;
  const includeFixation = plan.includeFixation !== false;

  let fixationCycleDays = 0;
  if (includeFixation) {
    const type = plan.fixationAmountType || 'hizb';
    const quartersPerDay = getQuartersPerDay(type);
    if (quartersPerDay > 0) {
      if (useSpecificFixationLogic) {
        const minFixPage = baseFixationPages.length > 0 ? Math.min(...baseFixationPages) : 1;
        let specificQuarters = QURAN_QUARTERS.filter(q => {
          if (q.startPage < minFixPage) return false;
          for (let p = q.startPage; p <= q.endPage; p++) {
            if (baseFixationPages.includes(p)) return true;
          }
          return false;
        });
        const targetJuzs = isSpecificFix ? plan.selectedFixationJuzs : plan.selectedReviewJuzs;
        if (targetJuzs && targetJuzs.length > 0) {
          const allowedQ = getQuartersForJuzs(targetJuzs);
          specificQuarters = specificQuarters.filter(q => allowedQ.includes(q.number));
        }
        if (specificQuarters.length > 0) {
          fixationCycleDays = Math.ceil(specificQuarters.length / quartersPerDay);
        }
      } else {
        fixationCycleDays = Math.ceil(240 / quartersPerDay);
      }
    } else {
      const pagesPerDay =
        type === 'two_pages'
          ? 2
          : type === 'custom_pages'
            ? Math.max(1, Number(plan.fixationCustomPages) || 3)
            : 1;
      const totalPages = useSpecificFixationLogic ? baseFixationPages.length : 603;
      if (totalPages > 0) {
        fixationCycleDays = Math.ceil(totalPages / pagesPerDay);
      }
    }
  }

  const tracksToUse: ReviewTrack[] = plan.reviewTracks && plan.reviewTracks.length > 0
    ? plan.reviewTracks
    : [{
        id: 'main',
        reviewRangeMode: plan.reviewRangeMode || 'full',
        reviewStartPage: plan.reviewStartPage,
        reviewEndPage: plan.reviewEndPage,
        selectedReviewJuzs: plan.selectedReviewJuzs,
        selectedReviewSurahs: plan.selectedReviewSurahs,
        reviewPages: isSpecific ? reviewPages : undefined,
        reviewAmountType: plan.reviewAmountType || 'juz',
        reviewJuzAmount: plan.reviewJuzAmount,
        reviewQuarterHizbAmount: plan.reviewQuarterHizbAmount,
        reviewPageAmount: plan.reviewPageAmount,
        startJuz: plan.startJuz,
      }];

  let maxTrackCycleDays = 0;
  for (const track of tracksToUse) {
    const trackSpecific = track.reviewRangeMode !== 'full';
    const trackPages = track.reviewPages || [];
    const reviewAmountType = track.reviewAmountType || 'juz';

    if (reviewAmountType === 'quarter_hizb') {
      const amount = Math.max(1, Number(track.reviewQuarterHizbAmount) || 1);
      let totalQuarters = 240;
      if (trackSpecific) {
        const minPage = trackPages.length > 0 ? Math.min(...trackPages) : 1;
        let matchingQ = QURAN_QUARTERS.filter(q => {
          if (q.startPage < minPage) return false;
          for (let p = q.startPage; p <= q.endPage; p++) {
            if (trackPages.includes(p)) return true;
          }
          return false;
        });
        if (track.selectedReviewJuzs && track.selectedReviewJuzs.length > 0) {
          const allowedQ = getQuartersForJuzs(track.selectedReviewJuzs);
          matchingQ = matchingQ.filter(q => allowedQ.includes(q.number));
        }
        totalQuarters = matchingQ.length;
      }
      if (totalQuarters > 0) {
        maxTrackCycleDays = Math.max(maxTrackCycleDays, Math.ceil(totalQuarters / amount));
      }
    } else if (reviewAmountType === 'pages') {
      const totalPages = trackSpecific ? trackPages.length : 603;
      const amount = track.reviewPageAmount || 20;
      if (totalPages > 0) {
        maxTrackCycleDays = Math.max(maxTrackCycleDays, Math.ceil(totalPages / amount));
      }
    } else {
      const amount = track.reviewJuzAmount || 3;
      let totalJuzs = 30;
      if (trackSpecific) {
        if (track.selectedReviewJuzs && track.selectedReviewJuzs.length > 0) {
          totalJuzs = track.selectedReviewJuzs.length;
        } else {
          let count = 0;
          for (let j = 1; j <= 30; j++) {
            const range = JUZ_PAGES[j];
            if (range) {
              for (let p = range.start; p <= range.end; p++) {
                if (trackPages.includes(p)) {
                  count++;
                  break;
                }
              }
            }
          }
          totalJuzs = count;
        }
      }
      if (totalJuzs > 0) {
        maxTrackCycleDays = Math.max(maxTrackCycleDays, Math.ceil(totalJuzs / amount));
      }
    }
  }

  return Math.max(fixationCycleDays, maxTrackCycleDays, 1);
};

const getReviewTasksForDate = (date: Date, plan: QuranPlan): Task[] => {
  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  if (targetDate < startDate) return [];

  const daysElapsed = differenceInCalendarDays(targetDate, startDate);

  const getFixationPrefix = (type: string) => {
    switch (type) {
      case 'juz': return 'جزء';
      case 'hizb': return 'حزب';
      case 'half_hizb': return ''; // Prevent duplication with "النصف الأول/الثاني"
      case 'quarter_hizb': return ''; // Prevent duplication with "الربع الأول/الثاني/الثالث/الرابع"
      case 'two_pages': return 'صفحتين';
      case 'page': return 'صفحة';
      case 'custom_pages': {
        const cnt = Math.max(1, Number(plan.fixationCustomPages) || 3);
        return cnt === 1 ? 'صفحة' : cnt === 2 ? 'صفحتين' : `${cnt} صفحات`;
      }
      default: return 'مقطع';
    }
  };

  const getQuartersPerDay = (type: string) => {
    switch (type) {
      case 'juz': return 8;
      case 'hizb': return 4;
      case 'half_hizb': return 2;
      case 'quarter_hizb': return 1;
      default: return 0; // Use pages instead
    }
  };

  const type = plan.fixationAmountType || 'hizb';
  const quartersPerDay = getQuartersPerDay(type);
  const totalQuranPages = 604;
  
  const fixationPages: number[] = [];
  let fixationVerseRanges: VerseRange[] = [];
  let detailedQuarterLabel = "";
  let todayQuartersList: number[] = [];
  let todayQuartersToReview: typeof QURAN_QUARTERS = [];
  
  const isSpecific = !!(plan.isSpecificReview && plan.reviewPages && plan.reviewPages.length > 0);
  const reviewPages = isSpecific ? plan.reviewPages! : [];

  const isSpecificFix = !!(plan.isSpecificFixation && plan.fixationPages && plan.fixationPages.length > 0);
  const baseFixationPages = isSpecificFix ? plan.fixationPages! : (isSpecific ? reviewPages : []);
  const useSpecificFixationLogic = isSpecificFix || isSpecific;

  const includeFixation = plan.includeFixation !== false;

  if (includeFixation) {
    if (quartersPerDay > 0) {
      if (useSpecificFixationLogic) {
        const minFixPage = baseFixationPages.length > 0 ? Math.min(...baseFixationPages) : 1;
        let specificQuarters = QURAN_QUARTERS.filter(q => {
          if (q.startPage < minFixPage) return false;
          for (let p = q.startPage; p <= q.endPage; p++) {
            if (baseFixationPages.includes(p)) return true;
          }
          return false;
        });
        const targetJuzs = isSpecificFix ? plan.selectedFixationJuzs : plan.selectedReviewJuzs;
        if (targetJuzs && targetJuzs.length > 0) {
          const allowedQ = getQuartersForJuzs(targetJuzs);
          specificQuarters = specificQuarters.filter(q => allowedQ.includes(q.number));
        }

        if (plan.fixationStartJuz && plan.fixationStartJuz > 1) {
          const startJuzFirstQuarterNum = (plan.fixationStartJuz - 1) * 8 + 1;
          const pivotIdx = specificQuarters.findIndex(q => q.number >= startJuzFirstQuarterNum);
          if (pivotIdx > 0) {
            specificQuarters = [...specificQuarters.slice(pivotIdx), ...specificQuarters.slice(0, pivotIdx)];
          }
        }

        const totalQuarters = specificQuarters.length;
        if (totalQuarters > 0) {
          const fixCycleDays = Math.max(1, Math.ceil(totalQuarters / quartersPerDay));
          const fixDay = ((daysElapsed % fixCycleDays) + fixCycleDays) % fixCycleDays;
          const startQIdx = fixDay * quartersPerDay;
          
          const endQIdx = Math.min(startQIdx + quartersPerDay, totalQuarters);
          const quartersToReview = specificQuarters.slice(startQIdx, endQIdx);
          todayQuartersToReview = quartersToReview;
          todayQuartersList = quartersToReview.map(q => q.number);

          const rawRanges = getVerseRangesForQuarters(todayQuartersList);
          const exactQuarterPages = getExactPagesForVerseRanges(rawRanges);

          if (targetJuzs && targetJuzs.length > 0) {
            fixationPages.push(...exactQuarterPages);
            fixationVerseRanges = rawRanges;
          } else {
            for (const p of exactQuarterPages) {
              if (baseFixationPages.includes(p) && !fixationPages.includes(p)) {
                fixationPages.push(p);
              }
            }
            const clipped: VerseRange[] = [];
            for (const p of fixationPages) {
              clipped.push(...intersectVerseRangesWithPage(p, rawRanges));
            }
            fixationVerseRanges = mergeContiguousVerseRanges(clipped);
          }
          
          const firstQuarter = quartersToReview[0];
          const qNum = firstQuarter.number;
          if (type === 'hizb') {
             const hizbNum = Math.floor((qNum - 1) / 4) + 1;
             detailedQuarterLabel = ` ${hizbNum}`;
          } else if (type === 'quarter_hizb') {
             const quarterNames = ["الأول", "الثاني", "الثالث", "الرابع"];
             const qName = quarterNames[(qNum - 1) % 4];
             const hizbNum = Math.floor((qNum - 1) / 4) + 1;
             detailedQuarterLabel = ` الربع ${qName} من الحزب ${hizbNum}`;
          } else if (type === 'half_hizb') {
             const halfNames = ["النصف الأول", "النصف الثاني"];
             const hName = halfNames[Math.floor(((qNum - 1) % 4) / 2)];
             const hizbNum = Math.floor((qNum - 1) / 4) + 1;
             detailedQuarterLabel = ` ${hName} من الحزب ${hizbNum}`;
          } else if (type === 'juz') {
             const juzNum = Math.floor((qNum - 1) / 8) + 1;
             detailedQuarterLabel = ` ${juzNum}`;
          }
        }
      } else {
        const startJ = plan.fixationStartJuz || 1;
        const startQuarterOffset = (startJ - 1) * 8;
        const fullOrderedQuarters: typeof QURAN_QUARTERS = [];
        for (let i = 0; i < 240; i++) {
          fullOrderedQuarters.push(QURAN_QUARTERS[(startQuarterOffset + i) % 240]);
        }

        const totalQuarters = 240;
        const fixCycleDays = Math.max(1, Math.ceil(totalQuarters / quartersPerDay));
        const fixDay = ((daysElapsed % fixCycleDays) + fixCycleDays) % fixCycleDays;
        const startQIdx = fixDay * quartersPerDay;
        
        const endQIdx = Math.min(startQIdx + quartersPerDay, totalQuarters);
        const quartersToReview = fullOrderedQuarters.slice(startQIdx, endQIdx);
        todayQuartersToReview = quartersToReview;
        todayQuartersList = quartersToReview.map(q => q.number);
        
        // Determine exact verse ranges and exact pages (no extra pages, no missing page 1)
        fixationVerseRanges = getVerseRangesForQuarters(todayQuartersList);
        fixationPages.push(...getExactPagesForVerseRanges(fixationVerseRanges));
        
        const firstQuarter = quartersToReview[0];
        const qNum = firstQuarter.number;
        if (type === 'hizb') {
           const hizbNum = Math.floor((qNum - 1) / 4) + 1;
           detailedQuarterLabel = ` ${hizbNum}`;
        } else if (type === 'quarter_hizb') {
           const quarterNames = ["الأول", "الثاني", "الثالث", "الرابع"];
           const qName = quarterNames[(qNum - 1) % 4];
           const hizbNum = Math.floor((qNum - 1) / 4) + 1;
           detailedQuarterLabel = ` الربع ${qName} من الحزب ${hizbNum}`;
        } else if (type === 'half_hizb') {
           const halfNames = ["النصف الأول", "النصف الثاني"];
           const hName = halfNames[Math.floor(((qNum - 1) % 4) / 2)];
           const hizbNum = Math.floor((qNum - 1) / 4) + 1;
           detailedQuarterLabel = ` ${hName} من الحزب ${hizbNum}`;
        } else if (type === 'juz') {
           const juzNum = Math.floor((qNum - 1) / 8) + 1;
           detailedQuarterLabel = ` ${juzNum}`;
        }
      }
    } else {
      // For exact page amounts
      let pagesPerDay = 1;
      if (type === 'two_pages') pagesPerDay = 2;
      else if (type === 'custom_pages') pagesPerDay = Math.max(1, Number(plan.fixationCustomPages) || 3);
      
      if (useSpecificFixationLogic) {
        let orderedBasePages = [...baseFixationPages];
        if (plan.fixationStartJuz && plan.fixationStartJuz > 1) {
          const startPage = JUZ_PAGES[plan.fixationStartJuz]?.start || 1;
          const pivotIdx = orderedBasePages.findIndex(p => p >= startPage);
          if (pivotIdx > 0) {
            orderedBasePages = [...orderedBasePages.slice(pivotIdx), ...orderedBasePages.slice(0, pivotIdx)];
          }
        }

        const totalPages = orderedBasePages.length;
        if (totalPages > 0) {
          const fixCycleDays = Math.max(1, Math.ceil(totalPages / pagesPerDay));
          const fixDay = ((daysElapsed % fixCycleDays) + fixCycleDays) % fixCycleDays;
          const startIdx = fixDay * pagesPerDay;
          
          const endIdx = Math.min(startIdx + pagesPerDay, totalPages);
          for (let i = Math.floor(startIdx); i < Math.ceil(endIdx) && i < totalPages; i++) {
            fixationPages.push(orderedBasePages[i]);
          }
        }
      } else {
        const startJ = plan.fixationStartJuz || 1;
        const startPageOfJuz = JUZ_PAGES[startJ]?.start || 1;
        const minFixPage = startJ === 1 ? 2 : startPageOfJuz;
        const allFullFixationPages: number[] = [];
        for (let p = minFixPage; p <= 604; p++) {
          allFullFixationPages.push(p);
        }
        for (let p = 2; p < minFixPage; p++) {
          allFullFixationPages.push(p);
        }

        const totalPagesForFixation = allFullFixationPages.length;
        if (totalPagesForFixation > 0) {
          const fixCycleDays = Math.max(1, Math.ceil(totalPagesForFixation / pagesPerDay));
          const fixDay = ((daysElapsed % fixCycleDays) + fixCycleDays) % fixCycleDays;
          const startIdx = fixDay * pagesPerDay;
          
          const endIdx = Math.min(startIdx + pagesPerDay, totalPagesForFixation);
          for (let i = Math.floor(startIdx); i < Math.ceil(endIdx) && i < totalPagesForFixation; i++) {
            fixationPages.push(allFullFixationPages[i]);
          }
        }
      }
    }
  }

  const tracksToUse: ReviewTrack[] = plan.reviewTracks && plan.reviewTracks.length > 0
    ? plan.reviewTracks
    : [{
        id: 'main',
        reviewRangeMode: plan.reviewRangeMode || 'full',
        reviewStartPage: plan.reviewStartPage,
        reviewEndPage: plan.reviewEndPage,
        selectedReviewJuzs: plan.selectedReviewJuzs,
        selectedReviewSurahs: plan.selectedReviewSurahs,
        reviewPages: isSpecific ? reviewPages : undefined,
        reviewAmountType: plan.reviewAmountType || 'juz',
        reviewJuzAmount: plan.reviewJuzAmount,
        reviewQuarterHizbAmount: plan.reviewQuarterHizbAmount,
        reviewPageAmount: plan.reviewPageAmount,
        startJuz: plan.startJuz,
      }];

  const tasks: Task[] = [];
  tracksToUse.forEach((track, index) => {
    const task = generateReviewTaskForTrack(track, index, daysElapsed, targetDate, plan);
    if (task) {
      tasks.push(task);
    }
  });

  const fixationPrefix = getFixationPrefix(plan.fixationAmountType || 'hizb');
  
  let fixationDetailedText = "";
  if (quartersPerDay > 0 && fixationPages.length > 0 && fixationVerseRanges.length > 0) {
    const minPage = Math.min(...fixationPages);
    const maxPage = Math.max(...fixationPages);
    const pageStr = minPage === maxPage ? `ص ${minPage}` : `ص ${minPage}-${maxPage}`;
    const theologicalDesc = formatVerseDescription(fixationVerseRanges);
    fixationDetailedText = `${pageStr} (${theologicalDesc})`;
  } else {
    fixationDetailedText = fixationPages.length > 0 ? formatDetailedPages(fixationPages, undefined, undefined, true, undefined, plan) : "";
  }

  const fixationTaskTitle = `تثبيت ${fixationPrefix}${detailedQuarterLabel} ${fixationDetailedText}`;

  if (plan.fixationRepetitionMode === 'page_by_page') {
    fixationPages.forEach((page) => {
      const allParts = getSplitPartsForPage(page);
      
      if (allParts.length <= 1) {
        const pageVerseRanges = fixationVerseRanges.length > 0
          ? intersectVerseRangesWithPage(page, fixationVerseRanges)
          : getVerseRangeForPage(page);
        const pageText = pageVerseRanges.length > 0
          ? `صفحة ${page} (${formatVerseDescription(pageVerseRanges)})`
          : formatDetailedPages([page], undefined, undefined, false, undefined, plan);
        if (plan.includeFixation !== false) {
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}-p${page}`,
            title: `تثبيت ${pageText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.fixationRepetitions || 4,
            currentCount: 0,
            pages: [page],
            verseRanges: pageVerseRanges.length > 0 ? pageVerseRanges : undefined,
          });
        }
        if (plan.includeRecitation) {
          tasks.push({
            id: `rec-${format(targetDate, 'yyyyMMdd')}-p${page}`,
            title: `تسميع التثبيت ${pageText}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: [page],
            verseRanges: pageVerseRanges.length > 0 ? pageVerseRanges : undefined,
          });
        }
        if (plan.includeListening) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}-p${page}`,
            title: `استماع ${pageText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: [page],
            verseRanges: pageVerseRanges.length > 0 ? pageVerseRanges : undefined,
          });
        }
      } else {
        // Page has splits! Let's only fetch active parts for today
        const activeParts = getSplitPartsForPage(page, todayQuartersList);
        activeParts.forEach((part) => {
          const originalIndex = allParts.findIndex(ap => 
            ap.length === part.length && 
            ap[0].surah === part[0].surah && 
            ap[0].start === part[0].start
          );
          const partIndex = originalIndex >= 0 ? originalIndex : 0;
          const desc = formatVerseDescForTitle(part);
          const titleSuffix = ` (${desc})`;
          
          if (plan.includeFixation !== false) {
            tasks.push({
              id: `fix-${format(targetDate, 'yyyyMMdd')}-p${page}-part${partIndex}`,
              title: `تثبيت صفحة ${page}${titleSuffix}`,
              type: TaskType.FIXATION,
              completed: false,
              targetCount: plan.fixationRepetitions || 4,
              currentCount: 0,
              pages: [page],
              verseRanges: part,
            });
          }
          if (plan.includeRecitation) {
            tasks.push({
              id: `rec-${format(targetDate, 'yyyyMMdd')}-p${page}-part${partIndex}`,
              title: `تسميع تثبيت صفحة ${page}${titleSuffix}`,
              type: TaskType.RECITATION,
              completed: false,
              targetCount: 1,
              currentCount: 0,
              pages: [page],
              verseRanges: part,
            });
          }
          if (plan.includeListening) {
            tasks.push({
              id: `lis-${format(targetDate, 'yyyyMMdd')}-p${page}-part${partIndex}`,
              title: `استماع صفحة ${page}${titleSuffix}`,
              type: TaskType.LISTENING,
              completed: false,
              targetCount: 1,
              currentCount: 0,
              pages: [page],
              verseRanges: part,
            });
          }
        });
      }
    });
  } else {
    const exactFixRanges = fixationVerseRanges.length > 0 ? fixationVerseRanges : undefined;
    if (plan.includeFixation !== false) {
      tasks.push({
        id: `fix-${format(targetDate, 'yyyyMMdd')}`,
        title: fixationTaskTitle,
        type: TaskType.FIXATION,
        completed: false,
        targetCount: plan.fixationRepetitions || 4,
        currentCount: 0,
        pages: fixationPages,
        verseRanges: exactFixRanges,
      });
    }

    if (plan.includeRecitation) {
      tasks.push({
        id: `rec-${format(targetDate, 'yyyyMMdd')}`,
        title: `تسميع تثبيت ${fixationPrefix}${detailedQuarterLabel} ${fixationDetailedText}`,
        type: TaskType.RECITATION,
        completed: false,
        targetCount: 1,
        currentCount: 0,
        pages: fixationPages,
        verseRanges: exactFixRanges,
      });
    }
    
    if (plan.includeListening) {
      tasks.push({
        id: `lis-${format(targetDate, 'yyyyMMdd')}`,
        title: `استماع تثبيت ${fixationPrefix}${detailedQuarterLabel} ${fixationDetailedText}`,
        type: TaskType.LISTENING,
        completed: false,
        targetCount: 1,
        currentCount: 0,
        pages: fixationPages,
        verseRanges: exactFixRanges,
      });
    }
  }

  return tasks;
};

const getFlexibleTasksForDate = (date: Date, plan: QuranPlan, allLogs: ProgressLog[]): Task[] => {
  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  
  if (targetDate < startDate) return [];

  // Determine if there is a duration limit
  let hasDurationLimit = false;
  let lastDayOfPlan: Date | null = null;

  if (plan.flexibleDurationMode === 'weeks' && plan.flexibleDurationWeeks) {
    const totalDays = plan.flexibleDurationWeeks * 7;
    lastDayOfPlan = startOfDay(addDays(startDate, totalDays - 1));
    hasDurationLimit = true;
  } else if (plan.flexibleDurationMode === 'range' && plan.flexibleEndDate) {
    lastDayOfPlan = parsePlanDate(plan.flexibleEndDate);
    hasDurationLimit = true;
  }

  // If there is a limit and targetDate is after the limit, return empty (no tasks)
  if (hasDurationLimit && lastDayOfPlan && isAfter(targetDate, lastDayOfPlan)) {
    return [];
  }

  const startPage = Number(plan.startPage);
  const endPage = Number(plan.endPage);

  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
    if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  let rawPages: number[] = plan.memorizationTargetPages || [];
  const isDescending = !!plan.isSevenCastlesDescending || (startPage > endPage);
  if (rawPages.length === 0) {
    if (isDescending) {
      for (let p = startPage; p >= endPage; p--) {
        rawPages.push(p);
      }
    } else {
      for (let p = startPage; p <= endPage; p++) {
        rawPages.push(p);
      }
    }
  }
  
  const units = getMemorizationUnits(rawPages, pagesPerDay, plan);

  let currentUnitIndex = 0;
  let currentLogDate = new Date(startDate);
  
  const weekTasksByDay: Record<number, number[]> = {}; 
  const weekUnitsByDay: Record<number, MemorizationUnit[]> = {};
  const allMemorizedUnits: MemorizationUnit[] = [];

  const flexibleDayConfigs = plan.flexibleDayConfigs || {};

  // We need to keep a variable to track if we have finished all memorizing units.
  // Once finished, we don't assign any more new memorization.
  let memorizationFinishedDate: Date | null = null;

  while (!isAfter(currentLogDate, targetDate)) {
    const realD = getDay(currentLogDate);
    const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;
    const config = flexibleDayConfigs[realD] || { 
      hasMemorization: true, 
      hasFixation: true, 
      hasReview: true, 
      hasCumulativeReview: true, 
      hasOldMemorizationReview: true 
    };
    
    // New Memorization logic inside the loop
    let pagesTodaySet = new Set<number>();
    let unitsToday: MemorizationUnit[] = [];

    // Only allow new memorization if we haven't reached the end of the duration (if limited)
    const isWithinDuration = !hasDurationLimit || !lastDayOfPlan || !isAfter(currentLogDate, lastDayOfPlan);

    if ([0, 1, 2, 3, 4].includes(d) && isWithinDuration && config.hasMemorization) {
      if (currentUnitIndex < units.length) {
        let accumulatedWeight = 0;
        while (currentUnitIndex < units.length && accumulatedWeight < pagesPerDay) {
          const u = units[currentUnitIndex];
          unitsToday.push(u);
          u.pages.forEach(p => pagesTodaySet.add(p));
          accumulatedWeight += u.weight;
          currentUnitIndex++;
        }
        
        const pagesToday = [...pagesTodaySet].sort((a, b) => a - b);
        
        if (pagesToday.length > 0) {
          weekTasksByDay[d] = pagesToday;
          weekUnitsByDay[d] = unitsToday;
          allMemorizedUnits.push(...unitsToday);
        }

        if (currentUnitIndex >= units.length && !memorizationFinishedDate) {
          memorizationFinishedDate = new Date(currentLogDate);
        }
      }
    }

    if (targetDate.getTime() === currentLogDate.getTime()) {
      const tasks: Task[] = [];
      const pagesToday = weekTasksByDay[d] || [];
      const unitsToday = weekUnitsByDay[d] || [];
      const detailedText = unitsToday.length > 0 ? formatUnitsTitle(unitsToday) : "";

      // Gather current week units up to today for exclusion
      const currentWeekUnits: MemorizationUnit[] = [];
      for (let pd = 0; pd < 7; pd++) {
        if (weekUnitsByDay[pd]) {
          currentWeekUnits.push(...weekUnitsByDay[pd]);
        }
      }
      // Past weeks are everything memorized BEFORE this relative week
      const pastWeeksUnits = allMemorizedUnits.filter(u => !currentWeekUnits.includes(u));
      const pastWeeksPages = [...new Set(pastWeeksUnits.flatMap(u => u.pages))].sort((a, b) => a - b);

      if (d === 0) {
        // اليوم الأول:( استماع، حفظ جديد ، تثبيت، تسميع)
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `rec-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${detailedText}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
        }
      } 
      else if (d === 1) {
        // اليوم الثاني : (استماع، حفظ جديد ، تثبيت) + مراجعة لمحفوظ اليوم الأول + تسميع لمحفوظ اليوم السابق من الأسبوع الحالي واليوم الحالي + مراجة التراكمي غيبا
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        if (pages0.length > 0) {
          tasks.push({
            id: `rev-d1-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(units0)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pages0
          });
        }

        // تسميع لمحفوظ اليوم السابق من الأسبوع الحالي واليوم الحالي
        const combinedPages = [...new Set([...pages0, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...unitsToday];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rec-d1d2-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // مراجعة التراكمي غيباً
        if (pastWeeksUnits.length > 0) {
          tasks.push({
            id: `rev-cum-prev-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة التراكمي غيباً (${formatUnitsTitle(pastWeeksUnits)})`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pastWeeksPages
          });
        }
      } 
      else if (d === 2) {
        // اليوم الثالث:(استماع، حفظ جديد ، تثبيت)+ مراجعة لمحفوظ اليوم الأول والثاني+ تسميع لمحفوظ اليومين السابقين من الأسبوع الحالي واليوم الحالي
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول والثاني
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        const pages1 = weekTasksByDay[1] || [];
        const units1 = weekUnitsByDay[1] || [];
        const combinedPages = [...new Set([...pages0, ...pages1])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...units1];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rev-d1d2-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // تسميع لمحفوظ اليومين السابقين من الأسبوع الحالي واليوم الحالي
        const combinedPagesAll = [...new Set([...pages0, ...pages1, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnitsAll = [...units0, ...units1, ...unitsToday];
        if (combinedPagesAll.length > 0) {
          tasks.push({
            id: `rec-d1to3-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnitsAll)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPagesAll
          });
        }
      } 
      else if (d === 3) {
        // اليوم الرابع: (استماع، حفظ جديد ، تثبيت) + مراجعة لمحفوظ اليوم الأول إلى الثالث + تسميع لمحفوظ الثلاثة الأيام السابقة من الأسبوع الحالي واليوم الحالي + مراجة التراكمي غيبا
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول إلى الثالث
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        const pages1 = weekTasksByDay[1] || [];
        const units1 = weekUnitsByDay[1] || [];
        const pages2 = weekTasksByDay[2] || [];
        const units2 = weekUnitsByDay[2] || [];
        const combinedPages = [...new Set([...pages0, ...pages1, ...pages2])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...units1, ...units2];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rev-d1to3-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // تسميع لمحفوظ الثلاثة الأيام السابقة من الأسبوع الحالي واليوم الحالي
        const combinedPagesAll = [...new Set([...pages0, ...pages1, ...pages2, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnitsAll = [...units0, ...units1, ...units2, ...unitsToday];
        if (combinedPagesAll.length > 0) {
          tasks.push({
            id: `rec-d1to4-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnitsAll)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPagesAll
          });
        }

        // مراجعة التراكمي غيباً
        if (pastWeeksUnits.length > 0) {
          tasks.push({
            id: `rev-cum-prev-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة التراكمي غيباً (${formatUnitsTitle(pastWeeksUnits)})`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pastWeeksPages
          });
        }
      } 
      else if (d === 4) {
        // اليوم الخامس:(استماع، حفظ جديد ، تثبيت)+ مراجعة لمحفوظ اليوم الأول إلى الرابع+ تسميع لمحفوظ الأربعة الأيام السابقة من الأسبوع الحالي واليوم الحالي
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول إلى الرابع
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        const pages1 = weekTasksByDay[1] || [];
        const units1 = weekUnitsByDay[1] || [];
        const pages2 = weekTasksByDay[2] || [];
        const units2 = weekUnitsByDay[2] || [];
        const pages3 = weekTasksByDay[3] || [];
        const units3 = weekUnitsByDay[3] || [];
        const combinedPages = [...new Set([...pages0, ...pages1, ...pages2, ...pages3])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...units1, ...units2, ...units3];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rev-d1to4-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // تسميع لمحفوظ الأربعة الأيام السابقة من الأسبوع الحالي واليوم الحالي
        const combinedPagesAll = [...new Set([...pages0, ...pages1, ...pages2, ...pages3, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnitsAll = [...units0, ...units1, ...units2, ...units3, ...unitsToday];
        if (combinedPagesAll.length > 0) {
          tasks.push({
            id: `rec-d1to5-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnitsAll)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPagesAll
          });
        }
      } 
      else if (d === 5) {
        // اليوم السادس : مراجعة لمحفوظ الأسبوع الحالي (الخمس الأيام السابقة ) مكررة
        const weekUnitsAll = [];
        for (let pd = 0; pd < 5; pd++) {
          if (weekUnitsByDay[pd]) {
            weekUnitsAll.push(...weekUnitsByDay[pd]);
          }
        }
        const weekPages = [...new Set(weekUnitsAll.flatMap(u => u.pages))].sort((a, b) => (isDescending ? b - a : a - b));
        const weekDetailedText = weekUnitsAll.length > 0 ? formatUnitsTitle(weekUnitsAll) : "";
        if (weekPages.length > 0) {
          tasks.push({
            id: `rev-week-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة مكررة: ${weekDetailedText}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: plan.weeklyReviewRepetitions || plan.fixationRepetitions || 3,
            currentCount: 0,
            pages: weekPages
          });
        }
      } 
      else if (d === 6) {
        // اليوم السابع:( مراجعة للمحفوظ التراكمي للأسبوع الحالي والأسابيع السابقة مكررة ، تسميع)
        const allPages = [...new Set(allMemorizedUnits.flatMap(u => u.pages))].sort((a, b) => (isDescending ? b - a : a - b));
        const cumDetailedText = allMemorizedUnits.length > 0 ? formatUnitsTitle(allMemorizedUnits) : "";
        if (allPages.length > 0) {
          tasks.push({
            id: `rev-cum-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة مكررة: ${cumDetailedText}`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: plan.cumulativeReviewRepetitions || plan.fixationRepetitions || 3,
            currentCount: 0,
            pages: allPages
          });
          tasks.push({
            id: `rec-cum-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${cumDetailedText}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: allPages
          });
        }
      }

      return tasks;
    }

    // Clear week context if it's the end of the logical week (e.g. day 6 in the relative week)
    if (d === 6) {
      for(let key in weekTasksByDay) delete weekTasksByDay[key];
      for(let key in weekUnitsByDay) delete weekUnitsByDay[key];
    }

    currentLogDate = addDays(currentLogDate, 1);
    
    // Termination logic:
    if (!hasDurationLimit && currentUnitIndex >= units.length && isAfter(currentLogDate, memorizationFinishedDate || currentLogDate)) {
      break;
    }
    
    if (currentLogDate.getTime() > addDays(targetDate, 1).getTime()) break; // Safety break
  }

  return [];
};

const getActiveCumulativePages = (targetPages: number[], plan: QuranPlan, targetDate: Date): number[] => {
  if (plan.isSevenCastles || plan.planType !== 'memorization') return targetPages;
  const completedInCurrentPlan = getCompletedPagesInPlanBeforeDate(targetDate, plan);
  const count = completedInCurrentPlan.length;
  const numToTransfer = Math.floor(count / 20) * 20;
  if (numToTransfer === 0) return targetPages;
  
  const oldPagesBatch = new Set(completedInCurrentPlan.slice(0, numToTransfer));
  return targetPages.filter(p => !oldPagesBatch.has(p));
};

const getGlobalPresetMemorizationTasksForDate = (
  date: Date,
  plan: QuranPlan,
  allLogs: ProgressLog[]
): Task[] => {
  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  if (targetDate < startDate) return [];

  const startPage = Number(plan.startPage || 1);
  const endPage = Number(plan.endPage || 604);
  const isDescending = !!plan.isSevenCastlesDescending || (startPage > endPage);

  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
  if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  let rawPages: number[] = plan.memorizationTargetPages || [];
  if (rawPages.length === 0) {
    if (isDescending) {
      for (let p = Math.max(startPage, endPage); p >= Math.min(startPage, endPage); p--) {
        rawPages.push(p);
      }
    } else {
      for (let p = Math.min(startPage, endPage); p <= Math.max(startPage, endPage); p++) {
        rawPages.push(p);
      }
    }
  } else {
    rawPages = [...rawPages].sort((a, b) => (isDescending ? b - a : a - b));
  }

  const units = getMemorizationUnits(rawPages, pagesPerDay, plan);

  let currentUnitIndex = 0;
  let currentLogDate = new Date(startDate);

  let todayUnits: MemorizationUnit[] = [];
  let todayPages: number[] = [];
  const memorizedPagesBeforeToday: number[] = [];
  const weekPagesThisWeek: number[] = [];
  const weekUnitsThisWeek: MemorizationUnit[] = [];

  const targetDateStr = format(targetDate, 'yyyyMMdd');

  while (!isAfter(currentLogDate, targetDate)) {
    const isTarget = currentLogDate.getTime() === targetDate.getTime();
    const realD = getDay(currentLogDate);
    const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;

    // 5 active memorization days per week (d: 0, 1, 2, 3, 4)
    const isMemDay = d >= 0 && d <= 4;

    let dayUnitsToday: MemorizationUnit[] = [];
    let dayPagesTodaySet = new Set<number>();

    if (isMemDay && currentUnitIndex < units.length) {
      let accumulatedWeight = 0;
      while (currentUnitIndex < units.length && accumulatedWeight < pagesPerDay) {
        const u = units[currentUnitIndex];
        dayUnitsToday.push(u);
        u.pages.forEach(p => dayPagesTodaySet.add(p));
        accumulatedWeight += u.weight;
        currentUnitIndex++;
      }
    }

    const dayPagesToday = [...dayPagesTodaySet].sort((a, b) => a - b);

    if (isTarget) {
      todayUnits = dayUnitsToday;
      todayPages = dayPagesToday;
    } else {
      dayPagesToday.forEach(p => {
        if (!memorizedPagesBeforeToday.includes(p)) {
          memorizedPagesBeforeToday.push(p);
        }
      });
    }

    // Track week units for current relative week
    const targetRealD = getDay(targetDate);
    const targetD = (targetRealD - (plan.firstDayOfWeek || 0) + 7) % 7;
    const weekStartCurrent = addDays(targetDate, -targetD);
    if (!isAfter(weekStartCurrent, currentLogDate)) {
      dayUnitsToday.forEach(u => weekUnitsThisWeek.push(u));
      dayPagesToday.forEach(p => {
        if (!weekPagesThisWeek.includes(p)) weekPagesThisWeek.push(p);
      });
    }

    currentLogDate = addDays(currentLogDate, 1);
  }

  const tasks: Task[] = [];
  const detailedText = todayUnits.length > 0 ? formatUnitsTitle(todayUnits) : "";
  const todayVr = todayUnits.flatMap(u => u.verseRanges || []);
  const realD = getDay(targetDate);
  const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;
  const isWeekendReviewDay = d === 5 || d === 6;

  // 1. مهمة الاستماع والحفظ الجديد (في أيام الحفظ d: 0..4)
  if (!isWeekendReviewDay && todayPages.length > 0) {
    tasks.push({
      id: `gp-lis-${targetDateStr}`,
      title: `استماع: ${detailedText}`,
      type: TaskType.LISTENING,
      completed: false,
      targetCount: 1,
      currentCount: 0,
      pages: todayPages,
      verseRanges: todayVr.length > 0 ? todayVr : undefined,
    });

    tasks.push({
      id: `gp-mem-${targetDateStr}`,
      title: `حفظ جديد: ${detailedText}`,
      type: TaskType.MEMORIZATION,
      completed: false,
      targetCount: 1,
      currentCount: 0,
      pages: todayPages,
      verseRanges: todayVr.length > 0 ? todayVr : undefined,
    });

    // 2. مهمة التثبيت (بعدد التكرارات المعتمد)
    const reps = plan.fixationRepetitions || 40;
    tasks.push({
      id: `gp-fix-${targetDateStr}`,
      title: `تثبيت ${detailedText} (${reps} تكراراً)`,
      type: TaskType.FIXATION,
      completed: false,
      targetCount: reps,
      currentCount: 0,
      pages: todayPages,
      verseRanges: todayVr.length > 0 ? todayVr : undefined,
    });
  } else if (isWeekendReviewDay) {
    // في عطلة نهاية الأسبوع: تثبيت ومراجعة مركزة لمحفوظ الأسبوع
    if (weekPagesThisWeek.length > 0) {
      const weekDesc = weekUnitsThisWeek.length > 0
        ? formatUnitsTitle(weekUnitsThisWeek)
        : formatDetailedPages(weekPagesThisWeek, undefined, undefined, true);
      const weekVr = weekUnitsThisWeek.flatMap(u => u.verseRanges || []);
      tasks.push({
        id: `gp-week-fix-${targetDateStr}`,
        title: d === 5
          ? `تثبيت ومراجعة محفوظ الأسبوع (${weekPagesThisWeek.length} ص): ${weekDesc}`
          : `سرد وتسميع محفوظ الأسبوع (${weekPagesThisWeek.length} ص): ${weekDesc}`,
        type: TaskType.FIXATION,
        completed: false,
        targetCount: d === 5 ? 3 : 1,
        currentCount: 0,
        pages: weekPagesThisWeek,
        verseRanges: weekVr.length > 0 ? weekVr : undefined,
      });
    }
  }

  // 3. مهمة مراجعة القريب (Near Review)
  const nearCount = plan.nearReviewPagesCount || 20;
  let nearPages: number[] = [];

  if (memorizedPagesBeforeToday.length > 0) {
    nearPages = memorizedPagesBeforeToday.slice(-nearCount);
  } else if (todayPages.length > 0) {
    nearPages = todayPages;
  }

  if (nearPages.length > 0) {
    const nearDetailed = formatDetailedPages(nearPages, undefined, undefined, true);
    const nearReps = (plan.presetPlanId === "king_fahd_memorization" || plan.presetPlanId === "al_hifdh_al_mutqan") ? 3 : 1;
    tasks.push({
      id: `gp-near-${targetDateStr}`,
      title: `مراجعة القريب (${nearPages.length} ص)${nearReps > 1 ? ` مكررة ${nearReps}x` : ''}: ${nearDetailed}`,
      type: TaskType.REVIEW,
      completed: false,
      targetCount: nearReps,
      currentCount: 0,
      pages: nearPages,
    });
  }

  // 4. مهمة مراجعة البعيد (Distant Review)
  const dailyDistant = plan.distantReviewDailyAmount || 20;
  const daysDiff = differenceInCalendarDays(targetDate, startDate);

  if (plan.hasOldMemorization && plan.oldMemorizedPages && plan.oldMemorizedPages.length > 0) {
    const oldPages = [...plan.oldMemorizedPages];
    const startIdx = (daysDiff * dailyDistant) % oldPages.length;
    const distantSlice: number[] = [];
    for (let i = 0; i < Math.min(dailyDistant, oldPages.length); i++) {
      distantSlice.push(oldPages[(startIdx + i) % oldPages.length]);
    }
    const distDetailed = formatDetailedPages(distantSlice, undefined, undefined, true);
    tasks.push({
      id: `gp-dist-${targetDateStr}`,
      title: `مراجعة البعيد (المحفوظ القديم - ${distantSlice.length} ص): ${distDetailed}`,
      type: TaskType.CUMULATIVE_REVIEW,
      completed: false,
      targetCount: 1,
      currentCount: 0,
      pages: distantSlice,
    });
  } else {
    // التدوير التلقائي للمحفوظ الذي تجاوز نطاق القريب
    if (memorizedPagesBeforeToday.length > nearCount) {
      const distantPool = memorizedPagesBeforeToday.slice(0, memorizedPagesBeforeToday.length - nearCount);
      const startIdx = (daysDiff * dailyDistant) % distantPool.length;
      const distantSlice: number[] = [];
      for (let i = 0; i < Math.min(dailyDistant, distantPool.length); i++) {
        distantSlice.push(distantPool[(startIdx + i) % distantPool.length]);
      }
      const distDetailed = formatDetailedPages(distantSlice, undefined, undefined, true);
      tasks.push({
        id: `gp-dist-${targetDateStr}`,
        title: `مراجعة البعيد (المحفوظ التراكمي السابق - ${distantSlice.length} ص): ${distDetailed}`,
        type: TaskType.CUMULATIVE_REVIEW,
        completed: false,
        targetCount: 1,
        currentCount: 0,
        pages: distantSlice,
      });
    } else if (memorizedPagesBeforeToday.length > 0) {
      // في الأسابيع الأولى قبل تجاوز نطاق القريب: مراجعة تراكمية دورية
      const distDetailed = formatDetailedPages(memorizedPagesBeforeToday, undefined, undefined, true);
      tasks.push({
        id: `gp-dist-${targetDateStr}`,
        title: `مراجعة البعيد والتراكمي (${memorizedPagesBeforeToday.length} ص): ${distDetailed}`,
        type: TaskType.CUMULATIVE_REVIEW,
        completed: false,
        targetCount: 1,
        currentCount: 0,
        pages: memorizedPagesBeforeToday,
      });
    }
  }

  // 5. مهمة التسميع (Recitation)
  const recPages = [...new Set([...todayPages, ...nearPages])].slice(0, 10);
  tasks.push({
    id: `gp-rec-${targetDateStr}`,
    title: isWeekendReviewDay
      ? `تسميع غيبي شامل لمحفوظ الأسبوع والقريب`
      : `تسميع ${detailedText ? detailedText : 'الحفظ الجديد'} ومراجعة القريب`,
    type: TaskType.RECITATION,
    completed: false,
    targetCount: 1,
    currentCount: 0,
    pages: recPages.length > 0 ? recPages : (todayPages.length > 0 ? todayPages : [1]),
  });

  return tasks;
};

const getTasksForDateBaseNew = (date: Date, plan: QuranPlan, allLogs: ProgressLog[]): Task[] => {
  if (plan.isGlobalPresetMemorization) {
    return getGlobalPresetMemorizationTasksForDate(date, plan, allLogs);
  }
  if (plan.isFlexible) {
    return getFlexibleTasksForDate(date, plan, allLogs);
  }
  if (plan.isSevenCastles) {
    return getSevenCastlesTasksForDate(date, plan);
  }
  if (plan.isFamiBiShawq) {
    return getFamiBiShawqTasksForDate(date, plan);
  }
  if (plan.planType === 'review') {
    return getReviewTasksForDate(date, plan);
  }

  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  
  if (targetDate < startDate) return [];

  // SAFELY COERCE SYSTEM INPUT STRINGS TO NUMBERS (Crucial to prevent "+" string concatenation creating e.g. "1820" and causing "Al-Baqarah" fallbacks!)
  const startPage = Number(plan.startPage);
  const endPage = Number(plan.endPage);

  const dayOfWeek = getDay(targetDate); // 0 (Sun) to 6 (Sat)
  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
    if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  // Let's generate units once
  let rawPages: number[] = plan.memorizationTargetPages || [];
  const isDescending = !!plan.isSevenCastlesDescending || (startPage > endPage);
  if (rawPages.length === 0) {
    if (isDescending) {
      for (let p = Math.max(startPage, endPage); p >= Math.min(startPage, endPage); p--) {
        rawPages.push(p);
      }
    } else {
      for (let p = Math.min(startPage, endPage); p <= Math.max(startPage, endPage); p++) {
        rawPages.push(p);
      }
    }
  } else {
    rawPages = [...rawPages].sort((a, b) => (isDescending ? b - a : a - b));
  }
  const units = getMemorizationUnits(rawPages, pagesPerDay, plan);

  let currentUnitIndex = 0;
  let currentLogDate = new Date(startDate);
  
  const weekTasksByDay: Record<number, number[]> = {}; // Map of week day to pages assigned
  const weekUnitsByDay: Record<number, MemorizationUnit[]> = {}; // Map of week day to units assigned
  const allMemorizedUnits: MemorizationUnit[] = [];

  // Iterate from startDate to targetDate to find the pages for THIS day
  while (!isAfter(currentLogDate, targetDate)) {
    const realD = getDay(currentLogDate);
    const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;
    
    // New Memorization logic (Days 1-5: 0, 1, 2, 3, 4)
    let pagesTodaySet = new Set<number>();
    let unitsToday: MemorizationUnit[] = [];

    if ([0, 1, 2, 3, 4].includes(d)) {
      if (currentUnitIndex < units.length) {
        let accumulatedWeight = 0;
        
        while (currentUnitIndex < units.length && accumulatedWeight < pagesPerDay) {
          const u = units[currentUnitIndex];
          unitsToday.push(u);
          u.pages.forEach(p => pagesTodaySet.add(p));
          accumulatedWeight += u.weight;
          currentUnitIndex++;
        }
        
        const pagesToday = [...pagesTodaySet].sort((a, b) => a - b);
        
        if (pagesToday.length > 0) {
          weekTasksByDay[d] = pagesToday;
          weekUnitsByDay[d] = unitsToday;
          allMemorizedUnits.push(...unitsToday);
        }
      }
    }

    if (targetDate.getTime() === currentLogDate.getTime()) {
      const tasks: Task[] = [];
      const pagesToday = weekTasksByDay[d] || [];
      const unitsToday = weekUnitsByDay[d] || [];
      const detailedText = unitsToday.length > 0 ? formatUnitsTitle(unitsToday) : "";

      // Gather current week units up to today for exclusion
      const currentWeekUnits: MemorizationUnit[] = [];
      for (let pd = 0; pd < 7; pd++) {
        if (weekUnitsByDay[pd]) {
          currentWeekUnits.push(...weekUnitsByDay[pd]);
        }
      }
      // Past weeks are everything memorized BEFORE this relative week
      const pastWeeksUnits = allMemorizedUnits.filter(u => !currentWeekUnits.includes(u));
      const pastWeeksPages = [...new Set(pastWeeksUnits.flatMap(u => u.pages))].sort((a, b) => a - b);

      if (d === 0) {
        // اليوم الأول:( استماع، حفظ جديد ، تثبيت، تسميع)
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `rec-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${detailedText}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
        }
      } 
      else if (d === 1) {
        // اليوم الثاني : (استماع، حفظ جديد ، تثبيت) + مراجعة لمحفوظ اليوم الأول + تسميع لمحفوظ اليوم السابق من الأسبوع الحالي واليوم الحالي + مراجة التراكمي غيبا
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        if (pages0.length > 0) {
          tasks.push({
            id: `rev-d1-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(units0)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pages0
          });
        }

        // تسميع لمحفوظ اليوم السابق من الأسبوع الحالي واليوم الحالي
        const combinedPages = [...new Set([...pages0, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...unitsToday];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rec-d1d2-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // مراجعة التراكمي غيباً
        if (pastWeeksUnits.length > 0) {
          tasks.push({
            id: `rev-cum-prev-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة التراكمي غيباً (${formatUnitsTitle(pastWeeksUnits)})`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pastWeeksPages
          });
        }
      } 
      else if (d === 2) {
        // اليوم الثالث:(استماع، حفظ جديد ، تثبيت)+ مراجعة لمحفوظ اليوم الأول والثاني+ تسميع لمحفوظ اليومين السابقين من الأسبوع الحالي واليوم الحالي
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول والثاني
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        const pages1 = weekTasksByDay[1] || [];
        const units1 = weekUnitsByDay[1] || [];
        const combinedPages = [...new Set([...pages0, ...pages1])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...units1];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rev-d1d2-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // تسميع لمحفوظ اليومين السابقين من الأسبوع الحالي واليوم الحالي
        const combinedPagesAll = [...new Set([...pages0, ...pages1, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnitsAll = [...units0, ...units1, ...unitsToday];
        if (combinedPagesAll.length > 0) {
          tasks.push({
            id: `rec-d1to3-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnitsAll)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPagesAll
          });
        }
      } 
      else if (d === 3) {
        // اليوم الرابع: (استماع، حفظ جديد ، تثبيت) + مراجعة لمحفوظ اليوم الأول إلى الثالث + تسميع لمحفوظ الثلاثة الأيام السابقة من الأسبوع الحالي واليوم الحالي + مراجة التراكمي غيبا
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول إلى الثالث
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        const pages1 = weekTasksByDay[1] || [];
        const units1 = weekUnitsByDay[1] || [];
        const pages2 = weekTasksByDay[2] || [];
        const units2 = weekUnitsByDay[2] || [];
        const combinedPages = [...new Set([...pages0, ...pages1, ...pages2])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...units1, ...units2];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rev-d1to3-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // تسميع لمحفوظ الثلاثة الأيام السابقة من الأسبوع الحالي واليوم الحالي
        const combinedPagesAll = [...new Set([...pages0, ...pages1, ...pages2, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnitsAll = [...units0, ...units1, ...units2, ...unitsToday];
        if (combinedPagesAll.length > 0) {
          tasks.push({
            id: `rec-d1to4-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnitsAll)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPagesAll
          });
        }

        // مراجعة التراكمي غيباً
        if (pastWeeksUnits.length > 0) {
          tasks.push({
            id: `rev-cum-prev-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة التراكمي غيباً (${formatUnitsTitle(pastWeeksUnits)})`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pastWeeksPages
          });
        }
      } 
      else if (d === 4) {
        // اليوم الخامس:(استماع، حفظ جديد ، تثبيت)+ مراجعة لمحفوظ اليوم الأول إلى الرابع+ تسميع لمحفوظ الأربعة الأيام السابقة من الأسبوع الحالي واليوم الحالي
        if (pagesToday.length > 0) {
          tasks.push({
            id: `lis-${format(targetDate, 'yyyyMMdd')}`,
            title: `استماع: ${detailedText}`,
            type: TaskType.LISTENING,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `mem-${format(targetDate, 'yyyyMMdd')}`,
            title: `حفظ جديد: ${detailedText}`,
            type: TaskType.MEMORIZATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: pagesToday
          });
          tasks.push({
            id: `fix-${format(targetDate, 'yyyyMMdd')}`,
            title: `تثبيت ${detailedText}`,
            type: TaskType.FIXATION,
            completed: false,
            targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
            currentCount: 0,
            pages: pagesToday
          });
        }

        // مراجعة لمحفوظ اليوم الأول إلى الرابع
        const pages0 = weekTasksByDay[0] || [];
        const units0 = weekUnitsByDay[0] || [];
        const pages1 = weekTasksByDay[1] || [];
        const units1 = weekUnitsByDay[1] || [];
        const pages2 = weekTasksByDay[2] || [];
        const units2 = weekUnitsByDay[2] || [];
        const pages3 = weekTasksByDay[3] || [];
        const units3 = weekUnitsByDay[3] || [];
        const combinedPages = [...new Set([...pages0, ...pages1, ...pages2, ...pages3])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnits = [...units0, ...units1, ...units2, ...units3];
        if (combinedPages.length > 0) {
          tasks.push({
            id: `rev-d1to4-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${formatUnitsTitle(combinedUnits)}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPages
          });
        }

        // تسميع لمحفوظ الأربعة الأيام السابقة من الأسبوع الحالي واليوم الحالي
        const combinedPagesAll = [...new Set([...pages0, ...pages1, ...pages2, ...pages3, ...pagesToday])].sort((a, b) => (isDescending ? b - a : a - b));
        const combinedUnitsAll = [...units0, ...units1, ...units2, ...units3, ...unitsToday];
        if (combinedPagesAll.length > 0) {
          tasks.push({
            id: `rec-d1to5-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${formatUnitsTitle(combinedUnitsAll)}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: combinedPagesAll
          });
        }
      } 
      else if (d === 5) {
        // اليوم السادس : مراجعة لمحفوظ الأسبوع الحالي (الخمس الأيام السابقة ) مكررة
        const weekUnitsAll = [];
        for (let pd = 0; pd < 5; pd++) {
          if (weekUnitsByDay[pd]) {
            weekUnitsAll.push(...weekUnitsByDay[pd]);
          }
        }
        const weekPages = [...new Set(weekUnitsAll.flatMap(u => u.pages))].sort((a, b) => (isDescending ? b - a : a - b));
        const weekDetailedText = weekUnitsAll.length > 0 ? formatUnitsTitle(weekUnitsAll) : "";
        if (weekPages.length > 0) {
          tasks.push({
            id: `rev-week-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة مكررة: ${weekDetailedText}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: plan.weeklyReviewRepetitions || plan.fixationRepetitions || 3,
            currentCount: 0,
            pages: weekPages
          });
        }
      } 
      else if (d === 6) {
        // اليوم السابع:( مراجعة للمحفوظ التراكمي للأسبوع الحالي والأسابيع السابقة مكررة ، تسميع)
        const allPages = [...new Set(allMemorizedUnits.flatMap(u => u.pages))].sort((a, b) => (isDescending ? b - a : a - b));
        const cumDetailedText = allMemorizedUnits.length > 0 ? formatUnitsTitle(allMemorizedUnits) : "";
        if (allPages.length > 0) {
          tasks.push({
            id: `rev-cum-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة مكررة: ${cumDetailedText}`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: plan.cumulativeReviewRepetitions || plan.fixationRepetitions || 3,
            currentCount: 0,
            pages: allPages
          });
          tasks.push({
            id: `rec-cum-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${cumDetailedText}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: allPages
          });
        }
      }

      return tasks;
    }

    // Clear week context if it's the end of the relative week (d === 6)
    if (d === 6) {
      for(let key in weekTasksByDay) delete weekTasksByDay[key];
      for(let key in weekUnitsByDay) delete weekUnitsByDay[key];
    }

    currentLogDate = addDays(currentLogDate, 1);
    if (currentUnitIndex >= units.length && d === 6) break; // End of Juz
    if (currentLogDate.getTime() > addDays(targetDate, 1).getTime()) break; // Safety break
  }

  return [];
};

const getTasksForDateBase = (date: Date, plan: QuranPlan, allLogs: ProgressLog[]): Task[] => {
  if (plan.isSevenCastles) {
    return getSevenCastlesTasksForDate(date, plan);
  }
  if (plan.isFamiBiShawq) {
    return getFamiBiShawqTasksForDate(date, plan);
  }
  if (plan.planType === 'review') {
    return getReviewTasksForDate(date, plan);
  }

  const startDate = startOfDay(new Date(plan.startDate));
  const targetDate = startOfDay(date);
  
  if (targetDate < startDate) return [];

  // SAFELY COERCE SYSTEM INPUT STRINGS TO NUMBERS (Crucial to prevent "+" string concatenation creating e.g. "1820" and causing "Al-Baqarah" fallbacks!)
  const startPage = Number(plan.startPage);
  const endPage = Number(plan.endPage);

  const dayOfWeek = getDay(targetDate); // 0 (Sun) to 6 (Sat)
  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
    if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  // Calculate how many pages have been assigned for new memorization up to targetDate
  let currentPos = startPage;
  let weekStartPage = startPage;
  let currentLogDate = new Date(startDate);
  
  const weekTasks: Record<number, number[]> = {}; // Map of week day to pages assigned

  // Iterate from startDate to targetDate to find the pages for THIS day
  while (!isAfter(currentLogDate, targetDate)) {
    const realD = getDay(currentLogDate);
    const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;
    
    // New Memorization logic (Sun-Wed: 0, 1, 2, 3)
    if ([0, 1, 2, 3].includes(d)) {
      if (currentPos <= endPage) {
        const pagesToday: number[] = [];
        const realPagesPerDay = pagesPerDay;
        
        for(let i=0; i<Math.ceil(realPagesPerDay); i++) {
          const p = Math.floor(currentPos) + i;
          if (p <= endPage) {
            pagesToday.push(p);
          }
        }
        
        if (pagesToday.length > 0) {
          weekTasks[d] = pagesToday;
          
          if (targetDate.getTime() === currentLogDate.getTime()) {
            const fractionMode = realPagesPerDay === 0.5 ? 'half' : (realPagesPerDay === 0.25 ? 'quarter' : undefined);
            const detailedText = formatDetailedPages(pagesToday, fractionMode, currentPos, false, undefined, plan);

            const tasks: Task[] = [
              {
                id: `lis-${format(targetDate, 'yyyyMMdd')}`,
                title: `استماع: ${detailedText}`,
                type: TaskType.LISTENING,
                completed: false,
                targetCount: 1,
                currentCount: 0,
                pages: pagesToday
              },
              {
                id: `mem-${format(targetDate, 'yyyyMMdd')}`,
                title: `حفظ ${detailedText}`,
                type: TaskType.MEMORIZATION,
                completed: false,
                targetCount: 1,
                currentCount: 0,
                pages: pagesToday
              }
            ];

            if (plan.fixationRepetitionMode === 'page_by_page') {
              pagesToday.forEach((page) => {
                const pageText = formatDetailedPages([page], undefined, undefined, false, undefined, plan);
                tasks.push({
                  id: `fix-${format(targetDate, 'yyyyMMdd')}-p${page}`,
                  title: `تثبيت ${pageText}`,
                  type: TaskType.FIXATION,
                  completed: false,
                  targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
                  currentCount: 0,
                  pages: [page]
                });
              });
            } else {
              tasks.push({
                id: `fix-${format(targetDate, 'yyyyMMdd')}`,
                title: `تثبيت ${detailedText}`,
                type: TaskType.FIXATION,
                completed: false,
                targetCount: plan.dailyFixationRepetitions || plan.fixationRepetitions || 5,
                currentCount: 0,
                pages: pagesToday
              });
            }

            // Add review/recitation for Mon, Tue, Wed
            if (d > 0) {
               let reviewTitle = "";
               let reviewPages: number[] = [];
               
               const prevWeekTasks = [];
               for (let pd = 0; pd < d; pd++) {
                 if (weekTasks[pd]) prevWeekTasks.push(...weekTasks[pd]);
               }
               const uniquePrev = [...new Set(prevWeekTasks)].sort((a,b) => a-b);

               if (fractionMode) {
                 if (d === 1) { // Monday
                   reviewTitle = `مراجعة ${formatDetailedPages(uniquePrev, fractionMode, currentPos - realPagesPerDay, false, undefined, plan)}`;
                 } else if (d === 2) { // Tuesday
                   reviewTitle = `مراجعة ${formatDetailedPages(uniquePrev, undefined, undefined, false, undefined, plan)}`;
                 } else if (d === 3) { // Wednesday
                   const fullPages = uniquePrev.slice(0, -1);
                   const lastPage = uniquePrev[uniquePrev.length - 1];
                   reviewTitle = `مراجعة ${fullPages.length > 0 ? formatDetailedPages(fullPages, undefined, undefined, false, undefined, plan) + " و" : ""}${formatDetailedPages([lastPage], fractionMode, currentPos - realPagesPerDay, false, undefined, plan)}`;
                 }
               } else {
                 reviewTitle = `مراجعة ${formatDetailedPages(uniquePrev, undefined, undefined, false, undefined, plan)}`;
               }
               reviewPages = uniquePrev;

               if (reviewTitle) {
                  tasks.push({
                     id: `rev-${format(targetDate, 'yyyyMMdd')}`,
                     title: reviewTitle,
                     type: TaskType.REVIEW,
                     completed: false,
                     targetCount: 1,
                     currentCount: 0,
                     pages: reviewPages
                  });
               }
                
                const weekPagesAll = Object.values(weekTasks).flat();
                // Special formatting for half-page recitation
                let recTitle = "";
                if (fractionMode) {
                  const uniqueWeekPages = [...new Set(weekPagesAll)].sort((a,b) => a-b);
                  if (d === 0 || d === 2) { 
                    recTitle = `تسميع (${formatDetailedPages(uniqueWeekPages, fractionMode, currentPos, false, undefined, plan)})`;
                  } else { 
                    recTitle = `تسميع (${formatDetailedPages(uniqueWeekPages, undefined, undefined, false, undefined, plan)})`;
                  }
                } else {
                  recTitle = `تسميع (${formatDetailedPages(weekPagesAll, undefined, undefined, false, undefined, plan)})`;
                }
                
                tasks.push({
                   id: `rec-${format(targetDate, 'yyyyMMdd')}`,
                title: recTitle,
                type: TaskType.RECITATION,
                completed: false,
                targetCount: 1,
                currentCount: 0
              });
            } else {
               tasks.push({
                  id: `rec-new-${format(targetDate, 'yyyyMMdd')}`,
                  title: `تسميع ${detailedText}`,
                  type: TaskType.RECITATION,
                  completed: false,
                  targetCount: 1,
                  currentCount: 0
               });
            }
            
            return tasks;
          }
          currentPos += realPagesPerDay;
        }
      }
    }
    
    // Thu: Weekly Review (Day 4)
    if (d === 4) {
      if (targetDate.getTime() === currentLogDate.getTime()) {
        const weekPages = Object.values(weekTasks).flat();
        const weekDetailedText = weekPages.length > 0 ? formatDetailedPages(weekPages, undefined, undefined, false, undefined, plan) : "";

        return [
          {
            id: `rev-week-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة ${weekDetailedText} (${plan.weeklyReviewRepetitions || plan.fixationRepetitions || 3} مرات)`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: plan.weeklyReviewRepetitions || plan.fixationRepetitions || 3,
            currentCount: 0,
            pages: weekPages
          },
          {
            id: `rec-week-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع ${weekDetailedText}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: weekPages
          }
        ];
      }
      // Clear week tasks for next week
      for(let key in weekTasks) delete weekTasks[key];
    }

    // Fri: Cumulative Review (Day 5)
    if (d === 5) {
      if (targetDate.getTime() === currentLogDate.getTime()) {
        const lastMemorized = Math.min(Math.floor(currentPos) - 1, endPage);
        const cumulativePages = Array.from({ length: Math.max(0, lastMemorized - startPage + 1) }, (_, i) => startPage + i);
        const cumDetailedText = cumulativePages.length > 0 ? formatDetailedPages(cumulativePages, undefined, undefined, true, undefined, plan) : "";

        return [
          {
            id: `rev-cum-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة تراكمية لـ ${cumDetailedText} (${plan.cumulativeReviewRepetitions || plan.fixationRepetitions || 1} مرات)`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: plan.cumulativeReviewRepetitions || plan.fixationRepetitions || 1,
            currentCount: 0,
            pages: cumulativePages
          },
          {
            id: `rec-cum-${format(targetDate, 'yyyyMMdd')}`,
            title: `تسميع تراكمي لـ ${cumDetailedText}`,
            type: TaskType.RECITATION,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: cumulativePages
          }
        ];
      }
    }

    // Sat: Cumulative Review (No Recitation) (Day 6)
    if (d === 6) {
      if (targetDate.getTime() === currentLogDate.getTime()) {
        const lastMemorized = Math.min(Math.floor(currentPos) - 1, endPage);
        const cumulativePages = Array.from({ length: Math.max(0, lastMemorized - startPage + 1) }, (_, i) => startPage + i);
        const cumDetailedTextSat = cumulativePages.length > 0 ? formatDetailedPages(cumulativePages, undefined, undefined, true, undefined, plan) : "";

        return [
          {
            id: `rev-cum-sat-${format(targetDate, 'yyyyMMdd')}`,
            title: `مراجعة تراكمية لـ ${cumDetailedTextSat} (${plan.cumulativeReviewRepetitions || plan.fixationRepetitions || 1} مرات)`,
            type: TaskType.CUMULATIVE_REVIEW,
            completed: false,
            targetCount: plan.cumulativeReviewRepetitions || plan.fixationRepetitions || 1,
            currentCount: 0,
            pages: cumulativePages
          }
        ];
      }
    }

    currentLogDate = addDays(currentLogDate, 1);
    if (currentPos >= endPage + 1 && d === 6) break; // End of Juz
    if (currentLogDate.getTime() > addDays(targetDate, 1).getTime()) break; // Safety break
  }

  return [];
};

export const getCompletedPagesInPlanBeforeDate = (date: Date, plan: QuranPlan): number[] => {
  if (plan.planType !== 'memorization' || plan.isSevenCastles) {
    return [];
  }
  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  if (targetDate <= startDate) return [];

  const startPage = Number(plan.startPage);
  const endPage = Number(plan.endPage);

  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
    if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  const rawPages: number[] = [];
  const isDescending = !!plan.isSevenCastlesDescending || (startPage > endPage);
  if (plan.memorizationTargetPages && plan.memorizationTargetPages.length > 0) {
    rawPages.push(...[...plan.memorizationTargetPages].sort((a, b) => (isDescending ? b - a : a - b)));
  } else if (isDescending) {
    for (let p = Math.max(startPage, endPage); p >= Math.min(startPage, endPage); p--) {
      rawPages.push(p);
    }
  } else {
    for (let p = Math.min(startPage, endPage); p <= Math.max(startPage, endPage); p++) {
      rawPages.push(p);
    }
  }
  const units = getMemorizationUnits(rawPages, pagesPerDay, plan);

  let currentUnitIndex = 0;
  let currentLogDate = new Date(startDate);
  const completedPages: number[] = [];

  while (currentLogDate < targetDate) {
    const realD = getDay(currentLogDate);
    const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;

    if ([0, 1, 2, 3, 4].includes(d)) {
      if (currentUnitIndex < units.length) {
        let accumulatedWeight = 0;
        while (currentUnitIndex < units.length && accumulatedWeight < pagesPerDay) {
          const u = units[currentUnitIndex];
          u.pages.forEach(p => {
            if (!completedPages.includes(p)) {
              completedPages.push(p);
            }
          });
          accumulatedWeight += u.weight;
          currentUnitIndex++;
        }
      }
    }
    currentLogDate = addDays(currentLogDate, 1);
    if (currentUnitIndex >= units.length && d === 6) break;
  }

  return completedPages;
};

export const getOldMemorizedReviewTask = (date: Date, plan: QuranPlan): Task | Task[] | null => {
  if (plan.planType !== 'memorization') {
    return null;
  }

  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  if (targetDate < startDate) return null;

  const daysElapsed = differenceInCalendarDays(targetDate, startDate);
  const realD = getDay(targetDate);
  const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7;

  // New logic for Week 2+ (Days 2 and 4 -> d === 1 and d === 3)
  // Skip this default cumulative bypass if the plan is flexible, because flexible explicitly dictates tasks
  // Skip this for Seven Castles as it requires Old Review on every day including days 2 and 4.
  if (!plan.isFlexible && !plan.isSevenCastles && daysElapsed >= 7 && (d === 1 || d === 3)) {
    const priorWeekEnd = addDays(targetDate, -d);
    // get pages memorized up to the end of last week
    const rawPreviousStr = getCompletedPagesInPlanBeforeDate(priorWeekEnd, plan);
    const isDesc = !!plan.isSevenCastlesDescending || (Number(plan.startPage) > Number(plan.endPage));
    const previousCumulativePages = getActiveCumulativePages(rawPreviousStr, plan, priorWeekEnd).sort((a, b) => (isDesc ? b - a : a - b));
    if (previousCumulativePages.length > 0) {
      const detailedText = formatDetailedPages(previousCumulativePages, undefined, undefined, true, plan.oldMemSurahs, plan);
      
      if (plan.fixationRepetitionMode === 'page_by_page') {
        const tasks: Task[] = [];
        previousCumulativePages.forEach((page) => {
          const parts = getSplitPartsForPage(page);
          if (parts.length <= 1) {
            const pageText = formatDetailedPages([page], undefined, undefined, false, plan.oldMemSurahs, plan);
            tasks.push({
              id: `old-rev-cum-${format(targetDate, 'yyyyMMdd')}-p${page}`,
              title: `مراجعة ${pageText}`,
              type: TaskType.CUMULATIVE_REVIEW,
              completed: false,
              targetCount: 1,
              currentCount: 0,
              pages: [page]
            });
          } else {
            parts.forEach((part, index) => {
              const desc = formatVerseDescForTitle(part);
              const titleSuffix = ` (${desc})`;
              tasks.push({
                id: `old-rev-cum-${format(targetDate, 'yyyyMMdd')}-p${page}-part${index}`,
                title: `مراجعة ص ${page}${titleSuffix}`,
                type: TaskType.CUMULATIVE_REVIEW,
                completed: false,
                targetCount: 1,
                currentCount: 0,
                pages: [page]
              });
            });
          }
        });
        return tasks;
      }

      return {
        id: `old-rev-cum-${format(targetDate, 'yyyyMMdd')}`,
        title: `مراجعة ${detailedText}`,
        type: TaskType.CUMULATIVE_REVIEW,
        completed: false,
        targetCount: 1,
        currentCount: 0,
        pages: previousCumulativePages
      };
    } else {
      return null;
    }
  }

  // Calculate actual old review indices, skipping intercepted days in week 2+
  let oldReviewDayIndex = 0;
  for (let i = 0; i < daysElapsed; i++) {
    const checkDDate = addDays(startDate, i);
    const checkRealD = getDay(checkDDate);
    const checkD = (checkRealD - (plan.firstDayOfWeek || 0) + 7) % 7;
    
    if (plan.isFlexible && plan.flexibleDayConfigs) {
      if (plan.flexibleDayConfigs[checkRealD]?.hasOldMemorizationReview) {
        oldReviewDayIndex++;
      }
    } else if (plan.isSevenCastles) {
      oldReviewDayIndex++; // Assuming everyday for castles, or we can leave whatever it was. Actually let's just do oldReviewDayIndex++;
    } else {
      if ([0, 2, 4, 5, 6].includes(checkD)) {
        oldReviewDayIndex++;
      }
    }
  }

  // 1. Get initial old memorized pages (if enabled and present)
  const initialOldPages = (plan.hasOldMemorization && plan.oldMemorizedPages) ? plan.oldMemorizedPages : [];

  // 2. Get completed pages from the current plan up to this date
  const completedInCurrentPlan = getCompletedPagesInPlanBeforeDate(date, plan);
  
  // 3. Only transfer completed pages in batches/groups of 20 (1 full Juz)
  // Note: This does not apply to Seven Castles plans as requested
  const numCurrentPagesToAdd = plan.isSevenCastles ? 0 : Math.floor(completedInCurrentPlan.length / 20) * 20;
  const currentPagesToAdd = completedInCurrentPlan.slice(0, numCurrentPagesToAdd);

  // 4. Combine both sets of pages
  const combinedOldPages = [...new Set([...initialOldPages, ...currentPagesToAdd])].sort((a, b) => a - b);

  if (combinedOldPages.length === 0) {
    return null;
  }

  const totalPages = combinedOldPages.length;

  // Determine N: division period
  let N = 5;
  let useQuarters = false;
  let quarterUnits: MemorizationUnit[] = [];

  if (plan.oldMemorizationReviewMode === 'custom_amount' && plan.oldMemorizationCustomAmountType) {
    let pagesPerDay = 10;
    if (plan.oldMemorizationCustomAmountType === 'pages') {
      pagesPerDay = plan.oldMemorizationCustomAmountValue || 5;
    } else if (plan.oldMemorizationCustomAmountType === 'quarter_hizb') {
      useQuarters = true;
      const quartersMultiplier = plan.oldMemorizationCustomAmountValue || 2;
      pagesPerDay = quartersMultiplier * 2.5;
      
      const allQuarters = getMemorizationUnits(combinedOldPages, 2.5, plan);
      
      // Group quarters by multiplier
      quarterUnits = [];
      for (let i = 0; i < allQuarters.length; i += quartersMultiplier) {
        const group = allQuarters.slice(i, i + quartersMultiplier);
        const groupPages = [...new Set(group.flatMap(q => q.pages))];
        const groupRanges = group.flatMap(q => q.verseRanges || getVerseRangesForUnit(q));
        const groupTitle = formatUnitsTitle(group);
        quarterUnits.push({
            title: groupTitle,
            pages: groupPages,
            verseRanges: groupRanges,
            weight: group.reduce((sum, item) => sum + (item.weight || 1), 0),
        });
      }
      N = Math.max(1, quarterUnits.length);
    } else if (plan.oldMemorizationCustomAmountType === 'juz') {
      pagesPerDay = (plan.oldMemorizationCustomAmountValue || 1) * 20;
    }
    
    if (!useQuarters) {
      N = Math.max(1, Math.ceil(totalPages / pagesPerDay));
    }
  } else if (plan.oldMemorizationReviewMode === 'custom_days' && plan.oldMemorizationCustomDays && plan.oldMemorizationCustomDays > 0) {
    N = plan.oldMemorizationCustomDays;
  } else if (plan.isSevenCastles) {
    if (totalPages > 140) {
      N = 14;
    } else {
      N = 7;
    }
  } else {
    if (totalPages > 100) {
      N = 10;
    } else {
      N = 5;
    }
  }

  const chunkIndex = oldReviewDayIndex % N;
  
  let pagesToday: number[] = [];
  let detailedText = "";

  if (useQuarters && quarterUnits.length > 0) {
    const q = quarterUnits[chunkIndex];
    if (!q) return null;
    pagesToday = q.pages;
    detailedText = q.title;
  } else {
    const baseSize = Math.floor(totalPages / N);
    const remainder = totalPages % N;
    
    let startIdx = 0;
    for (let i = 0; i < chunkIndex; i++) {
      startIdx += baseSize + (i < remainder ? 1 : 0);
    }
    const currentChunkSize = baseSize + (chunkIndex < remainder ? 1 : 0);
    const endIdx = startIdx + currentChunkSize;

    pagesToday = combinedOldPages.slice(startIdx, endIdx);
    detailedText = formatDetailedPages(pagesToday, undefined, undefined, true, plan.oldMemSurahs, plan);
  }

  if (pagesToday.length === 0) return null;

  if (plan.fixationRepetitionMode === 'page_by_page') {
    const tasks: Task[] = [];
    pagesToday.forEach((page) => {
      const parts = getSplitPartsForPage(page);
      if (parts.length <= 1) {
        const pageText = formatDetailedPages([page], undefined, undefined, false, plan.oldMemSurahs, plan);
        tasks.push({
          id: `old-rev-${format(targetDate, 'yyyyMMdd')}-p${page}`,
          title: `مراجعة ${pageText}`,
          type: TaskType.REVIEW,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: [page]
        });
      } else {
        parts.forEach((part, index) => {
          const desc = formatVerseDescForTitle(part);
          const titleSuffix = ` (${desc})`;
          tasks.push({
            id: `old-rev-${format(targetDate, 'yyyyMMdd')}-p${page}-part${index}`,
            title: `مراجعة ص ${page}${titleSuffix}`,
            type: TaskType.REVIEW,
            completed: false,
            targetCount: 1,
            currentCount: 0,
            pages: [page]
          });
        });
      }
    });
    return tasks;
  }

  if (!detailedText) {
    detailedText = formatDetailedPages(pagesToday, undefined, undefined, true, plan.oldMemSurahs, plan);
  }

  // If partial-surah oldMemVerseRanges are specified, clip old review verseRanges and title
  // so unmemorized ayahs sharing a page (e.g. الزمر 75 on p.467) are NOT included in old review.
  let oldReviewVerseRanges: VerseRange[] | undefined = undefined;
  const normalizedOldVr = getNormalizedOldMemVerseRanges(plan);
  if (normalizedOldVr.length > 0) {
    const explicitFullOld = getExplicitFullOldPages(plan, !!plan.isSevenCastles);
    const currentAddedSet = new Set(currentPagesToAdd);
    const clippedRanges: VerseRange[] = [];
    for (const p of pagesToday) {
      if (explicitFullOld.has(p) || currentAddedSet.has(p)) {
        clippedRanges.push(...getVerseRangeForPage(p));
      } else {
        const pRanges = getVerseRangeForPage(p);
        for (const r of pRanges) {
          const rIdx = getSurahIndex(r.surah);
          for (const ov of normalizedOldVr) {
            if (ov.surahIdx === rIdx) {
              const s = Math.max(r.start, ov.start);
              const e = Math.min(r.end, ov.end);
              if (s <= e) {
                clippedRanges.push({ surah: r.surah, start: s, end: e });
              }
            }
          }
        }
      }
    }
    if (clippedRanges.length > 0) {
      oldReviewVerseRanges = mergeContiguousVerseRanges(clippedRanges);
      const minP = Math.min(...pagesToday);
      const maxP = Math.max(...pagesToday);
      const pageLabel = minP === maxP ? `ص ${minP}` : `ص ${minP} إلى ${maxP}`;
      detailedText = `${pageLabel} (${formatVerseDescription(oldReviewVerseRanges)})`;
    }
  }

  return {
    id: `old-rev-${format(targetDate, 'yyyyMMdd')}`,
    title: `مراجعة ${detailedText}`,
    type: TaskType.REVIEW,
    completed: false,
    targetCount: 1,
    currentCount: 0,
    pages: pagesToday,
    verseRanges: oldReviewVerseRanges,
  };
};

export const getSevenCastlesDurationWeeks = (plan: Partial<QuranPlan>): number => {
  if (plan.dailyAmount === DailyAmount.JUZ_PER_PLAN) {
    const juzNum = getSevenCastlesJuzForPlan(plan);
    const units = getSevenCastlesJuzSurahUnits(juzNum, !!plan.isSevenCastlesDescending);
    return Math.ceil(units.length / 4);
  }
  return 11;
};

export const getSevenCastlesPages = (plan: QuranPlan): number[] => {
  if (plan.dailyAmount === DailyAmount.JUZ_PER_PLAN) {
    const juzNum = getSevenCastlesJuzForPlan(plan);
    const range = JUZ_PAGES[juzNum] || JUZ_PAGES[29];
    const pages: number[] = [];
    if (plan.isSevenCastlesDescending) {
      for (let p = range.end; p >= range.start; p--) pages.push(p);
    } else {
      for (let p = range.start; p <= range.end; p++) pages.push(p);
    }
    return pages;
  }

  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.ONE_PAGE) pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
  if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  // Descending Seven Castles plans progress descending by surah order, ascending within each surah
  if (plan.isSevenCastlesDescending && pagesPerDay !== 2.5) {
    const descUnits = buildDescendingSurahUnits(plan, pagesPerDay);
    const orderedUniquePages: number[] = [];
    for (const u of descUnits) {
      for (const p of u.pages) {
        if (!orderedUniquePages.includes(p)) {
          orderedUniquePages.push(p);
        }
      }
    }
    return orderedUniquePages;
  }

  const neededWeight = 42 * pagesPerDay;

  const getPageWeight = (p: number, _A: number): number => {
    if (p === 1 || p === 2) return 0.5;
    if (p === 598) return 0.25;
    if (p >= 599 && p <= 604) return 0.75;
    return 1.0;
  };

  let startJuz = 1;
  for (let j = 1; j <= 30; j++) {
    const range = JUZ_PAGES[j];
    if (plan.startPage >= range.start && plan.startPage <= range.end) {
      startJuz = j;
      break;
    }
  }

  const searchJuzs: number[] = [];
  if (plan.isSevenCastlesDescending) {
    for (let j = startJuz; j >= 1; j--) {
      searchJuzs.push(j);
    }
    for (let j = startJuz + 1; j <= 30; j++) {
      searchJuzs.push(j);
    }
  } else {
    for (let j = startJuz; j <= 30; j++) {
      searchJuzs.push(j);
    }
    for (let j = startJuz - 1; j >= 1; j--) {
      searchJuzs.push(j);
    }
  }

  const oldPages = plan.oldMemorizedPages || [];
  const targetPages: number[] = [];

  let currentAccumulatedWeight = 0;
  for (let i = 0; i < searchJuzs.length; i++) {
    const j = searchJuzs[i];
    const range = JUZ_PAGES[j];
    if (!range) continue;

    const juzPages: number[] = [];
    if (j === startJuz) {
      if (plan.isSevenCastlesDescending) {
        for (let p = plan.startPage; p >= range.start; p--) {
          juzPages.push(p);
        }
      } else {
        for (let p = plan.startPage; p <= range.end; p++) {
          juzPages.push(p);
        }
      }
    } else {
      if (plan.isSevenCastlesDescending) {
        for (let p = range.end; p >= range.start; p--) {
          juzPages.push(p);
        }
      } else {
        for (let p = range.start; p <= range.end; p++) {
          juzPages.push(p);
        }
      }
    }

    for (const p of juzPages) {
      if (!oldPages.includes(p)) {
        targetPages.push(p);
        currentAccumulatedWeight += getPageWeight(p, pagesPerDay);
        if (currentAccumulatedWeight >= neededWeight - 0.001) {
          break;
        }
      }
    }

    if (currentAccumulatedWeight >= neededWeight - 0.001) {
      break;
    }
  }

  return targetPages;
};

export interface SevenCastlesPortionInfo {
  castleIndex: number;
  castleName: string;
  castleSummary?: string;
  portions: {
    portionIndex: number;
    memDay: number;
    desc: string;
    pages: number[];
  }[];
}

export const getSevenCastlesPortionsTable = (plan: QuranPlan): SevenCastlesPortionInfo[] => {
  const targetPagesToMemorize = getSevenCastlesPages(plan);
  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.ONE_PAGE) pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
  if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  const isJuzPerPlan = plan.dailyAmount === DailyAmount.JUZ_PER_PLAN;
  const A = isJuzPerPlan ? 1 : pagesPerDay;
  const units = getMemorizationUnits(targetPagesToMemorize, A, plan);
  const neededMemDays = isJuzPerPlan ? units.length : 42;
  const maxCastles = isJuzPerPlan ? Math.min(7, Math.ceil(neededMemDays / 6)) : 7;

  const castleNames = [
    "القلعة الأولى",
    "القلعة الثانية",
    "القلعة الثالثة",
    "القلعة الرابعة",
    "القلعة الخامسة",
    "القلعة السادسة",
    "القلعة السابعة",
  ];

  const result: SevenCastlesPortionInfo[] = [];

  for (let c = 0; c < maxCastles; c++) {
    const portions = [];
    const allCastleUnits: MemorizationUnit[] = [];

    for (let m = 0; m < 6; m++) {
      const memDay = c * 6 + m + 1;
      let memUnits: MemorizationUnit[] = [];

      if (isJuzPerPlan && c === 6 && neededMemDays === 44) {
        // In 44-day Juz 29/30 plans, Castle 7 covers days 37..44 across the 6 table slots
        if (m < 4) {
          memUnits = getUnitsForMemDay(37 + m, units, A);
        } else if (m === 4) {
          memUnits = [...getUnitsForMemDay(41, units, A), ...getUnitsForMemDay(42, units, A)];
        } else {
          memUnits = [...getUnitsForMemDay(43, units, A), ...getUnitsForMemDay(44, units, A)];
        }
      } else {
        memUnits = getUnitsForMemDay(memDay, units, A);
      }

      allCastleUnits.push(...memUnits);
      const desc = memUnits.length > 0 ? formatUnitsTitle(memUnits) : "";
      const pages = [...new Set(memUnits.flatMap((u) => u.pages))].sort((a, b) => a - b);
      portions.push({
        portionIndex: m,
        memDay,
        desc,
        pages,
      });
    }
    result.push({
      castleIndex: c,
      castleName: castleNames[c],
      castleSummary: allCastleUnits.length > 0 ? formatUnitsTitle(allCastleUnits) : "",
      portions,
    });
  }

  return result;
};

export const getSevenCastlesTasksForDate = (date: Date, plan: QuranPlan): Task[] => {
  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  if (targetDate < startDate) return [];

  const targetPagesToMemorize = getSevenCastlesPages(plan);

  const daysElapsed = differenceInCalendarDays(targetDate, startDate);

  let pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
  if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
  if (plan.dailyAmount === DailyAmount.ONE_PAGE) pagesPerDay = 1;
  if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
  if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
  if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
  if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
  if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

  const isJuzPerPlan = plan.dailyAmount === DailyAmount.JUZ_PER_PLAN;
  const A = isJuzPerPlan ? 1 : pagesPerDay;

  const units = getMemorizationUnits(targetPagesToMemorize, A, plan);
  
  const neededMemDays = isJuzPerPlan ? units.length : 42;
  const neededWeeks = isJuzPerPlan ? Math.ceil(neededMemDays / 4) : 11;
  const totalPlanDays = neededWeeks * 7;

  if (daysElapsed >= totalPlanDays) return [];

  const week = Math.floor(daysElapsed / 7);
  const realD = getDay(targetDate);
  const d = (realD - (plan.firstDayOfWeek || 0) + 7) % 7; // 0 to 6 index of current week

  const getPagesForMemDay = (memDay: number): number[] => {
    if (memDay > neededMemDays) return [];
    const memUnits = getUnitsForMemDay(memDay, units, A);
    const pages = memUnits.flatMap(u => u.pages);
    return [...new Set(pages)].sort((a,b) => a-b);
  };

  const getPagesDescForMemDay = (memDay: number): string => {
    if (memDay > neededMemDays) return "";
    const memUnits = getUnitsForMemDay(memDay, units, A);
    if (memUnits.length === 0) return "";
    return formatUnitsTitle(memUnits);
  };

  const getUnitsForCastle = (castleNum: number): MemorizationUnit[] => {
    if (castleNum < 1 || castleNum > 7) return [];
    const startMemDay = (castleNum - 1) * 6 + 1;
    if (startMemDay > neededMemDays) return [];
    const endMemDay = castleNum === 7 ? Math.max(42, neededMemDays) : Math.min(castleNum * 6, neededMemDays);
    const castleUnits: MemorizationUnit[] = [];
    for (let md = startMemDay; md <= endMemDay; md++) {
      castleUnits.push(...getUnitsForMemDay(md, units, A));
    }
    return castleUnits;
  };

  const getCastleNameAr = (idx: number): string => {
    const names = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة'];
    return names[idx] || `${idx + 1}`;
  };

  const getVerseRangesFromUnits = (uList: MemorizationUnit[]): VerseRange[] | undefined => {
    const ranges = uList.flatMap(u => u.verseRanges || []);
    return ranges.length > 0 ? ranges : undefined;
  };

  const memDay1 = week * 4 + 1;
  const memDay2 = week * 4 + 2;
  const memDay3 = week * 4 + 3;
  const memDay4 = week * 4 + 4;

  const Pg1_pages = getPagesForMemDay(memDay1);
  const Pg1_desc = getPagesDescForMemDay(memDay1);

  const Pg2_pages = getPagesForMemDay(memDay2);
  const Pg2_desc = getPagesDescForMemDay(memDay2);

  const Pg3_pages = getPagesForMemDay(memDay3);
  const Pg3_desc = getPagesDescForMemDay(memDay3);

  const Pg4_pages = getPagesForMemDay(memDay4);
  const Pg4_desc = getPagesDescForMemDay(memDay4);

  const Pg12_pages = [...new Set([...Pg1_pages, ...Pg2_pages])].sort((a,b) => a-b);
  const Pg1_units = getUnitsForMemDay(memDay1, units, A);
  const Pg2_units = getUnitsForMemDay(memDay2, units, A);
  const Pg12_units = [...Pg1_units, ...Pg2_units];
  const Pg12_desc = Pg12_units.length > 0 ? formatUnitsTitle(Pg12_units) : "";

  const Pg34_pages = [...new Set([...Pg3_pages, ...Pg4_pages])].sort((a,b) => a-b);
  const Pg3_units = getUnitsForMemDay(memDay3, units, A);
  const Pg4_units = getUnitsForMemDay(memDay4, units, A);
  const Pg34_units = [...Pg3_units, ...Pg4_units];
  const Pg34_desc = Pg34_units.length > 0 ? formatUnitsTitle(Pg34_units) : "";

  const PgAll_pages = [...new Set([...Pg1_pages, ...Pg2_pages, ...Pg3_pages, ...Pg4_pages])].sort((a,b) => a-b);
  const PgAll_units = [...Pg1_units, ...Pg2_units, ...Pg3_units, ...Pg4_units];
  const PgAll_desc = PgAll_units.length > 0 ? formatUnitsTitle(PgAll_units) : "";

  const Pg1_vr = getVerseRangesFromUnits(Pg1_units);
  const Pg2_vr = getVerseRangesFromUnits(Pg2_units);
  const Pg12_vr = getVerseRangesFromUnits(Pg12_units);
  const Pg3_vr = getVerseRangesFromUnits(Pg3_units);
  const Pg4_vr = getVerseRangesFromUnits(Pg4_units);
  const Pg34_vr = getVerseRangesFromUnits(Pg34_units);
  const PgAll_vr = getVerseRangesFromUnits(PgAll_units);

  const tasks: Task[] = [];
  const dateStr = format(targetDate, 'yyyyMMdd');

  switch (d) {
    case 0: { // Day 1
      if (Pg1_pages.length > 0) {
        tasks.push({
          id: `sc-lis-1-${dateStr}`,
          title: `استماع: ${Pg1_desc}`,
          type: TaskType.LISTENING,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg1_pages,
          verseRanges: Pg1_vr
        });
        tasks.push({
          id: `sc-mem-1-${dateStr}`,
          title: `حفظ جديد: ${Pg1_desc}`,
          type: TaskType.MEMORIZATION,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg1_pages,
          verseRanges: Pg1_vr
        });
        tasks.push({
          id: `sc-fix-1-${dateStr}`,
          title: `تثبيت المقدار الجديد: ${Pg1_desc}`,
          type: TaskType.FIXATION,
          completed: false,
          targetCount: plan.dailyFixationRepetitions || 5,
          currentCount: 0,
          pages: Pg1_pages,
          verseRanges: Pg1_vr
        });
      }
      break;
    }

    case 1: { // Day 2
      if (Pg2_pages.length > 0) {
        tasks.push({
          id: `sc-lis-2-${dateStr}`,
          title: `استماع: ${Pg2_desc}`,
          type: TaskType.LISTENING,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg2_pages,
          verseRanges: Pg2_vr
        });
        tasks.push({
          id: `sc-mem-2-${dateStr}`,
          title: `حفظ جديد: ${Pg2_desc}`,
          type: TaskType.MEMORIZATION,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg2_pages,
          verseRanges: Pg2_vr
        });
        tasks.push({
          id: `sc-fix-2-${dateStr}`,
          title: `تثبيت المقدار الجديد: ${Pg2_desc}`,
          type: TaskType.FIXATION,
          completed: false,
          targetCount: plan.dailyFixationRepetitions || 5,
          currentCount: 0,
          pages: Pg2_pages,
          verseRanges: Pg2_vr
        });
      }
      break;
    }

    case 2: { // Day 3
      if (Pg12_pages.length > 0) {
        tasks.push({
          id: `sc-fix-12-${dateStr}`,
          title: `تثبيت ${Pg12_desc}`,
          type: TaskType.FIXATION,
          completed: false,
          targetCount: plan.weeklyReviewRepetitions || 3,
          currentCount: 0,
          pages: Pg12_pages,
          verseRanges: Pg12_vr
        });
        tasks.push({
          id: `sc-rec-12-${dateStr}`,
          title: `تسميع ${Pg12_desc}`,
          type: TaskType.RECITATION,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg12_pages,
          verseRanges: Pg12_vr
        });
      }
      break;
    }

    case 3: { // Day 4
      if (Pg3_pages.length > 0) {
        tasks.push({
          id: `sc-lis-3-${dateStr}`,
          title: `استماع: ${Pg3_desc}`,
          type: TaskType.LISTENING,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg3_pages,
          verseRanges: Pg3_vr
        });
        tasks.push({
          id: `sc-mem-3-${dateStr}`,
          title: `حفظ جديد: ${Pg3_desc}`,
          type: TaskType.MEMORIZATION,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg3_pages,
          verseRanges: Pg3_vr
        });
        tasks.push({
          id: `sc-fix-3-${dateStr}`,
          title: `تثبيت المقدار الجديد: ${Pg3_desc}`,
          type: TaskType.FIXATION,
          completed: false,
          targetCount: plan.dailyFixationRepetitions || 5,
          currentCount: 0,
          pages: Pg3_pages,
          verseRanges: Pg3_vr
        });
      }
      break;
    }

    case 4: { // Day 5
      if (Pg4_pages.length > 0) {
        tasks.push({
          id: `sc-lis-4-${dateStr}`,
          title: `استماع: ${Pg4_desc}`,
          type: TaskType.LISTENING,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg4_pages,
          verseRanges: Pg4_vr
        });
        tasks.push({
          id: `sc-mem-4-${dateStr}`,
          title: `حفظ جديد: ${Pg4_desc}`,
          type: TaskType.MEMORIZATION,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg4_pages,
          verseRanges: Pg4_vr
        });
        tasks.push({
          id: `sc-fix-4-${dateStr}`,
          title: `تثبيت المقدار الجديد: ${Pg4_desc}`,
          type: TaskType.FIXATION,
          completed: false,
          targetCount: plan.dailyFixationRepetitions || 5,
          currentCount: 0,
          pages: Pg4_pages,
          verseRanges: Pg4_vr
        });
      }
      break;
    }

    case 5: { // Day 6
      if (Pg34_pages.length > 0) {
        tasks.push({
          id: `sc-fix-34-${dateStr}`,
          title: `تثبيت ${Pg34_desc}`,
          type: TaskType.FIXATION,
          completed: false,
          targetCount: plan.weeklyReviewRepetitions || 3,
          currentCount: 0,
          pages: Pg34_pages,
          verseRanges: Pg34_vr
        });
        tasks.push({
          id: `sc-rec-34-${dateStr}`,
          title: `تسميع ${Pg34_desc}`,
          type: TaskType.RECITATION,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: Pg34_pages,
          verseRanges: Pg34_vr
        });
      }
      break;
    }

    case 6: { // Day 7
      if (PgAll_pages.length > 0 && (isJuzPerPlan || week < neededWeeks - 1)) {
        tasks.push({
          id: `sc-rev-week-${dateStr}`,
          title: `مراجعة ${PgAll_desc}`,
          type: TaskType.REVIEW,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: PgAll_pages,
          verseRanges: PgAll_vr
        });

        let pagesToRecitate = PgAll_pages;
        let recitationTitle = "";
        let recitationVr = PgAll_vr;
        
        if (week === 0) {
          recitationTitle = `تسميع ${PgAll_desc}`;
        } else {
          // get pages for previous week
          const prevMemDay1 = (week - 1) * 4 + 1;
          const prevMemDay2 = (week - 1) * 4 + 2;
          const prevMemDay3 = (week - 1) * 4 + 3;
          const prevMemDay4 = (week - 1) * 4 + 4;
          
          const prevPg1_units = getUnitsForMemDay(prevMemDay1, units, A);
          const prevPg2_units = getUnitsForMemDay(prevMemDay2, units, A);
          const prevPg3_units = getUnitsForMemDay(prevMemDay3, units, A);
          const prevPg4_units = getUnitsForMemDay(prevMemDay4, units, A);
          
          const prevUnitsAll = [...prevPg1_units, ...prevPg2_units, ...prevPg3_units, ...prevPg4_units];
          const combinedUnits = [...prevUnitsAll, ...PgAll_units];
          recitationVr = getVerseRangesFromUnits(combinedUnits);

          const prevPg1 = getPagesForMemDay(prevMemDay1);
          const prevPg2 = getPagesForMemDay(prevMemDay2);
          const prevPg3 = getPagesForMemDay(prevMemDay3);
          const prevPg4 = getPagesForMemDay(prevMemDay4);
          
          const prevPgAll = [...new Set([...prevPg1, ...prevPg2, ...prevPg3, ...prevPg4])].sort((a,b) => a-b);
          const combinedPageList = [...new Set([...prevPgAll, ...PgAll_pages])].sort((a,b) => a-b);
          pagesToRecitate = combinedPageList;
          recitationTitle = `تسميع ${formatUnitsTitle(combinedUnits)}`;
        }

        tasks.push({
          id: `sc-rec-week-${dateStr}`,
          title: recitationTitle,
          type: TaskType.RECITATION,
          completed: false,
          targetCount: 1,
          currentCount: 0,
          pages: pagesToRecitate,
          verseRanges: recitationVr
        });
      }
      break;
    }
  }

  let targetK = d + 1; // 1 to 7
  // For Juz 28 (36 memDays = 6 Castles, 9 weeks), review Castle 6 on the final day (Week 9 Day 7)
  if (isJuzPerPlan && neededMemDays === 36 && week === neededWeeks - 1 && d === 6) {
    targetK = 6;
  }
  const compWeek = Math.floor((targetK * 6 - 1) / 4);
  const shouldReviewCastle =
    week > compWeek ||
    (week === neededWeeks - 1 && targetK === 7) ||
    (isJuzPerPlan && neededMemDays === 36 && week === neededWeeks - 1 && d === 6 && targetK === 6);

  if (shouldReviewCastle) {
    const castleUnits = getUnitsForCastle(targetK);
    const cPages = [...new Set(castleUnits.flatMap(u => u.pages))].sort((a, b) => a - b);
    if (castleUnits.length > 0 && cPages.length > 0) {
      tasks.push({
        id: `sc-castle-rev-${targetK - 1}-${dateStr}`,
        title: `مراجعة القلعة ${getCastleNameAr(targetK - 1)}: ${formatUnitsTitle(castleUnits)}`,
        type: TaskType.REVIEW,
        completed: false,
        targetCount: 1,
        currentCount: 0,
        pages: cPages,
        verseRanges: getVerseRangesFromUnits(castleUnits)
      });
    }
  }

  return tasks;
};

export const getTasksForDate = (date: Date, plan: QuranPlan, allLogs: ProgressLog[]): Task[] => {
  const startDate = parsePlanDate(plan.startDate);
  const targetDate = startOfDay(date);
  if (targetDate < startDate) return [];

  const baseTasks = getTasksForDateBaseNew(date, plan, allLogs);

  let shouldAddOldReview = true;
  
  if (plan.isGlobalPresetMemorization) {
    shouldAddOldReview = false;
  } else if (!plan.isFlexible && !plan.isSevenCastles && plan.planType !== 'review') {
      const realD = getDay(startOfDay(date));
      const planD = (realD - (plan.firstDayOfWeek || 0) + 7) % 7; 
      // User says: الأيام الأول والثالث والخامس والسادس والسابع
      // This maps to planD 0, 2, 4, 5, 6
      if (![0, 2, 4, 5, 6].includes(planD)) {
        shouldAddOldReview = false;
      }
  }

  if (plan.isFlexible && plan.flexibleDayConfigs) {
    const realD = getDay(startOfDay(date));
    const config = plan.flexibleDayConfigs[realD];
    if (!config || !config.hasOldMemorizationReview) {
      shouldAddOldReview = false;
    }
  }

  // Abort early ONLY if there are no base tasks AND we shouldn't add an old review
  if (baseTasks.length === 0 && !shouldAddOldReview) return [];

  let finalTasks = [...baseTasks];
  if (shouldAddOldReview) {
    const oldReviewTask = getOldMemorizedReviewTask(date, plan);
    if (oldReviewTask) {
      if (Array.isArray(oldReviewTask)) {
        finalTasks.push(...oldReviewTask);
      } else {
        finalTasks.push(oldReviewTask);
      }
    }
  }

  if (plan.addAdhkar && plan.adhkarList && plan.adhkarList.length > 0) {
    const dateStr = format(date, 'yyyyMMdd');
    plan.adhkarList.forEach((a, index) => {
      finalTasks.push({
        id: `dhikr-${dateStr}-${index}`,
        title: a.dhikr,
        type: TaskType.DHIKR,
        completed: false,
        targetCount: a.count || 1,
        dhikr: a.dhikr, // optional property for display if needed
        currentCount: 0,
        pages: []
      });
    });
  }
  
  return finalTasks.map(task => {
    if ((task.type === TaskType.REVIEW || task.title.includes('مراجعة') || task.title.includes('المراجعة')) && !task.title.includes('غيبا')) {
      return { ...task, title: task.title.trim() + ' غيباً' };
    }
    return task;
  });
};

export const getPlanStats = (plan: QuranPlan, allLogs: ProgressLog[]) => {
  let totalTasksCount = 0;
  let completedTasksCount = 0;
  let assignedTasksUntilNow = 0;
  let totalPagesMemorized = 0;
  
  const today = startOfDay(new Date());
  const startDate = parsePlanDate(plan.startDate);
  
  // Track streak
  let currentStreak = 0;
  
  // Parse logs directly - O(L) operation (where L is just the days they opened the app)
  allLogs.forEach(log => {
    completedTasksCount += log.tasks.filter(t => t.completed).length;
    
    const memTaskType = plan.planType === 'review' ? TaskType.FIXATION : TaskType.MEMORIZATION;
    const savedPages = log.tasks
      .filter(t => t.type === memTaskType && t.completed)
      .flatMap(t => t.pages || []);
    totalPagesMemorized += savedPages.length;
  });

  const adhkarTasks = plan.addAdhkar && plan.adhkarList ? plan.adhkarList.length : 0;

  if (plan.isSevenCastles) {
    const neededWeeks = getSevenCastlesDurationWeeks(plan);
    const totalPlanDays = neededWeeks * 7;
    
    // Estimate: 5 days * 3 tasks (mem, fix, rev) + 1 day * 1 task (cum rev) = ~16 tasks per week
    const tasksPerWeek = 16 + adhkarTasks * 7;
    totalTasksCount = neededWeeks * tasksPerWeek;
    
    let daysElapsed = differenceInCalendarDays(today, startDate);
    if (daysElapsed < 0) daysElapsed = 0;
    
    assignedTasksUntilNow = Math.ceil((Math.min(daysElapsed + 1, totalPlanDays) / 7) * tasksPerWeek);

  } else if (plan.isFamiBiShawq) {
    const totalDays = 7;
    const tasksPerDay = 1 + adhkarTasks;
    totalTasksCount = totalDays * tasksPerDay;
    let daysElapsed = differenceInCalendarDays(today, startDate);
    if (daysElapsed < 0) daysElapsed = 0;
    assignedTasksUntilNow = (daysElapsed + 1) * tasksPerDay;
  } else if (plan.planType === 'review') {
    const includeFixation = plan.includeFixation !== false;
    const totalDays = getReviewPlanCycleDays(plan);
    const tracksCount = plan.reviewTracks && plan.reviewTracks.length > 0 ? plan.reviewTracks.length : 1;
    const tasksPerDay = (includeFixation ? 1 : 0) + tracksCount + adhkarTasks;
    totalTasksCount = totalDays * tasksPerDay;
    
    let daysElapsed = differenceInCalendarDays(today, startDate);
    if (daysElapsed < 0) daysElapsed = 0;
    
    assignedTasksUntilNow = (daysElapsed + 1) * tasksPerDay;
  } else {
    // Original Memorization Math (No slow simulation)
    const startPage = Number(plan.startPage);
    const endPage = Number(plan.endPage);

    let pagesPerDay = 1;
    if (plan.dailyAmount === DailyAmount.QUARTER_PAGE) pagesPerDay = 0.25;
    if (plan.dailyAmount === DailyAmount.HALF_PAGE) pagesPerDay = 0.5;
    if (plan.dailyAmount === DailyAmount.TWO_PAGES) pagesPerDay = 2;
    if (plan.dailyAmount === DailyAmount.QUARTER_HIZB) pagesPerDay = 2.5;
    if (plan.dailyAmount === DailyAmount.THREE_PAGES) pagesPerDay = 3;
    if (plan.dailyAmount === DailyAmount.FOUR_PAGES) pagesPerDay = 4;
    if (plan.dailyAmount === DailyAmount.FIVE_PAGES) pagesPerDay = 5;

    let rawPages: number[] = plan.memorizationTargetPages || [];
    const isDescending = !!plan.isSevenCastlesDescending || (startPage > endPage);
    if (rawPages.length === 0) {
      if (isDescending) {
        for (let p = Math.max(startPage, endPage); p >= Math.min(startPage, endPage); p--) {
          rawPages.push(p);
        }
      } else {
        for (let p = Math.min(startPage, endPage); p <= Math.max(startPage, endPage); p++) {
          rawPages.push(p);
        }
      }
    } else {
      rawPages = [...rawPages].sort((a, b) => (isDescending ? b - a : a - b));
    }
    const units = getMemorizationUnits(rawPages, pagesPerDay, plan);
    
    let weeksCount = Math.ceil(units.length / 5);
    let totalPlanDays = weeksCount * 7;
    
    if (plan.isFlexible) {
      if (plan.flexibleDurationMode === 'weeks' && plan.flexibleDurationWeeks) {
        weeksCount = plan.flexibleDurationWeeks;
        totalPlanDays = weeksCount * 7;
      } else if (plan.flexibleDurationMode === 'range' && plan.flexibleEndDate) {
        totalPlanDays = Math.max(1, differenceInCalendarDays(new Date(plan.flexibleEndDate), startDate) + 1);
        weeksCount = Math.ceil(totalPlanDays / 7);
      }
    }
    
    // tasks per week approx: 16 core tasks + adhkar
    const tasksPerWeek = 16 + adhkarTasks * 7;
    totalTasksCount = weeksCount * tasksPerWeek;
    
    let daysElapsed = differenceInCalendarDays(today, startDate);
    if (daysElapsed < 0) daysElapsed = 0;
    
    assignedTasksUntilNow = Math.ceil((Math.min(daysElapsed + 1, totalPlanDays) / 7) * tasksPerWeek);
  }

  // Calculate Streak
  let streakCounter = 0;
  let checkDate = today;
  
  while (true) {
    const dateStr = format(checkDate, 'yyyy-MM-dd');
    const log = allLogs.find(l => l.date === dateStr);
    
    if (log && log.tasks.some(t => t.completed)) {
      streakCounter++;
      checkDate = addDays(checkDate, -1);
    } else {
      if (isSameDay(checkDate, today)) {
        checkDate = addDays(checkDate, -1);
        continue;
      }
      break;
    }
  }
  currentStreak = streakCounter;

  const progressPercentage = totalTasksCount > 0 ? (completedTasksCount / totalTasksCount) * 100 : 0;
  const commitmentRate = assignedTasksUntilNow > 0 ? (completedTasksCount / assignedTasksUntilNow) * 100 : 100;

  return {
    progressPercentage: Math.min(100, Math.round(progressPercentage)),
    commitmentRate: Math.min(100, Math.round(commitmentRate)),
    streak: currentStreak,
    totalPagesMemorized,
    totalTasksCount,
    completedTasksCount
  };
};
