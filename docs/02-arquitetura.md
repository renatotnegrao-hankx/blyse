# Arquitetura

```
blyse/
├── apps/
│   ├── web/                 Painel administrativo (Next.js 16)
│   └── mobile/              App iOS/Android (Flutter)
├── packages/
│   └── design-tokens/       tokens.json → CSS (web) + Dart (app)
├── supabase/
│   ├── migrations/          Esquema, RLS, RPCs, storage (ordem cronológica)
│   └── tests/               Testes de isolamento e permissões (psql)
└── docs/
```

## Fluxo de dados

```
 App Flutter ──┐                       ┌── RLS: private.is_member / has_permission
               ├──► Supabase (PostgREST │
 Painel Next ──┘    + Auth + Storage) ──┼── RPCs: create_company, create_invitation,
   (Server Actions,                     │         accept_invitation, update_member,
    sessão em cookie)                   │         set_member_permission, ...
                                        └── Triggers: profiles, updated_at, audit_log
```

- **Nenhum cliente usa a chave `service_role`.** Ambos usam a chave publicável + JWT do usuário; o banco decide tudo.
- Escritas sensíveis (vínculos, permissões, convites, criação de empresa) só existem como RPC `security definer` com validação explícita. As tabelas não aceitam `insert/update/delete` direto do papel `authenticated`.
- Colunas de plano/status da empresa não podem ser alteradas pelo cliente (privilégio por coluna).
- Erros de regra de negócio usam `hint = BLY_*` e mensagem em português; os dois clientes exibem a mensagem do banco.

## Modelo de dados (Fase 1)

| Tabela | Função |
|---|---|
| `profiles` | Pessoa (1:1 com `auth.users`), nome, e-mail espelhado, aceite de termos |
| `companies` | Estabelecimento ou autônomo; `slug` único = link de agendamento online |
| `units` | Unidades/filiais; uma principal por empresa; desativação em vez de exclusão |
| `memberships` | Vínculo pessoa ↔ empresa: perfil, `is_professional`, status |
| `membership_units` | Unidades em que a pessoa atua (vazio = todas) |
| `permissions` / `role_permissions` | Catálogo e matriz padrão |
| `member_permission_overrides` | Ajuste individual de permissão |
| `invitations` | Convites com token guardado só como hash SHA-256, validade de 7 dias |
| `audit_log` | Registro imutável de alterações |

## Como as próximas fases se encaixam

Toda tabela nova segue o mesmo padrão: `company_id not null`, RLS habilitado, políticas com `private.has_permission(company_id, '<chave>')`, trigger de auditoria e índice por `company_id`. Exemplo para a agenda (Fase 2): `appointments` com restrição de exclusão (`EXCLUDE USING gist`) sobre `(professional_id, tstzrange(start, end))` para impedir conflitos de horário no próprio banco.
