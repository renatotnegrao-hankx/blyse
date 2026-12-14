'use client';
import { useActionState } from 'react';
import { FormMessage } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { initialActionState } from '@/lib/errors';
import { resendConfirmation } from '../actions';

export function ResendForm({ email }: { email: string }) {
  const [state, action] = useActionState(resendConfirmation, initialActionState);
  return (
    <form action={action} className="bl-stack">
      <input type="hidden" name="email" value={email} />
      <FormMessage state={state} />
      <SubmitButton variant="secondary">Reenviar e-mail</SubmitButton>
    </form>
  );
}
