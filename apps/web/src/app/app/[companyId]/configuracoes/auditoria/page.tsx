import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, History } from 'lucide-react';
import { Alert, Badge, Card, EmptyState } from '@/components/ui';
import { getCompanyContext } from '@/lib/data';

export const metadata: Metadata = { title: 'Registro de alterações' };

const ENTITY: Record<string, string> = {
  companies: 'Empresa', units: 'Unidade', memberships: 'Vínculo de equipe', membership_units: 'Unidade da pessoa',
  member_permission_overrides: 'Permissão individual', invitations: 'Convite',
};
const ACTION: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  insert: { label: 'Criação', tone: 'success' }, update: { label: 'Alteração', tone: 'warning' }, delete: { label: 'Exclusão', tone: 'danger' },
};
const PAGE = 50;

function changedFields(oldD: Record<string, unknown> | null, newD: Record<string, unknown> | null) {
  if (!oldD || !newD) return [];
  return Object.keys(newD).filter((k) => !['updated_at', 'created_at'].includes(k) && JSON.stringify(oldD[k]) !== JSON.stringify(newD[k]));
}

export default async function AuditPage({ params, searchParams }: { params: Promise<{ companyId: string }>; searchParams: Promise<{ pagina?: string }> }) {
  const { companyId } = await params;
  const page = Math.max(1, Number((await searchParams).pagina) || 1);
  const { supabase, permissions } = await getCompanyContext(companyId);
  if (!permissions.has('audit.view')) notFound();

  const from = (page - 1) * PAGE;
  const { data, error, count } = await supabase
    .from('audit_log')
    .select('id, actor_id, action, entity, old_data, new_data, created_at', { count: 'exact' })
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .range(from, from + PAGE - 1);

  const actorIds = [...new Set((data ?? []).map((d) => d.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length ? await supabase.from('profiles').select('id, full_name, email').in('id', actorIds) : { data: [] };
  const actorName = new Map((actors ?? []).map((a) => [a.id, a.full_name || a.email || 'Usuário']));
  const total = count ?? 0;

  return (
    <>
      <Link href={`/app/${companyId}/configuracoes`} className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Configurações</Link>
      <div className="bl-stack-sm">
        <h1 className="bl-h1">Registro de alterações</h1>
        <span className="bl-muted">Histórico permanente de mudanças importantes. Não pode ser editado nem apagado.</span>
      </div>
      {error && <Alert tone="danger">Não foi possível carregar o registro.</Alert>}
      {!data?.length ? (
        <Card><EmptyState icon={<History size={26} />} title="Nenhuma alteração registrada" /></Card>
      ) : (
        <div className="bl-table-wrap">
          <table className="bl-table">
            <thead><tr><th>Data</th><th>Quem</th><th>O quê</th><th>Detalhes</th></tr></thead>
            <tbody>
              {data.map((d) => {
                const a = ACTION[d.action] ?? { label: d.action, tone: 'warning' as const };
                const fields = changedFields(d.old_data as Record<string, unknown> | null, d.new_data as Record<string, unknown> | null);
                return (
                  <tr key={d.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(d.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</td>
                    <td>{d.actor_id ? actorName.get(d.actor_id) ?? 'Usuário' : 'Sistema'}</td>
                    <td><Badge tone={a.tone}>{a.label}</Badge> {ENTITY[d.entity] ?? d.entity}</td>
                    <td className="bl-caption bl-muted">{fields.length ? `Campos: ${fields.join(', ')}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {total > PAGE && (
        <nav className="bl-row" aria-label="Paginação" style={{ justifyContent: 'flex-end' }}>
          <span className="bl-muted bl-body-sm">Página {page} de {Math.ceil(total / PAGE)}</span>
          {page > 1 && <Link className="bl-btn bl-btn--secondary bl-btn--sm" href={`?pagina=${page - 1}`}>Anterior</Link>}
          {from + PAGE < total && <Link className="bl-btn bl-btn--secondary bl-btn--sm" href={`?pagina=${page + 1}`}>Próxima</Link>}
        </nav>
      )}
    </>
  );
}
