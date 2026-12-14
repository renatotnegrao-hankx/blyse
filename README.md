# BLYSE

Plataforma SaaS de gestão profissional para negócios de beleza — salões, barbearias, manicures, podólogos, estética e profissionais autônomos. **Não é marketplace:** cada negócio gerencia a própria operação.

| Parte | Pasta | Tecnologia |
|---|---|---|
| Painel administrativo | `apps/web` | Next.js 16, React 19, Firebase Web SDK |
| App iOS/Android | `apps/mobile` | Flutter, Riverpod, go_router, FlutterFire |
| Banco, regras e backend | `firebase/` | Cloud Firestore, Security Rules, Cloud Functions, Auth, Storage (São Paulo) |
| Design System | `packages/design-tokens` | tokens.json → CSS e Dart |
| Permissões | `packages/permissions` | catálogo e matriz por perfil |

## Status
- **Fase 1 — Fundação** ✅ banco multiempresa, autenticação, perfis e permissões, convites, auditoria, Design System. [Relatório](docs/07-relatorio-fase-1.md)
- **Fase 2 — MVP** ✅ agenda com conflito bloqueado, serviços, profissionais (horários, folgas, férias), clientes, lista de espera e agendamento online. [Relatório](docs/08-relatorio-fase-2.md)
- Próxima: **Fase 3 — Gestão** (financeiro, caixa, comissões, relatórios).

## Documentação
1. [Diagnóstico técnico](docs/01-diagnostico.md)
2. [Arquitetura](docs/02-arquitetura.md)
3. [Mapa de navegação](docs/03-mapa-navegacao.md)
4. [Matriz de permissões](docs/04-matriz-permissoes.md)
5. [Design System](docs/05-design-system.md)
6. [Manual de implantação](docs/06-implantacao.md)
7. [Relatório da Fase 1](docs/07-relatorio-fase-1.md)
8. [Relatório da Fase 2](docs/08-relatorio-fase-2.md)

## Comandos rápidos
```bash
node packages/design-tokens/build.mjs && node packages/permissions/build.mjs
cd firebase/functions && npm install && npm test && npm run test:int && npm run build   # integração requer Java
cd firebase/tests && npm install && npm test          # Security Rules (requer Java)
cd apps/web && npm install && npm test && npm run build
cd apps/mobile && flutter pub get && flutter test
```
