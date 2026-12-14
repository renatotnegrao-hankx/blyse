// GERADO AUTOMATICAMENTE por packages/permissions/build.mjs — não edite à mão.

export const ROLES = ['owner', 'manager', 'receptionist', 'professional', 'finance'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  "owner": "Proprietário(a)",
  "manager": "Gerente",
  "receptionist": "Recepcionista",
  "professional": "Profissional",
  "finance": "Financeiro"
};

export type PermissionInfo = { key: string; module: string; label: string; description: string };
export const PERMISSIONS: PermissionInfo[] = [
  {
    "key": "agenda.manage",
    "module": "agenda",
    "label": "Gerenciar agendamentos",
    "description": "Criar, editar, reagendar e cancelar agendamentos de todos"
  },
  {
    "key": "agenda.manage_own",
    "module": "agenda",
    "label": "Gerenciar agenda própria",
    "description": "Criar e alterar agendamentos e bloqueios na própria agenda"
  },
  {
    "key": "agenda.view_all",
    "module": "agenda",
    "label": "Ver agenda de todos",
    "description": "Visualizar a agenda consolidada e de qualquer profissional"
  },
  {
    "key": "agenda.view_own",
    "module": "agenda",
    "label": "Ver agenda própria",
    "description": "Visualizar apenas os próprios atendimentos"
  },
  {
    "key": "clients.manage",
    "module": "clientes",
    "label": "Gerenciar clientes",
    "description": "Cadastrar e editar clientes"
  },
  {
    "key": "clients.view",
    "module": "clientes",
    "label": "Ver clientes",
    "description": "Consultar todos os clientes da empresa"
  },
  {
    "key": "clients.view_financial",
    "module": "clientes",
    "label": "Ver histórico financeiro",
    "description": "Ver valores pagos e débitos de clientes"
  },
  {
    "key": "clients.view_own",
    "module": "clientes",
    "label": "Ver clientes atendidos",
    "description": "Consultar somente clientes que a pessoa atendeu"
  },
  {
    "key": "commissions.manage",
    "module": "comissoes",
    "label": "Configurar comissões",
    "description": "Definir regras e fechar comissões"
  },
  {
    "key": "commissions.view_all",
    "module": "comissoes",
    "label": "Ver comissões de todos",
    "description": "Consultar comissões de toda a equipe"
  },
  {
    "key": "commissions.view_own",
    "module": "comissoes",
    "label": "Ver comissões próprias",
    "description": "Consultar as próprias comissões"
  },
  {
    "key": "campaigns.manage",
    "module": "comunicacao",
    "label": "Gerenciar campanhas",
    "description": "Campanhas e mensagens automáticas"
  },
  {
    "key": "whatsapp.manage",
    "module": "comunicacao",
    "label": "Configurar WhatsApp",
    "description": "Conexão e templates do WhatsApp"
  },
  {
    "key": "audit.view",
    "module": "empresa",
    "label": "Ver auditoria",
    "description": "Consultar o registro de alterações"
  },
  {
    "key": "billing.manage",
    "module": "empresa",
    "label": "Assinatura do Blyse",
    "description": "Plano, pagamento e histórico de cobranças"
  },
  {
    "key": "settings.manage",
    "module": "empresa",
    "label": "Configurações da empresa",
    "description": "Dados da empresa, horários e preferências"
  },
  {
    "key": "units.manage",
    "module": "empresa",
    "label": "Gerenciar unidades",
    "description": "Cadastrar e editar unidades"
  },
  {
    "key": "users.manage",
    "module": "empresa",
    "label": "Gerenciar usuários",
    "description": "Convidar pessoas, alterar perfis e permissões"
  },
  {
    "key": "team.manage",
    "module": "equipe",
    "label": "Gerenciar equipe",
    "description": "Editar horários, folgas, especialidades e metas"
  },
  {
    "key": "team.view",
    "module": "equipe",
    "label": "Ver equipe",
    "description": "Consultar profissionais e horários"
  },
  {
    "key": "stock.manage",
    "module": "estoque",
    "label": "Gerenciar estoque",
    "description": "Produtos, fornecedores e movimentações"
  },
  {
    "key": "cash.operate",
    "module": "financeiro",
    "label": "Operar caixa",
    "description": "Abrir, fechar, sangria e suprimento"
  },
  {
    "key": "finance.manage",
    "module": "financeiro",
    "label": "Gerenciar financeiro",
    "description": "Lançar despesas, receitas, estornos e conciliação"
  },
  {
    "key": "finance.view",
    "module": "financeiro",
    "label": "Ver financeiro",
    "description": "Consultar contas, fluxo de caixa e resultados"
  },
  {
    "key": "payments.receive",
    "module": "financeiro",
    "label": "Receber pagamentos",
    "description": "Registrar recebimentos de atendimentos"
  },
  {
    "key": "packages.manage",
    "module": "pacotes",
    "label": "Gerenciar pacotes",
    "description": "Criar e vender pacotes e assinaturas"
  },
  {
    "key": "reports.financial",
    "module": "relatorios",
    "label": "Ver relatórios financeiros",
    "description": "Faturamento, DRE, despesas e comissões"
  },
  {
    "key": "reports.view",
    "module": "relatorios",
    "label": "Ver relatórios operacionais",
    "description": "Agenda, ocupação, clientes, serviços"
  },
  {
    "key": "services.manage",
    "module": "servicos",
    "label": "Gerenciar serviços",
    "description": "Cadastrar, editar e desativar serviços"
  },
  {
    "key": "services.view",
    "module": "servicos",
    "label": "Ver serviços",
    "description": "Consultar serviços, preços e duração"
  }
];
export const PERMISSION_KEYS: string[] = PERMISSIONS.map((p) => p.key);

/** Permissões padrão de cada perfil (o proprietário tem todas). */
export const ROLE_DEFAULTS: Record<Role, string[]> = {
  owner: PERMISSION_KEYS,
  manager: ["agenda.manage","agenda.manage_own","agenda.view_all","agenda.view_own","campaigns.manage","clients.manage","clients.view","commissions.view_all","packages.manage","payments.receive","reports.view","services.manage","services.view","stock.manage","team.manage","team.view"],
  receptionist: ["agenda.manage","agenda.view_all","cash.operate","clients.manage","clients.view","payments.receive","services.view","team.view"],
  professional: ["agenda.manage_own","agenda.view_own","clients.view_own","commissions.view_own","services.view"],
  finance: ["cash.operate","clients.view","clients.view_financial","commissions.manage","commissions.view_all","finance.manage","finance.view","payments.receive","reports.financial","reports.view"],
};
