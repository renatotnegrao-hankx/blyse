# Diagnóstico técnico — 14/12/2026

## O que existia

| Onde procurei | Resultado |
|---|---|
| Repositórios GitHub da conta `renatotnegrao-hankx` | Nenhum repositório do BLYSE. Existem BarberBill, Dizgo, Hankx, Appsico, Acella, hankx-dados e MonMe — nenhum foi usado como base (confirmado pelo responsável: começar do zero). |
| Projetos Supabase da organização | Nenhum projeto do BLYSE. Ativos: *Hankx-Finanças* e *appsico*; pausado: *renatotnegrao-hankx's Project*. |
| Pastas do computador conectadas | Nenhuma pasta conectada à sessão. |

**Conclusão:** projeto greenfield. Nada a migrar ou preservar.

## Bloqueios encontrados

1. **Supabase — limite do plano gratuito.** A criação do projeto `Blyse` (região `sa-east-1`) foi recusada: a organização já tem 2 projetos gratuitos ativos. Para aplicar o banco é preciso pausar/excluir um projeto existente ou assinar um plano pago. Enquanto isso, as migrações foram aplicadas e testadas num PostgreSQL 16 local com um stub do ambiente Supabase.
2. **GitHub — sem permissão para criar repositório.** A integração não tem permissão de criação (`403 Resource not accessible by integration`). O código foi entregue como pacote; basta criar o repositório `blyse` (privado) e subir o conteúdo, ou me dar acesso a um repositório vazio.
3. **Flutter SDK indisponível no ambiente de build.** O download do Dart SDK é bloqueado na rede deste ambiente, então o app mobile foi escrito, mas **não compilado nem testado aqui**. Ver "Pendências" no relatório da Fase 1.

## Decisões técnicas

| Tema | Decisão | Motivo |
|---|---|---|
| Monorepo | `apps/web`, `apps/mobile`, `packages/design-tokens`, `supabase/` | Uma fonte de tokens e de regras de negócio para os dois clientes. |
| Regras de negócio | No PostgreSQL (RLS + funções RPC) | Atende "permissões verificadas no backend" e "não duplicar regras entre app e web": os dois clientes chamam as mesmas funções. |
| Multiempresa | Coluna `company_id` + RLS em todas as tabelas de dados | Isolamento garantido pelo banco, testado com 54 cenários. |
| Profissional em várias empresas | `profiles` (pessoa, 1 por usuário) + `memberships` (vínculo por empresa) | Sem cadastro duplicado (regras 3 e 4). |
| Permissões | Catálogo + padrão por perfil + override por pessoa | "Permissões independentes" por pessoa, sem perder o padrão do perfil. |
| Auditoria | `audit_log` append-only por trigger; imutável até para admin | Regras 11, 12 e 14. |
| Web | Next.js 16 (App Router, Server Actions, `proxy.ts`), `@supabase/ssr` | Versão estável atual; sessão validada no servidor com `getUser()`. |
| Mobile | Flutter + Riverpod + go_router + supabase_flutter (PKCE) | Pilha pedida no escopo. |
| Tipografia | Plus Jakarta Sans (OFL), embarcada nos dois clientes | Moderna e legível; sem dependência de Google Fonts em runtime. |
