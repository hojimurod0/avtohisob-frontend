// Ma'lumotlarni saqlash: hujjat ko'rinishidagi hisobot (olingan va sotilgan mashinalar, kassaga tushgan pul, xarajatlar).
// Kun / hafta / oy / yil bo'yicha ko'rinadi, oq A4 PDF hujjat qilib saqlanadi (Word — ikkinchi darajali).
// Har bir mashina — nom bilan karta: bossangiz batafsil ma'lumot ochiladi.
import { useEffect, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChevronLeft, ChevronRight, FileDown, FileText } from 'lucide-react';
import { ReportDoc, type Report } from '../components/ReportDoc';
import { Button, IconButton, PageHeader, ReportPageSkeleton, Segmented } from '../components/ui';
import { buildReport } from '../lib/buildReport';
import { today } from '../lib/dates';
import { periodOf, shift, type Mode } from '../lib/reportPeriod';
import { savePdf } from '../lib/savePdf';
import { saveWord } from '../lib/saveWord';
import { useApp } from '../store/app';
import { useOverheads } from '../store/overheads';

export default function BackupPage() {
  const { cars, sales, payments, settings, user, loadExpenses, expensesOf, costOf, summaryOf, profitOf, loading, lastLoaded } = useApp();
  const overheads = useOverheads(user?.id || user?.phone || '');
  const [mode, setMode] = useState<Mode>('month');
  const [anchor, setAnchor] = useState(today);

  // Xarajatlar mashina bo'yicha serverdan yuklanadi.
  const carKey = cars.map((c) => c.id).join(',');
  useEffect(() => {
    if (cars.length) void loadExpenses(cars.map((c) => c.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carKey]);

  const dealer = settings?.dealershipName || user?.dealershipName || 'AvtoHisob';
  const firstDate = useMemo(() => [...cars.map((c) => c.createdAt), ...sales.map((s) => s.saleDate), ...payments.map((p) => p.date)].reduce((m, d) => (d && d < m ? d : m), today()), [cars, sales, payments]);
  const p = periodOf(mode, anchor, firstDate);

  const report: Report = useMemo(
    () => buildReport({ period: p, cars, sales, payments, overheads: overheads.list, expensesOf, costOf, summaryOf, profitOf }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.from, p.to, p.title, p.label, cars, sales, payments, overheads.list, carKey, expensesOf, costOf, summaryOf, profitOf],
  );

  const docHtml = () => renderToStaticMarkup(<ReportDoc report={report} dealer={dealer} interactive={false} />);
  const pdf = () => savePdf(docHtml(), report.fileName);
  const word = () => saveWord(docHtml(), report.fileName);
  if (loading && !lastLoaded) return <ReportPageSkeleton />;

  const canNext = mode !== 'all' && periodOf(mode, shift(mode, anchor, 1), firstDate).from <= today();

  return (
    <div className="page">
      <PageHeader title="Ma’lumotlarni saqlash" subtitle="Olingan va sotilgan mashinalar, kassaga tushgan pul, xarajatlar — hujjat ko‘rinishida" />

      <div className="card export-controls no-print">
        <Segmented
          value={mode}
          onChange={setMode}
          items={[
            { value: 'day', label: 'Kunlik' },
            { value: 'week', label: 'Haftalik' },
            { value: 'month', label: 'Oylik' },
            { value: 'year', label: 'Yillik' },
            { value: 'all', label: 'Hammasi' },
          ]}
        />
        {mode !== 'all' ? (
          <div className="export-period month-stepper">
            <IconButton label="Oldingi" onClick={() => setAnchor(shift(mode, anchor, -1))}>
              <ChevronLeft size={20} />
            </IconButton>
            <b>{p.label}</b>
            <IconButton label="Keyingi" disabled={!canNext} onClick={() => setAnchor(shift(mode, anchor, 1))}>
              <ChevronRight size={20} />
            </IconButton>
          </div>
        ) : (
          <p className="muted small export-period">Davr: {p.label}</p>
        )}
        <div className="export-actions">
          <Button icon={<FileDown size={18} />} onClick={pdf}>
            PDF faylga saqlash
          </Button>
          <Button variant="ghost" icon={<FileText size={18} />} onClick={word}>
            Word (.doc)
          </Button>
        </div>
        <span className="muted small">Fayl nomi: {report.fileName}.pdf · ochilgan oynada «PDF sifatida saqlash»ni tanlang</span>
      </div>

      <div className="report-paper">
        <ReportDoc report={report} dealer={dealer} interactive />
      </div>
    </div>
  );
}
