// Umumiy xarajatlar (ijara, oylik, reklama...): serverda (backend /overheads), sinov rejimida — mock bazada.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorText } from '../api/http';
import type { Overhead } from '../api/types';
import { useApp } from './app';
import { useUi } from './ui';

export function useOverheads(_owner?: string) {
  const { repo, status } = useApp();
  const { toast } = useUi();
  const [list, setList] = useState<Overhead[]>([]);
  /** Qo'shilgan/o'chirilgan sari oshadi — foyda hisobotini serverdan qayta so'rash uchun (BL-01). */
  const [rev, setRev] = useState(0);
  const listRef = useRef(list);
  listRef.current = list;

  const sorted = (l: Overhead[]) => [...l].sort((a, b) => b.date.localeCompare(a.date));

  useEffect(() => {
    if (status !== 'ready') return;
    let alive = true;
    repo
      .getOverheads()
      .then((l) => alive && setList(sorted(l)))
      .catch(() => alive && toast('Umumiy xarajatlar yuklanmadi', true));
    return () => {
      alive = false;
    };
  }, [repo, status, toast]);

  /** Serverga saqlaydi; xato bo'lsa tashlaydi (chaqiruvchi oyna xabarni ko'rsatadi). */
  const add = useCallback(
    async (o: Omit<Overhead, 'id'>) => {
      const saved = await repo.addOverhead(o);
      setList((l) => sorted([saved, ...l]));
      setRev((r) => r + 1);
    },
    [repo],
  );

  /** Ro'yxatdan darhol olib tashlaydi; server rad etsa qaytaradi. Natija: muvaffaqiyatli bo'ldimi. */
  const remove = useCallback(
    async (id: string) => {
      const before = listRef.current;
      setList((l) => l.filter((o) => o.id !== id));
      try {
        await repo.deleteOverhead(id);
        setRev((r) => r + 1);
        return true;
      } catch (e) {
        setList(before);
        toast(errorText(e), true);
        return false;
      }
    },
    [repo, toast],
  );

  return useMemo(() => ({ list, rev, add, remove }), [list, rev, add, remove]);
}
