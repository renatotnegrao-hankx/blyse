// Gera o catálogo de permissões para as Cloud Functions, o painel web e o app.
// Uso: node packages/permissions/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const c = JSON.parse(readFileSync(join(here, 'catalog.json'), 'utf8'));
const header = '// GERADO AUTOMATICAMENTE por packages/permissions/build.mjs — não edite à mão.\n';

const ts = `${header}
export const ROLES = ['owner', 'manager', 'receptionist', 'professional', 'finance'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = ${JSON.stringify(c.roles, null, 2)};

export type PermissionInfo = { key: string; module: string; label: string; description: string };
export const PERMISSIONS: PermissionInfo[] = ${JSON.stringify(c.permissions, null, 2)};
export const PERMISSION_KEYS: string[] = PERMISSIONS.map((p) => p.key);

/** Permissões padrão de cada perfil (o proprietário tem todas). */
export const ROLE_DEFAULTS: Record<Role, string[]> = {
  owner: PERMISSION_KEYS,
${Object.entries(c.roleDefaults).map(([r, keys]) => `  ${r}: ${JSON.stringify(keys)},`).join('\n')}
};
`;

for (const out of ['firebase/functions/src/catalog.generated.ts', 'apps/web/src/lib/catalog.generated.ts']) {
  const p = join(root, out);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, ts);
  console.log('gerado', out);
}
