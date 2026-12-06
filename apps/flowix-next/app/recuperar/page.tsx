import type { Metadata } from 'next';
import { RecoveryRequest } from './recovery-request';

export const metadata: Metadata = {
  title: 'Recuperar contraseña',
  robots: { index: false, follow: false },
};

export default function RecoveryPage() {
  return <RecoveryRequest />;
}
