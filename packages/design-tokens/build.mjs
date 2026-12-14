// Gera os tokens do Design System para a web (CSS) e para o app (Dart).
// Uso: node packages/design-tokens/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const t = JSON.parse(readFileSync(join(here, 'tokens.json'), 'utf8'));
const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const header = 'GERADO AUTOMATICAMENTE por packages/design-tokens/build.mjs — não edite à mão.';

// ---------------- CSS ----------------
const css = [`/* ${header} */`, ':root {'];
for (const [group, values] of Object.entries(t.color))
  for (const [k, v] of Object.entries(values)) css.push(`  --bl-${kebab(group)}-${kebab(k)}: ${v};`);
for (const [k, v] of Object.entries(t.radius)) css.push(`  --bl-radius-${k}: ${v}px;`);
for (const [k, v] of Object.entries(t.space)) css.push(`  --bl-space-${k}: ${v}px;`);
css.push(`  --bl-font-family: '${t.font.family}', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;`);
for (const [k, v] of Object.entries(t.font.scale)) {
  css.push(`  --bl-font-${kebab(k)}-size: ${v.size}px;`);
  css.push(`  --bl-font-${kebab(k)}-line: ${v.line}px;`);
  css.push(`  --bl-font-${kebab(k)}-weight: ${v.weight};`);
}
for (const [k, v] of Object.entries(t.shadow)) css.push(`  --bl-shadow-${k}: ${v};`);
for (const [k, v] of Object.entries(t.motion)) css.push(`  --bl-motion-${k}: ${v}ms;`);
for (const [k, v] of Object.entries(t.layout)) css.push(`  --bl-layout-${kebab(k)}: ${v}px;`);
css.push('}', '@media (prefers-reduced-motion: reduce) {', '  :root { --bl-motion-fast: 0ms; --bl-motion-base: 0ms; --bl-motion-slow: 0ms; }', '}', '');
const cssOut = join(root, 'apps/web/src/styles/tokens.css');
mkdirSync(dirname(cssOut), { recursive: true });
writeFileSync(cssOut, css.join('\n'));
// cópia para a página de referência do Design System no painel web
writeFileSync(join(root, 'apps/web/src/styles/tokens.json'), JSON.stringify(t, null, 2) + '\n');

// ---------------- Dart ----------------
const hex = (h) => `Color(0xFF${h.replace('#', '').toUpperCase()})`;
const dart = [`// ${header}`, '// ignore_for_file: public_member_api_docs', "import 'package:flutter/painting.dart';", ''];
dart.push('/// Cores da marca e semânticas do BLYSE.', 'abstract final class BlyseColors {');
for (const [group, values] of Object.entries(t.color))
  for (const [k, v] of Object.entries(values))
    dart.push(`  static const ${group}${k[0].toUpperCase()}${k.slice(1)} = ${hex(v)};`);
dart.push('}', '');
dart.push('/// Raios de borda (px lógicos).', 'abstract final class BlyseRadius {');
for (const [k, v] of Object.entries(t.radius)) dart.push(`  static const double ${k} = ${v};`);
dart.push('}', '');
dart.push('/// Escala de espaçamento (múltiplos de 4).', 'abstract final class BlyseSpace {');
for (const [k, v] of Object.entries(t.space)) dart.push(`  static const double s${k} = ${v};`);
dart.push('}', '');
dart.push('/// Tipografia.', 'abstract final class BlyseType {', `  static const family = '${t.font.family}';`);
for (const [k, v] of Object.entries(t.font.scale))
  dart.push(`  static const ${k} = TextStyle(fontFamily: family, fontSize: ${v.size}, height: ${(v.line / v.size).toFixed(4)}, fontWeight: FontWeight.w${v.weight});`);
dart.push('}', '');
dart.push('/// Durações de animação (ms).', 'abstract final class BlyseMotion {');
for (const [k, v] of Object.entries(t.motion)) dart.push(`  static const ${k} = Duration(milliseconds: ${v});`);
dart.push('}', '');
dart.push('/// Medidas de layout.', 'abstract final class BlyseLayout {');
for (const [k, v] of Object.entries(t.layout)) dart.push(`  static const double ${k} = ${v};`);
dart.push('}', '');
const dartOut = join(root, 'apps/mobile/lib/theme/blyse_tokens.dart');
mkdirSync(dirname(dartOut), { recursive: true });
writeFileSync(dartOut, dart.join('\n'));

console.log('tokens gerados:\n ', cssOut, '\n ', dartOut);
