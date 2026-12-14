# Manual de implantação (Fase 1)

## 1. Supabase

1. Libere espaço no plano (pause um projeto gratuito ou assine um plano pago) e crie o projeto **Blyse** na região **South America (São Paulo) — sa-east-1**.
2. Aplique as migrações, em ordem:
   ```bash
   npx supabase link --project-ref <ref-do-projeto>
   npx supabase db push            # aplica supabase/migrations/*
   ```
   (Ou cole cada arquivo de `supabase/migrations` no SQL Editor, na ordem do nome.)
3. **Authentication → Providers → Email:** confirmação de e-mail **ligada**; senha mínima **8**; ative *Leaked password protection*.
4. **Authentication → URL Configuration:**
   - Site URL: `https://<domínio-do-painel>`
   - Redirect URLs: `https://<domínio-do-painel>/auth/confirmar`, `http://localhost:3000/auth/confirmar`, `io.blyse.app://login-callback`
5. **Authentication → SMTP:** configure um provedor próprio (o SMTP padrão do Supabase tem limite baixo e não serve para produção).
6. Rode os *Advisors* de segurança e desempenho e confira que não há alertas.

## 2. Painel web

```bash
cd apps/web
cp .env.example .env.local     # preencha URL e chave publicável do projeto
npm install
npm run dev                    # http://localhost:3000
npm test && npm run build      # testes e build de produção
```

Hospedagem recomendada: Vercel (raiz do projeto: `apps/web`), com as mesmas variáveis de `.env.example`.

## 3. App mobile

```bash
cd apps/mobile
flutter create . --org io.blyse --project-name blyse --platforms ios,android   # gera android/ e ios/ (uma vez)
cp env/example.json env/dev.json   # preencha
flutter pub get
flutter test
flutter run --dart-define-from-file=env/dev.json
```

Deep link para confirmação de e-mail e nova senha (`io.blyse.app://login-callback`):
- **Android** — em `android/app/src/main/AndroidManifest.xml`, na activity principal:
  ```xml
  <intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="io.blyse.app" android:host="login-callback" />
  </intent-filter>
  ```
- **iOS** — em `ios/Runner/Info.plist`, adicione `CFBundleURLTypes` com o esquema `io.blyse.app`.

## 4. Banco — testes locais

```bash
# requer PostgreSQL 15+ local
PGHOST=localhost PGUSER=postgres ./supabase/tests/run_local.sh
```
Cria um banco descartável, aplica o stub do Supabase + migrações e roda os 54 testes de isolamento/permissões. Tudo roda em transação com ROLLBACK.
