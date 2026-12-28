import { SURAH_METADATAList } from './quranPageMapping';
import { getGoldenQuranSurahAudioUrl, loadGoldenQuranTimings } from './hadrTiming';
import { getSafeCaches, getSafeLocalStorage } from './safariFixes';

export interface ReciterItem {
  id: string;
  name: string;
  shortName: string;
  style: 'murattal' | 'hadr';
  source?: 'everyayah' | 'goldenquran_timing';
  goldenQuranId?: number;
}

export const MURATTAL_RECITERS: ReciterItem[] = [
  { id: 'Minshawy_Murattal_128kbps', name: 'الشيخ محمد صديق المنشاوي (مرتل)', shortName: 'المنشاوي', style: 'murattal' },
  { id: 'Husary_128kbps', name: 'الشيخ محمود خليل الحصري (مرتل)', shortName: 'الحصري', style: 'murattal' },
  { id: 'Abdul_Basit_Murattal_64kbps', name: 'الشيخ عبد الباسط عبد الصمد (مرتل)', shortName: 'عبد الباسط', style: 'murattal' },
  { id: 'Ayman_Sowaid_64kbps', name: 'الشيخ الدكتور أيمن سويد (مرتل)', shortName: 'أيمن سويد', style: 'murattal' },
  { id: 'Muhammad_Ayyoub_128kbps', name: 'الشيخ محمد أيوب (مرتل)', shortName: 'محمد أيوب', style: 'murattal' },
];

export const HADR_RECITERS: ReciterItem[] = [
  {
    id: 'Ahmad_Deban_Hadr',
    name: 'الشيخ أحمد ديبان (حدر - حفص)',
    shortName: 'أحمد ديبان (حدر)',
    style: 'hadr',
    source: 'goldenquran_timing',
    goldenQuranId: 286,
  },
  {
    id: 'Maher_Alwan_Hadr',
    name: 'الشيخ ماهر علوان (حدر - حفص)',
    shortName: 'ماهر علوان (حدر)',
    style: 'hadr',
    source: 'goldenquran_timing',
    goldenQuranId: 288,
  },
  {
    id: 'Yasser_Salameh_Hadr',
    name: 'الشيخ ياسر سلامة (حدر - حفص)',
    shortName: 'ياسر سلامة (حدر)',
    style: 'hadr',
    source: 'goldenquran_timing',
    goldenQuranId: 290,
  },
];

export const RECITERS_LIST: ReciterItem[] = [
  ...MURATTAL_RECITERS,
  ...HADR_RECITERS,
];

export const getReciterById = (qariId: string): ReciterItem | undefined =>
  RECITERS_LIST.find((r) => r.id === qariId);

export const normalizeSavedQari = (qariId: string | null | undefined): string => {
  if (!qariId) return 'Minshawy_Murattal_128kbps';
  if (qariId === 'Maher_Alwan_64kbps') {
    if (typeof window !== 'undefined') getSafeLocalStorage().setItem('quran_qari', 'Maher_Alwan_Hadr');
    return 'Maher_Alwan_Hadr';
  }
  if (qariId === 'Ahmad_Deban_Hafs_mp3quran') {
    if (typeof window !== 'undefined') getSafeLocalStorage().setItem('quran_qari', 'Ahmad_Deban_Hadr');
    return 'Ahmad_Deban_Hadr';
  }
  if (getReciterById(qariId)) return qariId;
  if (typeof window !== 'undefined') getSafeLocalStorage().setItem('quran_qari', 'Minshawy_Murattal_128kbps');
  return 'Minshawy_Murattal_128kbps';
};

export const getReciterName = (qariId: string): string =>
  getReciterById(normalizeSavedQari(qariId))?.name || 'المقرئ الحالي';

export const getReciterShortName = (qariId: string): string =>
  getReciterById(normalizeSavedQari(qariId))?.shortName || 'القارئ';

export const isHadrReciter = (qariId: string): boolean =>
  getReciterById(normalizeSavedQari(qariId))?.style === 'hadr';

export const TOTAL_MUSHAF_PAGES = 604;
export const TOTAL_MUSHAF_AYAHS = 6236;
export const TOTAL_MUSHAF_SURAHS = 114;

export interface OfflineStorageStats {
  cachedPages: number;
  cachedAudios: number;
  audioTotal: number;
  audioUnit: 'ayah' | 'surah';
  totalCachedAudios: number;
  storageMB: number;
  isPagesComplete: boolean;
  isAudioComplete: boolean;
  isFullyOfflineReady: boolean;
  isPersistent: boolean;
  selectedQari: string;
}

