'use client';
import { useActionState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Button, FormMessage, TextField } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';
import type { Client } from '@/lib/agenda';
import { friendlyError, initialActionState, type ActionState } from '@/lib/errors';
import { requireFb } from '@/lib/firebase';
import { isValidEmail, isValidPhone, onlyDigits } from '@/lib/validation';

/** Cadastro/edição de cliente. Chama onSaved com o id gravado. */
export function ClientForm({ companyId, client, onSaved, onCancel, compact }: {
  companyId: string; client?: Client | null; onSaved: (id: string, name: string) => void; onCancel: () => void; compact?: boolean;
}) {
  const [state, action] = useActionState(async (_: ActionState, fd: FormData): Promise<ActionState> => {
    const s = (k: string) => String(fd.get(k) ?? '').trim();
    const name = s('name').replace(/\s+/g, ' ');
    const phone = onlyDigits(s('phone'));
    const email = s('email').toLowerCase();
    const birthDate = s('birthDate');
    const fe: Record<string, string> = {};
    if (name.length < 2) fe.name = 'Informe o nome.';
    if (!isValidPhone(phone)) fe.phone = 'Celular inválido. Inclua o DDD.';
    if (email && !isValidEmail(email)) fe.email = 'E-mail inválido.';
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) fe.birthDate = 'Data inválida.';
    if (Object.keys(fe).length) return { ok: false, message: 'Revise os campos destacados.', fieldErrors: fe };
    const { db, auth } = requireFb();
    const values = {
      name, nameLower: name.toLowerCase(), phone: phone || null, email: email || null,
      birthDate: birthDate || null, birthMMDD: birthDate ? birthDate.slice(5, 7) + birthDate.slice(8, 10) : null,
      notes: s('notes').slice(0, 2000), preferences: s('preferences').slice(0, 1000),
      tags: s('tags').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10),
      active: compact ? true : fd.get('active') === 'on',
      updatedAt: serverTimestamp(), updatedBy: auth.currentUser!.uid,
    };
    try {
      if (client) {
        await updateDoc(doc(db, `companies/${companyId}/clients/${client.id}`), values);
        onSaved(client.id, name);
      } else {
        const ref = await addDoc(collection(db, `companies/${companyId}/clients`), {
          ...values, source: 'staff', consentAt: null, professionalUids: [], visitsCount: 0, lastVisitAt: null, createdAt: serverTimestamp(),
        });
        onSaved(ref.id, name);
      }
      return { ok: true, message: null };
    } catch (e) {
      return { ok: false, message: friendlyError(e, 'Não foi possível salvar o cliente.') };
    }
  }, initialActionState);
  const fe = state.fieldErrors ?? {};
  const c = client;

  return (
    <form action={action} className="bl-stack" noValidate>
      <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        <TextField label="Nome" name="name" defaultValue={c?.name ?? ''} error={fe.name} maxLength={120} autoComplete="off" />
        <TextField label="Celular / WhatsApp" name="phone" type="tel" inputMode="tel" defaultValue={c?.phone ?? ''} optional error={fe.phone} placeholder="(11) 99999-0000" />
        {!compact && <TextField label="E-mail" name="email" type="email" defaultValue={c?.email ?? ''} optional error={fe.email} />}
        {!compact && <TextField label="Aniversário" name="birthDate" type="date" defaultValue={c?.birthDate ?? ''} optional error={fe.birthDate} />}
      </div>
      {!compact && (
        <>
          <div className="bl-field">
            <label className="bl-label" htmlFor="f-preferences">Preferências <span className="bl-optional">(opcional)</span></label>
            <textarea id="f-preferences" name="preferences" className="bl-textarea" rows={2} maxLength={1000} defaultValue={c?.preferences ?? ''} placeholder="Ex.: prefere água sem gás, tom de esmalte favorito" />
          </div>
          <div className="bl-field">
            <label className="bl-label" htmlFor="f-notes">Observações <span className="bl-optional">(opcional)</span></label>
            <textarea id="f-notes" name="notes" className="bl-textarea" rows={3} maxLength={2000} defaultValue={c?.notes ?? ''} placeholder="Ex.: alergias, cuidados especiais" />
          </div>
          <TextField label="Etiquetas" name="tags" defaultValue={(c?.tags ?? []).join(', ')} optional hint="Separe por vírgulas. Ex.: VIP, noiva" />
          <label className="bl-check"><input type="checkbox" name="active" defaultChecked={c?.active ?? true} /><span>Cliente ativo</span></label>
        </>
      )}
      <FormMessage state={state} />
      <div className="bl-row" style={{ justifyContent: 'flex-end' }}>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <SubmitButton>{c ? 'Salvar' : 'Cadastrar cliente'}</SubmitButton>
      </div>
    </form>
  );
}
