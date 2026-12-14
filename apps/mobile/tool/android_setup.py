#!/usr/bin/env python3
"""Ajusta a pasta android/ gerada por `flutter create` para o app Blyse.

Idempotente: pode rodar mais de uma vez. Usado pelo workflow "App Android (AAB)".
- applicationId br.com.blyse.app (o namespace Kotlin gerado é mantido)
- minSdk >= 23 (exigência do Firebase)
- nome visível "Blyse" e permissão de internet no build de release
- assinatura de release lida de android/key.properties (nunca versionado)
"""
import pathlib
import re
import sys

APP_ID = "br.com.blyse.app"
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".") / "android"
gradle = root / "app" / "build.gradle.kts"
manifest = root / "app" / "src" / "main" / "AndroidManifest.xml"
if not gradle.exists():
    sys.exit(f"Arquivo não encontrado: {gradle} (rode flutter create antes)")

g = gradle.read_text()
g = re.sub(r'applicationId = "[^"]+"', f'applicationId = "{APP_ID}"', g)
g = g.replace("minSdk = flutter.minSdkVersion", "minSdk = maxOf(flutter.minSdkVersion, 23)")
if "keystoreProperties" not in g:
    g = "import java.io.FileInputStream\nimport java.util.Properties\n\n" + g
    g = g.replace(
        "\nandroid {",
        """
val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("key.properties")
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}

android {""",
        1,
    )
    g = g.replace(
        "    buildTypes {",
        """    signingConfigs {
        if (keystorePropertiesFile.exists()) {
            create("release") {
                keyAlias = keystoreProperties["keyAlias"] as String
                keyPassword = keystoreProperties["keyPassword"] as String
                storeFile = file(keystoreProperties["storeFile"] as String)
                storePassword = keystoreProperties["storePassword"] as String
            }
        }
    }

    buildTypes {""",
        1,
    )
    g, n = re.subn(
        r'signingConfig = signingConfigs\.getByName\("debug"\)',
        'signingConfig = if (keystorePropertiesFile.exists()) signingConfigs.getByName("release") else signingConfigs.getByName("debug")',
        g,
        count=1,
    )
    if n != 1:
        sys.exit("Não encontrei a configuração de assinatura do build de release no build.gradle.kts")
gradle.write_text(g)

m = manifest.read_text()
m = re.sub(r'android:label="[^"]*"', 'android:label="Blyse"', m, count=1)
if "android.permission.INTERNET" not in m:
    m = re.sub(r"(<manifest[^>]*>)", r'\1\n    <uses-permission android:name="android.permission.INTERNET" />', m, count=1)
manifest.write_text(m)

for needle in (f'applicationId = "{APP_ID}"', 'signingConfigs.getByName("release")', "maxOf(flutter.minSdkVersion, 23)"):
    if needle not in g:
        sys.exit(f"Ajuste não aplicado: {needle}")
print(f"android/ ajustado para {APP_ID}")
