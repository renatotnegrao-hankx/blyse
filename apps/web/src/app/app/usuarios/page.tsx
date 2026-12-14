'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Users } from 'lucide-react';
import { collection, orderBy, query, where } from 'firebase/firestore';
import { Alert, Avatar, Badge, Card, EmptyState, Skeleton } from '@/components/ui';
import { ConfirmButton } from '@/components/ui/client';
import { friendlyError } from '@/lib/errors';
import { call, requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { ROLE_LABEL, STATUS_LABEL } from '@/lib/nav';
import { useCompany, useSession, type Member } from '@/lib/session';
import { InviteForm } from './invite-form';

type Invite = { email: string; role: string; expiresAt: { toDate(): Date } };

export default function UsersPage() {
  const { company, member: me, can } = useCompany();
  const { user } = useSession();
  const canManage = can('users.manage');
  const canView = canManage || can('team.view');
  const db = requireFb().db;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const members = useLiveQuery<Member>(() => (canView ? collection(db, `companies/${company.id}/members`) : null), `m-${company.id}-${canView}`);
  const invites = useLiveQuery<Invite>(
    () => (canManage ? query(collection(db, `companies/${company.id}/invitations`), where('status', '==', 'open'), orderBy('createdAt', 'desc')) : null),
    `i-${company.id}-${canManage}`,
  );
  const rows = members.rows.filter((m) => m.status !== 'removed').sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
  const now = Date.now();

  async function revoke(fd: FormData) {
    try {
      await call('revokeInvitation', { companyId: company.id, invitationId: String(fd.get('invitation_id')) });
      setMsg({ ok: true, text: 'Convite cancelado.' });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e) });
    }
  }

  if (!canView) {
    return (
      <Card><EmptyState icon={<Users size={26} />} title="Sem acesso à equipe" description="Peça a quem administra a empresa para liberar a visualização da equipe." /></Card>
    );
  }

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Usuários e permissões</h1>
          <span className="bl-muted">Quem acessa o Blyse e o que cada pessoa pode fazer.</span>
        </div>
      </div>

      {msg && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}
      {members.error ? <Alert tone="danger">Não foi possível carregar a equipe.</Alert> : null}

      {canManage && (
        <Card title="Convidar pessoa">
          <InviteForm companyId={company.id} isOwner={me.role === 'owner'} />
        </Card>
      )}

      <Card title="Equipe" flat>
        {members.loading ? (
          <div className="bl-stack-sm"><Skeleton height={40} /><Skeleton height={40} /></div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Users size={26} />} title="Ninguém por aqui ainda" description="Convide sua equipe para começar." />
        ) : (
          <div className="bl-table-wrap" style={{ border: 0 }}>
            <table className="bl-table">
              <thead>
                <tr><th>Pessoa</th><th>Perfil</th><th>Status</th>{canManage && <th><span className="sr-only">Ações</span></th>}</tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const name = m.displayName || m.email || 'Sem nome';
                  return (
                    <tr key={m.id}>
                      <td>
                        <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
                          <Avatar name={name} />
                          <span>
                            <strong>{name}</strong>{m.uid === user?.uid && <span className="bl-muted"> (você)</span>}
                            {m.email && <div className="bl-caption bl-muted">{m.email}</div>}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="bl-row" style={{ gap: 6 }}>
                          <Badge tone={m.role === 'owner' ? 'brand' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>
                          {m.isProfessional && m.role !== 'professional' && <Badge>Atende</Badge>}
                        </div>
                      </td>
                      <td><Badge tone={m.status === 'active' ? 'success' : 'warning'}>{STATUS_LABEL[m.status]}</Badge></td>
                      {canManage && (
                        <td style={{ textAlign: 'right' }}>
                          <Link href={`/app/usuarios/pessoa?e=${company.id}&uid=${m.uid}`} className="bl-btn bl-btn--secondary bl-btn--sm">Gerenciar</Link>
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

      {canManage && invites.rows.length > 0 && (
        <Card title="Convites pendentes" flat>
          <div className="bl-table-wrap" style={{ border: 0 }}>
            <table className="bl-table">
              <thead><tr><th>E-mail</th><th>Perfil</th><th>Validade</th><th><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {invites.rows.map((i) => {
                  const exp = i.expiresAt.toDate();
                  return (
                    <tr key={i.id}>
                      <td>{i.email}</td>
                      <td>{ROLE_LABEL[i.role]}</td>
                      <td>{exp.getTime() < now ? <Badge tone="danger">Expirado</Badge> : exp.toLocaleDateString('pt-BR')}</td>
                      <td style={{ textAlign: 'right' }}>
                        <ConfirmButton
                          label="Cancelar"
                          title="Cancelar convite?"
                          description={`O link enviado para ${i.email} deixará de funcionar.`}
                          confirmLabel="Cancelar convite"
                          action={revoke}
                          hidden={{ invitation_id: i.id }}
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
