'use client';
import { useEffect, useState } from 'react';
import { onSnapshot, type DocumentData, type Query } from 'firebase/firestore';

export type Row<T> = T & { id: string };
export type Live<T> = { loading: boolean; error: unknown; rows: Row<T>[] };

/**
 * Consulta em tempo real (atualiza sozinha quando app ou painel alteram os dados).
 * Passe null para não consultar (ex.: sem permissão). `key` muda a consulta.
 */
export function useLiveQuery<T = DocumentData>(build: () => Query | null, key: string): Live<T> {
  const [state, setState] = useState<Live<T>>({ loading: true, error: null, rows: [] });
  useEffect(() => {
    const q = build();
    if (!q) {
      setState({ loading: false, error: null, rows: [] });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      q,
      (snap) => setState({ loading: false, error: null, rows: snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })) }),
      (error) => setState({ loading: false, error, rows: [] }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}
