#!/bin/bash
# Prepara o login com Google no Firebase do Blyse (rodar no Cloud Shell):
#   curl -sL https://raw.githubusercontent.com/renatotnegrao-hankx/blyse/<commit>/tool/auth/configurar_login.sh | bash
# 1) cadastra as impressões digitais (SHA) do app Android (chave do Google Play + chave de upload)
# 2) garante que www.blyse.com.br pode abrir a janela de login
# 3) mostra se o login com Google já está ligado
set -e
P=blyse-1eb55
PKG=br.com.blyse.app
FB="npx -y firebase-tools@latest"
gcloud config set project $P >/dev/null 2>&1
echo "== Login com Google no Blyse =="
APP=$($FB apps:list ANDROID --project $P --json | python3 -c "import json,sys; r=json.load(sys.stdin).get('result',[]); print(next((a['appId'] for a in r if a.get('packageName')=='$PKG'),''))")
echo "App Android: $APP"
# Chave de upload do Blyse (gerada em 14/12/2026). Depois de publicar na Google Play, acrescente aqui
# as impressões digitais da "chave de assinatura do app" (Play Console › Configuração › Integridade do app).
for SHA in \
  66:4E:7D:E2:90:E8:6B:4B:5C:98:F3:EC:D1:9F:41:C8:E1:7F:C0:BD \
  7B:87:85:64:BB:6E:90:30:5A:56:75:F7:65:95:36:5F:88:8F:49:BB:8A:E0:9D:A2:53:F4:A7:08:25:0A:9D:68 ; do
  if $FB apps:android:sha:create "$APP" "$SHA" --project $P >/dev/null 2>&1; then echo "  SHA cadastrada: ${SHA:0:11}..."; else echo "  SHA já existia: ${SHA:0:11}..."; fi
done
T=$(gcloud auth print-access-token)
URL="https://identitytoolkit.googleapis.com/admin/v2/projects/$P/config"
CFG=$(curl -s -H "Authorization: Bearer $T" -H "X-Goog-User-Project: $P" "$URL")
NOVO=$(printf '%s' "$CFG" | python3 -c '
import json,sys
c=json.load(sys.stdin); d=c.get("authorizedDomains",[])
for x in ["www.blyse.com.br","blyse.com.br","blyse-1eb55.firebaseapp.com"]:
    if x not in d: d.append(x)
print(json.dumps({"authorizedDomains":d}))')
curl -s -X PATCH -H "Authorization: Bearer $T" -H "X-Goog-User-Project: $P" -H "Content-Type: application/json" \
  "$URL?updateMask=authorizedDomains" -d "$NOVO" >/dev/null && echo "Domínios do site liberados para o login."
G=$(curl -s -H "Authorization: Bearer $T" -H "X-Goog-User-Project: $P" \
  "https://identitytoolkit.googleapis.com/admin/v2/projects/$P/defaultSupportedIdpConfigs/google.com" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("enabled", False))' 2>/dev/null || echo False)
echo
if [ "$G" = "True" ]; then echo "PRONTO: login com Google ligado."; else
  echo "FALTA 1 PASSO: ligar o Google em https://console.firebase.google.com/project/$P/authentication/providers"
  echo "  (Adicionar novo provedor > Google > Ativar > escolha o e-mail de suporte > Salvar)"; fi
