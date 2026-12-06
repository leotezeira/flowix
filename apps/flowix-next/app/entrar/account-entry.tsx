'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { getSupabase } from '@/lib/flowix';
import { AuthShell, Message, MAX_PASSWORD, MIN_PASSWORD, callbackUrl, fitsPasswordLimit, usePending } from '../auth/shared';
import styles from '../auth/auth.module.css';

export function AccountEntry({ initialRegister = false }: { initialRegister?: boolean }) {
  const [register, setRegister] = useState(initialRegister);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const { pending, run } = usePending();
  const router = useRouter();

  function switchMode(next: boolean) {
    setRegister(next);
    setSent(false);
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const repeated = String(form.get('repeat-password') ?? '');

    await run(async () => {
      setError('');
      const client = getSupabase();
      if (!client) {
        setError('El acceso todavía no está configurado. Falta conectar Flowix con Supabase.');
        return;
      }

      if (register && (password.length < MIN_PASSWORD || !fitsPasswordLimit(password))) {
        setError('Elegí una contraseña de al menos 10 caracteres y no más de 72 bytes.');
        return;
      }

      if (register && repeated !== password) {
        setError('Las contraseñas no coinciden.');
        return;
      }

      try {
        if (register) {
          const result = await client.auth.signUp({ email, password, options: { emailRedirectTo: callbackUrl() } });
          if (result.error) {
            if (result.error.code === 'weak_password') {
              setError('Supabase no aceptó esa contraseña. Probá una frase más larga y única.');
            } else if (result.error.code === 'signup_disabled') {
              setError('En este momento la creación de cuentas no está habilitada.');
            } else if (result.error.code === 'user_already_exists' || result.error.code === 'over_email_send_rate_limit') {
              setSent(true);
            } else {
              setError('No pudimos completar el registro. Revisá los datos o volvé a intentar en unos minutos.');
            }
            return;
          }
          if (result.data.session) {
            router.replace('/panel');
          } else {
            setSent(true);
          }
        } else {
          const result = await client.auth.signInWithPassword({ email, password });
          if (result.error || !result.data.session) {
            setError('No pudimos ingresar. Revisá el correo y la contraseña. Si acabás de registrarte, confirmá el correo primero.');
            return;
          }
          router.replace('/panel');
        }
      } catch {
        setError('No pudimos conectar. Revisá internet y volvé a intentar.');
      }
    });
  }

  return (
    <AuthShell>
      <div className={styles.mode}>
        <button type="button" disabled={pending} aria-pressed={!register} onClick={() => switchMode(false)}>Ingresar</button>
        <button type="button" disabled={pending} aria-pressed={register} onClick={() => switchMode(true)}>Crear cuenta</button>
      </div>
      <h1>{sent ? 'Revisá tu correo' : register ? 'Creá tu cuenta' : 'Entrá a Flowix'}</h1>
      {sent ? (
        <>
          <Message tone="success">Si corresponde, vas a recibir un enlace para confirmar tu correo. Si tu cuenta ya está activa, podés ingresar o recuperar la contraseña.</Message>
          <button type="button" className={styles.primary} onClick={() => switchMode(false)}>Volver a ingresar</button>
          <Link className={styles.textLink} href="/recuperar">Recuperar contraseña</Link>
        </>
      ) : (
        <>
          <p className={styles.intro}>{register ? 'Después vas a poder crear y compartir la carta de tu negocio.' : 'Gestioná tu carta, tu local y tus pedidos.'}</p>
          <form onSubmit={submit} className={styles.form}>
            <label htmlFor="account-email">Correo electrónico</label>
            <input id="account-email" key={register ? 'register-email' : 'login-email'} name="email" type="email" placeholder="vos@tunegocio.com" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} disabled={pending} required />
            <label htmlFor="account-password">Contraseña</label>
            <input id="account-password" key={register ? 'register-password' : 'login-password'} name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? MIN_PASSWORD : undefined} maxLength={register ? MAX_PASSWORD : undefined} aria-describedby={register ? 'password-hint' : undefined} disabled={pending} required />
            {register ? (
              <>
                <small id="password-hint" className={styles.hint}>Usá al menos 10 caracteres. Mejor, una frase que no uses en otros sitios.</small>
                <label htmlFor="account-repeat">Repetí la contraseña</label>
                <input id="account-repeat" name="repeat-password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD} disabled={pending} required />
              </>
            ) : <Link className={styles.textLink} href="/recuperar">¿Olvidaste tu contraseña?</Link>}
            {error ? <Message tone="error">{error}</Message> : null}
            <button type="submit" className={styles.primary} disabled={pending}>{pending ? 'Un momento…' : register ? 'Crear cuenta' : 'Ingresar al panel'}</button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
