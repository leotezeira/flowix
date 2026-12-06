'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getSupabase } from '@/lib/flowix';
import { AuthShell, MAX_PASSWORD, MIN_PASSWORD, Message, fitsPasswordLimit, usePending } from '../shared';
import styles from '../auth.module.css';

type LinkType = 'email' | 'recovery';
type Step = 'reading' | 'invalid' | 'verify' | 'reset' | 'done';
type Proof = { token: string; type: LinkType };

export function ConfirmAccess() {
  const [step, setStep] = useState<Step>('reading');
  const [type, setType] = useState<LinkType>('email');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const proof = useRef<Proof | null>(null);
  const initialized = useRef(false);
  const resetUser = useRef('');
  const { pending, run } = usePending();
  const router = useRouter();

  useEffect(() => {
    // A fragment stays in the browser, off HTTP logs and referers. Keep it
    // out of state/storage and remove it from the address bar before verification.
    function readLink() {
      if (initialized.current && !window.location.hash) return;
      initialized.current = true;
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const token = hash.get('token_hash');
      const suppliedType = hash.get('type');
      setType(suppliedType === 'recovery' ? 'recovery' : 'email');
      setError('');
      setNotice('');
      proof.current = null;
      resetUser.current = '';
      if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);
      if ((suppliedType !== 'email' && suppliedType !== 'recovery') || !token || !/^[A-Za-z0-9_-]{16,256}$/.test(token)) {
        setStep('invalid');
        return;
      }
      proof.current = { token, type: suppliedType };
      setStep('verify');
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);

  async function verify() {
    await run(async () => {
      setError('');
      const details = proof.current;
      const client = getSupabase();
      if (!client) {
        setError('La verificación todavía no está configurada. Falta conectar Flowix con Supabase.');
        return;
      }
      if (!details) {
        setStep('invalid');
        return;
      }
      try {
        const { data, error: verifyError } = await client.auth.verifyOtp({ token_hash: details.token, type: details.type });
        if (proof.current !== details) return;
        if (verifyError || !data.session || !data.user) {
          if (verifyError?.status === 0 || (verifyError?.status ?? 0) >= 500) {
            setError('No pudimos conectar. Volvé a intentar en un momento.');
          } else {
            proof.current = null;
            setStep('invalid');
          }
          return;
        }
        proof.current = null;
        if (details.type === 'recovery') {
          resetUser.current = data.user.id;
          setStep('reset');
        } else {
          router.replace('/panel');
        }
      } catch {
        setError('No pudimos conectar. Volvé a intentar en un momento.');
      }
    });
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    const repeat = String(data.get('repeat-password') ?? '');

    await run(async () => {
      setError('');
      if (password.length < MIN_PASSWORD || !fitsPasswordLimit(password) || password !== repeat) {
        setError('Las contraseñas tienen que coincidir y respetar la longitud indicada.');
        return;
      }
      const client = getSupabase();
      if (!client) {
        setError('El acceso todavía no está configurado. Falta conectar Flowix con Supabase.');
        return;
      }
      try {
        const { data: auth, error: authError } = await client.auth.getUser();
        if (authError || !resetUser.current || auth.user?.id !== resetUser.current) {
          setError('La sesión de recuperación ya no es válida. Pedí un enlace nuevo.');
          return;
        }
        const { error: updateError } = await client.auth.updateUser({ password });
        if (updateError) {
          setError(updateError.code === 'same_password' ? 'Elegí una contraseña distinta a la anterior.' : 'No pudimos actualizarla. Probá otra contraseña o pedí un enlace nuevo.');
          return;
        }
        resetUser.current = '';
        // Password was changed even if logging out other devices encounters a network issue.
        try {
          const { error: signOutError } = await client.auth.signOut();
          if (signOutError) setNotice('No pudimos confirmar el cierre de las otras sesiones.');
        } catch {
          setNotice('No pudimos confirmar el cierre de las otras sesiones.');
        }
        setStep('done');
      } catch {
        setError('No pudimos confirmar el cambio. Revisá internet y volvé a intentar.');
      }
    });
  }

  return (
    <AuthShell>
      <span className={styles.kicker}>SEGURIDAD DE TU CUENTA</span>
      {step === 'reading' ? (
        <><h1>Preparando el acceso</h1><Message>Un momento…</Message></>
      ) : step === 'invalid' ? (
        <>
          <h1>Este enlace no es válido</h1>
          <p className={styles.intro}>Puede estar vencido, incompleto o haberse usado antes.</p>
          <Link className={styles.primary} href={type === 'recovery' ? '/recuperar' : '/entrar'}>{type === 'recovery' ? 'Pedir otro enlace' : 'Volver al acceso'}</Link>
          {type === 'email' ? <Link className={styles.textLink} href="/recuperar">Recuperar acceso</Link> : null}
        </>
      ) : step === 'verify' ? (
        <>
          <h1>{type === 'recovery' ? 'Recuperá tu cuenta' : 'Confirmá tu correo'}</h1>
          <p className={styles.intro}>{type === 'recovery' ? 'Validá el enlace para elegir una contraseña nueva.' : 'Confirmá tu dirección para abrir el panel de tu negocio.'}</p>
          {error ? <Message tone="error">{error}</Message> : null}
          <button type="button" disabled={pending} className={styles.primary} onClick={verify}>{pending ? 'Verificando…' : type === 'recovery' ? 'Validar enlace' : 'Confirmar correo'}</button>
        </>
      ) : step === 'reset' ? (
        <>
          <h1>Elegí una contraseña nueva</h1>
          <form onSubmit={changePassword} className={styles.form}>
            <label htmlFor="new-password">Contraseña nueva</label>
            <input type="password" id="new-password" name="password" autoComplete="new-password" minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD} required disabled={pending} aria-describedby="new-password-hint" />
            <small id="new-password-hint" className={styles.hint}>Usá al menos 10 caracteres y una contraseña que no uses en otros sitios.</small>
            <label htmlFor="repeat-new-password">Repetí la contraseña</label>
            <input type="password" id="repeat-new-password" name="repeat-password" autoComplete="new-password" minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD} required disabled={pending} />
            {error ? <Message tone="error">{error}</Message> : null}
            <button type="submit" className={styles.primary} disabled={pending}>{pending ? 'Guardando…' : 'Guardar contraseña'}</button>
          </form>
          <Link className={styles.textLink} href="/recuperar">Pedir otro enlace</Link>
        </>
      ) : (
        <>
          <h1>Contraseña actualizada</h1>
          <Message tone="success">Ya podés ingresar con tu contraseña nueva.</Message>
          {notice ? <Message>{notice}</Message> : null}
          <Link className={styles.primary} href="/entrar">Ingresar</Link>
        </>
      )}
    </AuthShell>
  );
}