export interface DetailedDownloadProgress {
  isDownloading: boolean;
  isPaused: boolean;
  mode: 'idle' | 'pages' | 'audio' | 'both';
  pagesDownloaded: number;
  totalPages: number;
  audioDownloaded: number;
  totalAudio: number;
  audioUnit: 'ayah' | 'surah';
  pagesFailed?: number;
  audioFailed?: number;
  currentQari: string;
  currentQariName: string;
  statusMessage: string;
  downloadSpeed: string;
  estimatedTimeRemaining: string;
  error?: string;
  wifiOnly: boolean;
  percentTotal: number;
}

export type DownloadProgressSubscriber = (state: DetailedDownloadProgress) => void;

const IMAGES_CACHE = 'quran-images-v1';
const PAGES_CACHE = 'quran-pages-v1';
const WORDS_CACHE = 'quran-words-v2';
const LEGACY_WORDS_CACHE = 'quran-words-v1';
const AUDIO_CACHE = 'quran-audio-v1';

const getCanonicalPageImageUrl = (pageNum: number) =>
  `https://files.quran.app/hafs/madani/width_1260/page${pageNum.toString().padStart(3, '0')}.png`;

const getLegacyPageImageUrl = (pageNum: number) =>
  `https://android.quran.com/data/width_1260/page${pageNum.toString().padStart(3, '0')}.png`;

export const getWordsApiUrl = (pageNum: number) =>
  `https://api.quran.com/api/v4/verses/by_page/${pageNum}?words=true&word_fields=text_uthmani,line_number,page_number&per_page=100`;

function sleepWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
  retries = 1
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal });
      if (res.status >= 500 && attempt < retries) {
        await sleepWithAbort(400 * (attempt + 1), signal);
        continue;
      }
      return res;
    } catch (err: any) {
      if (err?.name === 'AbortError' || signal.aborted) throw err;
      lastError = err;
      if (attempt < retries) {
        await sleepWithAbort(400 * (attempt + 1), signal);
      }
    }
  }
  throw lastError;
}

async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage) {
      if (typeof navigator.storage.persisted === 'function') {
        const already = await navigator.storage.persisted();
        if (already) return true;
      }
      if (typeof navigator.storage.persist === 'function') {
        return await navigator.storage.persist();
      }
    }
  } catch {}
  return false;
}

let activeAbortController: AbortController | null = null;
const subscribers = new Set<DownloadProgressSubscriber>();

let globalDownloadState: DetailedDownloadProgress = {
  isDownloading: false,
  isPaused: false,
  mode: 'idle',
  pagesDownloaded: 0,
  totalPages: TOTAL_MUSHAF_PAGES,
  audioDownloaded: 0,
  totalAudio: TOTAL_MUSHAF_AYAHS,
  audioUnit: 'ayah',
  pagesFailed: 0,
  audioFailed: 0,
  currentQari: 'Minshawy_Murattal_128kbps',
  currentQariName: 'الشيخ محمد صديق المنشاوي (مرتل)',
  statusMessage: 'جاهز لبدء التنزيل',
  downloadSpeed: '',
  estimatedTimeRemaining: '',
  wifiOnly: false,
  percentTotal: 0
};

function emitUpdate(partial: Partial<DetailedDownloadProgress>) {
  globalDownloadState = { ...globalDownloadState, ...partial };
  subscribers.forEach(cb => {
    try {
      cb(globalDownloadState);
    } catch (e) {
      console.error('Subscriber error:', e);
    }
  });
}

export function subscribeToDetailedDownload(callback: DownloadProgressSubscriber) {
  subscribers.add(callback);
  callback(globalDownloadState);
  return () => {
    subscribers.delete(callback);
  };
}

export function getDownloadState(): DetailedDownloadProgress {
  return globalDownloadState;
}

/**
 * Checks whether the current connection is strictly Wi-Fi or high-speed non-cellular
 */
export function isConnectedToWifi(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as any;
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  if (!conn) return true; // If Network Information API is not supported, assume allowed
  if (conn.type) {
    return conn.type === 'wifi' || conn.type === 'ethernet';
  }
  return true;
}

/**
 * Calculate accurate offline storage statistics (per-reciter for audio!)
 */
