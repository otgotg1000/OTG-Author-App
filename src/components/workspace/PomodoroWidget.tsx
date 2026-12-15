import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { recordFocusMinutes } from '../../db/statsOperations';
import { formatTimerSeconds } from '../../utils/writingStats';

interface PomodoroWidgetProps {
  projectId: string;
}

type PomodoroMode = 'focus' | 'short_break' | 'long_break';

const MODE_CONFIG: Record<PomodoroMode, { label: string; minutes: number }> = {
  focus: { label: 'Focus', minutes: 25 },
  short_break: { label: 'Short Break', minutes: 5 },
  long_break: { label: 'Long Break', minutes: 15 },
};

function playSoftCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
  } catch {
    // Ignore audio context restrictions
  }
}

export function PomodoroWidget({ projectId }: PomodoroWidgetProps) {
  const [mode, setMode] = useState<PomodoroMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState(MODE_CONFIG.focus.minutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [completedNotice, setCompletedNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          playSoftCompletionChime();
          if (mode === 'focus') {
            recordFocusMinutes(projectId, MODE_CONFIG.focus.minutes).catch(() => {});
            setCompletedNotice('25-minute focus session complete.');
          } else {
            setCompletedNotice('Break finished.');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, mode, projectId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const switchMode = (nextMode: PomodoroMode) => {
    setIsRunning(false);
    setCompletedNotice(null);
    setMode(nextMode);
    setSecondsLeft(MODE_CONFIG[nextMode].minutes * 60);
  };

  const resetTimer = () => {
    setIsRunning(false);
    setCompletedNotice(null);
    setSecondsLeft(MODE_CONFIG[mode].minutes * 60);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-label={`Pomodoro timer ${formatTimerSeconds(secondsLeft)}`}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          isRunning
            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <Timer className="h-3.5 w-3.5 text-[var(--accent-warm)]" aria-hidden="true" />
        <span className="font-metrics">{formatTimerSeconds(secondsLeft)}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Pomodoro Writing Session Timer"
          className="absolute right-0 top-full z-40 mt-2 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 shadow-xl space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Writing Session Timer
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              {MODE_CONFIG[mode].label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
            {(Object.keys(MODE_CONFIG) as PomodoroMode[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => switchMode(key)}
                className={`rounded-md py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  mode === key
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {MODE_CONFIG[key].label}
              </button>
            ))}
          </div>

          <div className="py-2 text-center">
            <p className="font-metrics text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              {formatTimerSeconds(secondsLeft)}
            </p>
            {completedNotice && (
              <p className="mt-1 text-[11px] text-[var(--status-success)]">{completedNotice}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCompletedNotice(null);
                if (secondsLeft === 0) {
                  setSecondsLeft(MODE_CONFIG[mode].minutes * 60);
                }
                setIsRunning((r) => !r);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-2 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Reset timer"
              className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
