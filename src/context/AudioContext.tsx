import React, { createContext, useContext, useState, useRef, useEffect, ReactNode } from 'react';
import { AyahInfo, fetchActiveAyahsForTask } from '../utils/ayahFetcher';
import { SURAH_METADATAList } from '../utils/quranPageMapping';
import { getAudioSrc } from '../utils/offlineCache';
import { getReciterById, getReciterName, normalizeSavedQari } from '../utils/offlineDownloadManager';
import {
  getGoldenQuranSurahAudioUrl,
  getGoldenQuranSurahEnds,
  getSegmentFromSurahEnds,
} from '../utils/hadrTiming';
import { Task } from '../types';
import { WifiOff } from 'lucide-react';
import { getSafeCaches, getSafeLocalStorage } from '../utils/safariFixes';

interface AudioContextType {
  playingTaskId: string | null;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  audioProgress: number;
  activeAyahs: AyahInfo[];
  playingAyahIndex: number;
  currentQari: string;
  currentSpeed: string;
  networkErrorNotification: string | null;
  setNetworkErrorNotification: (msg: string | null) => void;
  playPages: (e: React.MouseEvent<HTMLButtonElement | HTMLDivElement> | null, task: Task, startAyahInfo?: {surah?: number, numberInSurah?: number, page?: number}) => Promise<void>;
  playSingleAyah: (e: React.MouseEvent<HTMLButtonElement | HTMLDivElement> | null, ayah: AyahInfo) => Promise<void>;
  playCustomSequence: (ranges: {surah: number, start: number, end: number}[], ayahRepeat: number, sequenceRepeat: number) => Promise<void>;
  stopAudio: () => void;
  togglePlay: () => void;
  updatePlaybackSettings: (qari?: string, speed?: string) => void;
  nextAyah: () => void;
  prevAyah: () => void;
  restartFromBeginning: () => void;
  ayahRepeatCount: number;
  sequenceRepeatCount: number;
  currentAyahRepeat: number;
  currentSequenceRepeat: number;
  setAyahRepeatCount: (count: number) => void;
  setSequenceRepeatCount: (count: number) => void;
}

interface ActiveSegmentState {
  reciterId: number;
  surah: number;
  ayah: number;
  startSec: number;
  endSec: number | null;
  nominalEndSec: number;
  surahUrl: string;
  endedFired: boolean;
}

interface ActiveSurahRunState {
  reciterId: number;
  surah: number;
  surahUrl: string;
  ends: number[];
  runStartIdx: number;
  runEndIdx: number;
  runEndSec: number | null;
  activeQariId: string;
  boundaryHandled: boolean;
}

const AudioContext = createContext<AudioContextType | undefined>(undefined);

const MAX_PRELOADED_AYAH_BLOBS = 6;

/**
 * Calibrated per-reciter timing offset (in audio-timeline seconds) to compensate for
 * Golden Quran timestamps marking slightly before the final syllable finishes,
 * combined with OS/browser speaker pipeline latency scaled by playbackRate.
 */
const HADR_RECITER_TIMING_LAG_SEC: Record<number, number> = {
  286: 0.22, // Ahmad Deban Hadr
  288: 0.14, // Maher Alwan Hadr
  290: 0.04, // Yasser Salameh Hadr
};
const AUDIO_OUTPUT_LATENCY_SEC = 0.12;

const MEDIA_ARTWORK_SIZES = [96, 128, 192, 256, 384, 512] as const;

