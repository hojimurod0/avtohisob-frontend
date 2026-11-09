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

  const add = useCallback(
    (o: Omit<Overhead, 'id'>) => {
      repo
        .addOverhead(o)
        .then((saved) => setList((l) => sorted([saved, ...l])))
        .catch((e) => toast(errorText(e), true));
    },
    [repo, toast],
  );

  const remove = useCallback(
    (id: string) => {
      const before = listRef.current;
      setList((l) => l.filter((o) => o.id !== id));
      repo.deleteOverhead(id).catch((e) => {
        setList(before);
        toast(errorText(e), true);
      });
    },
    [repo, toast],
  );

  return useMemo(() => ({ list, add, remove }), [list, add, remove]);
}
