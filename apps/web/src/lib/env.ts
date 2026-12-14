/** Configuração pública do Firebase (NEXT_PUBLIC_* são embutidas no build). */
export function firebaseConfig() {
  const cfg = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  if (!cfg.apiKey || !cfg.projectId || !cfg.appId) return null;
  return cfg as Required<typeof cfg>;
}

export const useEmulators = () => process.env.NEXT_PUBLIC_USE_EMULATORS === 'true';

export function siteUrl() {
  if (typeof window !== 'undefined' && !process.env.NEXT_PUBLIC_SITE_URL) return window.location.origin;
  return (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
}