const getMediaSessionArtwork = (): MediaImage[] => {
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  return MEDIA_ARTWORK_SIZES.map((size) => ({
    src: origin ? `${origin}/media-icon-${size}.png` : `/media-icon-${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
  }));
};

export const AudioProvider: React.FC<{children: ReactNode}> = ({ children }) => {
  const [playingTaskId, setPlayingTaskId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [playingAyahIndex, setPlayingAyahIndex] = useState(0);
  const [activeAyahs, setActiveAyahs] = useState<AyahInfo[]>([]);
  const [currentQari, setCurrentQari] = useState(() =>
    typeof window !== 'undefined' ? normalizeSavedQari(getSafeLocalStorage().getItem('quran_qari')) : 'Minshawy_Murattal_128kbps'
  );
  const [currentSpeed, setCurrentSpeed] = useState(() => typeof window !== 'undefined' ? getSafeLocalStorage().getItem('quran_speed') || '1.0' : '1.0');
  const [networkErrorNotification, setNetworkErrorNotification] = useState<string | null>(null);
  const [ayahRepeatCount, setAyahRepeatCountState] = useState(1);
  const [sequenceRepeatCount, setSequenceRepeatCountState] = useState(1);
  const [currentAyahRepeat, setCurrentAyahRepeatState] = useState(1);
  const [currentSequenceRepeat, setCurrentSequenceRepeatState] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wakeLockRef = useRef<any>(null);
  const activeAyahRequestIdRef = useRef<number>(0);
  const endedHandledRequestIdRef = useRef<number>(-1);

  // Synchronous state mirrors so the 60fps clock & ended handlers never see stale React closures
  const playingTaskIdRef = useRef<string | null>(playingTaskId);
  const activeAyahsRef = useRef<AyahInfo[]>(activeAyahs);
  const playingAyahIndexRef = useRef<number>(playingAyahIndex);
  const currentQariRef = useRef<string>(currentQari);
  const currentSpeedRef = useRef<number>(parseFloat(currentSpeed) || 1.0);
  const ayahRepeatCountRef = useRef<number>(ayahRepeatCount);
  const currentAyahRepeatRef = useRef<number>(currentAyahRepeat);
  const sequenceRepeatCountRef = useRef<number>(sequenceRepeatCount);
  const currentSequenceRepeatRef = useRef<number>(currentSequenceRepeat);
  const lastReportedProgressRef = useRef<number>(-1);

  // Hadr continuous surah tracking refs
  const currentSegmentRef = useRef<ActiveSegmentState | null>(null);
  const surahRunRef = useRef<ActiveSurahRunState | null>(null);
  const loadedSurahSourceRef = useRef<{ surahUrl: string; blobUrl: string | null } | null>(null);
  const pendingSeekTargetRef = useRef<number | null>(null);
  const seekFloorSecRef = useRef<number | null>(null);
  const seamlessSyncedIndexRef = useRef<number | null>(null);

  // Murattal per-ayah RAM blob preloader (eliminates buffering gaps between ayahs even at 2x speed)
  const preloadedBlobMapRef = useRef<Map<string, string>>(new Map());
  const inFlightPreloadMapRef = useRef<Map<string, Promise<string | null>>>(new Map());

  const handleAudioEndedRef = useRef<() => void>(() => {});
  const syncPlaybackClockRef = useRef<() => void>(() => {});

  const setAyahRepeatCount = (count: number) => {
    ayahRepeatCountRef.current = count;
    setAyahRepeatCountState(count);
  };

  const setSequenceRepeatCount = (count: number) => {
    sequenceRepeatCountRef.current = count;
    setSequenceRepeatCountState(count);
  };

  const setCurrentAyahRepeat = (val: number | ((prev: number) => number)) => {
    const next = typeof val === 'function' ? val(currentAyahRepeatRef.current) : val;
    currentAyahRepeatRef.current = next;
    setCurrentAyahRepeatState(next);
  };

  const setCurrentSequenceRepeat = (val: number | ((prev: number) => number)) => {
    const next = typeof val === 'function' ? val(currentSequenceRepeatRef.current) : val;
    currentSequenceRepeatRef.current = next;
    setCurrentSequenceRepeatState(next);
  };

  const applyPlaybackRate = (audio: HTMLAudioElement | null) => {
    if (!audio) return;
    const targetRate = currentSpeedRef.current || 1.0;
    try {
      if ('preservesPitch' in audio) (audio as any).preservesPitch = true;
      else if ('webkitPreservesPitch' in audio) (audio as any).webkitPreservesPitch = true;
      else if ('mozPreservesPitch' in audio) (audio as any).mozPreservesPitch = true;
    } catch {}
    if (Math.abs(audio.playbackRate - targetRate) > 0.001) {
      audio.playbackRate = targetRate;
    }
  };

  const lastProgressUpdateTimeRef = useRef<number>(0);
  const updateAudioProgressThrottled = (prog: number, force = false) => {
    const safeProg = Number.isFinite(prog) ? Math.min(100, Math.max(0, prog)) : 0;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (
      force ||
      safeProg === 0 ||
      safeProg === 100 ||
      (now - lastProgressUpdateTimeRef.current >= 120 && Math.abs(safeProg - lastReportedProgressRef.current) >= 1.0)
    ) {
      lastProgressUpdateTimeRef.current = now;
      lastReportedProgressRef.current = safeProg;
      setAudioProgress(safeProg);
    }
  };

  const clearPreloadedBlobs = () => {
    const currentSrc = audioRef.current?.src;
    for (const [, blobUrl] of preloadedBlobMapRef.current.entries()) {
      if (blobUrl !== currentSrc) {
        try { URL.revokeObjectURL(blobUrl); } catch {}
      }
    }
    preloadedBlobMapRef.current.clear();
    inFlightPreloadMapRef.current.clear();
  };

  const ensurePreloadedEveryAyahBlob = (audioUrl: string): Promise<string | null> => {
    const existingBlob = preloadedBlobMapRef.current.get(audioUrl);
    if (existingBlob) {
      return Promise.resolve(existingBlob);
    }

    const inFlight = inFlightPreloadMapRef.current.get(audioUrl);
    if (inFlight) {
      return inFlight;
    }

    const promise = (async (): Promise<string | null> => {
      try {
        let blob: Blob | null = null;

        const safeCaches = getSafeCaches();
        if (safeCaches) {
          try {
            const audioCache = await safeCaches.open('quran-audio-v1');
            const cachedRes = await audioCache.match(audioUrl);
            if (cachedRes && cachedRes.ok && cachedRes.type !== 'opaque') {
              const cachedBlob = await cachedRes.blob();
              if (cachedBlob && cachedBlob.size >= 1024) {
                blob = cachedBlob;
              } else {
                await audioCache.delete(audioUrl);
              }
            }
          } catch {}
        }

        if (!blob && navigator.onLine) {
          const res = await fetch(audioUrl);
          if (res.ok) {
            const fetchedBlob = await res.clone().blob();
            if (fetchedBlob && fetchedBlob.size >= 1024) {
              blob = fetchedBlob;
              if (safeCaches) {
                try {
                  const audioCache = await safeCaches.open('quran-audio-v1');
                  await audioCache.put(audioUrl, res);
                } catch {}
              }
            }
          }
        }

        if (!blob) return null;

        const blobUrl = URL.createObjectURL(blob);
        preloadedBlobMapRef.current.set(audioUrl, blobUrl);

        // LRU eviction while keeping currently playing blob untouched
        const activeSrc = audioRef.current?.src;
        while (preloadedBlobMapRef.current.size > MAX_PRELOADED_AYAH_BLOBS) {
          let evictedKey: string | null = null;
          for (const [k, v] of preloadedBlobMapRef.current.entries()) {
            if (k !== audioUrl && v !== activeSrc) {
              evictedKey = k;
              try { URL.revokeObjectURL(v); } catch {}
              break;
            }
          }
          if (!evictedKey) break;
          preloadedBlobMapRef.current.delete(evictedKey);
        }

        return blobUrl;
      } catch {
        return null;
      } finally {
        inFlightPreloadMapRef.current.delete(audioUrl);
      }
    })();

    inFlightPreloadMapRef.current.set(audioUrl, promise);
    return promise;
  };

  const preloadUpcomingEveryAyahs = (currentIdx: number) => {
    const ayahs = activeAyahsRef.current;
    if (!ayahs || ayahs.length === 0) return;

    const indicesToWarm: number[] = [];
    if (currentIdx + 1 < ayahs.length) indicesToWarm.push(currentIdx + 1);
    if (currentIdx + 2 < ayahs.length) indicesToWarm.push(currentIdx + 2);
    if (currentIdx === ayahs.length - 1 && currentSequenceRepeatRef.current < sequenceRepeatCountRef.current) {
      indicesToWarm.push(0);
    }

    for (const idx of indicesToWarm) {
      const target = ayahs[idx];
      if (!target) continue;
      getAudioSrc(target.surah.number, target.numberInSurah)
        .then((url) => {
          if (url) void ensurePreloadedEveryAyahBlob(url);
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    playingTaskIdRef.current = playingTaskId;
  }, [playingTaskId]);

  useEffect(() => {
    activeAyahsRef.current = activeAyahs;
  }, [activeAyahs]);

  useEffect(() => {
    playingAyahIndexRef.current = playingAyahIndex;
  }, [playingAyahIndex]);

  useEffect(() => {
    currentSpeedRef.current = parseFloat(currentSpeed) || 1.0;
  }, [currentSpeed]);

  useEffect(() => {
    currentQariRef.current = currentQari;
  }, [currentQari]);

  useEffect(() => {
    const requestWakeLock = async () => {
      if (isPlaying && 'wakeLock' in navigator) {
        try {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        } catch (err) {
          console.warn('Screen Wake Lock request failed:', err);
        }
      }
    };
    const releaseWakeLock = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        } catch (err) {
          console.warn('Screen Wake Lock release failed:', err);
        }
      }
    };
    if (isPlaying) requestWakeLock();
    else releaseWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isPlaying) requestWakeLock();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      releaseWakeLock();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isPlaying]);

  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    }
  }, [isPlaying]);

  // One-time cleanup: purge any opaque 403 responses from cdn.goldenquran.org cached prior to no-referrer fix
  useEffect(() => {
    const safeCaches = getSafeCaches();
    if (!safeCaches) return;
    if (getSafeLocalStorage().getItem('gq_audio_cache_cleaned_v1') === '1') return;
    safeCaches.open('quran-audio-v1').then(async (cache) => {
      const keys = await cache.keys();
      await Promise.all(
        keys
          .filter((req) => req.url.includes('cdn.goldenquran.org'))
          .map((req) => cache.delete(req))
      );
      getSafeLocalStorage().setItem('gq_audio_cache_cleaned_v1', '1');
    }).catch(() => {});
  }, []);

  const resetSurahSegmentState = () => {
    currentSegmentRef.current = null;
    surahRunRef.current = null;
    pendingSeekTargetRef.current = null;
    seekFloorSecRef.current = null;
    seamlessSyncedIndexRef.current = null;
    if (loadedSurahSourceRef.current?.blobUrl) {
      try { URL.revokeObjectURL(loadedSurahSourceRef.current.blobUrl); } catch {}
    }
    loadedSurahSourceRef.current = null;
  };

  const updateMediaSessionForAyah = (ayah: AyahInfo, qariId: string) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = 'playing';
      if (typeof MediaMetadata === 'function') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `آية ${ayah.numberInSurah} - سورة ${ayah.surah.name}`,
          artist: getReciterName(qariId),
          album: 'خطة حفظ القرآن',
          artwork: getMediaSessionArtwork(),
        });
      }

      const safeSetHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {}
      };

      safeSetHandler('play', () => {
        if (audioRef.current) {
          applyPlaybackRate(audioRef.current);
          audioRef.current.play().then(() => {
            applyPlaybackRate(audioRef.current);
            setIsPlaying(true);
            const activeAyah = activeAyahsRef.current[playingAyahIndexRef.current];
            if (activeAyah) {
              updateMediaSessionForAyah(activeAyah, currentQariRef.current);
            }
          }).catch(console.error);
        }
      });
      safeSetHandler('pause', () => {
        if (audioRef.current) {
          audioRef.current.pause();
          setIsPlaying(false);
        }
      });
      safeSetHandler('nexttrack', nextAyah);
      safeSetHandler('previoustrack', prevAyah);
    } catch {}
  };

  const clearMediaSession = () => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.metadata = null;
    } catch {}
  };

  /**
   * Core sample-accurate playback clock synchronizer.
   * Driven at 60fps (~16ms) via requestAnimationFrame while visible,
   * and ALSO invoked by HTMLAudioElement timeupdate for background/locked-screen reliability.
   * Automatically stays 100% locked to playbackRate (1.0x – 2.0x) because audio.currentTime
   * advances in exact proportion to playbackRate.
   */
  const syncPlaybackClock = () => {
    const audio = audioRef.current;
    if (!audio || audio.paused || audio.seeking || audio.readyState < 2) return;
    if (audio.src && audio.src.startsWith('data:audio/wav')) return;

    applyPlaybackRate(audio);

    // Wait for an explicit seek to land before comparing currentTime against timestamps
    if (pendingSeekTargetRef.current !== null) {
      if (Math.abs(audio.currentTime - pendingSeekTargetRef.current) <= 0.45) {
        pendingSeekTargetRef.current = null;
      } else {
        return;
      }
    }

    const seg = currentSegmentRef.current;
    const run = surahRunRef.current;

    // -------------------------------------------------------------------------
    // Mode 1: Official Hadr (Surah MP3 + Latency-Compensated Timestamp Lookup)
    // -------------------------------------------------------------------------
    if (seg) {
      const reciterLag = HADR_RECITER_TIMING_LAG_SEC[seg.reciterId] ?? 0.1;
      const latencyComp = reciterLag + AUDIO_OUTPUT_LATENCY_SEC * (currentSpeedRef.current || 1.0);
      let t = Math.max(0, audio.currentTime - latencyComp);

      // Prevent brief backward highlight flicker immediately after seeking to an ayah start
      if (seekFloorSecRef.current !== null) {
        if (t >= seekFloorSecRef.current) {
          seekFloorSecRef.current = null;
        } else {
          t = seekFloorSecRef.current;
        }
      }

      // Subcase A: Single-ayah repeat mode (ayahRepeatCount > 1)
      if (ayahRepeatCountRef.current > 1 || !run) {
        const effectiveEnd = seg.endSec !== null ? seg.endSec : seg.nominalEndSec;
        const segDur = Math.max(0.05, effectiveEnd - seg.startSec);
        updateAudioProgressThrottled(((t - seg.startSec) / segDur) * 100);

        if (seg.endSec !== null && !seg.endedFired && t >= seg.endSec) {
          if (currentAyahRepeatRef.current < ayahRepeatCountRef.current) {
            setCurrentAyahRepeat(prev => prev + 1);
            pendingSeekTargetRef.current = seg.startSec;
            seekFloorSecRef.current = seg.startSec;
            try {
              audio.currentTime = seg.startSec;
            } catch {}
            updateAudioProgressThrottled(0, true);
          } else {
            seg.endedFired = true;
            handleAudioEndedRef.current();
          }
        }
        return;
      }

      // Subcase B: Continuous zero-drift playback across a contiguous surah run
      if (run.runEndSec !== null && !run.boundaryHandled && t >= run.runEndSec) {
        run.boundaryHandled = true;
        seg.endedFired = true;
        updateAudioProgressThrottled(100, true);

        const ayahs = activeAyahsRef.current;
        if (run.runEndIdx < ayahs.length - 1) {
          // More ayahs follow (next surah or next non-contiguous range)
          const nextIdx = run.runEndIdx + 1;
          seamlessSyncedIndexRef.current = null;
          playingAyahIndexRef.current = nextIdx;
          setPlayingAyahIndex(nextIdx);
        } else {
          // Reached exact end of the final ayah in the task/hizb
          playingAyahIndexRef.current = run.runEndIdx;
          audio.pause();
          handleAudioEndedRef.current();
        }
        return;
      }

      // Direct timestamp -> exact ayah lookup (zero drift at 1.0x, 1.5x, 2.0x!)
      const ayahs = activeAyahsRef.current;
      let matchedIdx = run.runStartIdx;
      while (matchedIdx < run.runEndIdx) {
        const aNum = ayahs[matchedIdx]?.numberInSurah;
        if (!aNum) break;
        const aEnd = run.ends[aNum - 1];
        if (typeof aEnd === 'number' && t >= aEnd) {
          matchedIdx++;
        } else {
          break;
        }
      }

      const matchedAyah = ayahs[matchedIdx];
      if (!matchedAyah) return;

      const matchedSeg = getSegmentFromSurahEnds(run.ends, matchedAyah.numberInSurah);
      if (matchedIdx !== playingAyahIndexRef.current) {
        playingAyahIndexRef.current = matchedIdx;
        if (matchedSeg) {
          currentSegmentRef.current = {
            reciterId: run.reciterId,
            surah: run.surah,
            ayah: matchedAyah.numberInSurah,
            startSec: matchedSeg.startSec,
            endSec: matchedSeg.endSec,
            nominalEndSec: matchedSeg.nominalEndSec,
            surahUrl: run.surahUrl,
            endedFired: false,
          };
        }
        // Mark this index change as clock-driven so useEffect does not seek or reload audio
        seamlessSyncedIndexRef.current = matchedIdx;
        setPlayingAyahIndex(matchedIdx);
        updateMediaSessionForAyah(matchedAyah, run.activeQariId);
      }

      if (matchedSeg) {
        const effectiveEnd =
          matchedSeg.endSec !== null
            ? matchedSeg.endSec
            : isFinite(audio.duration) && audio.duration > matchedSeg.startSec
            ? Math.max(matchedSeg.nominalEndSec, audio.duration - latencyComp)
            : matchedSeg.nominalEndSec;
        const segDur = Math.max(0.05, effectiveEnd - matchedSeg.startSec);
        updateAudioProgressThrottled(((t - matchedSeg.startSec) / segDur) * 100);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // Mode 2: Per-Ayah MP3 (EveryAyah Murattal) — 60fps smooth progress sync
    // -------------------------------------------------------------------------
    if (isFinite(audio.duration) && audio.duration > 0) {
      updateAudioProgressThrottled((audio.currentTime / audio.duration) * 100);
    }
  };

  syncPlaybackClockRef.current = syncPlaybackClock;

  const handleTimeUpdate = () => {
    syncPlaybackClockRef.current();
  };

  const handleAudioEnded = () => {
    const audio = audioRef.current;
    if (audio?.src && audio.src.startsWith('data:audio/wav')) {
      return; // Ignore ended event for silent unlock audio
    }

    const ayahs = activeAyahsRef.current;
    if (!ayahs || ayahs.length === 0) return;

    // Idempotency guard: prevent duplicate ended/error events from skipping an ayah
    const currentReqId = activeAyahRequestIdRef.current;
    if (endedHandledRequestIdRef.current === currentReqId) {
      return;
    }

    if (currentAyahRepeatRef.current < ayahRepeatCountRef.current) {
      setCurrentAyahRepeat(prev => prev + 1);
      if (audio) {
        const seg = currentSegmentRef.current;
        if (seg) {
          seg.endedFired = false;
          pendingSeekTargetRef.current = seg.startSec;
          seekFloorSecRef.current = seg.startSec;
          audio.currentTime = seg.startSec;
        } else {
          pendingSeekTargetRef.current = 0;
          seekFloorSecRef.current = null;
          audio.currentTime = 0;
        }
        applyPlaybackRate(audio);
        audio.play().then(() => {
          applyPlaybackRate(audio);
          setIsPlaying(true);
        }).catch(() => {});
      }
      return;
    }

    // Lock this request ID so a second ended/error callback cannot double-advance
    endedHandledRequestIdRef.current = currentReqId;
    setCurrentAyahRepeat(1);

    const currIdx = playingAyahIndexRef.current;

    if (currIdx < ayahs.length - 1) {
      const nextIdx = currIdx + 1;
      seamlessSyncedIndexRef.current = null;
      playingAyahIndexRef.current = nextIdx;
      setPlayingAyahIndex(nextIdx);
    } else {
      if (currentSequenceRepeatRef.current < sequenceRepeatCountRef.current) {
        setCurrentSequenceRepeat(prev => prev + 1);
        if (surahRunRef.current) {
          surahRunRef.current.boundaryHandled = false;
        }
        if (currIdx === 0 && audio) {
          // Single-ayah sequence repeat: index stays 0, so seek directly
          endedHandledRequestIdRef.current = -1;
          const seg = currentSegmentRef.current;
          if (seg) {
            seg.endedFired = false;
            pendingSeekTargetRef.current = seg.startSec;
            seekFloorSecRef.current = seg.startSec;
            audio.currentTime = seg.startSec;
          } else {
            pendingSeekTargetRef.current = 0;
            seekFloorSecRef.current = null;
            audio.currentTime = 0;
          }
          applyPlaybackRate(audio);
          audio.play().then(() => {
            applyPlaybackRate(audio);
            setIsPlaying(true);
          }).catch(() => {});
        } else {
          seamlessSyncedIndexRef.current = null;
          playingAyahIndexRef.current = 0;
          setPlayingAyahIndex(0);
        }
      } else {
        // Stop cleanly at exact task/hizb boundary
        if (audio) {
          audio.pause();
        }
        resetSurahSegmentState();
        clearPreloadedBlobs();
        setIsPlaying(false);
        setPlayingTaskId(null);
        activeAyahsRef.current = [];
        setActiveAyahs([]);
        playingAyahIndexRef.current = 0;
        setPlayingAyahIndex(0);
        clearMediaSession();
        updateAudioProgressThrottled(0, true);
      }
    }
  };

  handleAudioEndedRef.current = handleAudioEnded;

  // 60fps requestAnimationFrame loop while playing for zero-lag highlight & progress sync at any speed (1.0x – 2.0x)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    const tick = () => {
      syncPlaybackClockRef.current();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying]);

  useEffect(() => {
    // If playingAyahIndex was already updated seamlessly by the live Hadr clock, do NOT seek/reload audio!
    if (seamlessSyncedIndexRef.current !== null && seamlessSyncedIndexRef.current === playingAyahIndex) {
      seamlessSyncedIndexRef.current = null;
      return;
    }

    if (activeAyahs.length > 0 && playingAyahIndex < activeAyahs.length) {
      loadAndPlayAudio(activeAyahs[playingAyahIndex], playingAyahIndex);
    } else if (activeAyahs.length > 0 && playingAyahIndex >= activeAyahs.length) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      resetSurahSegmentState();
      clearPreloadedBlobs();
      setIsPlaying(false);
      setPlayingTaskId(null);
      activeAyahsRef.current = [];
      setActiveAyahs([]);
      playingAyahIndexRef.current = 0;
      setPlayingAyahIndex(0);
      updateAudioProgressThrottled(0, true);
    }
  }, [playingAyahIndex, activeAyahs]);

  const fallbackToMinshawyAyah = (ayah: AyahInfo, thisRequestId: number) => {
    const audio = audioRef.current;
    if (!audio || thisRequestId !== activeAyahRequestIdRef.current) return;
    resetSurahSegmentState();
    audio.onerror = null;
    const fallbackUrl = `https://everyayah.com/data/Minshawy_Murattal_128kbps/${String(ayah.surah.number).padStart(3, '0')}${String(ayah.numberInSurah).padStart(3, '0')}.mp3`;
    audio.src = fallbackUrl;
    audio.load();
    applyPlaybackRate(audio);
    audio.play().then(() => {
      if (thisRequestId === activeAyahRequestIdRef.current) {
        applyPlaybackRate(audio);
        setIsLoadingAudio(false);
        setIsPlaying(true);
        updateMediaSessionForAyah(ayah, 'Minshawy_Murattal_128kbps');
      }
    }).catch(() => {
      if (thisRequestId === activeAyahRequestIdRef.current) handleAudioEndedRef.current();
    });
  };

  const buildContiguousSurahRun = (
    ayahs: AyahInfo[],
    ayahIdx: number,
    reciterId: number,
    surah: number,
    surahUrl: string,
    ends: number[],
    activeQariId: string
  ): ActiveSurahRunState => {
    let runStartIdx = ayahIdx;
    while (
      runStartIdx > 0 &&
      ayahs[runStartIdx - 1].surah.number === surah &&
      ayahs[runStartIdx - 1].numberInSurah === ayahs[runStartIdx].numberInSurah - 1
    ) {
      runStartIdx--;
    }

    let runEndIdx = ayahIdx;
    while (
      runEndIdx < ayahs.length - 1 &&
      ayahs[runEndIdx + 1].surah.number === surah &&
      ayahs[runEndIdx + 1].numberInSurah === ayahs[runEndIdx].numberInSurah + 1
    ) {
      runEndIdx++;
    }

    const lastAyahInRun = ayahs[runEndIdx];
    const lastSeg = lastAyahInRun ? getSegmentFromSurahEnds(ends, lastAyahInRun.numberInSurah) : null;

    return {
      reciterId,
      surah,
      surahUrl,
      ends,
      runStartIdx,
      runEndIdx,
      // null when ending on the final ayah of the surah so the last syllable finishes naturally to EOF
      runEndSec: lastSeg ? lastSeg.endSec : null,
      activeQariId,
      boundaryHandled: false,
    };
  };

  const loadAndPlayAudio = async (ayah: AyahInfo, ayahIdx: number) => {
    const thisRequestId = ++activeAyahRequestIdRef.current;
    endedHandledRequestIdRef.current = -1;
    updateAudioProgressThrottled(0, true);

    const activeQariId = normalizeSavedQari(getSafeLocalStorage().getItem('quran_qari'));
    const reciterMeta = getReciterById(activeQariId);
    const audio = audioRef.current;
    if (!audio) return;

    const speed = parseFloat(getSafeLocalStorage().getItem('quran_speed') || '1.0') || 1.0;
    currentSpeedRef.current = speed;

    // =========================================================================
    // Mode 1: Official Hadr Surah MP3 + Exact End-Timestamp Sync (Golden Quran)
    // =========================================================================
    if (reciterMeta?.source === 'goldenquran_timing' && reciterMeta.goldenQuranId) {
      const surahUrl = getGoldenQuranSurahAudioUrl(reciterMeta.goldenQuranId, ayah.surah.number);
      const isSameSurahLoaded =
        loadedSurahSourceRef.current?.surahUrl === surahUrl &&
        audio.src &&
        !audio.src.startsWith('data:audio/wav') &&
        audio.readyState >= 1;

      if (!isSameSurahLoaded) {
        setIsLoadingAudio(true);
      }

      let surahEnds: number[] | null = null;
      try {
        surahEnds = await getGoldenQuranSurahEnds(reciterMeta.goldenQuranId, ayah.surah.number);
      } catch {
        if (thisRequestId !== activeAyahRequestIdRef.current) return;
        if (!navigator.onLine) {
          setNetworkErrorNotification("تنبيه: لا يوجد اتصال بالإنترنت والمقطع الصوتي غير منزّل مسبقاً. يرجى الاتصال بالشبكة لتشغيل الصوت، أو تنزيل المقرئ من صفحة الإعدادات للاستماع لاحقاً بدون إنترنت.");
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setPlayingTaskId(null);
          return;
        }
        fallbackToMinshawyAyah(ayah, thisRequestId);
        return;
      }

      if (thisRequestId !== activeAyahRequestIdRef.current) return;

      const segment = surahEnds ? getSegmentFromSurahEnds(surahEnds, ayah.numberInSurah) : null;
      if (!surahEnds || !segment) {
        fallbackToMinshawyAyah(ayah, thisRequestId);
        return;
      }

      const surahRun = buildContiguousSurahRun(
        activeAyahsRef.current,
        ayahIdx,
        reciterMeta.goldenQuranId,
        ayah.surah.number,
        surahUrl,
        surahEnds,
        activeQariId
      );

      // Fast path: Same surah MP3 is already loaded (explicit jump, prev/next, or repeat)
      if (isSameSurahLoaded) {
        surahRunRef.current = surahRun;
        currentSegmentRef.current = {
          reciterId: reciterMeta.goldenQuranId,
          surah: ayah.surah.number,
          ayah: ayah.numberInSurah,
          startSec: segment.startSec,
          endSec: segment.endSec,
          nominalEndSec: segment.nominalEndSec,
          surahUrl,
          endedFired: false,
        };

        pendingSeekTargetRef.current = segment.startSec;
        seekFloorSecRef.current = segment.startSec;
        try {
          audio.currentTime = segment.startSec;
        } catch {}

        applyPlaybackRate(audio);
        if (audio.paused) {
          audio.play().then(() => {
            if (thisRequestId !== activeAyahRequestIdRef.current) return;
            applyPlaybackRate(audio);
            setIsLoadingAudio(false);
            setIsPlaying(true);
            updateMediaSessionForAyah(ayah, activeQariId);
          }).catch((e) => {
            if (thisRequestId !== activeAyahRequestIdRef.current) return;
            if (e.name === 'AbortError') return;
            if (e.name !== 'NotAllowedError') {
              fallbackToMinshawyAyah(ayah, thisRequestId);
            } else {
              setIsLoadingAudio(false);
              setIsPlaying(false);
            }
          });
        } else {
          setIsLoadingAudio(false);
          setIsPlaying(true);
          updateMediaSessionForAyah(ayah, activeQariId);
        }
        return;
      }

      // Different surah (or initial load): check CacheStorage first, otherwise stream via HTTP Range
      let isAudioCached = false;
      let audioBlobUrl: string | null = null;
      const safeCaches = getSafeCaches();
      if (safeCaches) {
        try {
          const audioCache = await safeCaches.open('quran-audio-v1');
          const cachedRes = await audioCache.match(surahUrl);
          if (cachedRes) {
            if (cachedRes.type !== 'opaque' && cachedRes.ok) {
              const blob = await cachedRes.blob();
              if (blob && blob.size >= 1024) {
                isAudioCached = true;
                audioBlobUrl = URL.createObjectURL(blob);
              } else if (navigator.onLine) {
                await audioCache.delete(surahUrl).catch(() => {});
              }
            } else if (cachedRes.type === 'opaque') {
              // Served offline via Service Worker runtimeCaching route for cdn.goldenquran.org
              isAudioCached = true;
            }
          }
        } catch {}
      }

      if (thisRequestId !== activeAyahRequestIdRef.current) {
        if (audioBlobUrl) {
          try { URL.revokeObjectURL(audioBlobUrl); } catch {}
        }
        return;
      }

      if (!isAudioCached && !navigator.onLine) {
        setNetworkErrorNotification("تنبيه: لا يوجد اتصال بالإنترنت والمقطع الصوتي غير منزّل مسبقاً. يرجى الاتصال بالشبكة لتشغيل الصوت، أو تنزيل المقرئ من صفحة الإعدادات للاستماع لاحقاً بدون إنترنت.");
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setPlayingTaskId(null);
        return;
      }

      if (loadedSurahSourceRef.current?.blobUrl) {
        try { URL.revokeObjectURL(loadedSurahSourceRef.current.blobUrl); } catch {}
      }

      const effectiveSrc = audioBlobUrl || surahUrl;
      loadedSurahSourceRef.current = { surahUrl, blobUrl: audioBlobUrl };
      surahRunRef.current = surahRun;
      currentSegmentRef.current = {
        reciterId: reciterMeta.goldenQuranId,
        surah: ayah.surah.number,
        ayah: ayah.numberInSurah,
        startSec: segment.startSec,
        endSec: segment.endSec,
        nominalEndSec: segment.nominalEndSec,
        surahUrl,
        endedFired: false,
      };

      audio.onerror = () => {
        if (thisRequestId !== activeAyahRequestIdRef.current) return;
        if (!navigator.onLine) {
          setNetworkErrorNotification("تنبيه: تعذر تشغيل الصوت بسبب انقطاع الاتصال بالشبكة. يرجى الاتصال بالإنترنت أو تنزيل المقرئ مسبقاً من الإعدادات.");
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setPlayingTaskId(null);
          return;
        }
        fallbackToMinshawyAyah(ayah, thisRequestId);
      };

      const startPlaybackAtSegment = () => {
        if (thisRequestId !== activeAyahRequestIdRef.current) return;
        pendingSeekTargetRef.current = segment.startSec;
        seekFloorSecRef.current = segment.startSec;
        try {
          if (segment.startSec > 0) {
            audio.currentTime = segment.startSec;
          }
        } catch {}
        applyPlaybackRate(audio);
        audio.play().then(() => {
          if (thisRequestId !== activeAyahRequestIdRef.current) return;
          // Ensure seek stuck on mobile browsers that ignore seeks prior to play()
          if (segment.startSec > 0 && Math.abs(audio.currentTime - segment.startSec) > 0.5) {
            pendingSeekTargetRef.current = segment.startSec;
            seekFloorSecRef.current = segment.startSec;
            try { audio.currentTime = segment.startSec; } catch {}
          } else {
            pendingSeekTargetRef.current = null;
          }
          applyPlaybackRate(audio);
          setIsLoadingAudio(false);
          setIsPlaying(true);
          updateMediaSessionForAyah(ayah, activeQariId);
        }).catch((e) => {
          if (thisRequestId !== activeAyahRequestIdRef.current) return;
          if (e.name === 'AbortError') return;
          if (!navigator.onLine) {
            setNetworkErrorNotification("تنبيه: تعذر تشغيل الصوت بسبب انقطاع الشبكة. يرجى الاتصال بالإنترنت أو تنزيل المقرئ من الإعدادات.");
            setIsLoadingAudio(false);
            setIsPlaying(false);
            setPlayingTaskId(null);
            return;
          }
          if (e.name !== 'NotAllowedError') {
            fallbackToMinshawyAyah(ayah, thisRequestId);
          } else {
            setIsLoadingAudio(false);
            setIsPlaying(false);
          }
        });
      };

      audio.src = effectiveSrc;
      audio.load();

      if (audio.readyState >= 1) {
        startPlaybackAtSegment();
      } else {
        const onMeta = () => {
          audio.removeEventListener('loadedmetadata', onMeta);
          startPlaybackAtSegment();
        };
        audio.addEventListener('loadedmetadata', onMeta, { once: true });
      }
      return;
    }

    // =========================================================================
    // Mode 2: Per-Ayah MP3 files (EveryAyah Murattal) + Zero-Gap RAM Preloading
    // =========================================================================
    resetSurahSegmentState();

    // Immediately warm the next 2 ayahs in parallel so transitions take <10ms even at 2x speed
    preloadUpcomingEveryAyahs(ayahIdx);

    const audioUrl = await getAudioSrc(ayah.surah.number, ayah.numberInSurah);
    if (thisRequestId !== activeAyahRequestIdRef.current) return;

    const alreadyInRam = preloadedBlobMapRef.current.has(audioUrl);
    if (!alreadyInRam) {
      setIsLoadingAudio(true);
    }

    const preloadedBlobUrl = await ensurePreloadedEveryAyahBlob(audioUrl);
    if (thisRequestId !== activeAyahRequestIdRef.current) return;

    if (!preloadedBlobUrl && !navigator.onLine) {
      setNetworkErrorNotification("تنبيه: لا يوجد اتصال بالإنترنت والمقطع الصوتي غير منزّل مسبقاً. يرجى الاتصال بالشبكة لتشغيل الصوت، أو تنزيل المقرئ من صفحة الإعدادات للاستماع لاحقاً بدون إنترنت.");
      setIsLoadingAudio(false);
      setIsPlaying(false);
      setPlayingTaskId(null);
      return;
    }

    let triedDirectFallback = !preloadedBlobUrl;

    const playDirectNetworkFallback = () => {
      if (thisRequestId !== activeAyahRequestIdRef.current) return;
      // Only evict cached entry if online AND the audio element reports an actual decode/format error
      const badBlob = preloadedBlobMapRef.current.get(audioUrl);
      if (badBlob) {
        preloadedBlobMapRef.current.delete(audioUrl);
        try { URL.revokeObjectURL(badBlob); } catch {}
      }
      const mediaErrCode = audio.error?.code;
      const isCorruptMedia =
        mediaErrCode === 3 /* MEDIA_ERR_DECODE */ ||
        mediaErrCode === 4 /* MEDIA_ERR_SRC_NOT_SUPPORTED */;
      if (navigator.onLine && isCorruptMedia) {
        const safeCaches = getSafeCaches();
        if (safeCaches) {
          safeCaches.open('quran-audio-v1').then(c => c.delete(audioUrl)).catch(() => {});
        }
      }
      triedDirectFallback = true;
      audio.src = audioUrl;
      audio.load();
      applyPlaybackRate(audio);
      audio.play().then(() => {
        if (thisRequestId !== activeAyahRequestIdRef.current) return;
        applyPlaybackRate(audio);
        setIsLoadingAudio(false);
        setIsPlaying(true);
        updateMediaSessionForAyah(ayah, activeQariId);
      }).catch((err) => {
        if (thisRequestId !== activeAyahRequestIdRef.current) return;
        if (err.name === 'AbortError') return;
        if (err.name === 'NotAllowedError') {
          setIsLoadingAudio(false);
          setIsPlaying(false);
        }
      });
    };

    audio.onerror = () => {
      if (thisRequestId !== activeAyahRequestIdRef.current) return;
      if (!navigator.onLine) {
        setNetworkErrorNotification("تنبيه: تعذر تشغيل الصوت بسبب انقطاع الاتصال بالشبكة. يرجى الاتصال بالإنترنت أو تنزيل المقرئ مسبقاً من الإعدادات.");
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setPlayingTaskId(null);
        return;
      }
      // First retry with direct network URL if blob failed (never skip the ayah!)
      if (!triedDirectFallback) {
        playDirectNetworkFallback();
        return;
      }
      const qariNow = normalizeSavedQari(getSafeLocalStorage().getItem('quran_qari'));
      if (qariNow !== 'Minshawy_Murattal_128kbps') {
        fallbackToMinshawyAyah(ayah, thisRequestId);
      } else {
        // Retry once after a short delay instead of silently skipping an ayah
        window.setTimeout(() => {
          if (thisRequestId !== activeAyahRequestIdRef.current) return;
          audio.src = audioUrl;
          audio.load();
          applyPlaybackRate(audio);
          audio.play().then(() => {
            if (thisRequestId !== activeAyahRequestIdRef.current) return;
            applyPlaybackRate(audio);
            setIsLoadingAudio(false);
            setIsPlaying(true);
            updateMediaSessionForAyah(ayah, activeQariId);
          }).catch(() => {
            if (thisRequestId === activeAyahRequestIdRef.current) {
              setIsLoadingAudio(false);
              setIsPlaying(false);
            }
          });
        }, 450);
      }
    };

    const effectiveSrc = preloadedBlobUrl || audioUrl;
    if (audio.src !== effectiveSrc) {
      audio.src = effectiveSrc;
      audio.load();
    } else {
      audio.currentTime = 0;
    }

    applyPlaybackRate(audio);

    audio.play().then(() => {
      if (thisRequestId !== activeAyahRequestIdRef.current) return;
      applyPlaybackRate(audio);
      setIsLoadingAudio(false);
      setIsPlaying(true);
      updateMediaSessionForAyah(ayah, activeQariId);
    }).catch(e => {
      if (thisRequestId !== activeAyahRequestIdRef.current) return;
      // AbortError happens transiently when audio.load() interrupts play() — retry on canplay instead of skipping!
      if (e.name === 'AbortError') {
        const onReadyRetry = () => {
          audio.removeEventListener('canplay', onReadyRetry);
          if (thisRequestId !== activeAyahRequestIdRef.current) return;
          applyPlaybackRate(audio);
          audio.play().then(() => {
            if (thisRequestId !== activeAyahRequestIdRef.current) return;
            applyPlaybackRate(audio);
            setIsLoadingAudio(false);
            setIsPlaying(true);
            updateMediaSessionForAyah(ayah, activeQariId);
          }).catch(() => {});
        };
        audio.addEventListener('canplay', onReadyRetry, { once: true });
        return;
      }
      if (!navigator.onLine) {
        setNetworkErrorNotification("تنبيه: تعذر تشغيل الصوت بسبب انقطاع الشبكة. يرجى الاتصال بالإنترنت أو تنزيل المقرئ من الإعدادات.");
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setPlayingTaskId(null);
        return;
      }
      if (e.name === 'NotAllowedError') {
        setIsLoadingAudio(false);
        setIsPlaying(false);
        return;
      }
      if (!triedDirectFallback) {
        playDirectNetworkFallback();
      }
    });
  };

  const playSingleAyah = async (e: React.MouseEvent<HTMLButtonElement | HTMLDivElement> | null, ayah: AyahInfo) => {
    if (e) e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    }

    resetSurahSegmentState();
    const SILENT_AUDIO_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAAA';
    audio.src = SILENT_AUDIO_URI;
    try {
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {});
      }
    } catch {}

    setPlayingTaskId(`single-ayah-${ayah.surah.number}-${ayah.numberInSurah}`);
    setIsLoadingAudio(true);
    setAyahRepeatCount(1);
    setSequenceRepeatCount(1);
    setCurrentAyahRepeat(1);
    setCurrentSequenceRepeat(1);
    playingAyahIndexRef.current = 0;
    setPlayingAyahIndex(0);
    activeAyahsRef.current = [ayah];
    setActiveAyahs([ayah]);
  };

  const playCustomSequence = async (ranges: {surah: number, start: number, end: number}[], ayahRepeat: number, sequenceRepeat: number) => {
    if (audioRef.current && isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    }

    resetSurahSegmentState();
    const SILENT_AUDIO_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAAA';
    if (audioRef.current) {
      audioRef.current.src = SILENT_AUDIO_URI;
      audioRef.current.play().catch(() => {});
    }

    setPlayingTaskId('custom-sequence');
    setIsLoadingAudio(true);

    setAyahRepeatCount(ayahRepeat);
    setSequenceRepeatCount(sequenceRepeat);
    setCurrentAyahRepeat(1);
    setCurrentSequenceRepeat(1);

    const pages = new Set<number>();
    for (const r of ranges) {
      const meta = SURAH_METADATAList[r.surah - 1];
      if (meta) {
        for (let p = meta.startPage; p <= meta.endPage; p++) {
          pages.add(p);
        }
      }
    }

    const ayahs = await fetchActiveAyahsForTask(Array.from(pages), "");

    const finalAyahs = ayahs.filter(a => {
      return ranges.some(r => r.surah === a.surah.number && a.numberInSurah >= r.start && a.numberInSurah <= r.end);
    });

    if (finalAyahs.length > 0) {
      playingAyahIndexRef.current = 0;
      setPlayingAyahIndex(0);
      activeAyahsRef.current = finalAyahs;
      setActiveAyahs(finalAyahs);
    } else {
      setIsLoadingAudio(false);
      setPlayingTaskId(null);
    }
  };

  const playPages = async (e: React.MouseEvent<HTMLButtonElement | HTMLDivElement> | null, task: Task, startAyahInfo?: {surah?: number, numberInSurah?: number, page?: number}) => {
    if (e) e.stopPropagation();
    if (!task.pages || task.pages.length === 0) return;

    const audio = audioRef.current;
    if (!audio) return;

    if (playingTaskId === task.id) {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        const speed = parseFloat(getSafeLocalStorage().getItem('quran_speed') || '1.0') || 1.0;
        currentSpeedRef.current = speed;
        applyPlaybackRate(audio);
        audio.play().then(() => {
          applyPlaybackRate(audio);
          setIsPlaying(true);
          const activeAyah = activeAyahsRef.current[playingAyahIndexRef.current];
          if (activeAyah) updateMediaSessionForAyah(activeAyah, currentQariRef.current);
        }).catch(err => console.error(err));
      }
      return;
    }

    resetSurahSegmentState();
    const SILENT_AUDIO_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAAA';
    audio.src = SILENT_AUDIO_URI;
    try {
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {});
      }
    } catch {}

    setPlayingTaskId(task.id);
    setIsLoadingAudio(true);
    setAyahRepeatCount(1);
    setSequenceRepeatCount(1);
    setCurrentAyahRepeat(1);
    setCurrentSequenceRepeat(1);

    const t = task as any;
    const ayahs = await fetchActiveAyahsForTask(task.pages, task.title, t.verseRanges);
    let finalAyahs = ayahs;
    if (t.selectedVerses && t.selectedVerses.length > 0) {
      finalAyahs = ayahs.filter(a =>
        t.selectedVerses.some((v: any) => v.surah === a.surah.number && v.ayah === a.numberInSurah)
      );
    } else if (t.verseRanges && t.verseRanges.length > 0) {
      finalAyahs = ayahs.filter(a => {
        return t.verseRanges.some((vr: any) => {
          const normalizeSurahName = (name: string) => {
            if (!name) return "";
            return name.replace("سُورَةُ ", "").replace("سورة ", "")
                       .replace(/[ً-ٟۖ-ۜ۟-۪ۨ-ۭ]/g, '')
                       .replace(/\u0670/g, 'ا')
                       .replace(/[أإآاٱ]/g, 'ا')
                       .replace(/[ةه]/g, 'ه')
                       .replace(/[ىي]/g, 'ي')
                       .replace(/ؤ/g, 'و')
                       .replace(/ئ/g, 'ي')
                       .replace(/ء/g, '').replace(/\uFEFF/g, '').trim();
          };
          const vrSurahStr = String(vr.surah);
          const isNumber = !isNaN(Number(vrSurahStr));
          if (isNumber) {
            return Number(vrSurahStr) === a.surah.number && a.numberInSurah >= vr.start && a.numberInSurah <= vr.end;
          } else {
            const vrSurahNorm = normalizeSurahName(vrSurahStr);
            const aSurahNorm = normalizeSurahName(a.surah.name);
            return (vrSurahNorm === aSurahNorm || vrSurahStr === String(a.surah.number)) && a.numberInSurah >= vr.start && a.numberInSurah <= vr.end;
          }
        });
      });
    }
    if (finalAyahs.length > 0) {
      let startIndex = 0;
      if (startAyahInfo) {
        let foundIdx = -1;
        if (startAyahInfo.surah !== undefined && startAyahInfo.numberInSurah !== undefined) {
          foundIdx = finalAyahs.findIndex(
            a => a.surah.number === startAyahInfo.surah && a.numberInSurah === startAyahInfo.numberInSurah
          );
        }
        if (foundIdx === -1 && startAyahInfo.page !== undefined) {
          foundIdx = finalAyahs.findIndex(a => a.page === startAyahInfo.page);
        }
        if (foundIdx !== -1) startIndex = foundIdx;
      }
      playingAyahIndexRef.current = startIndex;
      setPlayingAyahIndex(startIndex);
      activeAyahsRef.current = finalAyahs;
      setActiveAyahs(finalAyahs);
    } else {
      setIsLoadingAudio(false);
      setPlayingTaskId(null);
    }
  };

  const nextAyah = () => {
    const ayahs = activeAyahsRef.current;
    if (ayahs.length === 0) return;
    seamlessSyncedIndexRef.current = null;
    const curr = playingAyahIndexRef.current;
    const next = curr < ayahs.length - 1 ? curr + 1 : ayahs.length;
    playingAyahIndexRef.current = next;
    setPlayingAyahIndex(next);
  };

  const prevAyah = () => {
    const ayahs = activeAyahsRef.current;
    if (ayahs.length === 0) return;
    seamlessSyncedIndexRef.current = null;
    const next = Math.max(0, playingAyahIndexRef.current - 1);
    playingAyahIndexRef.current = next;
    setPlayingAyahIndex(next);
  };

  const restartFromBeginning = () => {
    const ayahs = activeAyahsRef.current;
    if (ayahs.length === 0) return;
    seamlessSyncedIndexRef.current = null;
    endedHandledRequestIdRef.current = -1;
    if (surahRunRef.current) {
      surahRunRef.current.boundaryHandled = false;
    }
    if (playingAyahIndexRef.current === 0) {
      if (audioRef.current) {
        const seg = currentSegmentRef.current;
        if (seg) {
          seg.endedFired = false;
          pendingSeekTargetRef.current = seg.startSec;
          seekFloorSecRef.current = seg.startSec;
          audioRef.current.currentTime = seg.startSec;
        } else {
          pendingSeekTargetRef.current = 0;
          seekFloorSecRef.current = null;
          audioRef.current.currentTime = 0;
        }
        applyPlaybackRate(audioRef.current);
        audioRef.current.play().then(() => {
          applyPlaybackRate(audioRef.current);
          setIsPlaying(true);
          const activeAyah = activeAyahsRef.current[playingAyahIndexRef.current];
          if (activeAyah) updateMediaSessionForAyah(activeAyah, currentQariRef.current);
        }).catch(console.error);
      }
    } else {
      playingAyahIndexRef.current = 0;
      setPlayingAyahIndex(0);
    }
  };

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        applyPlaybackRate(audioRef.current);
        audioRef.current.play().then(() => {
          applyPlaybackRate(audioRef.current);
          setIsPlaying(true);
          const activeAyah = activeAyahsRef.current[playingAyahIndexRef.current];
          if (activeAyah) updateMediaSessionForAyah(activeAyah, currentQariRef.current);
        }).catch(console.error);
      }
    }
  };

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    resetSurahSegmentState();
    clearPreloadedBlobs();
    setIsPlaying(false);
    setPlayingTaskId(null);
    activeAyahsRef.current = [];
    setActiveAyahs([]);
    playingAyahIndexRef.current = 0;
    setPlayingAyahIndex(0);
    setCurrentAyahRepeat(1);
    setCurrentSequenceRepeat(1);
    clearMediaSession();
    updateAudioProgressThrottled(0, true);
  };

  const updatePlaybackSettings = (qari?: string, speedStr?: string) => {
    if (speedStr) {
      getSafeLocalStorage().setItem('quran_speed', speedStr);
      setCurrentSpeed(speedStr);
      const speed = parseFloat(speedStr) || 1.0;
      currentSpeedRef.current = speed;
      applyPlaybackRate(audioRef.current);
    }
    if (qari) {
      const normalized = normalizeSavedQari(qari);
      getSafeLocalStorage().setItem('quran_qari', normalized);
      currentQariRef.current = normalized;
      setCurrentQari(normalized);

      // Immediately pause & invalidate any in-flight/ended event from the previous reciter
      ++activeAyahRequestIdRef.current;
      endedHandledRequestIdRef.current = -1;
      if (audioRef.current) {
        audioRef.current.onerror = null;
        audioRef.current.pause();
      }
      resetSurahSegmentState();
      clearPreloadedBlobs();

      const ayahs = activeAyahsRef.current;
      const idx = playingAyahIndexRef.current;
      if (playingTaskIdRef.current && ayahs.length > 0 && idx < ayahs.length) {
        loadAndPlayAudio(ayahs[idx], idx);
      }
    }
  };

  return (
    <AudioContext.Provider value={{ playingTaskId, isPlaying, isLoadingAudio, audioProgress, activeAyahs, playingAyahIndex, currentQari, currentSpeed, networkErrorNotification, setNetworkErrorNotification, playPages, playSingleAyah, playCustomSequence, stopAudio, togglePlay, updatePlaybackSettings, nextAyah, prevAyah, restartFromBeginning, ayahRepeatCount, sequenceRepeatCount, currentAyahRepeat, currentSequenceRepeat, setAyahRepeatCount, setSequenceRepeatCount }}>
      {children}
      {networkErrorNotification && (
        <div className="fixed bottom-20 left-4 right-4 z-[9999] max-w-md mx-auto bg-red-950/95 dark:bg-red-950/95 text-white p-4 rounded-2xl shadow-2xl border border-red-500/50 backdrop-blur-md flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4">
          <WifiOff className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-right text-xs leading-relaxed">
            <span className="font-black block mb-1 text-red-200">انقطاع الاتصال بالشبكة</span>
            <span className="text-gray-200 block text-[11px]">{networkErrorNotification}</span>
            <div className="mt-3 flex items-center justify-end gap-2">
              <a 
                href="/settings" 
                onClick={() => setNetworkErrorNotification(null)} 
                className="text-[11px] bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-xl font-bold transition-all"
              >
                تنزيل المقرئ من الإعدادات
              </a>
              <button 
                onClick={() => setNetworkErrorNotification(null)} 
                className="text-[11px] bg-white/10 hover:bg-white/20 text-gray-300 px-3 py-1.5 rounded-xl transition-all cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
      <audio 
        ref={audioRef}
        preload="auto"
        referrerPolicy="no-referrer"
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleAudioEnded}
        onSeeked={() => {
          pendingSeekTargetRef.current = null;
          syncPlaybackClockRef.current();
        }}
        onLoadedMetadata={() => {
          applyPlaybackRate(audioRef.current);
        }}
        onCanPlay={() => {
          setIsLoadingAudio(false);
          applyPlaybackRate(audioRef.current);
        }}
        onPlay={() => {
          applyPlaybackRate(audioRef.current);
        }}
        onPlaying={() => {
          setIsLoadingAudio(false);
          applyPlaybackRate(audioRef.current);
          if (audioRef.current?.src && !audioRef.current.src.startsWith('data:audio/wav')) {
            const activeAyah = activeAyahsRef.current[playingAyahIndexRef.current];
            if (activeAyah) {
              updateMediaSessionForAyah(activeAyah, currentQariRef.current);
            }
          }
        }}
        className="hidden" 
        playsInline
      />
    </AudioContext.Provider>
  );
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (!context) throw new Error('useAudio must be used within an AudioProvider');
  return context;
};
