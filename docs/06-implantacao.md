# Manual de implantação (Firebase)

## Situação do projeto Firebase (14/12/2026)

| Item | Situação |
|---|---|
| Projeto | ✅ `Blyse` — ID `blyse-1eb55` (organização Google Cloud kidsbill.com.br) |
| Cloud Firestore | ✅ edição Standard, `(default)`, **southamerica-east1 (São Paulo)**, modo produção (nega tudo até publicar as regras) |
| Authentication | ✅ E-mail/senha ativado |
| App Web | ✅ "Blyse Painel Web" — configuração em `apps/web/.env.production` |
| Google Analytics | desativado (não é usado; menos dados pessoais coletados) |
| Plano Blaze | ✅ ativo, com orçamento configurado |
| Storage | ✅ bucket `blyse-1eb55.firebasestorage.app` em southamerica-east1, modo produção |
| Publicação automática | `.github/workflows/deploy.yml`: após o CI passar no `main`, publica regras, índices, Storage e Functions. Autenticação sem chave (Workload Identity Federation) — configurada uma vez por `firebase/setup/github-deploy-setup.sh` no Cloud Shell |
| Site (painel) | **https://blyse-1eb55.web.app** — Firebase Hosting. O `deploy.yml` gera a exportação estática do Next.js (`apps/web/out`, copiada para `firebase/public`) e publica junto com o resto. Endereços antigos `/convite/<token>` e `/agendar/<slug>` são redirecionados para `?t=` / `?s=` |
| App Android | `.github/workflows/android.yml`: após o CI passar no `main` (ou manualmente), registra o app `br.com.blyse.app` no Firebase se preciso, gera `lib/firebase_options.dart`, a pasta `android/` e o **AAB assinado** (artefato `blyse-android-aab`, 90 dias; símbolos de ofuscação em `blyse-android-simbolos`, 1 ano). versionCode = número da execução |
| Chave de upload Android | Gerada em 14/12/2026 (alias `blyse-upload`, SHA-1 `66:4E:7D:E2:90:E8:6B:4B:5C:98:F3:EC:D1:9F:41:C8:E1:7F:C0:BD`). Fica nos segredos `ANDROID_KEYSTORE_BASE64` e `ANDROID_KEYSTORE_PASSWORD` do GitHub; cópia de segurança com a responsável pelo projeto — **nunca no repositório** |
| App iOS | ⏳ pendente (conta Apple Developer, app no Firebase, assinatura) |
| Domínio próprio | ⏳ pendente: Hosting → Adicionar domínio personalizado; depois incluir em Authentication → Domínios autorizados |

## 1. Criar o projeto Firebase (referência — já feito)

1. Acesse https://console.firebase.google.com → **Adicionar projeto** → nome `blyse` (anote o **ID do projeto**).
2. **Plano Blaze** (pago conforme uso): obrigatório para Cloud Functions. O uso inicial costuma ficar dentro da cota gratuita; configure um **alerta de orçamento** no Google Cloud.
3. **Firestore Database → Criar banco** → modo produção → local **southamerica-east1 (São Paulo)**. O local não pode ser trocado depois.
4. **Authentication → Começar → E-mail/senha**: ativar. Em *Configurações → Política de senha*: mínimo 8 caracteres, exigir letras e números. Em *Modelos*: idioma português; personalize o remetente.
5. **Authentication → Configurações → Domínios autorizados**: adicione o domínio do painel.
6. **Storage → Começar** → mesma região.
7. **Configurações do projeto → Seus apps**: adicione um app **Web** (copie a configuração para o painel).

## 2. Publicar regras, índices e Functions

```bash
npm install -g firebase-tools
firebase login
cd firebase
npm --prefix functions install
npm --prefix functions test           # testes das regras de negócio
firebase deploy --only firestore,storage,functions
```

## 3. Testar as Security Rules (recomendado antes de cada deploy)

Requer Java 11+ instalado.
```bash
cd firebase/tests && npm install && npm test
```
Sobe o emulador do Firestore e roda os cenários de isolamento e permissões.

## 4. Painel web

```bash
cd apps/web
cp .env.example .env.local     # cole a configuração do app Web do Firebase
npm install
npm run dev                    # http://localhost:3000
npm test && npm run build
```
Hospedagem: Firebase Hosting com exportação estática (`output: 'export'` em `next.config.ts`; `npm run build` gera `apps/web/out`). Como não há servidor, as telas com identificadores usam parâmetros na URL (`/app?e=<empresa>`, `/app/clientes/ver?e=&id=`, `/convite?t=`, `/agendar?s=`). Cabeçalhos de segurança e redirecionamentos ficam em `firebase/firebase.json` (`hosting`).

## 5. App mobile

```bash
cd apps/mobile
flutter create . --org br.com.blyse --project-name blyse --platforms android     # gera android/ (uma vez)
python3 tool/android_setup.py .                                                 # applicationId br.com.blyse.app, minSdk 23, assinatura
dart pub global activate flutterfire_cli
flutterfire configure --project=<ID-do-projeto> --platforms=android,ios       # gera lib/firebase_options.dart
flutter pub upgrade --major-versions   # alinha os pacotes FlutterFire às versões atuais
flutter test
flutter run
```

## 6. Desenvolvimento local com emuladores

```bash
cd firebase && firebase emulators:start      # Auth, Firestore, Functions, Storage + interface em :4000
# painel:  NEXT_PUBLIC_USE_EMULATORS=true npm run dev
# app:     flutter run --dart-define=USE_EMULATORS=true
```

## 7. Gerar arquivos derivados

```bash
node packages/design-tokens/build.mjs   # cores/tipografia → web e app
node packages/permissions/build.mjs     # catálogo de permissões → Functions e web
```
