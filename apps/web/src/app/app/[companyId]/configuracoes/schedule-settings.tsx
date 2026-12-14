'use client';
import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Alert, Button, Card, SelectField, TextField } from '@/components/ui';
import { CopyField } from '@/components/ui/client';
import { WeekHoursEditor, weekHoursProblem } from '@/components/week-hours';
import type { WeekHours } from '@/lib/agenda';
import { siteUrl } from '@/lib/env';
import { friendlyError } from '@/lib/errors';
import { call } from '@/lib/firebase';
import { useCompany } from '@/lib/session';

type Online = { enabled: boolean; minAdvanceMin: number; maxDaysAhead: number; stepMin: number; cancellationNotice: string };

export function ScheduleSettings() {
  const { company, can } = useCompany();
  const editable = can('settings.manage');
  const [hours, setHours] = useState<WeekHours>((company.businessHours ?? {}) as WeekHours);
  const [online, setOnline] = useState<Online>({ enabled: false, minAdvanceMin: 120, maxDaysAhead: 30, stepMin: 15, cancellationNotice: '', ...(company.onlineBooking ?? {}) });
  const [msg, setMsg] = useState<{ ok: boolean; text: string; where: 'hours' | 'online' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const link = `${siteUrl()}/agendar/${company.slug}`;

  async function save(where: 'hours' | 'online') {
    if (where === 'hours') {
      const p = weekHoursProblem(hours);
      if (p) return setMsg({ ok: false, text: p, where });
    }
    setBusy(where);
    setMsg(null);
    try {
      await call('updateCompanySchedule', { companyId: company.id, ...(where === 'hours' ? { businessHours: hours } : { onlineBooking: online }) });
      setMsg({ ok: true, text: where === 'hours' ? 'Horário de funcionamento salvo.' : 'Agendamento online atualizado.', where });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e), where });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Card title="Horário de funcionamento">
        <p className="bl-hint" style={{ marginTop: 0 }}>Vale para toda a equipe. Cada profissional pode ter um horário próprio dentro deste.</p>
        <WeekHoursEditor value={hours} onChange={setHours} disabled={!editable} />
        {msg?.where === 'hours' && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}
        {editable && <div className="bl-row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><Button loading={busy === 'hours'} onClick={() => save('hours')}>Salvar horários</Button></div>}
      </Card>

      <Card title="Agendamento online">
        <fieldset disabled={!editable} className="bl-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <label className="bl-check"><input type="checkbox" checked={online.enabled} onChange={(e) => setOnline({ ...online, enabled: e.target.checked })} /><span><strong>Receber agendamentos pelo link</strong> — só serviços e profissionais marcados como “online”.</span></label>
          <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            <SelectField label="Antecedência mínima" name="adv" value={String(online.minAdvanceMin)} onChange={(e) => setOnline({ ...online, minAdvanceMin: Number(e.target.value) })}
              options={[[0, 'Sem mínimo'], [30, '30 minutos'], [60, '1 hora'], [120, '2 horas'], [240, '4 horas'], [720, '12 horas'], [1440, '1 dia'], [2880, '2 dias']].map(([v, l]) => ({ value: String(v), label: String(l) }))} />
            <SelectField label="Até quantos dias à frente" name="ahead" value={String(online.maxDaysAhead)} onChange={(e) => setOnline({ ...online, maxDaysAhead: Number(e.target.value) })}
              options={[7, 14, 30, 45, 60, 90].map((v) => ({ value: String(v), label: `${v} dias` }))} />
            <SelectField label="Intervalo entre horários oferecidos" name="step" value={String(online.stepMin)} onChange={(e) => setOnline({ ...online, stepMin: Number(e.target.value) })}
              options={[10, 15, 20, 30, 60].map((v) => ({ value: String(v), label: `${v} min` }))} />
          </div>
          <TextField label="Aviso ao cliente" name="notice" optional value={online.cancellationNotice} maxLength={300}
            onChange={(e) => setOnline({ ...online, cancellationNotice: e.target.value })} placeholder="Ex.: Cancelamentos com até 24h de antecedência pelo WhatsApp." />
        </fieldset>
        {company.onlineBooking?.enabled && (
          <div className="bl-stack-sm" style={{ marginTop: 16 }}>
            <CopyField label="Link de agendamento para divulgar" value={link} />
            <a href={link} target="_blank" rel="noopener noreferrer" className="bl-body-sm"><ExternalLink size={14} aria-hidden /> Abrir página de agendamento</a>
          </div>
        )}
        {msg?.where === 'online' && <Alert tone={msg.ok ? 'success' : 'danger'}>{msg.text}</Alert>}
        {editable && <div className="bl-row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><Button loading={busy === 'online'} onClick={() => save('online')}>Salvar</Button></div>}
      </Card>
    </>
  );
}
