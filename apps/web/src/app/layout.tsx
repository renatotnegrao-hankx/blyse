import type { Metadata, Viewport } from 'next';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@/styles/globals.css';
import { SessionProvider } from '@/lib/session';

export const metadata: Metadata = {
  title: { default: 'Blyse — Gestão profissional para negócios de beleza', template: '%s · Blyse' },
  description: 'Agenda, clientes, equipe, financeiro e automação para salões e profissionais de beleza.',
};

export const viewport: Viewport = { themeColor: '#D00072', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
