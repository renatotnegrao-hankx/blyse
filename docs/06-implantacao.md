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
| Site (painel) | Firebase App Hosting ligado ao GitHub, raiz `apps/web`, publica a cada envio ao `main` |
| Apps Android/iOS | ⏳ `flutterfire configure --project=blyse-1eb55` |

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
Hospedagem: Vercel (raiz `apps/web`) ou Firebase App Hosting, com as variáveis de `.env.example`.

## 5. App mobile

```bash
cd apps/mobile
flutter create . --org io.blyse --project-name blyse --platforms ios,android   # gera android/ e ios/ (uma vez)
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
