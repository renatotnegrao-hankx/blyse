import { BarChart3, Boxes, CalendarDays, MessageCircle, Package, Users, UserCog, Wallet } from 'lucide-react';
import { Logo } from '@/components/ui';

const FEATURES = [
  { icon: CalendarDays, label: 'Agenda inteligente' },
  { icon: Users, label: 'Clientes e relacionamento' },
  { icon: UserCog, label: 'Equipe e comissões' },
  { icon: Wallet, label: 'Financeiro completo' },
  { icon: Package, label: 'Pacotes e assinaturas' },
  { icon: Boxes, label: 'Estoque e produtos' },
  { icon: MessageCircle, label: 'Automação e WhatsApp' },
  { icon: BarChart3, label: 'Relatórios e indicadores' },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bl-auth">
      <aside className="bl-auth-aside" aria-hidden>
        <Logo size={44} light />
        <div>
          <p className="bl-display" style={{ maxWidth: 420 }}>Gestão profissional para negócios de beleza.</p>
          <ul>
            {FEATURES.map(({ icon: Icon, label }) => (
              <li key={label}>
                <Icon size={20} strokeWidth={1.75} /> {label}
              </li>
            ))}
          </ul>
        </div>
        <p className="bl-caption" style={{ opacity: 0.8 }}>© {new Date().getFullYear()} Blyse</p>
      </aside>
      <main className="bl-auth-main">
        <div className="bl-auth-card">{children}</div>
      </main>
    </div>
  );
}
