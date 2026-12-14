'use client';
import { useActionState } from 'react';
import { FormMessage, SelectField, TextField } from '@/components/ui';
import { CopyField, SubmitButton } from '@/components/ui/client';
import { friendlyError, type ActionState } from '@/lib/errors';
import { call } from '@/lib/firebase';
import { siteUrl } from '@/lib/env';
import { isValidEmail } from '@/lib/validation';

type InviteState = ActionState & { link?: string };
const initial: InviteState = { ok: false, message: null };

export function InviteForm({ companyId, isOwner }: { companyId: string; isOwner: boolean }) {
  const [state, action] = useActionState(async (_: InviteState, fd: FormData): Promise<InviteState> => {
    const email = String(fd.get('email') ?? '').trim().toLowerCase();
    const role = String(fd.get('role') ?? '');
    if (!isValidEmail(email)) return { ok: false, message: 'Informe um e-mail válido.', fieldErrors: { email: 'E-mail inválido.' } };
    try {
      const { token } = await call<{ token: string }>('createInvitation', {
        companyId, email, role, isProfessional: role === 'professional' || fd.get('is_professional') === 'on',
      });
      return {
        ok: true,
        message: `Convite criado para ${email}. Copie o link abaixo e envie pelo WhatsApp ou e-mail — por segurança ele não será exibido de novo.`,
        link: `${siteUrl()}/convite/${token}`,
      };
    } catch (e) {
      return { ok: false, message: friendlyError(e, 'Não foi possível criar o convite.') };
    }
  }, initial);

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
