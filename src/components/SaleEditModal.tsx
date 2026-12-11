// Shartnomani tahrirlash (O-2): forma hozirgi qiymatlar bilan ochiladi, saqlashdan oldin yangi jadval ko'rinadi.
// Qoidalar `lib/saleEdit.ts` da (backend va mobil bilan bir xil).
import { useMemo, useState } from 'react';
import { AlertTriangle, ListOrdered, Plus, Rows3, Trash2 } from 'lucide-react';
import { errorText } from '../api/http';
import type { Payment, Sale } from '../api/types';
import { addMonths, formatDate, paymentDayOf } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { isPlan, STATE_LABEL, type SaleSummary } from '../lib/installment';
import { MAX_MONTHS } from '../lib/sellValidation';
import { actualDownFromInput, buildSalePatch, initialEditForm, previewSaleEdit, validateSaleEdit, type SaleEditForm } from '../lib/saleEdit';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';
import { Banner, Button, DateField, IconButton, Modal, MoneyField, NumberField, PhoneField, Pill, TextField } from './ui';

export function SaleEditModal({ sale, payments, summary, onClose }: { sale: Sale; payments: Payment[]; summary: SaleSummary; onClose: () => void }) {
  const { repo, reload } = useApp();
  const { toast } = useUi();
  const [form, setForm] = useState<SaleEditForm>(() => initialEditForm(sale));
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const plan = isPlan(sale);
  const set = <K extends keyof SaleEditForm>(k: K, v: SaleEditForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const errors = useMemo(() => validateSaleEdit(sale, form, payments), [sale, form, payments]);
  const patch = useMemo(() => buildSalePatch(sale, form), [sale, form]);
  const preview = useMemo(() => previewSaleEdit(sale, form, payments), [sale, form, payments]);
  const changed = Object.keys(patch).length > 0;
  const valid = Object.keys(errors).length === 0;
  const s = preview.summary;

  const save = async () => {
    setBusy(true);
    setServerError(null);
    try {
      await repo.updateSale(sale.id, patch);
      await reload();
      toast('Shartnoma yangilandi');
      onClose();
    } catch (e) {
      setServerError(errorText(e));
      setBusy(false);
    }
  };

  const rows = form.rows;
  const setRow = (i: number, patchRow: Partial<{ dueDate: string; amount: number }>) =>
    set('rows', (rows ?? []).map((r, k) => (k === i ? { ...r, ...patchRow } : r)));
  const rowsSum = (rows ?? []).reduce((a, r) => a + r.amount, 0);

  return (
    <Modal
      title="Shartnomani tahrirlash"
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor
          </Button>
          <Button loading={busy} disabled={!changed || !valid} onClick={() => void save()}>
            Saqlash
          </Button>
        </>
      }
    >
      <p className="muted small">To‘lovlar saqlanadi. Jadval, qoldiq va holat yangi shartlar bo‘yicha qayta hisoblanadi.</p>

      <div className="form-row">
        <TextField label="Xaridor" required value={form.buyerName} onChange={(v) => set('buyerName', v)} error={errors.buyer} maxLength={80} />
        <PhoneField label="Telefon" value={form.phone} onChange={(v) => set('phone', v)} error={errors.phone} />
      </div>
      <MoneyField label="Narxi" required value={form.price} onChange={(v) => set('price', v)} error={errors.price} />

      {plan && (
        <>
          <div className="form-row">
            <MoneyField label="Kelishilgan boshlang‘ich to‘lov" value={form.down} onChange={(v) => set('down', v)} error={errors.down} hint="Bo‘lmasa 0" />
            <MoneyField
              label="Amalda olingan"
              value={form.actualDown ?? form.down}
              onChange={(v) => set('actualDown', actualDownFromInput(v, form.down))}
              error={errors.actualDown}
              hint={form.actualDown === null || form.actualDown >= form.down ? 'To‘liq olingan' : `Qoldig‘i: ${formatMoney(form.down - form.actualDown)}`}
            />
          </div>

          {rows ? (
            <div className="stack">
              <div className="row between center-y">
                <b>Qo‘lda kiritilgan jadval</b>
                <span className={rowsSum === form.price - form.down ? 'muted small' : 't-bad small'}>
                  {formatMoney(rowsSum)} / {formatMoney(Math.max(0, form.price - form.down))}
                </span>
              </div>
              {rows.map((r, i) => (
                <div key={i} className="form-row center-y">
                  <DateField label={`${i + 1}-oy`} value={r.dueDate} onChange={(v) => setRow(i, { dueDate: v })} />
                  <div className="row gap-s center-y">
                    <div className="grow">
                      <MoneyField label="Summa" value={r.amount} onChange={(v) => setRow(i, { amount: v })} />
                    </div>
                    {rows.length > 1 && (
                      <IconButton label="Oyni o‘chirish" onClick={() => set('rows', rows.filter((_, k) => k !== i))}>
                        <Trash2 size={16} />
                      </IconButton>
                    )}
                  </div>
                </div>
              ))}
              {errors.rows && <Banner tone="bad">{errors.rows}</Banner>}
              <div className="row gap-s wrap">
                {rows.length < MAX_MONTHS && (
                  <Button
                    variant="outline"
                    icon={<Plus size={16} />}
                    onClick={() => set('rows', [...rows, { dueDate: addMonths(rows[rows.length - 1]?.dueDate ?? form.firstDue, 1), amount: 0 }])}
                  >
                    Oy qo‘shish
                  </Button>
                )}
                <Button
                  variant="ghost"
                  icon={<Rows3 size={16} />}
                  onClick={() => setForm((f) => ({ ...f, rows: null, months: rows.length, firstDue: rows[0]?.dueDate ?? f.firstDue }))}
                >
                  Oylarni teng bo‘lish
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="form-row">
                <NumberField label="Muddat (oy)" required value={form.months} onChange={(v) => set('months', v)} max={MAX_MONTHS} error={errors.months} />
                <DateField
                  label="Birinchi to‘lov kuni"
                  value={form.firstDue}
                  min={sale.saleDate}
                  max={addMonths(sale.saleDate, 3)}
                  onChange={(v) => set('firstDue', v)}
                  error={errors.firstDue}
                  hint={`To‘lov kuni: har oyning ${paymentDayOf(sale.saleDate, form.firstDue)}-sanasi`}
                />
              </div>
              <Button
                variant="ghost"
                icon={<ListOrdered size={16} />}
                onClick={() => set('rows', s.schedule.map((i) => ({ dueDate: i.dueDate, amount: i.amount })))}
                disabled={s.schedule.length === 0}
              >
                Jadvalni qo‘lda o‘zgartirish
              </Button>
            </>
          )}
        </>
      )}

      <h3 className="section-title">Saqlangandan keyin</h3>
      <div className="debt-grid">
        <Compare label="Jami" now={s.total} was={summary.total} />
        <Compare label="To‘landi" now={s.paid} was={summary.paid} />
        <Compare label="Qoldi" now={s.remaining} was={summary.remaining} />
      </div>
      {s.isClosed && <Banner tone="ok">Qarz to‘liq yopiladi</Banner>}
      {errors.total && (
        <Banner tone="bad" icon={<AlertTriangle size={18} />}>
          {errors.total}
        </Banner>
      )}
      {plan && s.schedule.length > 0 && (
        <div className="schedule">
          {s.schedule.map((i) => (
            <div key={i.number} className={`sched-row ${i.state}`}>
              <span className="sched-num">{i.number}</span>
              <div className="grow min0">
                <b>{formatDate(i.dueDate)}</b>
                {i.state === 'partial' && <span className="muted small"> · to‘landi {formatMoney(i.covered)}</span>}
              </div>
              <div className="r">
                <b>{formatMoney(i.amount)}</b>
                <Pill tone={i.state === 'paid' ? 'ok' : i.state === 'overdue' ? 'bad' : i.state === 'partial' ? 'warn' : 'muted'}>{STATE_LABEL[i.state]}</Pill>
              </div>
            </div>
          ))}
        </div>
      )}
      {serverError && <Banner tone="bad">{serverError}</Banner>}
    </Modal>
  );
}

function Compare({ label, now, was }: { label: string; now: number; was: number }) {
  return (
    <div>
      <span>{label}</span>
      <b>{formatMoney(now)}</b>
      {now !== was && <span className="small">avval {formatMoney(was)}</span>}
    </div>
  );
}
