'use client';
import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import { FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { call } from '@/lib/firebase';
import { isValidDocument, isValidPhone, isValidSlug, onlyDigits, slugify } from '@/lib/validation';

export function NewCompanyForm({ specialties }: { specialties: Array<{ value: string; label: string }> }) {
  const router = useRouter();
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const tradeName = String(fd.get('trade_name') ?? '').trim();
    const slugValue = slugify(String(fd.get('slug') ?? '') || tradeName);
    const phone = String(fd.get('phone') ?? '').trim();
    const document = String(fd.get('document') ?? '').trim();
    const chosen = fd.getAll('specialties').map(String);
    const fieldErrors: Record<string, string> = {};
    if (tradeName.length < 2) fieldErrors.trade_name = 'Informe o nome do negócio.';
    if (!isValidSlug(slugValue)) fieldErrors.slug = 'Use de 3 a 48 letras minúsculas, números e hífens.';
    if (!isValidPhone(phone)) fieldErrors.phone = 'Telefone inválido. Inclua o DDD.';
    if (!isValidDocument(document)) fieldErrors.document = 'CPF ou CNPJ inválido.';
    if (chosen.length === 0) fieldErrors.specialties = 'Selecione ao menos uma especialidade.';
    if (Object.keys(fieldErrors).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors };
    try {
      const { companyId } = await call<{ companyId: string }>('createCompany', {
        tradeName, slug: slugValue, kind: fd.get('kind') === 'autonomous' ? 'autonomous' : 'establishment',
        specialties: chosen, phone: onlyDigits(phone), document: onlyDigits(document),
      });
      router.replace(`/app?e=${companyId}&bemvindo=1`);
      return { ok: true, message: null };
    } catch (e) {
      const message = friendlyError(e, 'Não foi possível cadastrar o negócio.');
      const isSlug = (e as { details?: { code?: string } }).details?.code === 'BLY_SLUG_TAKEN';
      return { ok: false, message, fieldErrors: isSlug ? { slug: message } : undefined };
    }
  }, initialActionState);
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
