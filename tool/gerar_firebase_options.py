"""Gera lib/firebase_options.dart do Blyse (projeto Firebase blyse-1eb55).

- Android: lê o google-services.json do app br.com.blyse.app (o GitHub Actions baixa do Firebase
  com a identidade federada; o arquivo não fica no repositório).
- Web (versão para computador): lê firebase-web.txt (o "firebaseConfig" do console — chaves públicas;
  quem protege os dados são as regras do Firestore).
- Sem google-services.json (testes, análise do código): usa a configuração web para tudo.

Uso: python3 tool/gerar_firebase_options.py google-services.json lib/firebase_options.dart
"""
import json
import os
import re
import sys

PACOTE = "br.com.blyse.app"  # um app só: salão, profissional e cliente


def q(v):
    return "'" + str(v).replace("\\", "\\\\").replace("'", "\\'") + "'"


origem, destino = sys.argv[1], sys.argv[2]

txt = open("firebase-web.txt", encoding="utf-8").read()
cfg = dict(re.findall(r'(\w+)\s*:\s*["\']([^"\']+)["\']', txt))
if not (cfg.get("apiKey") and cfg.get("appId")):
    sys.exit("ERRO: firebase-web.txt sem apiKey/appId.")
web = f"""  static const FirebaseOptions web = FirebaseOptions(
    apiKey: {q(cfg['apiKey'])},
    appId: {q(cfg['appId'])},
    messagingSenderId: {q(cfg['messagingSenderId'])},
    projectId: {q(cfg['projectId'])},
    authDomain: {q(cfg.get('authDomain', cfg['projectId'] + '.firebaseapp.com'))},
    storageBucket: {q(cfg.get('storageBucket', ''))},
  );
"""

android = "  static const FirebaseOptions pro = web;\n"
if os.path.exists(origem):
    gs = json.load(open(origem, encoding="utf-8"))
    proj = gs["project_info"]
    clientes = {c["client_info"]["android_client_info"]["package_name"]: c for c in gs.get("client", [])}
    if PACOTE not in clientes:
        sys.exit(f"ERRO: o google-services.json não tem o app Android {PACOTE}. Encontrados: {list(clientes)}.")
    c = clientes[PACOTE]
    android = f"""  static const FirebaseOptions pro = FirebaseOptions(
    apiKey: {q(c['api_key'][0]['current_key'])},
    appId: {q(c['client_info']['mobilesdk_app_id'])},
    messagingSenderId: {q(proj['project_number'])},
    projectId: {q(proj['project_id'])},
    storageBucket: {q(proj.get('storage_bucket', ''))},
  );
"""
    print(f"Android: {PACOTE} no projeto {proj['project_id']}")
else:
    print("Sem google-services.json: usando a configuração web para tudo (análise/testes).")

dart = (
    "// Gerado por tool/gerar_firebase_options.py. Não edite à mão.\n"
    "import 'package:firebase_core/firebase_core.dart';\n\n"
    "class DefaultFirebaseOptions {\n"
    + web
    + android
    + "  static const FirebaseOptions cliente = pro;\n"
    + "}\n"
)
open(destino, "w", encoding="utf-8").write(dart)
print("lib/firebase_options.dart gerado.")
