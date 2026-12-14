import type { NextConfig } from 'next';

// Exportação estática: o painel é 100% cliente (Firebase SDK) e é servido pelo
// Firebase Hosting. Cabeçalhos de segurança e redirecionamentos ficam em firebase/firebase.json.
const config: NextConfig = {
  output: 'export',
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default config;
