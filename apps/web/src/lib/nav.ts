/** Mapa das 20 áreas do painel web, com fase de entrega e permissão exigida. */
export type NavItem = {
  key: string;
  label: string;
  href: string | null; // null = ainda não disponível
  phase: number;
  permission?: string | string[]; // qualquer uma das permissões libera
  icon: IconName;
};

export type IconName =
  | 'home' | 'calendar' | 'users' | 'scissors' | 'user-star' | 'percent' | 'wallet' | 'receipt' | 'cash'
  | 'package' | 'box' | 'truck' | 'chart' | 'megaphone' | 'whatsapp' | 'bolt' | 'building' | 'shield'
  | 'settings' | 'card';

export function navFor(companyId: string): NavItem[] {
  void companyId; // o id da empresa vai na query (?e=) — ver AppShell
  const base = '/app';
  return [
    { key: 'dashboard', label: 'Início', href: base, phase: 1, icon: 'home' },
    { key: 'agenda', label: 'Agenda', href: `${base}/agenda`, phase: 2, icon: 'calendar', permission: ['agenda.view_all', 'agenda.view_own'] },
    { key: 'clientes', label: 'Clientes', href: `${base}/clientes`, phase: 2, icon: 'users', permission: ['clients.view', 'clients.view_own'] },
    { key: 'servicos', label: 'Serviços', href: `${base}/servicos`, phase: 2, icon: 'scissors', permission: 'services.view' },
    { key: 'profissionais', label: 'Profissionais', href: `${base}/profissionais`, phase: 2, icon: 'user-star', permission: ['team.view', 'team.manage'] },
    { key: 'comissoes', label: 'Comissões', href: `${base}/comissoes`, phase: 3, icon: 'percent', permission: ['commissions.view_all', 'commissions.view_own'] },
    { key: 'financeiro', label: 'Financeiro', href: `${base}/financeiro`, phase: 3, icon: 'wallet', permission: 'finance.view' },
    { key: 'contas', label: 'Contas a pagar e receber', href: `${base}/contas`, phase: 3, icon: 'receipt', permission: 'finance.view' },
    { key: 'caixa', label: 'Caixa', href: `${base}/caixa`, phase: 3, icon: 'cash', permission: ['cash.operate', 'finance.view'] },
    { key: 'pacotes', label: 'Pacotes e assinaturas', href: null, phase: 4, icon: 'package', permission: 'packages.manage' },
    { key: 'estoque', label: 'Estoque', href: null, phase: 4, icon: 'box', permission: 'stock.manage' },
    { key: 'fornecedores', label: 'Fornecedores', href: null, phase: 4, icon: 'truck', permission: 'stock.manage' },
    { key: 'relatorios', label: 'Relatórios', href: `${base}/relatorios`, phase: 3, icon: 'chart', permission: ['reports.view', 'reports.financial'] },
    { key: 'campanhas', label: 'Campanhas', href: null, phase: 5, icon: 'megaphone', permission: 'campaigns.manage' },
    { key: 'whatsapp', label: 'WhatsApp', href: null, phase: 5, icon: 'whatsapp', permission: 'whatsapp.manage' },
    { key: 'automacoes', label: 'Automações', href: null, phase: 5, icon: 'bolt', permission: 'campaigns.manage' },
    { key: 'unidades', label: 'Unidades', href: `${base}/unidades`, phase: 1, icon: 'building' },
    { key: 'usuarios', label: 'Usuários e permissões', href: `${base}/usuarios`, phase: 1, icon: 'shield', permission: ['users.manage', 'team.view'] },
    { key: 'configuracoes', label: 'Configurações', href: `${base}/configuracoes`, phase: 1, icon: 'settings' },
    { key: 'assinatura', label: 'Assinatura e faturamento', href: null, phase: 4, icon: 'card', permission: 'billing.manage' },
  ];
}

export function canSee(item: Pick<NavItem, 'permission'>, can: (key: string) => boolean): boolean {
  if (!item.permission) return true;
  const list = Array.isArray(item.permission) ? item.permission : [item.permission];
  return list.some((p) => can(p));
}

export const ROLE_LABEL: Record<string, string> = {
  owner: 'Proprietário(a)',
  manager: 'Gerente',
  receptionist: 'Recepcionista',
  professional: 'Profissional',
  finance: 'Financeiro',
};

export const STATUS_LABEL: Record<string, string> = {
  active: 'Ativo',
  invited: 'Convidado',
  suspended: 'Suspenso',
  removed: 'Removido',
};