export async function getOfflineStorageStats(qariId?: string): Promise<OfflineStorageStats> {
  const activeQari = normalizeSavedQari(qariId || (typeof window !== 'undefined' ? getSafeLocalStorage().getItem('quran_qari') : undefined));
  const reciterMeta = getReciterById(activeQari);
  const isHadr = reciterMeta?.source === 'goldenquran_timing' && Boolean(reciterMeta.goldenQuranId);
  const audioTotal = isHadr ? TOTAL_MUSHAF_SURAHS : TOTAL_MUSHAF_AYAHS;
  const audioUnit: 'ayah' | 'surah' = isHadr ? 'surah' : 'ayah';

  const safeCaches = getSafeCaches();
  if (!safeCaches) {
    return {
      cachedPages: 0,
      cachedAudios: 0,
      audioTotal,
      audioUnit,
      totalCachedAudios: 0,
      storageMB: 0,
      isPagesComplete: false,
      isAudioComplete: false,
      isFullyOfflineReady: false,
      isPersistent: false,
      selectedQari: activeQari
    };
  }

  try {
    const imgCache = await safeCaches.open(IMAGES_CACHE);
    const imgKeys = await imgCache.keys();
    
    // Count unique downloaded pages
    const uniquePages = new Set<number>();
    for (const req of imgKeys) {
      const match = req.url.match(/page0*(\d+)\.png/);
      if (match && match[1]) {
        const pageNum = parseInt(match[1], 10);
        if (pageNum >= 1 && pageNum <= TOTAL_MUSHAF_PAGES) {
          uniquePages.add(pageNum);
        }
      }
    }

    const audioCache = await safeCaches.open(AUDIO_CACHE);
    const audioKeys = await audioCache.keys();

    const reciterMatches = new Set<string>();
    const escapedQari = activeQari.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const murattalRegex = new RegExp(`/${escapedQari}/(\\d{6})\\.mp3`);
    const hadrRegex = isHadr && reciterMeta?.goldenQuranId
      ? new RegExp(`/${reciterMeta.goldenQuranId}-(\\d+)\\.mp3`)
      : null;

    for (const req of audioKeys) {
      if (isHadr && hadrRegex) {
        const m = req.url.match(hadrRegex);
        if (m && m[1]) {
          const surahNum = parseInt(m[1], 10);
          if (surahNum >= 1 && surahNum <= TOTAL_MUSHAF_SURAHS) {
            reciterMatches.add(String(surahNum));
          }
        }
      } else {
        const m = req.url.match(murattalRegex);
        if (m && m[1]) {
          reciterMatches.add(m[1]);
        }
      }
    }

    let approxMB = 0;
    let isPersistent = false;
    if (typeof navigator !== 'undefined' && navigator.storage) {
      try {
        if (typeof navigator.storage.persisted === 'function') {
          isPersistent = await navigator.storage.persisted();
        }
      } catch {}
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        if (est.usage) {
          approxMB = Math.round((est.usage / (1024 * 1024)) * 10) / 10;
        }
      }
    }
    if (approxMB === 0) {
      approxMB = Math.round(((uniquePages.size * 0.14) + (audioKeys.length * 0.075)) * 10) / 10;
    }

    const cachedPages = uniquePages.size;
    const cachedAudios = reciterMatches.size;
    const isPagesComplete = cachedPages >= TOTAL_MUSHAF_PAGES;
    const isAudioComplete = cachedAudios >= audioTotal;
    const isFullyOfflineReady = isPagesComplete && isAudioComplete;

    return {
      cachedPages,
      cachedAudios,
      audioTotal,
      audioUnit,
      totalCachedAudios: audioKeys.length,
      storageMB: approxMB,
      isPagesComplete,
      isAudioComplete,
      isFullyOfflineReady,
      isPersistent,
      selectedQari: activeQari
    };
  } catch (err) {
    console.warn('Error fetching offline stats:', err);
    return {
      cachedPages: 0,
      cachedAudios: 0,
      audioTotal,
      audioUnit,
      totalCachedAudios: 0,
      storageMB: 0,
      isPagesComplete: false,
      isAudioComplete: false,
      isFullyOfflineReady: false,
      isPersistent: false,
      selectedQari: activeQari
    };
  }
}

/**
 * Clears all offline caches
 */
export async function clearAllOfflineStorage(): Promise<void> {
  const safeCaches = getSafeCaches();
  if (!safeCaches) return;
  try {
    cancelDetailedDownload();
    await safeCaches.delete(IMAGES_CACHE);
    await safeCaches.delete(PAGES_CACHE);
    await safeCaches.delete(WORDS_CACHE);
    await safeCaches.delete(LEGACY_WORDS_CACHE);
    await safeCaches.delete(AUDIO_CACHE);
    emitUpdate({
      pagesDownloaded: 0,
      audioDownloaded: 0,
      pagesFailed: 0,
      audioFailed: 0,
      percentTotal: 0,
      error: undefined,
      statusMessage: 'تم مسح جميع البيانات بدون إنترنت وتفريغ الذاكرة'
    });
  } catch (err) {
    console.error('Error clearing offline storage:', err);
  }
}

