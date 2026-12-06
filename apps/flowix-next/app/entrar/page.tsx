import type { Metadata } from 'next';
import { AccountEntry } from './account-entry';

export const metadata: Metadata = {
  title: 'Ingresar',
  robots: { index: false, follow: false },
};

export default async function EntryPage({ searchParams }: { searchParams: Promise<{ modo?: string | string[] }> }) {
  const { modo } = await searchParams;
  return <AccountEntry key={modo === 'registro' ? 'signup' : 'signin'} initialRegister={modo === 'registro'} />;
}
