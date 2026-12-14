#!/usr/bin/env python3
"""Gera lib/firebase_options.dart a partir do google-services.json do app Android
registrado no projeto Firebase (valores públicos de identificação, não segredos).

Uso: python3 tool/gen_firebase_options.py caminho/google-services.json
"""
import json
import pathlib
import sys

APP_ID = "br.com.blyse.app"
data = json.loads(pathlib.Path(sys.argv[1]).read_text())
info = data["project_info"]
client = next(c for c in data["client"] if c["client_info"]["android_client_info"]["package_name"] == APP_ID)
values = {
    "apiKey": client["api_key"][0]["current_key"],
    "appId": client["client_info"]["mobilesdk_app_id"],
    "messagingSenderId": info["project_number"],
    "projectId": info["project_id"],
    "storageBucket": info.get("storage_bucket", ""),
}
fields = "\n".join(f"    {k}: '{v}'," for k, v in values.items())
out = f"""// Gerado por tool/gen_firebase_options.py a partir do app Android {APP_ID}
// registrado no projeto Firebase {values['projectId']}. São identificadores públicos:
// a proteção dos dados está nas Security Rules e nas Cloud Functions.
// iOS ainda não registrado — ver docs/06-implantacao.md.
import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart' show TargetPlatform, defaultTargetPlatform, kIsWeb;

class DefaultFirebaseOptions {{
  static FirebaseOptions get currentPlatform {{
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) return android;
    throw UnsupportedError('Firebase ainda não configurado para esta plataforma.');
  }}

  static const FirebaseOptions android = FirebaseOptions(
{fields}
  );
}}
"""
pathlib.Path("lib/firebase_options.dart").write_text(out)
print("lib/firebase_options.dart gerado para", values["projectId"])
