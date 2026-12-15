import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Mic, X, Zap } from 'lucide-react';
import {
  MURATTAL_RECITERS,
  HADR_RECITERS,
  getReciterById,
  isHadrReciter,
  ReciterItem,
} from '../../utils/offlineDownloadManager';

interface ReciterPickerProps {
  value: string;
  onChange: (reciterId: string) => void;
  variant?: 'viewer' | 'compact' | 'full';
  className?: string;
  disabled?: boolean;
}

export const ReciterPicker: React.FC<ReciterPickerProps> = ({
  value,
  onChange,
  variant = 'compact',
  className = '',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const selectedReciter = getReciterById(value) || MURATTAL_RECITERS[0];
  const selectedIsHadr = isHadrReciter(selectedReciter.id);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelect = (reciter: ReciterItem, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(reciter.id);
    setIsOpen(false);
  };

  const openPicker = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!disabled) setIsOpen(true);
  };

  const renderTrigger = () => {
    if (variant === 'viewer') {
      return (
        <button
          type="button"
          disabled={disabled}
          onClick={openPicker}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100/70 dark:bg-amber-900/30 hover:bg-amber-200/80 dark:hover:bg-amber-900/50 border border-amber-300/60 dark:border-amber-700/40 text-[10px] font-bold text-amber-900 dark:text-amber-200 transition-colors cursor-pointer disabled:opacity-50 max-w-[138px] ${className}`}
          title="تبديل القارئ"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              selectedIsHadr ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
          />
          <span className="truncate">{selectedReciter.shortName}</span>
          <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
        </button>
      );
    }

    if (variant === 'compact') {
      return (
        <button
          type="button"
          disabled={disabled}
          onClick={openPicker}
          className={`inline-flex items-center justify-between gap-1 text-[10px] font-bold bg-white dark:bg-[#151515] hover:bg-amber-50/70 dark:hover:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/40 rounded-lg px-2 py-1 text-gray-800 dark:text-gray-200 transition-colors cursor-pointer disabled:opacity-50 max-w-[140px] ${className}`}
          title="تبديل القارئ"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              selectedIsHadr ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
          />
          <span className="truncate">{selectedReciter.shortName}</span>
          <ChevronDown className="w-3 h-3 shrink-0 text-amber-700/70 dark:text-amber-400/70" />
        </button>
      );
    }

    return (
      <button
        type="button"
        disabled={disabled}
        onClick={openPicker}
        className={`w-full flex items-center justify-between gap-2 bg-gray-50 dark:bg-white/5 hover:bg-amber-50/60 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2.5 text-right transition-colors cursor-pointer disabled:opacity-50 ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              selectedIsHadr
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {selectedIsHadr ? <Zap className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </span>
          <div className="min-w-0 text-right">
            <span className="block text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-100 truncate">
              {selectedReciter.name}
            </span>
            <span className="block text-[10px] text-gray-500 dark:text-gray-400">
              {selectedIsHadr ? 'قراءة الحدر (سريعة للمراجعة)' : 'تلاوة مرتلة • حفص عن عاصم'}
            </span>
          </div>
        </div>
        <ChevronDown className="w-4 h-4 shrink-0 text-gray-400 dark:text-gray-500" />
      </button>
    );
  };

  const renderSection = (
    title: string,
    subtitle: string,
    reciters: ReciterItem[],
    tone: 'emerald' | 'amber'
  ) => {
    const isAmber = tone === 'amber';
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-5 h-5 rounded-md flex items-center justify-center ${
                isAmber
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {isAmber ? <Zap className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
            </span>
            <span
              className={`text-xs font-extrabold ${
                isAmber
                  ? 'text-amber-900 dark:text-amber-300'
                  : 'text-emerald-900 dark:text-emerald-300'
              }`}
            >
              {title}
            </span>
          </div>
          <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400">
            {subtitle}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {reciters.map((q) => {
            const isSelected = q.id === selectedReciter.id;
            return (
              <button
                key={q.id}
                type="button"
                onClick={(e) => handleSelect(q, e)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                  isSelected
                    ? isAmber
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400/80 dark:border-amber-600/70 shadow-sm'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400/80 dark:border-emerald-600/70 shadow-sm'
                    : 'bg-white dark:bg-[#1E1E20] border-gray-100 dark:border-white/5 hover:border-amber-300/60 dark:hover:border-amber-700/50 hover:bg-amber-50/40 dark:hover:bg-white/5'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                    {q.name}
                  </div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                    {isAmber ? 'تلاوة حدر رسمية • حفص عن عاصم' : 'تلاوة مرتلة • حفص عن عاصم'}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? isAmber
                        ? 'bg-amber-600 text-white'
                        : 'bg-emerald-600 text-white'
                      : 'border border-gray-300 dark:border-white/15'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const modalContent =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            dir="rtl"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
            className="fixed inset-0 z-[10000] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-[#FDFBF7] dark:bg-[#161618] border-t sm:border border-amber-200/70 dark:border-amber-900/30 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
            >
              {/* Drag handle indicator on mobile */}
              <div className="sm:hidden flex justify-center pt-2.5 pb-1">
                <div className="w-10 h-1 rounded-full bg-amber-900/20 dark:bg-white/20" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-amber-200/50 dark:border-white/10">
                <div>
                  <h3 className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
                    اختيار القارئ
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    رواية حفص عن عاصم • تبديل فوري أثناء التلاوة
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(false);
                  }}
                  className="p-1.5 rounded-full bg-amber-900/5 dark:bg-white/10 hover:bg-amber-900/10 dark:hover:bg-white/20 text-gray-600 dark:text-gray-300 transition-colors cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Reciter Groups */}
              <div className="overflow-y-auto px-4 py-3.5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
                {renderSection(
                  'القراء المرتلون',
                  `${MURATTAL_RECITERS.length} قراء`,
                  MURATTAL_RECITERS,
                  'emerald'
                )}

                {HADR_RECITERS.length > 0 && (
                  <>
                    <div className="border-t border-amber-200/50 dark:border-white/10" />
                    {renderSection(
                      'قراء الحدر',
                      `${HADR_RECITERS.length} قراء • سريع للمراجعة`,
                      HADR_RECITERS,
                      'amber'
                    )}
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {renderTrigger()}
      {modalContent}
    </>
  );
};
