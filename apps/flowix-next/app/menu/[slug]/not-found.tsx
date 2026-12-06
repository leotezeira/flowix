import Link from 'next/link';

export default function MenuNotFound() {
  return <main style={{ maxWidth: 550, padding: '6rem 1.5rem', margin: 'auto' }}>
    <p>Flowix</p>
    <h1>Esta carta no está disponible</h1>
    <p>Revisá el enlace o volvé a escanear el código QR del local.</p>
    <Link href="/">Volver a Flowix</Link>
  </main>;
}
