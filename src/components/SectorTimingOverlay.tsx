import { useI18n } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LapFrame, LapResult, TrackDefinition } from '../model';
import { buildTimingSectors, completedTimingSectors, sectorElapsedS, timingSectorAtProgress, type TimingSector } from '../lib/sectors';
import { formatTime } from './Icons';

interface Props {
  track: TrackDefinition;
  lap: LapResult;
  frame: LapFrame;
  view: 'map' | 'drive';
  playing: boolean;
  /** Increment on explicit seek, restart or restored study. This distinguishes jumps from crossings. */
  playbackEpoch: number;
}

/** Timing is read from the one lap solution; this component owns only popup visibility. */
export function SectorTimingOverlay({ track, lap, frame, view, playing, playbackEpoch }: Props) {
  const {t} = useI18n();
  const sectors = useMemo(() => buildTimingSectors(track, lap), [track, lap]);
  const current = timingSectorAtProgress(sectors, frame.progress);
  const [completed, setCompleted] = useState<TimingSector | null>(null);
  const previous = useRef({ lap, progress: frame.progress, view, playing, playbackEpoch });
  const expiry = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { lap, progress: frame.progress, view, playing, playbackEpoch };
    const reset = before.lap !== lap || before.playbackEpoch !== playbackEpoch || before.view !== view || view !== 'drive';
    if (reset) {
      if (expiry.current) clearTimeout(expiry.current);
      expiry.current = null; setCompleted(null); return;
    }
    if (!playing || !before.playing) return;
    const latest = completedTimingSectors(sectors, before.progress, frame.progress).at(-1);
    if (!latest) return;
    setCompleted(latest);
    if (expiry.current) clearTimeout(expiry.current);
    expiry.current = setTimeout(() => { setCompleted(null); expiry.current = null; }, 3000);
  }, [lap, sectors, frame.progress, view, playing, playbackEpoch]);
  useEffect(() => () => { if (expiry.current) clearTimeout(expiry.current); }, []);

  if (view === 'map' && current) {
    const elapsed = sectorElapsedS(current, frame, lap.lapTimeS);
    return <div className="sector-timing-overlay sector-timing-current" data-sector={current.id} aria-label={t("{sector} elapsed sector time",{sector:t(current.label)})}>
      <span className="sector-timing-label">{t(current.label)}</span><output className="sector-timing-value">{formatTime(elapsed)}</output>
      <span className="sector-timing-total">/ {formatTime(current.timeS)}</span>
    </div>;
  }
  if (view === 'drive' && completed) return <div className="sector-timing-overlay sector-timing-completed" data-sector={completed.id} role="status" aria-label={t("{sector} completed sector time",{sector:t(completed.label)})}>
    <span className="sector-timing-label">{t(completed.label)}</span><output className="sector-timing-value">{formatTime(completed.timeS)}</output>
    <span className="sector-timing-total">{t("SPLIT")}</span>
  </div>;
  return null;
}
