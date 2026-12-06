import type { Metadata } from 'next';
import { ConfirmAccess } from './confirm-access';

export const metadata: Metadata = {
  title: 'Confirmar acceso',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function ConfirmationPage() {
  return <ConfirmAccess />;
}
