#!/bin/bash
# Confere os segredos do WhatsApp + IA no Secret Manager (sem mostrar os valores),
# cria o que faltar e mostra o que colar na Meta. Rodar no Cloud Shell:
#   curl -sL https://raw.githubusercontent.com/renatotnegrao-hankx/blyse/main/tool/whatsapp/conferir.sh | bash
P=blyse-1eb55
gcloud config set project $P >/dev/null 2>&1
valor() { gcloud secrets versions access latest --secret="$1" --project $P 2>/dev/null; }
salvar() { # nome valor
  if gcloud secrets describe "$1" --project $P >/dev/null 2>&1; then
    printf '%s' "$2" | gcloud secrets versions add "$1" --data-file=- --project $P >/dev/null 2>&1
  else
    printf '%s' "$2" | gcloud secrets create "$1" --data-file=- --replication-policy=automatic --project $P >/dev/null 2>&1
  fi
}
echo
echo "== Conferindo os segredos do WhatsApp e da IA =="
IA=$(valor ANTHROPIC_API_KEY)
MS=$(valor WA_APP_SECRET)
if [[ "$MS" == sk-ant-* ]]; then
  echo "A chave da IA tinha sido colada no lugar da chave da Meta. Corrigindo..."
  case "$IA" in sk-ant-*) ;; *) salvar ANTHROPIC_API_KEY "$MS"; IA="$MS";; esac
  salvar WA_APP_SECRET "-"; MS="-"
fi
case "$IA" in
  sk-ant-*) echo "Chave da IA ............... OK (começa com sk-ant-)";;
  ""|"-")   echo "Chave da IA ............... FALTA";;
  *)        echo "Chave da IA ............... ERRADA (não começa com sk-ant-)";;
esac
if [[ "$MS" =~ ^[0-9a-f]{32}$ ]]; then echo "Chave secreta da Meta ..... OK";
elif [ -z "$MS" ] || [ "$MS" = "-" ]; then echo "Chave secreta da Meta ..... ainda não colocada (o Claude cuida disso depois)";
else echo "Chave secreta da Meta ..... formato diferente do esperado"; fi
V=$(valor WA_VERIFY_TOKEN)
if [ -z "$V" ] || [ "$V" = "-" ]; then V=$(openssl rand -hex 16); salvar WA_VERIFY_TOKEN "$V"; fi
echo "Token do webhook .......... OK"
K=$(valor WA_TOKEN_KEY)
if [[ "$K" =~ ^[0-9a-f]{64}$ ]]; then echo "Chave de criptografia ..... OK";
else salvar WA_TOKEN_KEY "$(openssl rand -hex 32)"; echo "Chave de criptografia ..... criada"; fi
echo
echo "Pronto. Mande para o Claude só estas duas linhas:"
echo "  URL de callback:      https://southamerica-east1-$P.cloudfunctions.net/whatsappWebhook"
echo "  Token de verificação: $V"
