import { useNavigate } from 'react-router-dom';
import { Banknote, Layers, Wallet } from 'lucide-react';
import { Segmented } from './ui';

export type ReportTab = 'hisobot' | 'nasiya' | 'naqd';

/** Hisobot bo'limi: Hammasi (naqd + nasiya birga), Nasiya va Naqd — tepadagi almashtirgich bilan. */
export function ReportTabs({ active }: { active: ReportTab }) {
  const nav = useNavigate();
  return (
    <div className="report-tabs">
      <Segmented
        value={active}
        onChange={(v) => nav(`/${v}`, { replace: true })}
        items={[
          { value: 'hisobot', label: 'Hammasi', icon: <Layers size={17} /> },
          { value: 'nasiya', label: 'Nasiya', icon: <Wallet size={17} /> },
          { value: 'naqd', label: 'Naqd', icon: <Banknote size={17} /> },
        ]}
      />
    </div>
  );
}
