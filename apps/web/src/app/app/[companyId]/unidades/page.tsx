import type { Metadata } from 'next';
import Link from 'next/link';
import { Building2, Plus } from 'lucide-react';
import { Alert, Badge, Card, EmptyState } from '@/components/ui';
import { ConfirmButton } from '@/components/ui/client';
import { getCompanyContext } from '@/lib/data';
import { toggleUnit } from './actions';
import { UnitForm } from './unit-form';

export const metadata: Metadata = { title: 'Unidades' };

export default async function UnitsPage({ params, searchParams }: { params: Promise<{ companyId: string }>; searchParams: Promise<{ nova?: string; editar?: string; salvo?: string; erro?: string }> }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const { supabase, permissions } = await getCompanyContext(companyId);
  const canManage = permissions.has('units.manage');
  const base = `/app/${companyId}/unidades`;

  const { data: units, error } = await supabase
    .from('units')
    .select('id, name, is_main, zip_code, street, number, complement, district, city, state, phone, active')
    .eq('company_id', companyId)
    .order('is_main', { ascending: false })
    .order('name');
  const editing = sp.editar ? units?.find((u) => u.id === sp.editar) : undefined;

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Unidades</h1>
          <span className="bl-muted">Endereços onde seu negócio atende.</span>
        </div>
        <span className="bl-spacer" />
        {canManage && !sp.nova && !editing && (
          <Link href={`${base}?nova=1`} className="bl-btn bl-btn--primary"><Plus size={18} aria-hidden /> Nova unidade</Link>
        )}
      </div>

      {sp.salvo && <Alert tone="success">Alterações salvas.</Alert>}
      {sp.erro && <Alert tone="danger">Não foi possível concluir. Verifique suas permissões.</Alert>}
      {error && <Alert tone="danger">Não foi possível carregar as unidades.</Alert>}

      {canManage && (sp.nova || editing) && (
        <Card title={editing ? `Editar ${editing.name}` : 'Nova unidade'}>
          <UnitForm companyId={companyId} unit={editing} cancelHref={base} />
        </Card>
      )}

      {!units?.length ? (
        <Card><EmptyState icon={<Building2 size={26} />} title="Nenhuma unidade" description="Cadastre o endereço onde você atende." /></Card>
      ) : (
        <div className="bl-table-wrap">
          <table className="bl-table">
            <thead>
              <tr><th>Unidade</th><th>Endereço</th><th>Status</th>{canManage && <th><span className="sr-only">Ações</span></th>}</tr>
            </thead>
            <tbody>
              {units.map((u) => {
                const address = [u.street && `${u.street}${u.number ? `, ${u.number}` : ''}`, u.district, u.city && `${u.city}${u.state ? `/${u.state}` : ''}`].filter(Boolean).join(' · ');
                return (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong> {u.is_main && <Badge tone="brand">Principal</Badge>}</td>
                    <td className={address ? undefined : 'bl-muted'}>{address || 'Endereço não informado'}</td>
                    <td>{u.active ? <Badge tone="success">Ativa</Badge> : <Badge>Inativa</Badge>}</td>
                    {canManage && (
                      <td>
                        <div className="bl-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                          <Link href={`${base}?editar=${u.id}`} className="bl-btn bl-btn--secondary bl-btn--sm">Editar</Link>
                          {!u.is_main && (
                            <ConfirmButton
                              label={u.active ? 'Desativar' : 'Reativar'}
                              title={u.active ? `Desativar ${u.name}?` : `Reativar ${u.name}?`}
                              description={u.active ? 'A unidade deixa de aparecer para novos agendamentos. O histórico é preservado.' : 'A unidade volta a ficar disponível.'}
                              confirmLabel={u.active ? 'Desativar' : 'Reativar'}
                              variant={u.active ? 'danger' : 'secondary'}
                              action={toggleUnit}
                              hidden={{ company_id: companyId, unit_id: u.id, active: String(!u.active) }}
                            />
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
