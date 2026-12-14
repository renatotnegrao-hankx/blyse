'use client';
import { useActionState } from 'react';
import { FormMessage, SelectField, TextField } from '@/components/ui';
import { CopyField, SubmitButton } from '@/components/ui/client';
import { inviteMember, type InviteState } from './actions';

const initial: InviteState = { ok: false, message: null };

export function InviteForm({ companyId, isOwner }: { companyId: string; isOwner: boolean }) {
  const [state, action] = useActionState(inviteMember, initial);
  const roles = [
    { value: 'professional', label: 'Profissional — agenda e comissões próprias' },
    { value: 'receptionist', label: 'Recepcionista — agenda, clientes e recebimentos' },
    ...(isOwner
      ? [
          { value: 'manager', label: 'Gerente — gestão operacional' },
          { value: 'finance', label: 'Financeiro — contas, caixa e relatórios' },
        ]
      : []),
  ];
  return (
    <form action={action} className="bl-stack" noValidate>
      <input type="hidden" name="company_id" value={companyId} />
      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
        <TextField label="E-mail da pessoa" name="email" type="email" inputMode="email" error={state.fieldErrors?.email} />
        <SelectField label="Perfil de acesso" name="role" options={roles} defaultValue="professional" />
      </div>
      <label className="bl-check">
        <input type="checkbox" name="is_professional" />
        <span>Também atende clientes na agenda (gerente ou recepcionista que faz atendimentos)</span>
      </label>
      <FormMessage state={state} />
      {state.ok && state.link && <CopyField label="Link do convite (válido por 7 dias)" value={state.link} />}
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <SubmitButton>Gerar convite</SubmitButton>
      </div>
    </form>
  );
}
