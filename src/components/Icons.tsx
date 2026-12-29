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

export function formatTime(seconds: number, digits = 3) {
  if (!Number.isFinite(seconds)) return '—';
  const minutes = Math.floor(Math.abs(seconds) / 60);
  const remainder = Math.abs(seconds) % 60;
  return `${seconds < 0 ? '−' : ''}${minutes}:${remainder.toFixed(digits).padStart(digits ? digits + 3 : 2, '0')}`;
}

export function formatDelta(seconds: number) {
  if (!Number.isFinite(seconds)) return '—';
  return `${seconds > 0.0005 ? '+' : seconds < -0.0005 ? '−' : ''}${Math.abs(seconds).toFixed(3)}`;
}

export function deltaClass(value: number) { return Math.abs(value) < .0005 ? '' : value < 0 ? 'faster' : 'slower'; }
