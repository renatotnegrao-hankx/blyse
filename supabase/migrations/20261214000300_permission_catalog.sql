-- ============================================================================
-- BLYSE — Catálogo de permissões e matriz padrão por perfil
-- Dados de referência do sistema (não são dados de exemplo).
-- Ver docs/04-matriz-permissoes.md
-- ============================================================================
insert into public.permissions (key, module, label, description) values
  ('agenda.view_all',        'agenda',      'Ver agenda de todos',        'Visualizar a agenda consolidada e de qualquer profissional'),
  ('agenda.view_own',        'agenda',      'Ver agenda própria',         'Visualizar apenas os próprios atendimentos'),
  ('agenda.manage',          'agenda',      'Gerenciar agendamentos',     'Criar, editar, reagendar e cancelar agendamentos de todos'),
  ('agenda.manage_own',      'agenda',      'Gerenciar agenda própria',   'Criar e alterar agendamentos e bloqueios na própria agenda'),
  ('clients.view',           'clientes',    'Ver clientes',               'Consultar todos os clientes da empresa'),
  ('clients.view_own',       'clientes',    'Ver clientes atendidos',     'Consultar somente clientes que a pessoa atendeu'),
  ('clients.manage',         'clientes',    'Gerenciar clientes',         'Cadastrar e editar clientes'),
  ('clients.view_financial', 'clientes',    'Ver histórico financeiro',   'Ver valores pagos e débitos de clientes'),
  ('services.view',          'servicos',    'Ver serviços',               'Consultar serviços, preços e duração'),
  ('services.manage',        'servicos',    'Gerenciar serviços',         'Cadastrar, editar e desativar serviços'),
  ('team.view',              'equipe',      'Ver equipe',                 'Consultar profissionais e horários'),
  ('team.manage',            'equipe',      'Gerenciar equipe',           'Editar horários, folgas, especialidades e metas'),
  ('commissions.view_all',   'comissoes',   'Ver comissões de todos',     'Consultar comissões de toda a equipe'),
  ('commissions.view_own',   'comissoes',   'Ver comissões próprias',     'Consultar as próprias comissões'),
  ('commissions.manage',     'comissoes',   'Configurar comissões',       'Definir regras e fechar comissões'),
  ('payments.receive',       'financeiro',  'Receber pagamentos',         'Registrar recebimentos de atendimentos'),
  ('cash.operate',           'financeiro',  'Operar caixa',               'Abrir, fechar, sangria e suprimento'),
  ('finance.view',           'financeiro',  'Ver financeiro',             'Consultar contas, fluxo de caixa e resultados'),
  ('finance.manage',         'financeiro',  'Gerenciar financeiro',       'Lançar despesas, receitas, estornos e conciliação'),
  ('reports.view',           'relatorios',  'Ver relatórios operacionais','Agenda, ocupação, clientes, serviços'),
  ('reports.financial',      'relatorios',  'Ver relatórios financeiros', 'Faturamento, DRE, despesas e comissões'),
  ('packages.manage',        'pacotes',     'Gerenciar pacotes',          'Criar e vender pacotes e assinaturas'),
  ('stock.manage',           'estoque',     'Gerenciar estoque',          'Produtos, fornecedores e movimentações'),
  ('campaigns.manage',       'comunicacao', 'Gerenciar campanhas',        'Campanhas e mensagens automáticas'),
  ('whatsapp.manage',        'comunicacao', 'Configurar WhatsApp',        'Conexão e templates do WhatsApp'),
  ('units.manage',           'empresa',     'Gerenciar unidades',         'Cadastrar e editar unidades'),
  ('users.manage',           'empresa',     'Gerenciar usuários',         'Convidar pessoas, alterar perfis e permissões'),
  ('settings.manage',        'empresa',     'Configurações da empresa',   'Dados da empresa, horários e preferências'),
  ('billing.manage',         'empresa',     'Assinatura do Blyse',        'Plano, pagamento e histórico de cobranças'),
  ('audit.view',             'empresa',     'Ver auditoria',              'Consultar o registro de alterações');

-- Proprietário: não precisa de linhas (acesso total garantido em has_permission),
-- mas registramos para a matriz ficar explícita e consultável.
insert into public.role_permissions (role, permission_key)
select 'owner', key from public.permissions;

insert into public.role_permissions (role, permission_key)
select 'manager', unnest(array[
  'agenda.view_all','agenda.view_own','agenda.manage','agenda.manage_own',
  'clients.view','clients.manage','services.view','services.manage',
  'team.view','team.manage','commissions.view_all','payments.receive',
  'reports.view','packages.manage','stock.manage','campaigns.manage'
]);

insert into public.role_permissions (role, permission_key)
select 'receptionist', unnest(array[
  'agenda.view_all','agenda.manage','clients.view','clients.manage',
  'services.view','team.view','payments.receive','cash.operate'
]);

insert into public.role_permissions (role, permission_key)
select 'professional', unnest(array[
  'agenda.view_own','agenda.manage_own','clients.view_own','services.view',
  'commissions.view_own'
]);

insert into public.role_permissions (role, permission_key)
select 'finance', unnest(array[
  'clients.view','clients.view_financial','commissions.view_all','commissions.manage',
  'payments.receive','cash.operate','finance.view','finance.manage',
  'reports.view','reports.financial'
]);
