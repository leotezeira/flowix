'use client';

export default function MenuError({ reset }: { reset: () => void }) {
  return <main style={{ maxWidth: 550, padding: '6rem 1.5rem', margin: 'auto' }}>
    <p>Flowix</p>
    <h1>No pudimos cargar el menú</h1>
    <p>La conexión puede estar interrumpida. Volvé a intentar en un momento.</p>
    <button onClick={reset} type="button">Volver a intentar</button>
  </main>;
}
