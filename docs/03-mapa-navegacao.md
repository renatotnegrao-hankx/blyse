# Mapa de navegação

Legenda: ✅ implementado na Fase 1 · 🔜 fase indicada

## App mobile (155 telas do escopo, agrupadas)

| Grupo | Telas | Rota | Status |
|---|---|---|---|
| 4.1 Acesso | Splash, Apresentação, Login, Cadastro de conta, Recuperar senha, Redefinir senha, Verificar e-mail, Seleção do perfil/empresa, Aceite de termos | `/`, `/apresentacao`, `/entrar`, `/criar-conta`, `/recuperar-senha`, `/verifique-email` (nova senha: página do Firebase aberta pelo e-mail), `/empresas` | ✅ |
| 4.1 Acesso | Cadastro de estabelecimento / autônomo (com especialidades) | `/empresas/nova` | ✅ |
| — | Aceitar convite | `/convite` | ✅ |
| 4.2 Configuração inicial | Endereço, serviços, preços, horários, profissionais, comissões, pagamentos, agenda, notificações, agendamento online, conclusão | `/configuracao/*` | 🔜 Fase 2 (dados da empresa e unidades já no painel web) |
| 4.3 Dashboard | Início com próximos passos | `/app` (aba Início) | ✅ estrutura · indicadores 🔜 Fase 3 |
| 4.4 Agenda | Agenda diária, por profissional, novo agendamento, detalhes, cancelar, histórico | `/app` (aba Agenda) | ✅ Fase 2 (semana/mês, reagendar, bloqueios, folgas, férias, lista de espera, encaixe e recorrência no painel web) |
| 4.5 Clientes | Lista, cadastro, perfil, histórico, preferências | `/app` (aba Clientes) | ✅ Fase 2 (aniversários, inativos e edição completa no painel; fotos 🔜) |
| 4.6 Serviços · 4.7 Equipe | Cadastro, preços, duração, intervalos, habilitados, horários, folgas | painel web | ✅ Fase 2 no painel · metas/fechamento 🔜 Fase 3 |
| 4.8 Financeiro | 18 telas | aba Mais | 🔜 Fase 3 |
| 4.9 Pacotes · 4.10 Estoque | 20 telas | aba Mais | 🔜 Fase 4 |
| 4.11 Relatórios | 11 telas | aba Mais | 🔜 Fase 3 |
| 4.12 Comunicação | 10 telas | aba Mais | 🔜 Fase 5 |
| 4.13 Configurações | Dados da empresa, unidades, usuários, permissões (no painel web); demais | aba Mais | parcial ✅ / 🔜 |

Navegação inferior: **Início · Agenda · Clientes · Mais**.

## Painel web (20 áreas do menu lateral)

| # | Área | Rota | Status |
|---|---|---|---|
| 1 | Dashboard executivo | `/app/[empresa]` | ✅ implantação + resumo · indicadores 🔜 |
| 2 | Agenda consolidada | `/app/[empresa]/agenda` | ✅ |
| 3 | Clientes | `/app/[empresa]/clientes`, `/clientes/[id]` | ✅ |
| 4 | Serviços | `/app/[empresa]/servicos` | ✅ |
| 5 | Profissionais | `/app/[empresa]/profissionais`, `/profissionais/[pessoa]` | ✅ |
| 6 | Comissões | — | 🔜 Fase 3 |
| 7 | Financeiro | — | 🔜 Fase 3 |
| 8 | Contas a pagar e receber | — | 🔜 Fase 3 |
| 9 | Caixa | — | 🔜 Fase 3 |
| 10 | Pacotes e assinaturas | — | 🔜 Fase 4 |
| 11 | Estoque | — | 🔜 Fase 4 |
| 12 | Fornecedores | — | 🔜 Fase 4 |
| 13 | Relatórios | — | 🔜 Fase 3 |
| 14 | Campanhas | — | 🔜 Fase 5 |
| 15 | WhatsApp | — | 🔜 Fase 5 |
| 16 | Automações | — | 🔜 Fase 5 |
| 17 | Unidades | `/app/[empresa]/unidades` | ✅ |
| 18 | Usuários e permissões | `/app/[empresa]/usuarios`, `/usuarios/[pessoa]` | ✅ |
| 19 | Configurações (+ registro de alterações) | `/app/[empresa]/configuracoes`, `/configuracoes/auditoria` | ✅ |
| 20 | Assinatura e faturamento | — | 🔜 Fase 4 |

Áreas futuras aparecem no menu como itens **não clicáveis** com o selo "Fase N" (sem botões decorativos) e ficam ocultas para quem não teria permissão.

Página pública de agendamento online: `/agendar/[link-da-empresa]`.

Rotas públicas do painel: `/entrar`, `/criar-conta`, `/recuperar-senha`, `/termos`, `/privacidade`, `/design-system`. As demais exigem login com e-mail confirmado (`RequireAuth` em `src/lib/session.tsx`); a proteção dos dados em si é feita pelas Security Rules.