/**
 * Stop/Cancel active download
 */
export function cancelDetailedDownload() {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  emitUpdate({
    isDownloading: false,
    isPaused: false,
    mode: 'idle',
    statusMessage: 'تم إلغاء التنزيل'
  });
}

/**
 * Pause download
 */
export function pauseDetailedDownload() {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  emitUpdate({
    isDownloading: false,
    isPaused: true,
    statusMessage: 'تم إيقاف التنزيل مؤقتاً'
  });
}

// Keep track of pending state for resume
let savedDownloadOptions: {
  mode: 'pages' | 'audio' | 'both';
  qari: string;
  wifiOnly: boolean;
} | null = null;

export function resumeDetailedDownload() {
  if (savedDownloadOptions) {
    startDetailedDownload(savedDownloadOptions);
  }
}

/**
 * Main Download Engine: Fast, concurrency-controlled, resumable
 */
export async function startDetailedDownload(options: {
  mode: 'pages' | 'audio' | 'both';
  qari?: string;
  wifiOnly?: boolean;
}): Promise<void> {
  const safeCaches = getSafeCaches();
  if (!safeCaches) {
    emitUpdate({
      error: 'المتصفح لا يدعم حفظ البيانات للاستخدام بدون إنترنت (Cache API)',
      statusMessage: 'المتصفح غير مدعوم'
    });
    return;
  }

  const qari = normalizeSavedQari(options.qari || getSafeLocalStorage().getItem('quran_qari'));
  const qariMeta = RECITERS_LIST.find(r => r.id === qari) || RECITERS_LIST[0];
  const wifiOnly = options.wifiOnly ?? (getSafeLocalStorage().getItem('offline_download_wifi_only') === 'true');

  savedDownloadOptions = { mode: options.mode, qari, wifiOnly };

  if (wifiOnly && !isConnectedToWifi()) {
    emitUpdate({
      error: 'التنزيل معطّل حالياً لأنك لست متصلاً بشبكة واي فاي (Wi-Fi)',
      statusMessage: 'في انتظار شبكة واي فاي...'
    });
    return;
  }

  // Cancel any running download first
  if (activeAbortController) {
    activeAbortController.abort();
  }

  activeAbortController = new AbortController();
  const signal = activeAbortController.signal;

  const isHadr = qariMeta.source === 'goldenquran_timing' && Boolean(qariMeta.goldenQuranId);

  emitUpdate({
    isDownloading: true,
    isPaused: false,
    mode: options.mode,
    currentQari: qari,
    currentQariName: qariMeta.name,
    audioUnit: isHadr ? 'surah' : 'ayah',
    totalAudio: isHadr ? TOTAL_MUSHAF_SURAHS : TOTAL_MUSHAF_AYAHS,
    pagesFailed: 0,
    audioFailed: 0,
    wifiOnly,
    error: undefined,
    statusMessage: 'جاري فحص المحتوى المحفوظ مسبقاً...'
  });

  // Ask browser for persistent storage so caches are not silently evicted under pressure
  await requestPersistentStorage();

  const startTime = Date.now();
  let totalProcessedItems = 0;
  let pagesFailed = 0;
  let audioFailed = 0;
  let finalPagesCount = 0;
  let finalAudioCount = 0;
  let finalAudioTotal = isHadr ? TOTAL_MUSHAF_SURAHS : TOTAL_MUSHAF_AYAHS;

  try {
    const imgCache = await safeCaches.open(IMAGES_CACHE);
    const pageCache = await safeCaches.open(PAGES_CACHE);
    const wordsCache = await safeCaches.open(WORDS_CACHE);
    const audioCache = await safeCaches.open(AUDIO_CACHE);

    // ==========================================
    // Phase 1: Download Quran Pages (604 pages)
    // ==========================================
    if (options.mode === 'pages' || options.mode === 'both') {
      emitUpdate({ statusMessage: 'جاري حصر صفحات المصحف المطلوبة...' });

      const pagesQueue: number[] = [];
      for (let p = 1; p <= TOTAL_MUSHAF_PAGES; p++) {
        pagesQueue.push(p);
      }

      // Check which pages are already cached (also ensures words cache v2 exists)
      let pagesCount = 0;
      const pagesToFetch: number[] = [];

      for (const p of pagesQueue) {
        const imgUrl = getCanonicalPageImageUrl(p);
        const legacyUrl = getLegacyPageImageUrl(p);
        const wordsUrl = getWordsApiUrl(p);

        const cachedImg = (await imgCache.match(imgUrl)) || (await imgCache.match(legacyUrl));
        const hasValidImg = Boolean(cachedImg && (cachedImg.ok || cachedImg.type === 'opaque'));
        if (cachedImg && !hasValidImg) {
          await imgCache.delete(imgUrl).catch(() => {});
          await imgCache.delete(legacyUrl).catch(() => {});
        }
        const hasWords = Boolean(await wordsCache.match(wordsUrl));

        if (hasValidImg && hasWords) {
          pagesCount++;
        } else {
          pagesToFetch.push(p);
        }
      }

      emitUpdate({
        pagesDownloaded: pagesCount,
        percentTotal: Math.round((pagesCount / TOTAL_MUSHAF_PAGES) * 100),
        statusMessage: pagesToFetch.length === 0
          ? 'صفحات المصحف كاملة (604 صفحة) منزلة مسبقاً ومحفوظة بنجاح'
          : `جاري تنزيل الصفحات المتبقية (${pagesToFetch.length} صفحة)...`
      });

      const CONCURRENCY = 5;
      let currentIndex = 0;

      const downloadPageWorker = async () => {
        while (currentIndex < pagesToFetch.length) {
          if (signal.aborted) throw new Error('Aborted');

          if (wifiOnly && !isConnectedToWifi()) {
            throw new Error('Lost WiFi');
          }

          const pageNum = pagesToFetch[currentIndex++];
          const pagePad = pageNum.toString().padStart(3, '0');

          // 1. Download Page Image
          // files.quran.app (BunnyCDN) does not send Access-Control-Allow-Origin headers,
          // so use mode: 'no-cors' + referrerPolicy: 'no-referrer' to store the full PNG bytes
          // in CacheStorage for the Service Worker to serve seamlessly offline.
          const primaryUrl = getCanonicalPageImageUrl(pageNum);
          const legacyUrl = getLegacyPageImageUrl(pageNum);
          const fallbackWidthUrl = `https://files.quran.app/hafs/madani/width_1024/page${pagePad}.png`;

          let imageOk = Boolean((await imgCache.match(primaryUrl)) || (await imgCache.match(legacyUrl)));
          if (!imageOk) {
            try {
              const res = await fetchWithRetry(
                primaryUrl,
                { mode: 'no-cors', referrerPolicy: 'no-referrer' },
                signal,
                1
              );
              if (res && (res.ok || res.type === 'opaque')) {
                await imgCache.put(primaryUrl, res);
                imageOk = true;
              }
            } catch (e: any) {
              if (e?.name === 'AbortError') throw e;
              try {
                const resFallback = await fetchWithRetry(
                  fallbackWidthUrl,
                  { mode: 'no-cors', referrerPolicy: 'no-referrer' },
                  signal,
                  0
                );
                if (resFallback && (resFallback.ok || resFallback.type === 'opaque')) {
                  await imgCache.put(fallbackWidthUrl, resFallback);
                  imageOk = true;
                }
              } catch (e2: any) {
                if (e2?.name === 'AbortError') throw e2;
              }
            }
          }

          // 2. Download Page JSON Metadata
          const pageApiUrl = `https://api.alquran.cloud/v1/page/${pageNum}/quran-uthmani`;
          try {
            const hasJson = await pageCache.match(pageApiUrl);
            if (!hasJson) {
              const resJson = await fetchWithRetry(pageApiUrl, {}, signal, 1);
              if (resJson.ok) {
                await pageCache.put(pageApiUrl, resJson);
              }
            }
          } catch (e: any) {
            if (e?.name === 'AbortError') throw e;
          }

          // 3. Download Words Coordinates JSON (unified v2 cache & query URL)
          const wordsUrl = getWordsApiUrl(pageNum);
          try {
            const hasWords = await wordsCache.match(wordsUrl);
            if (!hasWords) {
              const resWords = await fetchWithRetry(wordsUrl, {}, signal, 1);
              if (resWords.ok) {
                await wordsCache.put(wordsUrl, resWords);
              }
            }
          } catch (e: any) {
            if (e?.name === 'AbortError') throw e;
          }

          if (imageOk) {
            pagesCount++;
          } else {
            pagesFailed++;
          }
          totalProcessedItems++;

          const elapsedSec = Math.max(1, (Date.now() - startTime) / 1000);
          const speed = (totalProcessedItems / elapsedSec).toFixed(1);
          const remainingPages = pagesToFetch.length - currentIndex;
          const estSec = Math.ceil(remainingPages / Math.max(0.5, parseFloat(speed)));
          const estMin = Math.ceil(estSec / 60);

          emitUpdate({
            pagesDownloaded: pagesCount,
            pagesFailed,
            percentTotal: Math.round(((pagesCount + pagesFailed) / TOTAL_MUSHAF_PAGES) * 100),
            downloadSpeed: `${speed} صفحة/ثانية`,
            estimatedTimeRemaining: estMin > 1 ? `متبقي حوالي ${estMin} دقيقة` : `متبقي حوالي دقيقة واحدة`,
            statusMessage: `جاري تنزيل صفحة ${pageNum} من ${TOTAL_MUSHAF_PAGES}...`
          });
        }
      };

      const workers = Array.from({ length: CONCURRENCY }, () => downloadPageWorker());
      await Promise.all(workers);

      finalPagesCount = pagesCount;
      emitUpdate({
        pagesDownloaded: pagesCount,
        pagesFailed,
        percentTotal: Math.round((pagesCount / TOTAL_MUSHAF_PAGES) * 100),
        statusMessage: pagesFailed === 0
          ? 'تم تنزيل وحفظ صفحات المصحف كاملاً (604 صفحة) بنجاح!'
          : `تم تنزيل ${pagesCount} من ${TOTAL_MUSHAF_PAGES} صفحة، وتعذر تنزيل ${pagesFailed} صفحة.`
      });
    }

    // ==========================================
    // Phase 2: Download Audio Recitations
    // ==========================================
    if (options.mode === 'audio' || options.mode === 'both') {
      emitUpdate({
        statusMessage: `جاري حصر المقاطع الصوتية لتلاوة ${qariMeta.name}...`
      });

      if (isHadr && qariMeta.goldenQuranId) {
        const totalSurahs = TOTAL_MUSHAF_SURAHS;
        finalAudioTotal = totalSurahs;
        const surahsToFetch: number[] = [];
        let cachedSurahs = 0;

        // Warm bundled timing chunk
        try {
          await loadGoldenQuranTimings(qariMeta.goldenQuranId);
        } catch {}

        for (let s = 1; s <= totalSurahs; s++) {
          const surahAudioUrl = getGoldenQuranSurahAudioUrl(qariMeta.goldenQuranId, s);
          const hasAudio = await audioCache.match(surahAudioUrl);
          if (hasAudio && (hasAudio.ok || hasAudio.type === 'opaque')) {
            cachedSurahs++;
          } else {
            if (hasAudio) await audioCache.delete(surahAudioUrl).catch(() => {});
            surahsToFetch.push(s);
          }
        }

        emitUpdate({
          audioDownloaded: cachedSurahs,
          totalAudio: totalSurahs,
          audioUnit: 'surah',
          percentTotal: Math.round((cachedSurahs / totalSurahs) * 100),
          statusMessage: surahsToFetch.length === 0
            ? `التلاوة كاملة بصوت ${qariMeta.name} منزلة مسبقاً (114 سورة)`
            : `جاري تنزيل تلاوة ${qariMeta.name}: متبقي ${surahsToFetch.length} سورة...`
        });

        const SURAH_CONCURRENCY = 3;
        let surahIdx = 0;
        let doneSurahs = cachedSurahs;
        let surahsFailed = 0;

        const downloadSurahWorker = async () => {
          while (surahIdx < surahsToFetch.length) {
            if (signal.aborted) throw new Error('Aborted');
            if (wifiOnly && !isConnectedToWifi()) {
              throw new Error('Lost WiFi');
            }

            const surahNum = surahsToFetch[surahIdx++];
            const surahAudioUrl = getGoldenQuranSurahAudioUrl(qariMeta.goldenQuranId!, surahNum);
            let surahOk = false;

            try {
              const existing = await audioCache.match(surahAudioUrl);
              if (existing && (existing.ok || existing.type === 'opaque')) {
                surahOk = true;
              } else {
                // First try standard CORS fetch so we get a verifiable non-opaque 200 response
                let corsThrewNetworkError = false;
                try {
                  const corsRes = await fetchWithRetry(
                    surahAudioUrl,
                    { referrerPolicy: 'no-referrer' },
                    signal,
                    1
                  );
                  if (corsRes.ok) {
                    const cl = corsRes.headers.get('content-length');
                    if (!cl || parseInt(cl, 10) >= 1024) {
                      await audioCache.put(surahAudioUrl, corsRes);
                      surahOk = true;
                    }
                  }
                  // If server explicitly returned 403/404, do NOT blindly store an opaque error!
                } catch (corsErr: any) {
                  if (corsErr?.name === 'AbortError') throw corsErr;
                  corsThrewNetworkError = true;
                }

                // Fallback to no-cors ONLY when CORS itself blocked reading a reachable response
                if (!surahOk && corsThrewNetworkError && navigator.onLine) {
                  const opaqueRes = await fetchWithRetry(
                    surahAudioUrl,
                    { mode: 'no-cors', referrerPolicy: 'no-referrer' },
                    signal,
                    0
                  );
                  if (opaqueRes && opaqueRes.type === 'opaque') {
                    await audioCache.put(surahAudioUrl, opaqueRes);
                    surahOk = true;
                  }
                }
              }
            } catch (e: any) {
              if (e?.name === 'AbortError') throw e;
            }

            if (surahOk) {
              doneSurahs++;
            } else {
              surahsFailed++;
            }
            totalProcessedItems++;

            const elapsedSec = Math.max(1, (Date.now() - startTime) / 1000);
            const speed = (totalProcessedItems / elapsedSec).toFixed(2);
            const remainingSurahs = surahsToFetch.length - surahIdx;
            const estSec = Math.ceil(remainingSurahs / Math.max(0.1, parseFloat(speed)));
            const estMin = Math.ceil(estSec / 60);

            emitUpdate({
              audioDownloaded: doneSurahs,
              totalAudio: totalSurahs,
              audioUnit: 'surah',
              audioFailed: surahsFailed,
              percentTotal: Math.round(((doneSurahs + surahsFailed) / totalSurahs) * 100),
              downloadSpeed: `${speed} سورة/ثانية`,
              estimatedTimeRemaining: estMin > 1 ? `متبقي حوالي ${estMin} دقيقة` : `متبقي أقل من دقيقة`,
              statusMessage: `تنزيل صوتي: سورة ${SURAH_METADATAList[surahNum - 1]?.name || surahNum} (${doneSurahs}/${totalSurahs})...`
            });
          }
        };

        const surahWorkers = Array.from({ length: SURAH_CONCURRENCY }, () => downloadSurahWorker());
        await Promise.all(surahWorkers);

        audioFailed = surahsFailed;
        finalAudioCount = doneSurahs;

        emitUpdate({
          audioDownloaded: doneSurahs,
          totalAudio: totalSurahs,
          audioUnit: 'surah',
          audioFailed: surahsFailed,
          percentTotal: Math.round((doneSurahs / totalSurahs) * 100),
          statusMessage: surahsFailed === 0
            ? `تم تنزيل جميع السور (114 سورة) بصوت ${qariMeta.name} بنجاح!`
            : `تم تنزيل ${doneSurahs} من ${totalSurahs} سورة، وتعذر تنزيل ${surahsFailed} سورة.`
        });
      } else {
        // Build list of all 6,236 ayahs from SURAH_METADATAList
        const allAyahsList: { surah: number; ayah: number; code: string }[] = [];
        SURAH_METADATAList.forEach((meta, sIdx) => {
          const surahNum = sIdx + 1;
          for (let a = 1; a <= meta.endVerse; a++) {
            const surahPad = surahNum.toString().padStart(3, '0');
            const ayahPad = a.toString().padStart(3, '0');
            allAyahsList.push({
              surah: surahNum,
              ayah: a,
              code: `${surahPad}${ayahPad}`
            });
          }
        });

        let audioCount = 0;
        let ayahsFailed = 0;
        const audioToFetch: typeof allAyahsList = [];

        for (const item of allAyahsList) {
          const audioUrl = `https://everyayah.com/data/${qari}/${item.code}.mp3`;
          const hasAudio = await audioCache.match(audioUrl);
          if (hasAudio && hasAudio.ok && hasAudio.type !== 'opaque') {
            audioCount++;
          } else {
            if (hasAudio && !hasAudio.ok) {
              await audioCache.delete(audioUrl).catch(() => {});
            }
            audioToFetch.push(item);
          }
        }

        finalAudioTotal = TOTAL_MUSHAF_AYAHS;

        emitUpdate({
          audioDownloaded: audioCount,
          totalAudio: TOTAL_MUSHAF_AYAHS,
          audioUnit: 'ayah',
          percentTotal: Math.round((audioCount / TOTAL_MUSHAF_AYAHS) * 100),
          statusMessage: audioToFetch.length === 0
            ? `التلاوة كاملة بصوت ${qariMeta.name} منزلة مسبقاً (6,236 آية)`
            : `جاري تنزيل تلاوة ${qariMeta.name}: متبقي ${audioToFetch.length} آية...`
        });

        const AUDIO_CONCURRENCY = 6;
        let audioIndex = 0;

        const downloadAudioWorker = async () => {
          while (audioIndex < audioToFetch.length) {
            if (signal.aborted) throw new Error('Aborted');

            if (wifiOnly && !isConnectedToWifi()) {
              throw new Error('Lost WiFi');
            }

            const item = audioToFetch[audioIndex++];
            const audioUrl = `https://everyayah.com/data/${qari}/${item.code}.mp3`;
            let ayahOk = false;

            try {
              const res = await fetchWithRetry(audioUrl, {}, signal, 1);
              if (res.ok) {
                const cl = res.headers.get('content-length');
                if (!cl || parseInt(cl, 10) >= 1024) {
                  await audioCache.put(audioUrl, res);
                  ayahOk = true;
                }
              }
            } catch (e: any) {
              if (e?.name === 'AbortError') throw e;
            }

            if (ayahOk) {
              audioCount++;
            } else {
              ayahsFailed++;
            }
            totalProcessedItems++;

            const elapsedSec = Math.max(1, (Date.now() - startTime) / 1000);
            const speed = (totalProcessedItems / elapsedSec).toFixed(1);
            const remainingClips = audioToFetch.length - audioIndex;
            const estSec = Math.ceil(remainingClips / Math.max(1, parseFloat(speed)));
            const estMin = Math.ceil(estSec / 60);

            emitUpdate({
              audioDownloaded: audioCount,
              totalAudio: TOTAL_MUSHAF_AYAHS,
              audioUnit: 'ayah',
              audioFailed: ayahsFailed,
              percentTotal: Math.round(((audioCount + ayahsFailed) / TOTAL_MUSHAF_AYAHS) * 100),
              downloadSpeed: `${speed} ملف/ثانية`,
              estimatedTimeRemaining: estMin > 1 ? `متبقي حوالي ${estMin} دقيقة` : `متبقي أقل من دقيقة`,
              statusMessage: `تنزيل صوتي: سورة ${SURAH_METADATAList[item.surah - 1]?.name || item.surah} آية ${item.ayah} (${audioCount}/${TOTAL_MUSHAF_AYAHS})...`
            });
          }
        };

        const audioWorkers = Array.from({ length: AUDIO_CONCURRENCY }, () => downloadAudioWorker());
        await Promise.all(audioWorkers);

        audioFailed = ayahsFailed;
        finalAudioCount = audioCount;

        emitUpdate({
          audioDownloaded: audioCount,
          totalAudio: TOTAL_MUSHAF_AYAHS,
          audioUnit: 'ayah',
          audioFailed: ayahsFailed,
          percentTotal: Math.round((audioCount / TOTAL_MUSHAF_AYAHS) * 100),
          statusMessage: ayahsFailed === 0
            ? `تم تنزيل جميع المقاطع الصوتية (6,236 آية) بصوت ${qariMeta.name} بنجاح!`
            : `تم تنزيل ${audioCount} من ${TOTAL_MUSHAF_AYAHS} آية، وتعذر تنزيل ${ayahsFailed} آية.`
        });
      }
    }

    if (pagesFailed > 0 || audioFailed > 0) {
      const parts: string[] = [];
      if (pagesFailed > 0) parts.push(`${pagesFailed} صفحة (${finalPagesCount}/${TOTAL_MUSHAF_PAGES})`);
      if (audioFailed > 0) {
        parts.push(
          isHadr
            ? `${audioFailed} سورة (${finalAudioCount}/${finalAudioTotal})`
            : `${audioFailed} آية (${finalAudioCount}/${finalAudioTotal})`
        );
      }
      const warning = `تعذر تنزيل ${parts.join(' و ')}. تحقق من الاتصال واضغط زر التنزيل مرة أخرى لاستكمال النواقص.`;
      emitUpdate({
        isDownloading: false,
        isPaused: false,
        error: warning,
        statusMessage: 'اكتمل التنزيل مع وجود بعض الملفات الناقصة'
      });
    } else {
      emitUpdate({
        isDownloading: false,
        isPaused: false,
        error: undefined,
        statusMessage: 'اكتمل التنزيل بنجاح! التطبيق جاهز تماماً للاستخدام محلياً بدون إنترنت'
      });
    }

  } catch (err: any) {
    if (err.name === 'AbortError') {
      // Intentionally aborted (pause or cancel)
      return;
    }

    if (err.message === 'Lost WiFi') {
      emitUpdate({
        isDownloading: false,
        isPaused: true,
        error: 'تم إيقاف التنزيل مؤقتاً لانقطاع اتصال الواي فاي',
        statusMessage: 'توقف مؤقت: في انتظار إعادة الاتصال بشبكة واي فاي'
      });
      return;
    }

    console.error('Download error:', err);
    emitUpdate({
      isDownloading: false,
      isPaused: true,
      error: 'تعذر إكمال التنزيل بسبب انقطاع الاتصال بالشبكة. يمكنك الاستئناف لاحقاً.',
      statusMessage: 'حدث خطأ في الاتصال'
    });
  }
}
