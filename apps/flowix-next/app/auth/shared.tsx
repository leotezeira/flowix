'use client';

import Link from 'next/link';
import { ArrowLeft, BadgeCheck, Boxes, ChefHat, ClipboardList } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import styles from './auth.module.css';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className={styles.shell} id="flowix-auth">
      <div className={styles.story}>
        <Link className={styles.brand} href="/" aria-label="Inicio de Flowix"><Boxes size={22} aria-hidden="true" /> Flowix<span>.</span></Link>
        <div className={styles.storyCopy}>
          <span className={styles.eyebrow}><span /> TU SERVICIO, EN ORDEN</span>
          <h2>Menos vueltas.<br />Más <em>servicio.</em></h2>
          <p>Una carta online, pedidos en orden y todo tu negocio en un solo lugar.</p>
          <ul className={styles.perks}>
            <li><ChefHat size={18} aria-hidden="true" /> Tu menú, siempre a mano</li>
            <li><ClipboardList size={18} aria-hidden="true" /> Pedidos del mostrador a la cocina</li>
            <li><BadgeCheck size={18} aria-hidden="true" /> Vos decidís qué publicar y cuándo</li>
          </ul>
        </div>
        <small>Flowix · Hecho para negocios que no paran.</small>
      </div>
      <div className={styles.stage}>
        <Link className={styles.back} href="/"><ArrowLeft size={17} aria-hidden="true" /> Volver al inicio</Link>
        <div className={styles.card}>{children}</div>
      </div>
    </main>
  );
}

export function Message({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success'; children: ReactNode }) {
  return <div className={styles[tone]} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function usePending() {
  const guard = useRef(false);
  const [pending, setPending] = useState(false);
  async function run(task: () => Promise<void>) {
    if (guard.current) return;
    guard.current = true;
    setPending(true);
    try {
      await task();
    } finally {
      guard.current = false;
      setPending(false);
    }
  }
  return { pending, run };
}

export const MIN_PASSWORD = 10;
export const MAX_PASSWORD = 72;
const EMAIL_CALLBACK = '/auth/confirm';

export function callbackUrl(): string {
  return new URL(EMAIL_CALLBACK, window.location.origin).href;
}

export function fitsPasswordLimit(password: string) {
  return new TextEncoder().encode(password).length <= MAX_PASSWORD;
}
