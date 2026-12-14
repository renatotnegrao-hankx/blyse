# BLYSE

Plataforma SaaS de gestão profissional para negócios de beleza — salões, barbearias, manicures, podólogos, estética e profissionais autônomos. **Não é marketplace:** cada negócio gerencia a própria operação.

| Parte | Pasta | Tecnologia |
|---|---|---|
| Painel administrativo | `apps/web` | Next.js 16, React 19, `@supabase/ssr` |
| App iOS/Android | `apps/mobile` | Flutter, Riverpod, go_router, supabase_flutter |
| Banco e regras de negócio | `supabase/` | PostgreSQL + RLS + RPC (Supabase) |
| Design System | `packages/design-tokens` | tokens.json → CSS e Dart |

## Status
**Fase 1 — Fundação** entregue: banco multiempresa, autenticação, perfis e permissões, convites, auditoria, Design System, painel web (acesso, empresas, unidades, usuários, configurações) e telas de acesso do app. Detalhes e pendências em [`docs/07-relatorio-fase-1.md`](docs/07-relatorio-fase-1.md).

## Documentação
1. [Diagnóstico técnico](docs/01-diagnostico.md)
2. [Arquitetura](docs/02-arquitetura.md)
3. [Mapa de navegação](docs/03-mapa-navegacao.md)
4. [Matriz de permissões](docs/04-matriz-permissoes.md)
5. [Design System](docs/05-design-system.md)
6. [Manual de implantação](docs/06-implantacao.md)
7. [Relatório da Fase 1](docs/07-relatorio-fase-1.md)

## Comandos rápidos
```bash
node packages/design-tokens/build.mjs            # regenera tokens (web + app)
PGHOST=localhost PGUSER=postgres ./supabase/tests/run_local.sh   # testes do banco
cd apps/web && npm install && npm test && npm run build
cd apps/mobile && flutter pub get && flutter test
```
