'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FullPageLoading, useSession } from '@/lib/session';

export default function Home() {
  const { user, ready } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (ready) router.replace(user ? '/empresas' : '/entrar');
  }, [ready, user, router]);
  return <FullPageLoading />;
}
