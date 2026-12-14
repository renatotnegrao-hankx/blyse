import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Building2, ChevronRight, Plus } from 'lucide-react';
import { Alert, Badge, EmptyState, Logo } from '@/components/ui';
import { getMyCompanies } from '@/lib/data';
import { ROLE_LABEL } from '@/lib/nav';

export const metadata: Metadata = { title: 'Selecionar empresa' };

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ senha?: string; trocar?: string }> }) {
  const { senha, trocar } = await searchParams;
  const { user, companies } = await getMyCompanies();
  // Com uma única empresa, vai direto para o painel (exceto se pediu para trocar)
  if (companies.length === 1 && !trocar && !senha) redirect(`/app/${companies[0]!.company_id}`);

  const name = (user.user_metadata?.full_name as string | undefined)?.split(' ')[0];
  return (
    <main className="bl-auth-main" style={{ minHeight: '100dvh', background: 'var(--bl-neutral-bg)' }}>
      <div className="bl-auth-card" style={{ maxWidth: 520 }}>
        <div className="bl-row">
          <Logo size={30} />
          <span className="bl-spacer" />
          <form action="/auth/sair" method="post">
            <button className="bl-btn bl-btn--ghost bl-btn--sm" type="submit">Sair</button>
          </form>
        </div>
        {senha && <Alert tone="success">Senha alterada com sucesso.</Alert>}
        <div className="bl-stack-sm">
          <h1 className="bl-h1">{name ? `Olá, ${name}!` : 'Olá!'}</h1>
          <p className="bl-muted" style={{ margin: 0 }}>
            {companies.length ? 'Escolha onde você quer trabalhar agora.' : 'Vamos configurar seu negócio no Blyse.'}
          </p>
        </div>

        {companies.length === 0 ? (
          <div className="bl-card">
            <EmptyState
              icon={<Building2 size={26} />}
              title="Nenhuma empresa ainda"
              description="Cadastre seu salão, estúdio ou seu atendimento como profissional autônomo. Se você recebeu um convite, abra o link enviado pela empresa."
              action={<Link className="bl-btn bl-btn--primary" href="/empresas/nova"><Plus size={18} aria-hidden /> Cadastrar meu negócio</Link>}
            />
          </div>
        ) : (
          <nav className="bl-stack-sm" aria-label="Suas empresas">
            {companies.map((c) => (
              <Link key={c.company_id} href={`/app/${c.company_id}`} className="bl-company">
                <span className="bl-company-logo" aria-hidden>{c.trade_name.slice(0, 1).toUpperCase()}</span>
                <span className="bl-stack-sm" style={{ gap: 2, flex: 1 }}>
                  <strong>{c.trade_name}</strong>
                  <span className="bl-row" style={{ gap: 6 }}>
                    <Badge tone={c.role === 'owner' ? 'brand' : 'neutral'}>{ROLE_LABEL[c.role]}</Badge>
                    {c.kind === 'autonomous' && <Badge>Autônomo</Badge>}
                  </span>
                </span>
                <ChevronRight size={20} className="bl-muted" aria-hidden />
              </Link>
            ))}
            <Link href="/empresas/nova" className="bl-btn bl-btn--secondary" style={{ marginTop: 8 }}>
              <Plus size={18} aria-hidden /> Cadastrar outro negócio
            </Link>
          </nav>
        )}
      </div>
    </main>
  );
}
