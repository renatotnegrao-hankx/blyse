'use client';
import { useActionState, useState } from 'react';
import { FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { initialActionState } from '@/lib/errors';
import { slugify } from '@/lib/validation';
import { createCompany } from '../actions';

export function NewCompanyForm({ specialties }: { specialties: Array<{ value: string; label: string }> }) {
  const [state, action] = useActionState(createCompany, initialActionState);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const fe = state.fieldErrors ?? {};

  return (
    <form action={action} className="bl-card bl-stack" noValidate>
      <fieldset className="bl-choice" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="bl-label" style={{ marginBottom: 8 }}>Como você vai usar o Blyse?</legend>
        <label>
          <input type="radio" name="kind" value="establishment" defaultChecked />
          <span><strong>Estabelecimento</strong><br /><span className="bl-body-sm bl-muted">Salão, barbearia, clínica ou estúdio com equipe.</span></span>
        </label>
        <label>
          <input type="radio" name="kind" value="autonomous" />
          <span><strong>Profissional autônomo</strong><br /><span className="bl-body-sm bl-muted">Você atende sozinho(a), em espaço próprio ou a domicílio.</span></span>
        </label>
      </fieldset>

      <TextField
        label="Nome do negócio"
        name="trade_name"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          if (!slugTouched) setSlug(slugify(e.target.value));
        }}
        error={fe.trade_name}
        autoComplete="organization"
      />
      <TextField
        label="Endereço do seu agendamento online"
        name="slug"
        prefix="blyse.app/"
        value={slug}
        onChange={(e) => {
          setSlugTouched(true);
          setSlug(e.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').slice(0, 48));
        }}
        onBlur={() => setSlug(slugify(slug))}
        hint="É o link que seus clientes usarão para agendar."
        error={fe.slug}
        autoCapitalize="none"
      />

      <fieldset style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={fe.specialties ? 'spec-err' : undefined}>
        <legend className="bl-label" style={{ marginBottom: 8 }}>Especialidades</legend>
        <div className="bl-chips">
          {specialties.map((s) => (
            <label key={s.value}>
              <input type="checkbox" name="specialties" value={s.value} />
              {s.label}
            </label>
          ))}
        </div>
        {fe.specialties && <span id="spec-err" className="bl-error-text" role="alert">{fe.specialties}</span>}
      </fieldset>

      <TextField label="WhatsApp do negócio" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-0000" optional error={fe.phone} />
      <TextField label="CPF ou CNPJ" name="document" inputMode="numeric" optional hint="Usado em recibos e na assinatura do Blyse." error={fe.document} />

      <FormMessage state={state} />
      <SubmitButton block>Cadastrar e continuar</SubmitButton>
    </form>
  );
}
