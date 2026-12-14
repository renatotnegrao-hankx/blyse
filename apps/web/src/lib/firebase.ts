'use client';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { firebaseConfig, useEmulators } from './env';

export const REGION = 'southamerica-east1';

type Services = { app: FirebaseApp; auth: Auth; db: Firestore; functions: Functions };
let services: Services | null = null;

/** Serviços do Firebase (inicializados uma vez, só no navegador). Null = configuração pendente. */
export function fb(): Services | null {
  if (services) return services;
  const cfg = firebaseConfig();
  if (!cfg || typeof window === 'undefined') return null;
  const app = getApps().length ? getApp() : initializeApp(cfg);
  const auth = getAuth(app);
  auth.languageCode = 'pt-BR';
  const db = getFirestore(app);
  const functions = getFunctions(app, REGION);
  if (useEmulators()) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  }
  services = { app, auth, db, functions };
  return services;
}

export function requireFb(): Services {
  const s = fb();
  if (!s) throw new Error('Configuração pendente: preencha as variáveis NEXT_PUBLIC_FIREBASE_* em apps/web/.env.local (veja .env.example).');
  return s;
}

/** Chama uma Cloud Function (as regras de negócio vivem no servidor). */
export async function call<T = unknown>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  const res = await httpsCallable<Record<string, unknown>, T>(requireFb().functions, name)(data);
  return res.data;
}
