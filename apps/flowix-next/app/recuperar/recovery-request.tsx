'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { getSupabase } from '@/lib/flowix';
import { AuthShell, Message, callbackUrl, usePending } from '../auth/shared';
import styles from '../auth/auth.module.css';

export function RecoveryRequest() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const { pending, run } = usePending();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    await run(async () => {
      setError('');
      const client = getSupabase();
      if (!client) {
        setError('La recuperación todavía no está configurada. Falta conectar Flowix con Supabase.');
        return;
      }
      try {
        // Do not differentiate existing and non-existing accounts, including provider errors.
        await client.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl() });
        setSent(true);
      } catch {
        setError('No pudimos conectar. Revisá internet y volvé a intentar.');
      }
    });
  }

  return (
    <AuthShell>
      <span className={styles.kicker}>ACCESO AL PANEL</span>
      <h1>{sent ? 'Revisá tu correo' : 'Recuperá el acceso'}</h1>
      {sent ? (
        <Message tone="success">Si la dirección tiene una cuenta, vas a recibir un enlace para cambiar tu contraseña. Revisá también spam si no llega.</Message>
      ) : (
        <>
          <p className={styles.intro}>Ingresá el correo con el que te registraste.</p>
          <form onSubmit={submit} className={styles.form}>
            <label htmlFor="recovery-email">Correo electrónico</label>
            <input id="recovery-email" name="email" type="email" placeholder="vos@tunegocio.com" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} disabled={pending} required />
            {error ? <Message tone="error">{error}</Message> : null}
            <button type="submit" className={styles.primary} disabled={pending}>{pending ? 'Un momento…' : 'Pedir enlace'}</button>
          </form>
        </>
      )}
      <Link className={styles.textLink} href="/entrar">Volver a ingresar</Link>
    </AuthShell>
  );
}
