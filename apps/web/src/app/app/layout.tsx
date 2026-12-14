'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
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
      base="/app"
      companyId={companyId}
      companyName={company.tradeName}
      roleLabel={ROLE_LABEL[member.role] ?? member.role}
      userName={member.displayName || user?.displayName || user?.email || 'Usuário'}
    >
      {children}
    </AppShell>
  );
}

function WithCompany({ children }: { children: React.ReactNode }) {
  const companyId = useSearchParams().get('e') ?? '';
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(companyId)) {
    if (typeof window !== 'undefined') window.location.replace('/empresas?trocar=1');
    return null;
  }
  return (
    <RequireAuth>
      <CompanyProvider companyId={companyId}>
        <Shell companyId={companyId}>{children}</Shell>
      </CompanyProvider>
    </RequireAuth>
  );
}

export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <WithCompany>{children}</WithCompany>
    </Suspense>
  );
}
