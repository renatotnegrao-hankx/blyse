'use client';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/shell';
import { canSee, navFor, ROLE_LABEL } from '@/lib/nav';
import { CompanyProvider, RequireAuth, useCompany, useSession } from '@/lib/session';

function Shell({ children, companyId }: { children: React.ReactNode; companyId: string }) {
  const { company, member, can } = useCompany();
  const { user } = useSession();
  const items = navFor(companyId).filter((i) => canSee(i, can));
  return (
    <AppShell
      items={items}
      base={`/app/${companyId}`}
      companyName={company.tradeName}
      roleLabel={ROLE_LABEL[member.role] ?? member.role}
      userName={member.displayName || user?.displayName || user?.email || 'Usuário'}
    >
      {children}
    </AppShell>
  );
}

export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  const { companyId } = useParams<{ companyId: string }>();
  return (
    <RequireAuth>
      <CompanyProvider companyId={companyId}>
        <Shell companyId={companyId}>{children}</Shell>
      </CompanyProvider>
    </RequireAuth>
  );
}
