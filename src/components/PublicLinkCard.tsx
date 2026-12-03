// Shartnoma sahifasi: mijozga ochiq qarz havolasi (F3) — yaratish, nusxa olish, SMS/Telegram'da yuborish, bekor qilish.
import { useEffect, useState } from 'react';
import { Copy, Link2, Link2Off, Send } from 'lucide-react';
import type { PublicLink, Sale } from '../api/types';
import { errorText } from '../api/http';
import { copyText, publicDebtUrl, publicLinkText } from '../lib/texts';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';
import { ShareModal } from './ShareModal';
import { Button, Card } from './ui';

export function PublicLinkCard({ sale, dealership }: { sale: Sale; dealership: string }) {
  const { repo, reload } = useApp();
  const { toast, confirm } = useUi();
  const [link, setLink] = useState<PublicLink | null>(sale.publicLink ?? null);
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState(false);

  useEffect(() => setLink(sale.publicLink ?? null), [sale.publicLink]);

  const url = link ? publicDebtUrl(link.token) : '';

  async function create() {
    setBusy(true);
    try {
      setLink(await repo.createPublicLink(sale.id));
      toast('Havola tayyor');
      void reload();
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    const ok = await confirm({
      title: 'Havolani bekor qilish',
      message: 'Eski havola darhol ishlamay qoladi. Kerak bo‘lsa, keyin yangisini yaratish mumkin.',
      confirmLabel: 'Bekor qilish',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await repo.deletePublicLink(sale.id);
      setLink(null);
      toast('Havola bekor qilindi');
      void reload();
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h3 className="section-title row gap-s center-y">
        <Link2 size={18} /> Qarz havolasi
      </h3>
      {!link ? (
        <>
          <p className="muted small">Mijoz to‘lov jadvali va qoldiq qarzini login’siz, telefonida ko‘radi. Pasport, telefon va boshqa ma’lumotlar ko‘rinmaydi.</p>
          <Button variant="soft" block icon={<Link2 size={16} />} loading={busy} onClick={() => void create()}>
            Havola yaratish
          </Button>
        </>
      ) : (
        <>
          <input className="input public-link-input" readOnly value={url} aria-label="Qarz havolasi" onFocus={(e) => e.currentTarget.select()} />
          <div className="share-actions">
            <Button
              variant="soft"
              icon={<Copy size={16} />}
              onClick={async () => {
                const ok = await copyText(url);
                toast(ok ? 'Havola nusxalandi' : 'Nusxalab bo‘lmadi', !ok);
              }}
            >
              Nusxa olish
            </Button>
            <Button icon={<Send size={16} />} onClick={() => setShare(true)}>
              Yuborish
            </Button>
            <Button variant="ghost" className="danger-text" icon={<Link2Off size={16} />} loading={busy} onClick={() => void revoke()}>
              Bekor qilish
            </Button>
          </div>
        </>
      )}
      {share && link && <ShareModal title="Qarz havolasini yuborish" text={publicLinkText(sale, url, dealership)} phone={sale.buyerPhone} phoneLabel="Mijoz" onClose={() => setShare(false)} />}
    </Card>
  );
}
