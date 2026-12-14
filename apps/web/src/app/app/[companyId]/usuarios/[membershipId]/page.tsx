import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Alert, Avatar, Badge, Card, SelectField } from '@/components/ui';
import { ConfirmButton, SubmitButton } from '@/components/ui/client';
import { getCompanyContext } from '@/lib/data';
import { ROLE_LABEL, STATUS_LABEL } from '@/lib/nav';
import { setPermission, updateMember } from '../actions';

export const metadata: Metadata = { title: 'Gerenciar acesso' };

const MODULE_LABEL: Record<string, string> = {
  agenda: 'Agenda', clientes: 'Clientes', servicos: 'Serviços', equipe: 'Equipe', comissoes: 'Comissões',
  financeiro: 'Financeiro', relatorios: 'Relatórios', pacotes: 'Pacotes', estoque: 'Estoque', comunicacao: 'Comunicação', empresa: 'Empresa',
};

export default async function MemberPage({ params, searchParams }: { params: Promise<{ companyId: string; membershipId: string }>; searchParams: Promise<{ salvo?: string; erro?: string }> }) {
  const { companyId, membershipId } = await params;
  const sp = await searchParams;
  const { supabase, permissions, membership: me, user } = await getCompanyContext(companyId);
  if (!permissions.has('users.manage')) notFound();

  const [{ data: m }, { data: catalog }, { data: roleDefaults }, { data: overrides }] = await Promise.all([
    supabase.from('memberships').select('id, role, status, is_professional, display_name, user_id, profiles(full_name, email)').eq('id', membershipId).eq('company_id', companyId).maybeSingle(),
    supabase.from('permissions').select('key, module, label, description').order('module').order('key'),
    supabase.from('role_permissions').select('role, permission_key'),
    supabase.from('member_permission_overrides').select('permission_key, granted').eq('membership_id', membershipId),
  ]);
  if (!m) notFound();
  const member = m as unknown as { id: string; role: string; status: string; is_professional: boolean; display_name: string | null; user_id: string; profiles: { full_name: string; email: string | null } | null };
  const name = member.display_name || member.profiles?.full_name || member.profiles?.email || 'Sem nome';
  const isOwner = me.role === 'owner';
  const isSelf = member.user_id === user.id;
  const editable = member.role !== 'owner' && (isOwner || !['manager', 'finance'].includes(member.role)) && (!isSelf || isOwner);

  const defaults = new Set((roleDefaults ?? []).filter((r) => r.role === member.role).map((r) => r.permission_key));
  const ov = new Map((overrides ?? []).map((o) => [o.permission_key, o.granted]));
  const grouped = new Map<string, NonNullable<typeof catalog>>();
  for (const p of catalog ?? []) grouped.set(p.module, [...(grouped.get(p.module) ?? []), p]);

  const roleOptions = (isOwner ? ['owner', 'manager', 'finance', 'receptionist', 'professional'] : ['receptionist', 'professional']).map((r) => ({ value: r, label: ROLE_LABEL[r]! }));
  const hidden = { company_id: companyId, membership_id: membershipId, back: 'detail' };

  return (
    <>
      <Link href={`/app/${companyId}/usuarios`} className="bl-row bl-body-sm"><ArrowLeft size={16} aria-hidden /> Usuários e permissões</Link>
      <div className="bl-page-header">
        <div className="bl-row" style={{ flexWrap: 'nowrap' }}>
          <Avatar name={name} />
          <div>
            <h1 className="bl-h1">{name}</h1>
            <span className="bl-muted">{member.profiles?.email}</span>
          </div>
        </div>
        <span className="bl-spacer" />
        <Badge tone={member.status === 'active' ? 'success' : 'warning'}>{STATUS_LABEL[member.status]}</Badge>
      </div>

      {sp.salvo && <Alert tone="success">Alterações salvas.</Alert>}
      {sp.erro && <Alert tone="danger">{sp.erro}</Alert>}
      {!editable && (
        <Alert tone="info">
          {member.role === 'owner' ? 'O proprietário tem acesso total e não pode ser restringido.' : 'Somente o proprietário pode alterar este acesso.'}
        </Alert>
      )}

      <Card title="Perfil de acesso">
        {editable || (isOwner && member.role === 'owner') ? (
          <form action={updateMember} className="bl-stack">
            {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <input type="hidden" name="is_professional_present" value="1" />
            <SelectField label="Perfil" name="role" defaultValue={member.role} options={roleOptions} />
            <label className="bl-check">
              <input type="checkbox" name="is_professional" defaultChecked={member.is_professional} />
              <span>Atende clientes na agenda</span>
            </label>
            <div className="bl-row" style={{ justifyContent: 'flex-end' }}><SubmitButton>Salvar perfil</SubmitButton></div>
          </form>
        ) : (
          <p style={{ margin: 0 }}><Badge tone="brand">{ROLE_LABEL[member.role]}</Badge></p>
        )}
      </Card>

      <section id="permissoes" className="bl-stack">
        <div>
          <h2 className="bl-h2">Permissões</h2>
          <p className="bl-muted" style={{ margin: '4px 0 0' }}>
            O padrão vem do perfil <strong>{ROLE_LABEL[member.role]}</strong>. Ajuste individualmente quando precisar; o sistema valida cada ação no servidor.
          </p>
        </div>
        {[...grouped.entries()].map(([module, perms]) => (
          <Card key={module} title={MODULE_LABEL[module] ?? module} flat>
            <div className="bl-stack-sm">
              {perms.map((p) => {
                const override = ov.get(p.key);
                const effective = member.role === 'owner' ? true : override ?? defaults.has(p.key);
                const state = override === undefined ? 'default' : override ? 'grant' : 'deny';
                return (
                  <div key={p.key} className="bl-row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--bl-neutral-border)' }}>
                    <div style={{ flex: '1 1 260px' }}>
                      <strong className="bl-body-sm">{p.label}</strong>
                      <div className="bl-caption bl-muted">{p.description}</div>
                    </div>
                    <Badge tone={effective ? 'success' : 'neutral'}>{effective ? 'Permitido' : 'Sem acesso'}</Badge>
                    {editable && (
                      <form action={setPermission} className="bl-row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                        <input type="hidden" name="company_id" value={companyId} />
                        <input type="hidden" name="membership_id" value={membershipId} />
                        <input type="hidden" name="permission" value={p.key} />
                        <label className="sr-only" htmlFor={`perm-${p.key}`}>Ajuste para {p.label}</label>
                        <select id={`perm-${p.key}`} name="value" defaultValue={state} className="bl-select" style={{ minHeight: 36, width: 170 }}>
                          <option value="default">Padrão do perfil ({defaults.has(p.key) ? 'sim' : 'não'})</option>
                          <option value="grant">Permitir</option>
                          <option value="deny">Bloquear</option>
                        </select>
                        <SubmitButton size="sm" variant="secondary">Aplicar</SubmitButton>
                      </form>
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
              action={updateMember}
              hidden={{ ...hidden, status: member.status === 'active' ? 'suspended' : 'active' }}
            />
          </div>
        </Card>
      )}
    </>
  );
}
