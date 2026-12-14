'use client';
import { createBrowserClient } from '@supabase/ssr';
import { supabaseEnv } from '@/lib/env';

/** Cliente Supabase para componentes do navegador (tempo real, uploads). */
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}
