import Link from 'next/link';
import { ArrowDown, ArrowRight, Check, ClipboardList, QrCode, Sandwich, Store } from 'lucide-react';
import styles from './home.module.css';

const modules = [
  { Icon: QrCode, title: 'Una carta que se comparte', detail: 'Abrí el menú con un link o un QR. Ordená por categorías y marcá lo que no está disponible.' },
  { Icon: Sandwich, title: 'Pedí a tu manera', detail: 'Cada plato puede tener tamaños, extras y notas. Elegí si ofrecés pedido en mesa, retiro o envío.' },
  { Icon: ClipboardList, title: 'El servicio a la vista', detail: 'Revisá los pedidos y pasalos de nuevos a listos. Cerrá temporalmente la tienda sin esconder la carta.' },
];

export default function Home() {
  return <div className={styles.site}>
    <a className={styles.skip} href="#contenido">Ir al contenido</a>
    <header className={styles.header}>
      <Link href="/" className={styles.brand} aria-label="Flowix, inicio"><img src="/flowix-mark.svg" alt="" width="36" height="36" /> Flowix<span>.</span></Link>
      <nav aria-label="Principal"><Link href="/menu/demo" className={styles.navDemo}>Ver demo</Link><Link href="/entrar" className={styles.login}>Ingresar <ArrowRight size={15} /></Link></nav>
    </header>
    <main id="contenido">
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={styles.heading}>
          <div className={styles.eyebrow}><span /> Carta digital y gestión de pedidos</div>
          <h1 id="home-title">Tu carta lista.<br />Tu cocina <em>en marcha.</em></h1>
          <p>Mostrá lo que servís, recibí pedidos y organizá tu local desde el mismo lugar. Del QR de la mesa al pedido para llevar.</p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/entrar?modo=registro">Empezar con Flowix <ArrowRight size={20} /></Link>
            <Link className={styles.secondary} href="/menu/demo">Explorar carta de ejemplo</Link>
          </div>
          <div className={styles.modes}><span><Check size={15}/> En mesa</span><span><Check size={15}/> Para retirar</span><span><Check size={15}/> A domicilio</span></div>
        </div>
        <div className={styles.visual} aria-hidden="true">
          <div className={styles.orbit} /><div className={styles.orbitTwo} />
          <div className={styles.visualLabel}><span /> VISTA ILUSTRATIVA</div>
          <div className={styles.ticket}>
            <div className={styles.ticketTitle}><div className={styles.ticketIcon}><Store size={20}/></div><div><small>Panel de local</small><strong>Pedidos de hoy</strong></div></div>
            <div className={styles.ticketOrder}><span><b>#024</b><small>En mesa · Mesa 4</small></span><i>Nuevo</i></div>
            <div className={styles.ticketOrder}><span><b>#023</b><small>Retiro · 2 ítems</small></span><i>Preparando</i></div>
            <div className={styles.ticketOrder}><span><b>#022</b><small>Envío · 3 ítems</small></span><i>Listo</i></div>
          </div>
          <div className={styles.qr}><QrCode size={35} strokeWidth={1.6}/><span>Carta con QR<small>Abrí, elegí y pedí</small></span></div>
          <div className={styles.visualCaption}>CARTA PÚBLICA / PANEL DEL COMERCIO</div>
        </div>
      </section>
      <section className={styles.details} aria-labelledby="features-title">
        <div className={styles.sectionHead}><div><span>PARA TU EQUIPO</span><h2 id="features-title">Menos idas y vueltas.</h2></div><ArrowDown size={26} aria-hidden="true"/></div>
        <div className={styles.grid}>{modules.map(({ Icon, title, detail }) => <article key={title}><div className={styles.featureIcon}><Icon size={26}/></div><h3>{title}</h3><p>{detail}</p></article>)}</div>
      </section>
    </main>
    <footer className={styles.footer}><Link href="/" className={styles.brand}><img src="/flowix-mark.svg" alt="" width="32" height="32"/> Flowix.</Link><span>Carta digital para restaurantes y comercios.</span><Link href="/entrar">Panel del comercio <ArrowRight size={15}/></Link></footer>
  </div>;
}
