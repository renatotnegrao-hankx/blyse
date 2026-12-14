import { AppShell } from '@/components/shell';
import { getCompanyContext } from '@/lib/data';
import { canSee, navFor, ROLE_LABEL } from '@/lib/nav';

export default async function CompanyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  const { company, membership, permissions, profile, user } = await getCompanyContext(companyId);
  const items = navFor(companyId).filter((i) => canSee(i, permissions));
  return (
    <AppShell
      items={items}
      base={`/app/${companyId}`}
      companyName={company.trade_name as string}
      roleLabel={ROLE_LABEL[membership.role] ?? membership.role}
      userName={profile?.full_name || user.email || 'Usuário'}
    >
      {children}
    </AppShell>
  );
}
