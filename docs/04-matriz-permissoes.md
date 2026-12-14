# Matriz de permissões — BLYSE

Fonte da verdade: `packages/permissions/catalog.json` (gerado para as Cloud Functions e o painel por `node packages/permissions/build.mjs`).

**Como funciona**

- Cada pessoa tem um **vínculo** por empresa (`companies/{id}/members/{uid}`) com um perfil. A mesma pessoa pode ser Profissional no Salão A e Recepcionista no Studio B, com um único cadastro.
- Permissão efetiva = padrão do perfil → ajustado por **ajustes individuais** (campo `overrides`). As Functions recalculam o campo `perms` a cada mudança. Proprietário sempre tem acesso total.
- A verificação acontece **no servidor**: Security Rules (leituras e unidades) e Cloud Functions (demais escritas). App e painel só usam `perms` para mostrar/ocultar elementos.

**Regras de escalonamento (aplicadas nas Cloud Functions e cobertas por testes)**

- Ninguém é convidado como proprietário; só o proprietário convida ou promove Gerente e Financeiro.
- Quem não é proprietário só concede permissões que ele mesmo tem, nunca `users.manage`, `billing.manage`, `settings.manage` ou `audit.view`, e não altera as próprias permissões.
- A empresa nunca fica sem proprietário ativo.
- Vínculo suspenso perde o acesso imediatamente; o histórico é preservado.

| Permissão | Chave | Proprietário | Gerente | Recepcionista | Profissional | Financeiro |
|---|---|:-:|:-:|:-:|:-:|:-:|
| Gerenciar agendamentos | `agenda.manage` | ✅ | ✅ | ✅ | — | — |
| Gerenciar agenda própria | `agenda.manage_own` | ✅ | ✅ | — | ✅ | — |
| Ver agenda de todos | `agenda.view_all` | ✅ | ✅ | ✅ | — | — |
| Ver agenda própria | `agenda.view_own` | ✅ | ✅ | — | ✅ | — |
| Gerenciar clientes | `clients.manage` | ✅ | ✅ | ✅ | — | — |
| Ver clientes | `clients.view` | ✅ | ✅ | ✅ | — | ✅ |
| Ver histórico financeiro | `clients.view_financial` | ✅ | — | — | — | ✅ |
| Ver clientes atendidos | `clients.view_own` | ✅ | — | — | ✅ | — |
| Configurar comissões | `commissions.manage` | ✅ | — | — | — | ✅ |
| Ver comissões de todos | `commissions.view_all` | ✅ | ✅ | — | — | ✅ |
| Ver comissões próprias | `commissions.view_own` | ✅ | — | — | ✅ | — |
| Gerenciar campanhas | `campaigns.manage` | ✅ | ✅ | — | — | — |
| Configurar WhatsApp | `whatsapp.manage` | ✅ | — | — | — | — |
| Ver auditoria | `audit.view` | ✅ | — | — | — | — |
| Assinatura do Blyse | `billing.manage` | ✅ | — | — | — | — |
| Configurações da empresa | `settings.manage` | ✅ | — | — | — | — |
| Gerenciar unidades | `units.manage` | ✅ | — | — | — | — |
| Gerenciar usuários | `users.manage` | ✅ | — | — | — | — |
| Gerenciar equipe | `team.manage` | ✅ | ✅ | — | — | — |
| Ver equipe | `team.view` | ✅ | ✅ | ✅ | — | — |
| Gerenciar estoque | `stock.manage` | ✅ | ✅ | — | — | — |
| Operar caixa | `cash.operate` | ✅ | — | ✅ | — | ✅ |
| Gerenciar financeiro | `finance.manage` | ✅ | — | — | — | ✅ |
| Ver financeiro | `finance.view` | ✅ | — | — | — | ✅ |
| Receber pagamentos | `payments.receive` | ✅ | ✅ | ✅ | — | ✅ |
| Gerenciar pacotes | `packages.manage` | ✅ | ✅ | — | — | — |
| Ver relatórios financeiros | `reports.financial` | ✅ | — | — | — | ✅ |
| Ver relatórios operacionais | `reports.view` | ✅ | ✅ | — | — | ✅ |
| Gerenciar serviços | `services.manage` | ✅ | ✅ | — | — | — |
| Ver serviços | `services.view` | ✅ | ✅ | ✅ | ✅ | — |
