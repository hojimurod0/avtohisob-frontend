import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, FileText, MessageSquare, Send, User } from 'lucide-react';
import { ShareModal } from '../components/ShareModal';
import { Button, Card, Empty, KV, Pill } from '../components/ui';
import { formatDate } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { initialDownPaid, isPlan } from '../lib/installment';
import { plateText } from '../lib/plate';
import { accountantSaleText, saleConfirmationSms } from '../lib/texts';
import { useApp } from '../store/app';

export default function SoldPage() {
  const { saleId = '' } = useParams();
  const { saleById, carById, summaryOf, settings, user } = useApp();
  const nav = useNavigate();
  const [share, setShare] = useState<'buyer' | 'accountant' | null>(null);
  const sale = saleById(saleId);

  if (!sale)
    return (
      <div className="page">
        <Empty icon={<FileText size={32} />} title="Shartnoma topilmadi" action={<Button onClick={() => nav('/clients')}>Mijozlar</Button>} />
      </div>
    );

  const car = carById(sale.carId);
  const s = summaryOf(sale);
  const dealer = settings?.dealershipName || user?.dealershipName || 'AvtoDiler';

  return (
    <div className="page narrow">
      <div className="sold-hero">
        <div className="sold-check">
          <CheckCircle2 size={44} />
        </div>
        <h1>Mashina sotildi!</h1>
        <p className="muted">Shartnoma saqlandi va mijozlar ro‘yxatiga qo‘shildi</p>
      </div>

      <Card>
        <div className="row between center-y">
          <div className="min0">
            <h3 className="ellipsis">{car?.model ?? sale.car?.model ?? 'Mashina'}</h3>
            <span className="muted small">
              {plateText(car?.plate ?? sale.car?.plate ?? '') || 'Raqamsiz'} · {formatDate(sale.saleDate)}
            </span>
          </div>
          <Pill tone={isPlan(sale) ? 'warn' : 'ok'}>{isPlan(sale) ? 'Nasiya' : 'Naqd'}</Pill>
        </div>
        <div className="row gap center-y buyer-line">
          <User size={18} />
          <b>{sale.buyerName}</b>
        </div>
        <div className="kv-list">
          <KV strong k="Kelishilgan narx" v={`${formatMoney(sale.price)} so‘m`} />
          {isPlan(sale) ? (
            <>
              <KV k="Boshlang‘ich to‘lov" v={`${formatMoney(initialDownPaid(sale))} so‘m`} />
              <KV k="Oylik to‘lov" v={`${formatMoney(sale.monthlyPayment)} so‘m (${sale.months} oy)`} />
              <KV k="Qolgan qarz" v={`${formatMoney(s.remaining)} so‘m`} tone="warn" />
              {s.schedule[0] && <KV k="Birinchi to‘lov" v={formatDate(s.schedule[0].dueDate)} />}
            </>
          ) : (
            <KV k="To‘lov holati" v="To‘liq to‘langan ✓" tone="ok" />
          )}
        </div>
      </Card>

      <div className="sold-actions">
        <Button variant="soft" icon={<MessageSquare size={18} />} onClick={() => setShare('buyer')}>
          Xaridorga SMS yuborish
        </Button>
        <Button variant="soft" icon={<Send size={18} />} onClick={() => setShare('accountant')}>
          Hisobchiga yuborish
        </Button>
        <Button variant="outline" onClick={() => nav(`/clients/${sale.id}`)}>
          Mijoz sahifasi
        </Button>
        <Button onClick={() => nav(`/clients?tab=${isPlan(sale) ? 'plan' : 'cash'}`)}>Tayyor</Button>
      </div>

      {share === 'buyer' && <ShareModal title="Xaridorga SMS" text={saleConfirmationSms(sale, s, car, dealer)} phone={sale.buyerPhone} phoneLabel="Xaridor" onClose={() => setShare(null)} />}
      {share === 'accountant' && (
        <ShareModal title="Hisobchiga yuborish" text={accountantSaleText(sale, s, dealer, car)} phone={settings?.accountantPhone} phoneLabel="Hisobchi" onClose={() => setShare(null)} />
      )}
    </div>
  );
}
