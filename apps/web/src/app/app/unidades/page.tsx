'use client';
import { useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import { collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Alert, Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { ConfirmButton } from '@/components/ui/client';
import { friendlyError } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { useLiveQuery } from '@/lib/live';
import { useCompany } from '@/lib/session';
import { UnitForm, type UnitValues } from './unit-form';

type Unit = UnitValues & { name: string; isMain: boolean; active: boolean };

export default function UnitsPage() {
  const { company, can } = useCompany();
  const canManage = can('units.manage');
  const { db, auth } = requireFb();
  const units = useLiveQuery<Unit>(() => collection(db, `companies/${company.id}/units`), `units-${company.id}`);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const sorted = [...units.rows].sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.name.localeCompare(b.name, 'pt-BR'));
  const current = editing && editing !== 'new' ? sorted.find((u) => u.id === editing) : undefined;

  async function toggle(fd: FormData) {
    const id = String(fd.get('unit_id'));
    try {
      await updateDoc(doc(db, `companies/${company.id}/units/${id}`), {
        active: fd.get('active') === 'true', updatedAt: serverTimestamp(), updatedBy: auth.currentUser!.uid,
      });
      setMsg({ ok: true, text: 'Alterações salvas.' });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e) });
    }
  }

  return (
    <>
      <div className="bl-page-header">
        <div className="bl-stack-sm">
          <h1 className="bl-h1">Unidades</h1>
          <span className="bl-muted">Endereços onde seu negócio atende.</span>
        </div>
        <span className="bl-spacer" />
        {canManage && !editing && (
          <Button icon={<Plus size={18} />} onClick={() => { setMsg(null); setEditing('new'); }}>Nova unidade</Button>
        )}
      </div>

      {msg && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}
      {units.error ? <Alert tone="danger">Não foi possível carregar as unidades.</Alert> : null}

      {canManage && editing && (
        <Card title={current ? `Editar ${current.name}` : 'Nova unidade'}>
          <UnitForm
            key={editing}
            companyId={company.id}
            unit={current}
            onDone={(text) => {
              setEditing(null);
              setMsg(text ? { ok: true, text } : null);
            }}
          />
        </Card>
      )}

      {units.loading ? (
        <Card><div className="bl-stack-sm"><Skeleton height={20} /><Skeleton height={20} /></div></Card>
      ) : !sorted.length ? (
        <Card><EmptyState icon={<Building2 size={26} />} title="Nenhuma unidade" description="Cadastre o endereço onde você atende." /></Card>
      ) : (
        <div className="bl-table-wrap">
          <table className="bl-table">
            <thead>
              <tr><th>Unidade</th><th>Endereço</th><th>Status</th>{canManage && <th><span className="sr-only">Ações</span></th>}</tr>
            </thead>
            <tbody>
              {sorted.map((u) => {
                const address = [u.street && `${u.street}${u.number ? `, ${u.number}` : ''}`, u.district, u.city && `${u.city}${u.state ? `/${u.state}` : ''}`].filter(Boolean).join(' · ');
                return (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong> {u.isMain && <Badge tone="brand">Principal</Badge>}</td>
                    <td className={address ? undefined : 'bl-muted'}>{address || 'Endereço não informado'}</td>
                    <td>{u.active ? <Badge tone="success">Ativa</Badge> : <Badge>Inativa</Badge>}</td>
                    {canManage && (
                      <td>
                        <div className="bl-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                          <Button variant="secondary" size="sm" onClick={() => { setMsg(null); setEditing(u.id); }}>Editar</Button>
                          {!u.isMain && (
                            <ConfirmButton
                              label={u.active ? 'Desativar' : 'Reativar'}
                              title={u.active ? `Desativar ${u.name}?` : `Reativar ${u.name}?`}
                              description={u.active ? 'A unidade deixa de aparecer para novos agendamentos. O histórico é preservado.' : 'A unidade volta a ficar disponível.'}
                              confirmLabel={u.active ? 'Desativar' : 'Reativar'}
                              variant={u.active ? 'danger' : 'secondary'}
                              action={toggle}
                              hidden={{ unit_id: u.id, active: String(!u.active) }}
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
