'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { requireFb } from '@/lib/firebase';
import { useEffect, useState } from 'react';
import {
  BarChart3, Banknote, Boxes, Building2, CalendarDays, CreditCard, Home, Megaphone, Menu, MessageCircle,
  Package, Percent, Receipt, Scissors, Settings, ShieldCheck, Truck, UserRoundCog, Users, Wallet, X, Zap,
  type LucideIcon,
} from 'lucide-react';
import { Avatar, Logo } from '@/components/ui';
import type { IconName, NavItem } from '@/lib/nav';

const ICONS: Record<IconName, LucideIcon> = {
  home: Home, calendar: CalendarDays, users: Users, scissors: Scissors, 'user-star': UserRoundCog, percent: Percent,
  wallet: Wallet, receipt: Receipt, cash: Banknote, package: Package, box: Boxes, truck: Truck, chart: BarChart3,
  megaphone: Megaphone, whatsapp: MessageCircle, bolt: Zap, building: Building2, shield: ShieldCheck,
  settings: Settings, card: CreditCard,
};

function isActive(pathname: string, href: string, base: string) {
  return href === base ? pathname === base : pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  items, base, companyId, companyName, roleLabel, userName, children,
}: {
  items: NavItem[]; base: string; companyId: string; companyName: string; roleLabel: string; userName: string; children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const available = items.filter((i) => i.href);
  const mobileTabs = available.slice(0, 4);

  return (
    <div className="bl-shell">
      {open && <div className="bl-scrim" onClick={() => setOpen(false)} aria-hidden />}
      <aside className="bl-sidebar" data-open={open} aria-label="Menu principal">
        <div className="bl-sidebar-brand bl-row">
          <Logo size={26} />
          <span className="bl-spacer" />
          {open && (
            <button className="bl-btn bl-btn--ghost bl-btn--sm" onClick={() => setOpen(false)} aria-label="Fechar menu">
              <X size={18} />
            </button>
          )}
        </div>
        <Link href="/empresas?trocar=1" className="bl-company" style={{ padding: 10, marginBottom: 8 }}>
          <span className="bl-company-logo" style={{ width: 36, height: 36, fontSize: 15 }} aria-hidden>
            {companyName.slice(0, 1).toUpperCase()}
          </span>
          <span style={{ minWidth: 0 }}>
            <strong className="bl-body-sm" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{companyName}</strong>
            <span className="bl-caption bl-muted">Trocar empresa</span>
          </span>
        </Link>
        <nav className="bl-nav">
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            if (!item.href) {
              return (
                <span key={item.key} className="bl-nav-item bl-nav-item--soon" aria-disabled="true" title={`${item.label} — disponível na fase ${item.phase}`}>
                  <Icon size={18} strokeWidth={1.75} aria-hidden /> <span className="bl-nav-label">{item.label}</span>
                  <span className="bl-nav-soon">Fase {item.phase}</span>
                </span>
              );
            }
            const active = isActive(pathname, item.href, base);
            return (
              <Link key={item.key} href={`${item.href}?e=${companyId}`} className="bl-nav-item" aria-current={active ? 'page' : undefined}>
                <Icon size={18} strokeWidth={1.75} aria-hidden /> <span className="bl-nav-label">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <span className="bl-spacer" />
        <div className="bl-row" style={{ padding: '12px 8px 0', borderTop: '1px solid var(--bl-neutral-border)', flexWrap: 'nowrap' }}>
          <Avatar name={userName} />
          <span style={{ minWidth: 0, flex: 1 }}>
            <strong className="bl-body-sm" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userName}</strong>
            <span className="bl-caption bl-muted">{roleLabel}</span>
          </span>
          <button className="bl-btn bl-btn--ghost bl-btn--sm" type="button" onClick={() => signOut(requireFb().auth).then(() => router.replace('/entrar'))}>Sair</button>
        </div>
      </aside>

      <div style={{ minWidth: 0 }}>
        <header className="bl-topbar">
          <button className="bl-btn bl-btn--ghost bl-btn--sm bl-drawer-toggle" onClick={() => setOpen(true)} aria-label="Abrir menu" aria-expanded={open}>
            <Menu size={20} />
          </button>
          <strong className="bl-body-sm" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{companyName}</strong>
        </header>
        <main className="bl-content" id="conteudo">{children}</main>
      </div>

      <nav className="bl-mobile-nav" aria-label="Navegação rápida">
        {mobileTabs.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(pathname, item.href!, base);
          return (
            <Link key={item.key} href={`${item.href!}?e=${companyId}`} aria-current={active ? 'page' : undefined}>
              <Icon size={20} strokeWidth={1.75} aria-hidden />
              {item.label.split(' ')[0]}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
