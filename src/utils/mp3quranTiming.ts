export interface AyahTimingSegment {
  ayah: number;
  startSec: number;
  endSec: number;
}

const AUDIO_CACHE_NAME = 'quran-audio-v1';
const memoryTimingCache = new Map<string, AyahTimingSegment[]>();
const inFlightTimingRequests = new Map<string, Promise<AyahTimingSegment[]>>();

export function getMp3QuranTimingUrl(readId: number, surahNumber: number): string {
  return `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surahNumber}&read=${readId}`;
}

export function getMp3QuranSurahAudioUrl(baseUrl: string, surahNumber: number): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}${String(surahNumber).padStart(3, '0')}.mp3`;
}

function parseTimingPayload(raw: unknown): AyahTimingSegment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item: any) =>
        item &&
        typeof item.ayah === 'number' &&
        typeof item.start_time === 'number' &&
        typeof item.end_time === 'number' &&
        item.end_time > item.start_time
    )
    .map((item: any) => ({
      ayah: item.ayah,
      startSec: item.start_time / 1000,
      endSec: item.end_time / 1000,
    }))
    .sort((a, b) => a.ayah - b.ayah);
}

/**
 * Fetches and caches (memory + CacheStorage) ayah-level millisecond timings for a surah from mp3quran.net.
 */
export async function fetchSurahAyahTimings(
  readId: number,
  surahNumber: number,
  signal?: AbortSignal
): Promise<AyahTimingSegment[]> {
  const key = `${readId}:${surahNumber}`;
  const memCached = memoryTimingCache.get(key);
  if (memCached) return memCached;

  const existingInFlight = inFlightTimingRequests.get(key);
  if (existingInFlight && !signal) {
    return existingInFlight;
  }

  const url = getMp3QuranTimingUrl(readId, surahNumber);

  const loadPromise = (async (): Promise<AyahTimingSegment[]> => {
    // 1. Check CacheStorage first for instant / offline playback
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const cachedRes = await cache.match(url);
        if (cachedRes) {
          const data = await cachedRes.json();
          const parsed = parseTimingPayload(data);
          if (parsed.length > 0) {
            memoryTimingCache.set(key, parsed);
            return parsed;
          }
        }
      } catch {
        // Fall through to network
      }
    }

    // 2. Fetch from mp3quran.net API
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch ayah timings (${res.status}) for surah ${surahNumber}`);
    }

    const clonedForCache = res.clone();
    const data = await res.json();
    const parsed = parseTimingPayload(data);

    if (parsed.length > 0) {
      memoryTimingCache.set(key, parsed);
      if (typeof window !== 'undefined' && 'caches' in window) {
        caches
          .open(AUDIO_CACHE_NAME)
          .then((cache) => cache.put(url, clonedForCache))
          .catch(() => {});
      }
    }

    return parsed;
  })();

  if (!signal) {
    inFlightTimingRequests.set(key, loadPromise);
  }

  try {
    return await loadPromise;
  } finally {
    if (!signal) {
      inFlightTimingRequests.delete(key);
    }
  }
}

export async function getAyahTimingSegment(
  readId: number,
  surahNumber: number,
  ayahNumber: number
): Promise<AyahTimingSegment | null> {
  const segments = await fetchSurahAyahTimings(readId, surahNumber);
  return segments.find((seg) => seg.ayah === ayahNumber) || null;
}

/**
 * Encodes a sliced AudioBuffer (mono or stereo) into a standard 16-bit PCM WAV Blob.
 */
function encodeAudioBufferToWav(buffer: AudioBuffer, startSample: number, endSample: number): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const clampedStart = Math.max(0, Math.min(startSample, buffer.length));
  const clampedEnd = Math.max(clampedStart + 1, Math.min(endSample, buffer.length));
  const frameCount = clampedEnd - clampedStart;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = frameCount * blockAlign;

  const wavBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(wavBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = clampedStart; i < clampedEnd; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

/**
 * Decodes a full surah audio Blob and slices the exact [startSec, endSec] ayah range into a WAV Blob.
 */
export async function sliceSurahAudioRange(
  surahBlob: Blob,
  startSec: number,
  endSec: number
): Promise<{ blob: Blob; duration: number }> {
  const arrayBuffer = await surahBlob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const startSample = Math.floor(Math.max(0, startSec) * decoded.sampleRate);
    const endSample = Math.ceil(Math.min(decoded.duration, endSec) * decoded.sampleRate);
    const wavBlob = encodeAudioBufferToWav(decoded, startSample, endSample);
    const duration = Math.max(0.5, (endSample - startSample) / decoded.sampleRate);
    return { blob: wavBlob, duration };
  } finally {
    try {
      await ctx.close();
    } catch {}
  }
}
