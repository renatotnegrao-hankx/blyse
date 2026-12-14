import type { Metadata } from 'next';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { Alert, Avatar, Badge, Card, EmptyState } from '@/components/ui';
import { ConfirmButton } from '@/components/ui/client';
import { getCompanyContext } from '@/lib/data';
import { ROLE_LABEL, STATUS_LABEL } from '@/lib/nav';
import { revokeInvite } from './actions';
import { InviteForm } from './invite-form';

export const metadata: Metadata = { title: 'Usuários e permissões' };

type MemberRow = {
  id: string; role: string; status: string; is_professional: boolean; display_name: string | null; user_id: string;
  profiles: { full_name: string; email: string | null } | null;
};

export default async function UsersPage({ params, searchParams }: { params: Promise<{ companyId: string }>; searchParams: Promise<{ salvo?: string; erro?: string }> }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const { supabase, permissions, membership, user } = await getCompanyContext(companyId);
  const canManage = permissions.has('users.manage');
  const isOwner = membership.role === 'owner';

  const [{ data: members, error }, { data: invites }] = await Promise.all([
    supabase
      .from('memberships')
      .select('id, role, status, is_professional, display_name, user_id, profiles(full_name, email)')
      .eq('company_id', companyId)
      .neq('status', 'removed')
      .order('created_at'),
    canManage
      ? supabase
          .from('invitations')
          .select('id, email, role, expires_at, created_at')
          .eq('company_id', companyId)
          .is('accepted_at', null)
          .is('revoked_at', null)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as Array<{ id: string; email: string; role: string; expires_at: string }> }),
  ]);
  const rows = (members ?? []) as unknown as MemberRow[];
  const now = Date.now();

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Usuários e permissões</h1>
          <span className="bl-muted">Quem acessa o Blyse e o que cada pessoa pode fazer.</span>
        </div>
      </div>

      {sp.salvo && <Alert tone="success">Alterações salvas.</Alert>}
      {sp.erro && <Alert tone="danger">{sp.erro}</Alert>}
      {error && <Alert tone="danger">Não foi possível carregar a equipe.</Alert>}

      {canManage && (
        <Card title="Convidar pessoa">
          <InviteForm companyId={companyId} isOwner={isOwner} />
        </Card>
      )}

      <Card title="Equipe" flat>
        {rows.length === 0 ? (
          <EmptyState icon={<Users size={26} />} title="Ninguém por aqui ainda" description="Convide sua equipe para começar." />
        ) : (
          <div className="bl-table-wrap" style={{ border: 0 }}>
            <table className="bl-table">
              <thead>
                <tr><th>Pessoa</th><th>Perfil</th><th>Status</th>{canManage && <th><span className="sr-only">Ações</span></th>}</tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const name = m.display_name || m.profiles?.full_name || m.profiles?.email || 'Sem nome';
                  return (
                    <tr key={m.id}>
                      <td>
                        <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
                          <Avatar name={name} />
                          <span>
                            <strong>{name}</strong>{m.user_id === user.id && <span className="bl-muted"> (você)</span>}
                            {m.profiles?.email && <div className="bl-caption bl-muted">{m.profiles.email}</div>}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="bl-row" style={{ gap: 6 }}>
                          <Badge tone={m.role === 'owner' ? 'brand' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>
                          {m.is_professional && m.role !== 'professional' && <Badge>Atende</Badge>}
                        </div>
                      </td>
                      <td>
                        <Badge tone={m.status === 'active' ? 'success' : 'warning'}>{STATUS_LABEL[m.status]}</Badge>
                      </td>
                      {canManage && (
                        <td style={{ textAlign: 'right' }}>
                          <Link href={`/app/${companyId}/usuarios/${m.id}`} className="bl-btn bl-btn--secondary bl-btn--sm">Gerenciar</Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canManage && (invites?.length ?? 0) > 0 && (
        <Card title="Convites pendentes" flat>
          <div className="bl-table-wrap" style={{ border: 0 }}>
            <table className="bl-table">
              <thead><tr><th>E-mail</th><th>Perfil</th><th>Validade</th><th><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {invites!.map((i) => {
                  const expired = new Date(i.expires_at).getTime() < now;
                  return (
                    <tr key={i.id}>
                      <td>{i.email}</td>
                      <td>{ROLE_LABEL[i.role]}</td>
                      <td>{expired ? <Badge tone="danger">Expirado</Badge> : new Date(i.expires_at).toLocaleDateString('pt-BR')}</td>
                      <td style={{ textAlign: 'right' }}>
                        <ConfirmButton
                          label="Cancelar"
                          title="Cancelar convite?"
                          description={`O link enviado para ${i.email} deixará de funcionar.`}
                          confirmLabel="Cancelar convite"
                          action={revokeInvite}
                          hidden={{ company_id: companyId, invitation_id: i.id }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
