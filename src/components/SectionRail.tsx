import { useI18n } from '../i18n';
import type { LapComparison } from '../model';
import { deltaClass, formatDelta, formatTime } from './Icons';

export function SectionRail({ comparison, selectedId, onSelect }: { comparison: LapComparison; selectedId: string; onSelect: (id: string) => void }) {
  const {t} = useI18n();
  return <nav className="section-rail" aria-label={t("Circuit sections")}>
    <div className="rail-heading"><span>{t("Turn")}</span><span>{t("Time")}</span><span>Δ</span></div>
    <div className="section-list">
      {comparison.candidate.sections.map(section => {
        const match = comparison.sections.find(item => item.id === section.id);
        const delta = match?.deltaTimeS ?? 0;
        return <button type="button" key={section.id} className={`section-row ${selectedId === section.physicalCornerId ? 'selected' : ''}`} onClick={() => onSelect(section.physicalCornerId)} aria-current={selectedId === section.physicalCornerId ? 'true' : undefined} title={t(section.label)}>
          <span className="turn-number">{section.physicalCornerId.replace(/^T/, '').padStart(2, '0')}</span>
          <span>{section.timeS.toFixed(2)}</span><span className={deltaClass(delta)}>{formatDelta(delta)}</span>
        </button>;
      })}
    </div>
    <div className="rail-total"><span>{t("Lap")}</span><strong>{formatTime(comparison.candidate.lapTimeS)}</strong><span className={deltaClass(comparison.deltaTimeS)}>{formatDelta(comparison.deltaTimeS)}</span></div>
    <span className="rail-unit">{t("SECONDS / MODEL EST.")}</span>
  </nav>;
}
