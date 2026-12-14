import type { Metadata } from 'next';
import { CalendarDays, Plus, Sparkles } from 'lucide-react';
import tokens from '@/styles/tokens.json';
import { Alert, Avatar, Badge, Button, Card, EmptyState, Logo, SelectField, Skeleton, TextField } from '@/components/ui';

export const metadata: Metadata = { title: 'Design System' };

export default function DesignSystemPage() {
  const colorGroups = Object.entries(tokens.color) as Array<[string, Record<string, string>]>;
  return (
    <main className="bl-content">
      <div className="bl-row"><Logo size={32} /><Badge tone="brand">Design System</Badge></div>
      <p className="bl-muted" style={{ margin: 0 }}>
        Referência viva gerada a partir de <code>packages/design-tokens/tokens.json</code> — a mesma fonte usada pelo app Flutter.
      </p>

      <Card title="Cores">
        <div className="bl-stack">
          {colorGroups.map(([group, values]) => (
            <div key={group} className="bl-stack-sm">
              <strong className="bl-label" style={{ textTransform: 'capitalize' }}>{group}</strong>
              <div className="bl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
                {Object.entries(values).map(([k, v]) => (
                  <div key={k} className="bl-swatch">
                    <div style={{ background: v }} />
                    <div><strong>{k}</strong><br /><span className="bl-muted">{v}</span></div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Tipografia — Plus Jakarta Sans">
        <div className="bl-stack-sm">
          <p className="bl-display">Display 32</p>
          <p className="bl-h1">Título 1 · 24</p>
          <p className="bl-h2">Título 2 · 20</p>
          <p className="bl-h3">Título 3 · 17</p>
          <p style={{ margin: 0 }}>Corpo 15 — texto de leitura com boa legibilidade em telas pequenas.</p>
          <p className="bl-body-sm" style={{ margin: 0 }}>Corpo pequeno 13</p>
          <p className="bl-caption bl-muted" style={{ margin: 0 }}>Legenda 12</p>
        </div>
      </Card>

      <Card title="Botões">
        <div className="bl-row">
          <Button icon={<Plus size={18} />}>Primário</Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="ghost">Discreto</Button>
          <Button variant="danger">Cancelar atendimento</Button>
          <Button loading>Salvando</Button>
          <Button disabled>Desabilitado</Button>
          <Button size="sm">Pequeno</Button>
        </div>
      </Card>

      <Card title="Campos">
        <div className="bl-grid">
          <TextField label="Nome" name="ds-name" placeholder="Ana Paula Souza" />
          <TextField label="E-mail" name="ds-email" optional hint="Usado para lembretes." />
          <TextField label="Telefone" name="ds-phone" error="Telefone inválido." defaultValue="1199" />
          <SelectField label="Profissional" name="ds-select" options={[{ value: '1', label: 'Selecionar profissional' }]} />
        </div>
      </Card>

      <Card title="Alertas e badges">
        <div className="bl-stack">
          <Alert tone="success">Pagamento recebido.</Alert>
          <Alert tone="danger">Horário em conflito com outro agendamento.</Alert>
          <Alert tone="warning">Estoque abaixo do mínimo.</Alert>
          <Alert tone="info">Lembrete enviado pelo WhatsApp.</Alert>
          <div className="bl-row">
            <Badge>Neutro</Badge><Badge tone="brand">Marca</Badge><Badge tone="success">Confirmado</Badge>
            <Badge tone="warning">Pendente</Badge><Badge tone="danger">Cancelado</Badge>
          </div>
        </div>
      </Card>

      <div className="bl-grid">
        <Card title="Estado vazio">
          <EmptyState icon={<CalendarDays size={26} />} title="Nenhum agendamento" description="Os horários marcados aparecerão aqui." />
        </Card>
        <Card title="Carregando">
          <div className="bl-stack-sm"><Skeleton width="60%" /><Skeleton height={28} width="40%" /><Skeleton height={80} /></div>
        </Card>
        <Card title="Avatar e ícones lineares">
          <div className="bl-row"><Avatar name="Ana Paula" /><Avatar name="Rafael Costa" /><Sparkles size={22} strokeWidth={1.75} color="var(--bl-brand-magenta)" /></div>
        </Card>
      </div>
    </main>
  );
}
