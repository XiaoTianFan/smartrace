import type { SVGProps } from 'react';

export type IconName = 'play' | 'pause' | 'reset' | 'fit' | 'plus' | 'minus' | 'close' | 'info' | 'download' | 'upload' | 'chevron' | 'save' | 'baseline' | 'tune';
export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    play: <path d="m7 4 12 8-12 8Z" fill="currentColor" stroke="none" />,
    pause: <><path d="M7 4v16M17 4v16" strokeWidth="3" /></>,
    reset: <><path d="M20 9a8 8 0 1 0 0 6M20 3v6h-6" /></>,
    fit: <><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /><path d="M9 9h6v6H9Z" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    info: <><path d="M4 3h16v18H4ZM12 10v7M9 17h6" /><path d="M12 6h.01" strokeWidth="3" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
    save: <><path d="M4 3h13l3 3v15H4ZM8 3v6h8V3M8 21v-8h8v8" /></>,
    baseline: <><path d="M3 18 9 8l5 5 7-9M3 21h18" /></>,
    tune:<><path d="M4 6h5m5 0h6M4 12h10m5 0h1M4 18h2m5 0h9"/><path d="M9 3h5v6H9ZM14 9h5v6h-5ZM6 15h5v6H6Z"/></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>{paths[name]}</svg>;
}

// Round once, before splitting into minutes and seconds. A median of two
// classified laps can land exactly halfway between displayed milliseconds.
function timerTicks(seconds: number, scale: number) {
  const ticks = Math.abs(seconds) * scale;
  return Math.round(ticks + ticks * Number.EPSILON);
}

export function formatTime(seconds: number, digits = 3) {
  if (!Number.isFinite(seconds)) return '—';
  const scale = 10 ** digits;
  const ticks = timerTicks(seconds, scale);
  const minutes = Math.floor(ticks / (60 * scale));
  const remainder = (ticks % (60 * scale)) / scale;
  return `${seconds < 0 && ticks ? '−' : ''}${minutes}:${remainder.toFixed(digits).padStart(digits ? digits + 3 : 2, '0')}`;
}

export function elapsedSeconds(seconds: number) {
  return Number.isFinite(seconds) ? (timerTicks(seconds, 1000) / 1000).toFixed(3) : '—';
}

export function formatDelta(seconds: number, minus = '−') {
  if (!Number.isFinite(seconds)) return '—';
  const ms = timerTicks(seconds, 1000);
  return `${!ms ? '' : seconds < 0 ? minus : '+'}${(ms / 1000).toFixed(3)}`;
}

export function deltaClass(value: number) { return !timerTicks(value,1000) ? '' : value < 0 ? 'faster' : 'slower'; }

/** Inline mark independent of the reader's symbol fonts. */
export function LinkArrow() {
  return <svg className="link-arrow" viewBox="0 0 12 12" width=".88em" height=".88em"
    fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M2 10 10 2M3 2h7v7"/>
  </svg>;
}
