# Design System

**Fonte única:** `packages/design-tokens/tokens.json` → `node packages/design-tokens/build.mjs` gera
`apps/web/src/styles/tokens.css` e `apps/mobile/lib/theme/blyse_tokens.dart`. Nunca edite os arquivos gerados.

Referência visual ao vivo: rota `/design-system` do painel.

## Cores

| Token | Valor | Uso |
|---|---|---|
| `brand.magenta` | #D00072 | Destaque: botão principal, item ativo, links. Contraste 5,35:1 com branco (AA). |
| `brand.pink` | #F34B9B | Apenas decorativo/ilustrações (3,3:1 — não usar em texto pequeno). |
| `brand.wine` | #76003F | Texto sobre fundos rosados, gradiente do splash. |
| `neutral.bg` | #F7F7F9 | Fundo das telas. |
| `neutral.gray` | #777777 | Ícones, placeholders, bordas. |
| `neutral.textSecondary` | #6B6B72 | Texto secundário. |
| `feedback.success` | #178048 | Confirmações e recebimentos. |
| `feedback.danger` | #C42531 | Alertas e cancelamentos. |

**Ajuste de acessibilidade:** o cinza #777777 da identidade tem contraste 4,48:1 sobre branco — abaixo do mínimo AA (4,5:1) para texto pequeno. Ele foi mantido para ícones e bordas, e o texto secundário usa #6B6B72 (5,29:1). Verde e vermelho foram escurecidos pelo mesmo motivo. A paleta principal (magenta, rosa, vinho) não mudou.

## Tipografia — Plus Jakarta Sans

Display 32/40 · H1 24/32 · H2 20/28 · H3 17/24 · Corpo 15/22 · Corpo pequeno 13/18 · Rótulo 13/16 semibold · Legenda 12/16.

## Forma e espaço

Raios 8 / 12 / 16 / 24 / pílula · espaçamento em múltiplos de 4 · alvo de toque mínimo 44 px · sombra de card discreta · animações de 120–320 ms, zeradas com "reduzir movimento".

## Componentes

| Web (`components/ui`) | Flutter (`widgets/blyse_widgets.dart` + tema) |
|---|---|
| `Button` (primário, secundário, discreto, perigo, carregando) | `BlyseButton`, `FilledButton`/`OutlinedButton` temáticos |
| `TextField`, `SelectField` (rótulo, dica, erro, opcional) | `InputDecorationTheme` |
| `Card`, `Badge`, `Alert`, `EmptyState`, `Skeleton`, `Avatar` | `Card` temático, `PhaseBadge`, `BlyseBanner`, `EmptyState` |
| `ConfirmButton` (diálogo de operação crítica) | `AlertDialog` de confirmação |
| Tabela, menu lateral, navegação inferior, chips | `NavigationBar`, `FilterChip`, `SegmentedButton` |
