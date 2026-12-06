import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Flowix | Tu comercio, en movimiento', template: '%s | Flowix' },
  description: 'Armá tu carta digital, compartila por QR y gestioná pedidos para mesa, retiro o envío.',
  icons: { icon: '/flowix-mark.svg' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="es-AR"><body>{children}</body></html>;
}
