'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Alert, Avatar, Badge, Button, Card, EmptyState, SelectField, Skeleton } from '@/components/ui';
import { ConfirmButton } from '@/components/ui/client';
import { PERMISSIONS, ROLE_DEFAULTS, type Role } from '@/lib/catalog.generated';
import { friendlyError } from '@/lib/errors';
import { call, requireFb } from '@/lib/firebase';
import { ROLE_LABEL, STATUS_LABEL } from '@/lib/nav';
import { useCompany, useSession, type Member } from '@/lib/session';

const MODULE_LABEL: Record<string, string> = {
  agenda: 'Agenda', clientes: 'Clientes', servicos: 'Serviços', equipe: 'Equipe', comissoes: 'Comissões',
  financeiro: 'Financeiro', relatorios: 'Relatórios', pacotes: 'Pacotes', estoque: 'Estoque', comunicacao: 'Comunicação', empresa: 'Empresa',
};

export default function MemberPage() {
  const uid = useSearchParams().get('uid') ?? '';
  const { company, member: me, can } = useCompany();
  const { user } = useSession();
  const [member, setMember] = useState<Member | null | undefined>(undefined);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    return onSnapshot(
      doc(requireFb().db, `companies/${company.id}/members/${uid}`),
      (s) => setMember(s.exists() ? (s.data() as Member) : null),
      () => setMember(null),
    );
  }, [company.id, uid]);

  if (!can('users.manage')) return <Card><EmptyState icon={<Avatar name="?" />} title="Sem permissão para gerenciar acessos" /></Card>;
  if (member === undefined) return <Card><Skeleton height={120} /></Card>;
  if (member === null) return <Card><EmptyState icon={<Avatar name="?" />} title="Pessoa não encontrada" /></Card>;

  const name = member.displayName || member.email || 'Sem nome';
  const isOwner = me.role === 'owner';
  const isSelf = uid === user?.uid;
  const editable = member.role !== 'owner' && (isOwner || !['manager', 'finance'].includes(member.role)) && (!isSelf || isOwner);
  const canEditRole = editable || (isOwner && member.role === 'owner');
  const defaults = new Set(member.role === 'owner' ? PERMISSIONS.map((p) => p.key) : ROLE_DEFAULTS[member.role as Role]);
  const effective = new Set(member.perms);
  const modules = [...new Set(PERMISSIONS.map((p) => p.module))];
  const roleOptions = (isOwner ? ['owner', 'manager', 'finance', 'receptionist', 'professional'] : ['receptionist', 'professional']).map((r) => ({ value: r, label: ROLE_LABEL[r]! }));

  async function run(label: string, fn: () => Promise<unknown>, ok = 'Alterações salvas.') {
    setBusy(label);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Link href={`/app/usuarios?e=${company.id}`} className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Usuários e permissões</Link>
      <div className="bl-page-header">
        <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
          <Avatar name={name} />
          <div>
            <h1 className="bl-h1">{name}</h1>
            <span className="bl-muted">{member.email}</span>
          </div>
        </div>
        <span className="bl-spacer" />
        <Badge tone={member.status === 'active' ? 'success' : 'warning'}>{STATUS_LABEL[member.status]}</Badge>
      </div>

      {msg && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}
      {!editable && (
        <Alert tone="info">
          {member.role === 'owner' ? 'O proprietário tem acesso total e não pode ser restringido.' : 'Somente o proprietário pode alterar este acesso.'}
        </Alert>
      )}

      <Card title="Perfil de acesso">
        {canEditRole ? (
          <form
            className="bl-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void run('role', () => call('updateMember', { companyId: company.id, uid, role: fd.get('role'), isProfessional: fd.get('is_professional') === 'on' }));
            }}
          >
            <SelectField label="Perfil" name="role" defaultValue={member.role} options={roleOptions} />
            <label className="bl-check">
              <input type="checkbox" name="is_professional" defaultChecked={member.isProfessional} />
              <span>Atende clientes na agenda</span>
            </label>
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}><Button type="submit" loading={busy === 'role'}>Salvar perfil</Button></div>
          </form>
        ) : (
          <p style={{ margin: 0 }}><Badge tone="brand">{ROLE_LABEL[member.role]}</Badge></p>
        )}
      </Card>

      <section id="permissoes" className="bl-stack">
        <div>
          <h2 className="bl-h2">Permissões</h2>
          <p className="bl-muted" style={{ margin: '4px 0 0' }}>
            O padrão vem do perfil <strong>{ROLE_LABEL[member.role]}</strong>. Ajuste individualmente quando precisar; cada ação é validada no servidor.
          </p>
        </div>
        {modules.map((module) => (
          <Card key={module} title={MODULE_LABEL[module] ?? module} flat>
            <div className="bl-stack-sm">
              {PERMISSIONS.filter((p) => p.module === module).map((p) => {
                const override = member.overrides?.[p.key];
                const allowed = member.role === 'owner' || effective.has(p.key);
                const value = override === undefined ? 'default' : override ? 'grant' : 'deny';
                return (
                  <div key={p.key} className="bl-row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--bl-neutral-border)' }}>
                    <div style={{ flex: '1 1 260px' }}>
                      <strong className="bl-body-sm">{p.label}</strong>
                      <div className="bl-caption bl-muted">{p.description}</div>
                    </div>
                    <Badge tone={allowed ? 'success' : 'neutral'}>{allowed ? 'Permitido' : 'Sem acesso'}</Badge>
                    {editable && (
                      <>
                        <label className="sr-only" htmlFor={`perm-${p.key}`}>Ajuste para {p.label}</label>
                        <select
                          id={`perm-${p.key}`}
                          className="bl-select"
                          style={{ minHeight: 36, width: 190 }}
                          value={value}
                          disabled={busy === p.key}
                          onChange={(e) => {
                            const v = e.target.value;
                            void run(p.key, () => call('setMemberPermission', { companyId: company.id, uid, permission: p.key, granted: v === 'grant' ? true : v === 'deny' ? false : null }));
                          }}
                        >
                          <option value="default">Padrão do perfil ({defaults.has(p.key) ? 'sim' : 'não'})</option>
                          <option value="grant">Permitir</option>
                          <option value="deny">Bloquear</option>
                        </select>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
      </section>

      {editable && (
        <Card title="Acesso à empresa" flat>
          <div className="bl-row">
            <span className="bl-muted" style={{ flex: 1 }}>
              {member.status === 'active' ? 'Suspender bloqueia o acesso imediatamente. Todo o histórico é preservado.' : 'Reativar devolve o acesso com o mesmo perfil.'}
            </span>
            <ConfirmButton
              label={member.status === 'active' ? 'Suspender acesso' : 'Reativar acesso'}
              title={member.status === 'active' ? `Suspender ${name}?` : `Reativar ${name}?`}
              description={member.status === 'active' ? 'A pessoa perde o acesso a esta empresa até ser reativada.' : 'A pessoa volta a acessar esta empresa.'}
              confirmLabel={member.status === 'active' ? 'Suspender' : 'Reativar'}
              variant={member.status === 'active' ? 'danger' : 'secondary'}
              action={() => run('status', () => call('updateMember', { companyId: company.id, uid, status: member.status === 'active' ? 'suspended' : 'active' }))}
              hidden={{}}
            />
          </div>
        </Card>
      )}
    </>
  );
}
