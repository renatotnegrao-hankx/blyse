'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, History } from 'lucide-react';
import { collection, limit, orderBy, query } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';

const ENTITY: Record<string, string> = { company: 'Empresa', unit: 'Unidade', member: 'Vínculo de equipe', invitation: 'Convite' };
const ACTION: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  create: { label: 'Criação', tone: 'success' }, update: { label: 'Alteração', tone: 'warning' }, delete: { label: 'Exclusão', tone: 'danger' },
};
const FIELD: Record<string, string> = {
  role: 'perfil', status: 'status', overrides: 'permissões', isProfessional: 'atende na agenda', displayName: 'nome', name: 'nome',
  tradeName: 'nome fantasia', legalName: 'razão social', slug: 'link de agendamento', phone: 'telefone', document: 'documento',
  email: 'e-mail', specialties: 'especialidades', active: 'ativa', street: 'rua', number: 'número', city: 'cidade', state: 'UF',
  zipCode: 'CEP', district: 'bairro', complement: 'complemento', acceptedAt: 'aceite', revokedAt: 'cancelamento',
};
const PAGE = 50;

type Entry = { action: string; entity: string; actorId: string | null; fields: string[]; createdAt?: { toDate(): Date } };

export default function AuditPage() {
  const { company, can } = useCompany();
  const [max, setMax] = useState(PAGE);
  const allowed = can('audit.view');
  const db = requireFb().db;
  const log = useLiveQuery<Entry>(() => (allowed ? query(collection(db, `companies/${company.id}/audit`), orderBy('createdAt', 'desc'), limit(max)) : null), `audit-${company.id}-${max}-${allowed}`);
  const people = useLiveQuery<{ uid: string; displayName: string; email: string }>(
    () => (allowed ? collection(db, `companies/${company.id}/members`) : null), `people-${company.id}-${allowed}`);
  const nameOf = new Map(people.rows.map((p) => [p.uid, p.displayName || p.email]));

  if (!allowed) return <Card><EmptyState icon={<History size={26} />} title="Sem permissão para ver o registro" /></Card>;
  return (
    <>
      <Link href={`/app/configuracoes?e=${company.id}`} className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Configurações</Link>
      <div className="bl-stack-sm">
        <h1 className="bl-h1">Registro de alterações</h1>
        <span className="bl-muted">Histórico permanente de mudanças importantes. Não pode ser editado nem apagado.</span>
      </div>
      {log.error ? <Alert tone="danger">Não foi possível carregar o registro.</Alert> : null}
      {log.loading && !log.rows.length ? (
        <Card><div className="bl-stack-sm"><Skeleton /><Skeleton /><Skeleton /></div></Card>
      ) : !log.rows.length ? (
        <Card><EmptyState icon={<History size={26} />} title="Nenhuma alteração registrada" /></Card>
      ) : (
        <div className="bl-table-wrap">
          <table className="bl-table">
            <thead><tr><th>Data</th><th>Quem</th><th>O quê</th><th>Detalhes</th></tr></thead>
            <tbody>
              {log.rows.map((d) => {
                const a = ACTION[d.action] ?? { label: d.action, tone: 'warning' as const };
                return (
                  <tr key={d.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{d.createdAt ? d.createdAt.toDate().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '…'}</td>
                    <td>{d.actorId ? nameOf.get(d.actorId) ?? 'Usuário' : 'Sistema'}</td>
                    <td><Badge tone={a.tone}>{a.label}</Badge> {ENTITY[d.entity] ?? d.entity}</td>
                    <td className="bl-caption bl-muted">{d.fields?.length ? `Campos: ${d.fields.map((f) => FIELD[f] ?? f).join(', ')}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {log.rows.length >= max && (
        <div className="bl-row" style={{ justifyContent: 'center' }}>
          <Button variant="secondary" onClick={() => setMax((m) => m + PAGE)} loading={log.loading}>Carregar mais</Button>
        </div>
      )}
    </>
  );
}
