# Diagnóstico técnico — 14/12/2026

## O que existia

| Onde procurei | Resultado |
|---|---|
| Repositórios GitHub da conta `renatotnegrao-hankx` | Nenhum repositório do BLYSE. Existem BarberBill, Dizgo, Hankx, Appsico, Acella, hankx-dados e MonMe — nenhum foi usado como base (confirmado pelo responsável: começar do zero). |
| Projetos Supabase da organização | Nenhum projeto do BLYSE. Ativos: *Hankx-Finanças* e *appsico*; pausado: *renatotnegrao-hankx's Project*. |
| Pastas do computador conectadas | Nenhuma pasta conectada à sessão. |

**Conclusão:** projeto greenfield. Nada a migrar ou preservar.

## Mudança de plataforma — 14/12/2026

Por decisão do responsável, o BLYSE passou de **Supabase/PostgreSQL** para **Firebase** (Cloud Firestore, Firebase Auth, Storage e Cloud Functions, região São Paulo). O que mudou na implementação:

| Antes (Supabase) | Agora (Firebase) |
|---|---|
| Tabelas + Row Level Security | Coleções sob `companies/{id}` + Security Rules |
| Funções RPC em SQL | Cloud Functions (callable) em TypeScript |
| Triggers de auditoria no banco | Gatilhos do Firestore gravando em `companies/{id}/audit` |
| Restrição de exclusão para conflito de agenda (planejada) | Transação na Cloud Function (planejada para a Fase 2) |

O limite de projetos gratuitos do Supabase deixou de ser um bloqueio. O Firebase exige o **plano Blaze** (pago conforme uso) para Cloud Functions.

## Bloqueios encontrados (registro histórico)

1. **Supabase — limite do plano gratuito.** A criação do projeto `Blyse` (região `sa-east-1`) foi recusada: a organização já tem 2 projetos gratuitos ativos. Para aplicar o banco é preciso pausar/excluir um projeto existente ou assinar um plano pago. Enquanto isso, as migrações foram aplicadas e testadas num PostgreSQL 16 local com um stub do ambiente Supabase.
2. **GitHub — sem permissão para criar repositório.** A integração não tem permissão de criação (`403 Resource not accessible by integration`). O código foi entregue como pacote; basta criar o repositório `blyse` (privado) e subir o conteúdo, ou me dar acesso a um repositório vazio.
3. **Flutter SDK indisponível no ambiente de build.** O download do Dart SDK é bloqueado na rede deste ambiente, então o app mobile foi escrito, mas **não compilado nem testado aqui**. Ver "Pendências" no relatório da Fase 1.

## Decisões técnicas

| Tema | Decisão | Motivo |
|---|---|---|
| Monorepo | `apps/web`, `apps/mobile`, `packages/design-tokens`, `supabase/` | Uma fonte de tokens e de regras de negócio para os dois clientes. |
| Regras de negócio | Cloud Functions + Security Rules | Atende "permissões verificadas no backend" e "não duplicar regras entre app e web": os dois clientes chamam as mesmas funções. |
| Multiempresa | Dados sob `companies/{id}` + Security Rules exigindo vínculo ativo | Isolamento garantido no servidor do Firebase. |
| Profissional em várias empresas | `users/{uid}` (pessoa) + `companies/{id}/members/{uid}` (vínculo por empresa) | Sem cadastro duplicado (regras 3 e 4). |
| Permissões | Catálogo + padrão por perfil + override por pessoa | "Permissões independentes" por pessoa, sem perder o padrão do perfil. |
| Auditoria | Gatilhos gravam em `audit`; regras proíbem qualquer escrita do cliente | Regras 11, 12 e 14. |
| Web | Next.js 16 + Firebase Web SDK (cliente), dados em tempo real | Mesma via de acesso do app: regras e Functions decidem tudo. |
| Mobile | Flutter + Riverpod + go_router + FlutterFire | Pilha pedida no escopo. |
| Tipografia | Plus Jakarta Sans (OFL), embarcada nos dois clientes | Moderna e legível; sem dependência de Google Fonts em runtime. |
