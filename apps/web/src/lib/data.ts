import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/supabase/server';

export type MyCompany = {
  company_id: string;
  trade_name: string;
  slug: string;
  kind: 'establishment' | 'autonomous';
  logo_path: string | null;
  role: 'owner' | 'manager' | 'receptionist' | 'professional' | 'finance';
  is_professional: boolean;
  membership_id: string;
};

export const getMyCompanies = cache(async () => {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.rpc('my_companies');
  if (error) throw new Error('Falha ao carregar empresas.');
  return { user, companies: (data ?? []) as MyCompany[] };
});

/** Contexto da empresa atual: dados, vínculo e permissões efetivas (validadas no banco). */
export const getCompanyContext = cache(async (companyId: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(companyId)) notFound();
  const { supabase, user } = await requireUser();
  const [{ data: company }, { data: perms }, { data: profile }] = await Promise.all([
    supabase.from('companies').select('*').eq('id', companyId).maybeSingle(),
    supabase.rpc('my_permissions', { p_company: companyId }),
    supabase.from('profiles').select('full_name, accepted_terms_version').eq('id', user.id).maybeSingle(),
  ]);
  if (!company) notFound(); // RLS: não-membros não enxergam a empresa
  const { companies } = await getMyCompanies();
  const membership = companies.find((c) => c.company_id === companyId);
  if (!membership) notFound();
  return {
    supabase,
    user,
    company,
    membership,
    profile,
    companies,
    permissions: new Set<string>((perms as string[] | null) ?? []),
  };
});
