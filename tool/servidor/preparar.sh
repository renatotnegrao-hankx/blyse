#!/bin/bash
# Prepara o servidor do Blyse no Firebase (rodar UMA vez no Cloud Shell, logado com a conta dona do projeto):
#   curl -sL https://raw.githubusercontent.com/renatotnegrao-hankx/blyse/main/tool/servidor/preparar.sh | bash
#
# O que faz:
#  1) liga as APIs que as funções usam (Secret Manager, Cloud Scheduler, Pub/Sub, Google Play);
#  2) cria os segredos do servidor. Os de serviços externos (e-mail, Mercado Pago, WhatsApp, IA) nascem
#     como "-" = NÃO CONFIGURADO (as funções respondem "ainda não configurado"); as chaves de criptografia
#     nascem aleatórias. Depois, troque pelos valores reais com os scripts de tool/email, tool/mercadopago e tool/whatsapp;
#  3) dá à identidade do GitHub (github-deploy) permissão para publicar funções com segredos e agendamentos;
#  4) liga o login "Anônimo" (botão "Ver demonstração") e libera o domínio do site para o login;
#  5) cadastra você como administrador do Blyse (painel do administrador).
set -e
P=blyse-1eb55
SA=github-deploy@$P.iam.gserviceaccount.com
gcloud config set project $P >/dev/null 2>&1
echo "== Preparando o servidor do Blyse ($P) =="

gcloud services enable secretmanager.googleapis.com cloudscheduler.googleapis.com pubsub.googleapis.com \
  androidpublisher.googleapis.com run.googleapis.com eventarc.googleapis.com --project $P
echo "APIs ligadas."

novo() { # nome valor
  if gcloud secrets describe "$1" --project $P >/dev/null 2>&1; then echo "  segredo $1 já existe (mantido)";
  else printf '%s' "$2" | gcloud secrets create "$1" --project $P --replication-policy=automatic --data-file=- >/dev/null && echo "  segredo $1 criado"; fi
}
for s in SMTP_HOST SMTP_USER SMTP_PASS MP_APP_ID MP_CLIENT_SECRET MP_WEBHOOK_SECRET WA_APP_SECRET WA_VERIFY_TOKEN ANTHROPIC_API_KEY; do novo "$s" "-"; done
novo MP_TOKEN_KEY "$(openssl rand -hex 32)"
novo WA_TOKEN_KEY "$(openssl rand -hex 32)"

for r in roles/secretmanager.admin roles/cloudscheduler.admin roles/pubsub.editor; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role="$r" --condition=None >/dev/null
done
echo "Permissões do GitHub (github-deploy) ok."

T=$(gcloud auth print-access-token)
URL="https://identitytoolkit.googleapis.com/admin/v2/projects/$P/config"
CFG=$(curl -s -H "Authorization: Bearer $T" -H "X-Goog-User-Project: $P" "$URL")
NOVO=$(printf '%s' "$CFG" | python3 -c '
import json,sys
c=json.load(sys.stdin); d=c.get("authorizedDomains",[])
for x in ["www.blyse.com.br","blyse.com.br","blyse-1eb55.web.app","blyse-1eb55.firebaseapp.com","localhost"]:
    if x not in d: d.append(x)
print(json.dumps({"authorizedDomains":d,"signIn":{"anonymous":{"enabled":True}}}))')
curl -s -X PATCH -H "Authorization: Bearer $T" -H "X-Goog-User-Project: $P" -H "Content-Type: application/json" \
  "$URL?updateMask=authorizedDomains,signIn.anonymous.enabled" -d "$NOVO" >/dev/null && echo "Login anônimo (demonstração) ligado e domínios liberados."

EMAIL=$(gcloud config get-value account 2>/dev/null | tr 'A-Z' 'a-z')
read -r -p "E-mail do administrador do Blyse [$EMAIL]: " RESP < /dev/tty || true
EMAIL=$(echo "${RESP:-$EMAIL}" | tr 'A-Z' 'a-z')
curl -s -X PATCH -H "Authorization: Bearer $T" -H "X-Goog-User-Project: $P" -H "Content-Type: application/json" \
  "https://firestore.googleapis.com/v1/projects/$P/databases/(default)/documents/admins/$EMAIL" \
  -d '{"fields":{"ativo":{"booleanValue":true}}}' >/dev/null && echo "Administrador: $EMAIL"

echo
echo "PRONTO. Agora rode de novo o workflow \"Publicar Blyse\" no GitHub (Actions) para publicar o servidor."
