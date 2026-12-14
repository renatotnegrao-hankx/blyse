# Arquitetura (Firebase)

```
blyse/
├── apps/
│   ├── web/                 Painel administrativo (Next.js 16, Firebase Web SDK)
│   └── mobile/              App iOS/Android (Flutter, FlutterFire)
├── firebase/
│   ├── firestore.rules      Isolamento multiempresa e permissões (Security Rules)
│   ├── firestore.indexes.json
│   ├── storage.rules        Arquivos por empresa e avatares
│   ├── functions/           Cloud Functions: regras de negócio + auditoria
│   └── tests/               Testes das Security Rules (emulador)
├── packages/
│   ├── design-tokens/       tokens.json → CSS (web) + Dart (app)
│   └── permissions/         catalog.json → catálogo e matriz de permissões (Functions + web)
└── docs/
```

Tudo roda na região **southamerica-east1 (São Paulo)**.

## Quem decide o quê

```
 App Flutter ──┐   leitura em tempo real     ┌─ Security Rules: só lê quem tem vínculo ATIVO
               ├──► Cloud Firestore ─────────┤  na empresa; escrita direta só em unidades e perfil
 Painel web ───┘                             └─ (validação de campos nas próprias regras)
      │
      └──► Cloud Functions (callable) ── Admin SDK ──► empresa, vínculos, permissões, convites
                                         gatilhos    ──► perfil, cópias desnormalizadas, auditoria
```

- **Nenhum cliente tem privilégio de administrador.** Os dois apps usam o SDK público + login do usuário; as regras e as Functions decidem.
- **Escritas sensíveis só por Cloud Function:** criar/editar empresa (slug único via `/slugs`), convidar, aceitar convite, mudar perfil/status, ajustar permissões, aceitar termos. As regras negam essas escritas no cliente.
- **Permissões efetivas desnormalizadas:** cada vínculo `companies/{id}/members/{uid}` guarda `perms` (calculado pelas Functions a partir do perfil + ajustes). As regras consultam esse documento para autorizar leituras e escritas.
- **Mesmas regras para app e painel:** a lógica fica nas Functions (`domain.ts`, testada) e nas Security Rules — nada duplicado nos clientes.
- **E-mail confirmado** é exigido para criar empresa e aceitar convite (impede aceitar convite com e-mail alheio).
- **Tempo real:** telas leem com `onSnapshot`/`snapshots()`; mudanças feitas no app aparecem no painel na hora e vice-versa.

## Modelo de dados (Firestore)

| Caminho | Conteúdo | Leitura | Escrita |
|---|---|---|---|
| `users/{uid}` | Nome, e-mail, telefone, aceite dos termos | a própria pessoa | a própria pessoa (nome/telefone/avatar); resto pelas Functions |
| `companies/{id}` | Dados do negócio, slug, plano | membros ativos | Functions |
| `companies/{id}/members/{uid}` | Perfil, status, `perms`, ajustes, nome/e-mail, cópia do nome da empresa | a própria pessoa; quem tem `team.view` ou `users.manage` | Functions |
| `companies/{id}/units/{unitId}` | Unidades (uma principal) | membros ativos | quem tem `units.manage` (campos validados; sem exclusão) |
| `companies/{id}/invitations/{id}` | Convites (token só em hash SHA-256, 7 dias) | `users.manage` | Functions |
| `companies/{id}/audit/{id}` | Registro imutável de alterações | `audit.view` | só gatilhos das Functions |
| `slugs/{slug}` | Unicidade do link de agendamento | ninguém | Functions |

"Minhas empresas" = consulta `collectionGroup('members').where('uid', '==', meuUid)`.

## Como as próximas fases se encaixam

Toda coleção nova fica sob `companies/{id}/…`, com regra `can(c, '<permissão>')`, validação de campos nas regras ou escrita via Function, e gatilho de auditoria. Para a agenda (Fase 2), a criação de agendamentos será uma Cloud Function transacional que bloqueia conflitos de horário por profissional (o Firestore não tem restrição de exclusão como o PostgreSQL, então a verificação fica na transação).
