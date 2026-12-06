import Link from 'next/link';

export default function NotFound() {
  return <main style={{maxWidth:520, margin:'13vh auto',padding:'24px'}}>
    <img src="/flowix-mark.svg" alt="Flowix" width={48} height={48}/>
    <h1>No encontramos esa página</h1>
    <p>Revisá el enlace que te compartieron o volvé al inicio.</p>
    <Link href="/">Volver a Flowix</Link>
  </main>;
}
