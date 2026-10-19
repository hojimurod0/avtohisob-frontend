import { useState } from 'react';
import { Copy, MessageSquare, Send, Share2 } from 'lucide-react';
import { formatPhone, isValidPhone } from '../lib/format';
import { copyText, shareText, smsHref, telegramShareHref } from '../lib/texts';
import { useUi } from '../store/ui';
import { Banner, Button, Modal } from './ui';

/** Matnni SMS / Telegram / nusxa orqali yuborish (xaridorga yoki hisobchiga). */
export function ShareModal({ title, text: initial, phone, phoneLabel, onClose }: { title: string; text: string; phone?: string; phoneLabel?: string; onClose: () => void }) {
  const { toast } = useUi();
  const [text, setText] = useState(initial);
  const hasPhone = !!phone && isValidPhone(phone);

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <div className="share-actions">
          <Button variant="soft" icon={<Copy size={16} />} onClick={async () => {
              const ok = await copyText(text);
              toast(ok ? 'Matn nusxalandi' : 'Nusxalab bo‘lmadi', !ok);
            }}>
            Nusxa olish
          </Button>
          <a className="btn soft" href={telegramShareHref(text)} target="_blank" rel="noreferrer">
            <Send size={16} />
            <span>Telegram</span>
          </a>
          {'share' in navigator && (
            <Button
              variant="soft"
              icon={<Share2 size={16} />}
              onClick={async () => {
                const r = await shareText(title, text);
                if (r === 'copied') toast('Matn nusxalandi');
              }}
            >
              Ulashish
            </Button>
          )}
          <a className={`btn primary${hasPhone ? '' : ' disabled'}`} href={hasPhone ? smsHref(phone!, text) : undefined} aria-disabled={!hasPhone} onClick={(e) => !hasPhone && e.preventDefault()}>
            <MessageSquare size={16} />
            <span>SMS yuborish</span>
          </a>
        </div>
      }
    >
      {hasPhone ? (
        <p className="muted small">
          {phoneLabel ?? 'Qabul qiluvchi'}: <b>{formatPhone(phone!)}</b>
        </p>
      ) : (
        <Banner tone="warn">{phoneLabel ?? 'Qabul qiluvchi'} telefoni kiritilmagan — Telegram yoki nusxa orqali yuboring</Banner>
      )}
      <textarea className="input textarea" rows={10} value={text} onChange={(e) => setText(e.target.value)} aria-label="Xabar matni" />
      <p className="muted small">SMS tugmasi telefondagi SMS ilovasini tayyor matn bilan ochadi (kompyuterda — bog‘langan telefon orqali).</p>
    </Modal>
  );
}
