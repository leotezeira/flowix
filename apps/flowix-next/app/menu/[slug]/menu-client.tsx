'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, Check, ChevronRight, Clock3, MapPin, Minus, Plus, Search, ShoppingBag, Utensils, X } from 'lucide-react';
import { getSupabase, type Menu, type Product } from '@/lib/flowix';

type Choice = { group: string; option: string };
type CartLine = { product_id: string; quantity: number; modifiers: Choice[] };
type Mode = 'pickup' | 'dine_in' | 'delivery';
type Receipt = { id: string; number: number; total: number };
const labels: Record<Mode, string> = { pickup: 'Retiro', dine_in: 'En mesa', delivery: 'Delivery' };
const money = new Intl.NumberFormat('es-AR', { currency: 'ARS', style: 'currency', maximumFractionDigits: 0 });
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const key = (item: CartLine) => JSON.stringify([item.product_id, item.modifiers]);
const maxLines = 25;
const maxQuantity = 20;
const maxOrderUnits = 100;

function cleanLines(raw: unknown, products: Map<string, Product>): CartLine[] {
  if (!Array.isArray(raw)) return [];
  const result: CartLine[] = [];
  for (const item of raw.slice(0, maxLines)) {
    if (!item || typeof item !== 'object' || typeof item.product_id !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || !Array.isArray(item.modifiers)) continue;
    const product = products.get(item.product_id);
    if (!product) continue;
    const modifiers: Choice[] = [];
    let valid = true;
    for (const group of product.modifier_groups) {
      const choices = group.options.filter((option) => item.modifiers.some((choice: unknown) => choice && typeof choice === 'object' && (choice as Choice).group === group.name && (choice as Choice).option === option.name));
      if (choices.length < group.min || choices.length > group.max) { valid = false; break; }
      modifiers.push(...choices.map((option) => ({ group: group.name, option: option.name })));
    }
    if (!valid || modifiers.length !== item.modifiers.length) continue;
    const next = { product_id: product.id, quantity: Math.min(item.quantity, maxQuantity), modifiers };
    const prior = result.find((line) => key(line) === key(next));
    if (prior) prior.quantity = Math.min(maxQuantity, prior.quantity + next.quantity);
    else result.push(next);
  }
  return result;
}

function linePrice(product: Product, modifiers: Choice[]) {
  return product.price + modifiers.reduce((total, choice) =>
    total + (product.modifier_groups.find((g) => g.name === choice.group)?.options.find((o) => o.name === choice.option)?.price ?? 0), 0);
}

function imageSrc(url: string) {
  if (url.startsWith('/menu/') && !url.startsWith('//')) return url;
  try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : ''; }
  catch { return ''; }
}

function Art({ product, eager = false }: { product: Product; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = imageSrc(product.image_url);
  return <div className="fx-menu-art">
    {src && !failed ? <img src={src} loading={eager ? 'eager' : 'lazy'} decoding="async" alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <Utensils size={34} aria-hidden="true" />}
  </div>;
}

function Modal({ title, labelId, children, onClose, busy = false }: { title: string; labelId: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { dialog.close(); document.body.style.overflow = overflow; };
  }, []);
  return <dialog className="fx-menu-dialog" ref={ref} aria-labelledby={labelId} onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div className="fx-menu-dialog-inner">
      <div className="fx-menu-dialog-title"><h2 id={labelId}>{title}</h2><button type="button" className="fx-menu-icon" aria-label="Cerrar" onClick={onClose} disabled={busy}><X size={20} /></button></div>
      {children}
    </div>
  </dialog>;
}

function ProductDialog({ product, canOrder, onClose, onAdd }: { product: Product; canOrder: boolean; onClose: () => void; onAdd: (line: CartLine) => void }) {
  const [choices, setChoices] = useState(() => new Map<string, string[]>());
  const [quantity, setQuantity] = useState(1);
  const modifiers = product.modifier_groups.flatMap((group) => group.options
    .filter((option) => choices.get(group.name)?.includes(option.name)).map((option) => ({ group: group.name, option: option.name })));
  const valid = product.modifier_groups.every((group) => (choices.get(group.name)?.length ?? 0) >= group.min);
  return <Modal title={product.name} labelId="fx-product-title" onClose={onClose}>
    <Art product={product} eager />
    {product.description && <p className="fx-menu-muted">{product.description}</p>}
    <p className="fx-menu-dialog-price">{money.format(product.price)}</p>
    {product.modifier_groups.map((group) => <fieldset className="fx-menu-options" key={group.name}>
      <legend>{group.name}</legend>
      <p className="fx-menu-small">{group.min > 0 ? `Elegí ${group.min === group.max ? group.min : `entre ${group.min} y ${group.max}`}` : `Opcional · hasta ${group.max}`}</p>
      {group.options.map((option) => {
        const selected = choices.get(group.name) ?? [];
        const checked = selected.includes(option.name);
        const radio = group.max === 1 && group.min === 1;
        return <label className="fx-menu-option" key={option.name}>
          <input type={radio ? 'radio' : 'checkbox'} name={`fx-option-${group.name}`} checked={checked} disabled={!radio && !checked && selected.length >= group.max}
            onChange={() => setChoices((previous) => new Map(previous).set(group.name, radio ? [option.name] : checked ? selected.filter((name) => name !== option.name) : [...selected, option.name]))} />
          <span>{option.name}</span>{option.price > 0 && <span className="fx-menu-small">+{money.format(option.price)}</span>}
        </label>;
      })}
    </fieldset>)}
    {canOrder ? <div className="fx-menu-action-row">
      <div className="fx-menu-stepper" aria-label="Cantidad">
        <button aria-label="Quitar una unidad" onClick={() => setQuantity((current) => Math.max(1, current - 1))} disabled={quantity <= 1}><Minus size={16} /></button>
        <span aria-live="polite">{quantity}</span>
        <button aria-label="Sumar una unidad" onClick={() => setQuantity((current) => Math.min(maxQuantity, current + 1))} disabled={quantity >= maxQuantity}><Plus size={16} /></button>
      </div>
      <button className="fx-menu-primary" disabled={!valid} onClick={() => onAdd({ product_id: product.id, quantity, modifiers })}>Agregar · {money.format(linePrice(product, modifiers) * quantity)}</button>
    </div> : <p className="fx-menu-notice">Por ahora este local no está tomando pedidos.</p>}
  </Modal>;
}

function publicOrderError(value: unknown) {
  const message = value && typeof value === 'object' && 'message' in value ? String(value.message) : '';
  if (/price|precio|amount|expected total|monto|cambi[oó] el total/i.test(message)) return 'El precio cambió. Actualizá la carta y revisá el importe antes de confirmar.';
  if (/closed|cerrad|fulfillment|modalidad|no (est(a|á) tomando|toma pedidos)/i.test(message)) return 'La modalidad elegida o el local ya no están disponibles. Actualizá la carta antes de reintentar.';
  if (/unavailable|product|modifier|item|agotad|disponib|producto|opci(o|ó)n/i.test(message)) return 'Cambió algún producto o extra. Actualizá la carta y revisá tu pedido.';
  if (/rate.limit|frecuenc|demasiados|too many/i.test(message)) return 'Se recibieron varios pedidos en poco tiempo. Esperá y volvé a intentar.';
  if (/invalid|inv(a|á)lid|required|obligatori/i.test(message)) return 'Revisá los datos del pedido y volvé a intentar.';
  return 'No pudimos confirmar el pedido. Volvé a intentar con los mismos datos para no duplicarlo.';
}

function Checkout({ mode, setMode, modes, lines, products, store, demo, initialTable, onClose, onQuantity, onDone }: {
  mode: Mode; setMode: (mode: Mode) => void; modes: Mode[]; lines: CartLine[]; products: Map<string, Product>;
  store: Menu['store']; demo: boolean; initialTable: string; onClose: () => void; onQuantity: (id: string, delta: number) => void; onDone: (receipt: Receipt) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ serialized: string; id: string } | null>(null);
  const running = useRef(false);
  const subtotal = lines.reduce((price, line) => price + linePrice(products.get(line.product_id)!, line.modifiers) * line.quantity, 0);
  const delivery = mode === 'delivery' ? store.delivery_fee : 0;
  const total = subtotal + delivery;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current || !lines.length || !modes.includes(mode) || !store.is_open) return;
    const values = new FormData(event.currentTarget);
    const address = String(values.get('address') ?? '').trim();
    const customer = String(values.get('name') ?? '').trim();
    const phone = String(values.get('phone') ?? '').trim();
    if (customer.length < 2 || !/^\d{8,15}$/.test(phone.replace(/\D/g, '')) || (mode !== 'pickup' && !address)) {
      setError('Completá tu nombre, un teléfono válido y los datos de entrega.');
      return;
    }
    running.current = true;
    setBusy(true);
    setError('');
    try {
      if (demo) { onDone({ id: 'demo', number: 1, total }); return; }
      const client = getSupabase();
      if (!client) { setError('La conexión de pedidos no está disponible.'); return; }
      const data = {
        p_slug: store.slug, p_customer_name: customer, p_phone: phone, p_fulfillment: mode,
        p_address: address, p_expected_total: total, p_note: String(values.get('note') ?? '').trim(), p_items: lines,
      };
      // Only save an expiring hash and request UUID, never customer details.
      const serialized = JSON.stringify(data);
      if (!request.current || request.current.serialized !== serialized) {
        let id = crypto.randomUUID();
        try {
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized)));
          const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
          const storageKey = `flowix:order:v1:${store.slug}`;
          const pending = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
          if (pending?.hash === hash && typeof pending.id === 'string' && Number.isFinite(pending.time) && Date.now() - pending.time < 30 * 60 * 1000) id = pending.id;
          else sessionStorage.setItem(storageKey, JSON.stringify({ hash, id, time: Date.now() }));
        } catch { /* In restrictive browsing contexts the in-memory id still handles retries. */ }
        request.current = { serialized, id };
      }
      const { data: receipt, error: failure } = await client.rpc('fx_place_order', { ...data, p_request_id: request.current.id });
      if (failure) { setError(publicOrderError(failure)); return; }
      if (!receipt || typeof receipt.id !== 'string' || !Number.isSafeInteger(Number(receipt.number)) || Number(receipt.number) < 1 || !Number.isSafeInteger(receipt.total) || receipt.total < 0) {
        setError('No pudimos confirmar el pedido. Reintentá con los mismos datos.');
        return;
      }
      try { sessionStorage.removeItem(`flowix:order:v1:${store.slug}`); } catch { /* storage can be disabled */ }
      onDone({ id: receipt.id, number: Number(receipt.number), total: receipt.total });
    } catch (error) { setError(publicOrderError(error)); }
    finally { running.current = false; setBusy(false); }
  }

  return <Modal title="Tu pedido" labelId="fx-cart-title" onClose={onClose} busy={busy}>
    {lines.length === 0 ? <p className="fx-menu-muted">Tu pedido está vacío.</p> : <form className="fx-menu-order-form" onSubmit={submit} autoComplete="on">
      {demo && <p className="fx-menu-notice">Modo demo: no hace falta ingresar datos reales.</p>}
      <ul className="fx-menu-cart-lines">{lines.map((line) => {
        const product = products.get(line.product_id)!;
        const id = key(line);
        return <li key={id}>
          <div><strong>{product.name}</strong>{line.modifiers.length > 0 && <p className="fx-menu-small">{line.modifiers.map((choice) => choice.option).join(' · ')}</p>}
            <span>{money.format(linePrice(product, line.modifiers) * line.quantity)}</span>
          </div>
          <div className="fx-menu-stepper">
            <button type="button" disabled={busy} aria-label={`Quitar una unidad de ${product.name}`} onClick={() => onQuantity(id, -1)}><Minus size={16} /></button>
            <span>{line.quantity}</span>
            <button type="button" disabled={busy || line.quantity >= maxQuantity || lines.reduce((sum, item) => sum + item.quantity, 0) >= maxOrderUnits} aria-label={`Sumar una unidad de ${product.name}`} onClick={() => onQuantity(id, 1)}><Plus size={16} /></button>
          </div>
        </li>;
      })}</ul>
      <fieldset className="fx-menu-options">
        <legend>Modalidad</legend>
        <div className="fx-menu-modes">{modes.map((choice) => <label className="fx-menu-option" key={choice}><input type="radio" name="mode" checked={mode === choice} disabled={busy} onChange={() => { setMode(choice); setError(''); }} />{labels[choice]}</label>)}</div>
      </fieldset>
      <div className="fx-menu-fields">
        <label>Nombre<input name="name" autoComplete="name" minLength={2} maxLength={100} required disabled={busy} defaultValue={demo ? 'Persona Demo' : ''} /></label>
        <label>Teléfono<input name="phone" autoComplete="tel" type="tel" maxLength={30} required disabled={busy} defaultValue={demo ? '3510000000' : ''} /></label>
        {mode !== 'pickup' && <label>{mode === 'delivery' ? 'Dirección de entrega' : 'Número o nombre de mesa'}<input key={mode} name="address" required maxLength={mode === 'delivery' ? 240 : 20} disabled={busy} autoComplete={mode === 'delivery' ? 'street-address' : 'off'} defaultValue={mode === 'dine_in' ? (initialTable || (demo ? '5' : '')) : (demo ? 'Dirección de prueba 123' : '')} /></label>}
        <label>Notas <span>(opcional)</span><textarea name="note" maxLength={500} disabled={busy} rows={2} /></label>
      </div>
      <dl className="fx-menu-totals"><div><dt>Subtotal</dt><dd>{money.format(subtotal)}</dd></div>
        {mode === 'delivery' && <div><dt>Envío</dt><dd>{delivery ? money.format(delivery) : 'Gratis'}</dd></div>}
        <div><dt>Estimado</dt><dd>{money.format(total)}</dd></div>
      </dl>
      <p className="fx-menu-small">{demo ? 'El pedido de prueba no se envía.' : 'El comercio recibe tu pedido. No se realiza ningún cobro online.'}</p>
      {error && <div className="fx-menu-error" role="alert">{error}{error.includes('Actualizá la carta') && <button className="fx-menu-reload" type="button" onClick={() => window.location.reload()}>Actualizar carta</button>}</div>}
      <button className="fx-menu-primary" type="submit" disabled={busy || !modes.includes(mode)}>{busy ? 'Enviando…' : demo ? 'Probar pedido' : 'Confirmar pedido'}</button>
    </form>}
  </Modal>;
}

export default function MenuClient({ menu, demo }: { menu: Menu; demo: boolean }) {
  const { store, categories, products } = menu;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [mode, setMode] = useState<Mode>('pickup');
  const [initialTable, setInitialTable] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [message, setMessage] = useState('');
  const modes = useMemo<Mode[]>(() => [
    ...(store.pickup_enabled ? ['pickup' as const] : []),
    ...(store.delivery_enabled ? ['delivery' as const] : []),
    ...(store.dine_in_enabled ? ['dine_in' as const] : []),
  ], [store.pickup_enabled, store.delivery_enabled, store.dine_in_enabled]);
  const productMap = useMemo(() => new Map(products.filter((product) => product.is_active !== false).map((product) => [product.id, product])), [products]);
  const storageKey = `flowix:cart:v1:${store.slug}`;

  useEffect(() => {
    try { setCart(cleanLines(JSON.parse(localStorage.getItem(storageKey) ?? '[]'), productMap)); }
    catch { setCart([]); }
    finally { setCartReady(true); }
  }, [productMap, storageKey]);

  useEffect(() => {
    if (!cartReady) return;
    try { localStorage.setItem(storageKey, JSON.stringify(cart)); } catch { /* customer may block local storage */ }
  }, [cart, cartReady, storageKey]);

  useEffect(() => { if (message) { const id = window.setTimeout(() => setMessage(''), 2500); return () => window.clearTimeout(id); } }, [message]);
  useEffect(() => {
    const table = new URLSearchParams(window.location.search).get('mesa')?.trim() ?? '';
    if (store.dine_in_enabled && /^[\p{L}\d -]{1,20}$/u.test(table)) { setInitialTable(table); setMode('dine_in'); }
  }, [store.dine_in_enabled]);
  useEffect(() => { if (!modes.includes(mode) && modes.length) setMode(modes[0]); }, [mode, modes]);

  const displayed = products.filter((product) => product.is_active !== false && (category === 'all' || product.category_id === category)
    && normalize(`${product.name} ${product.description}`).includes(normalize(query.trim())));
  const canOrder = store.is_open && modes.length > 0;
  const lines = cart.filter((item) => productMap.has(item.product_id));
  const count = lines.reduce((total, item) => total + item.quantity, 0);
  const subtotal = lines.reduce((total, item) => total + linePrice(productMap.get(item.product_id)!, item.modifiers) * item.quantity, 0);
  const whatsApp = store.whatsapp.replace(/\D/g, '');

  function add(item: CartLine) {
    if (count + item.quantity > maxOrderUnits) { setMessage('El pedido permite hasta 100 unidades en total.'); setSelected(null); return; }
    const existing = cart.find((entry) => key(entry) === key(item));
    if (!existing && cart.length >= maxLines) { setMessage('Tu pedido alcanzó el máximo de productos distintos.'); setSelected(null); return; }
    if (existing && existing.quantity + item.quantity > maxQuantity) { setMessage('Llegaste al máximo de 20 unidades de este producto por combinación.'); setSelected(null); return; }
    setCart((previous) => existing ? previous.map((line) => key(line) === key(item) ? { ...line, quantity: line.quantity + item.quantity } : line) : [...previous, item]);
    setMessage('Agregado a tu pedido');
    setSelected(null);
  }

  return <div className="fx-menu">
    <header className="fx-menu-top">
      <Link href="/" className="fx-menu-brand"><span className="fx-menu-brand-sign"><Utensils size={17} /></span>Flowix<span className="fx-menu-brand-dot">.</span></Link>
      <div>{demo ? <span className="fx-menu-tag">Vista de demostración</span> : <span className="fx-menu-tag">Carta digital</span>}</div>
    </header>
    <main className="fx-menu-wrap">
      <section className="fx-menu-hero" aria-labelledby="fx-store-title">
        <div className="fx-menu-hero-copy">
          <div className="fx-menu-hero-kicker">{canOrder ? <span className="fx-menu-open"><span /> Tomando pedidos</span> : <span className="fx-menu-closed"><Clock3 size={14} /> Pedidos pausados</span>}</div>
          <h1 id="fx-store-title">{store.name}</h1>
          {store.description && <p>{store.description}</p>}
          {store.address && <p className="fx-menu-location"><MapPin size={16} aria-hidden="true" />{store.address}</p>}
          <a className="fx-menu-hero-link" href="#carta">Ver carta <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
        <div className="fx-menu-hero-art" aria-hidden="true"><span /><span /><span /><span /><Utensils size={110} strokeWidth={1.05}/></div>
      </section>

      <section className="fx-menu-section" id="carta" aria-labelledby="fx-menu-section-title">
        <div className="fx-menu-section-head">
          <div><p className="fx-menu-eyebrow">A tu gusto</p><h2 id="fx-menu-section-title">Nuestra carta</h2></div>
          {modes.length > 0 && <div className="fx-menu-hero-modes" aria-label="Modalidades disponibles">{modes.map((choice) => <span className="fx-menu-tag" key={choice}>{labels[choice]}</span>)}</div>}
        </div>
        <div className="fx-menu-filters">
          <div className="fx-menu-chips" aria-label="Categorías">
            <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>Todo</button>
            {categories.filter((option) => option.is_active !== false).map((option) => <button key={option.id} type="button" aria-pressed={category === option.id} onClick={() => setCategory(option.id)}>{option.name}</button>)}
          </div>
          <label className="fx-menu-search"><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Buscar en la carta" placeholder="Buscar en la carta" /></label>
        </div>
        {displayed.length === 0 && <p className="fx-menu-notice" role="status">{query || category !== 'all' ? 'No encontramos productos con ese filtro.' : 'El local todavía no publicó productos.'}</p>}
        <div className="fx-menu-grid">
          {displayed.map((product) => <article key={product.id} className="fx-menu-card">
            <Art product={product} />
            <div className="fx-menu-card-copy">
              <h3>{product.name}</h3>
              <p>{product.description || 'Conocé este producto y las opciones disponibles.'}</p>
              <div><strong>{money.format(product.price)}</strong><button type="button" aria-label={`Ver ${product.name}`} onClick={() => setSelected(product)}>{canOrder ? <Plus size={19} /> : <ArrowRight size={17} />}</button></div>
            </div>
          </article>)}
        </div>
      </section>
      <footer className="fx-menu-footer">Carta y pedidos con <Link href="/">Flowix</Link>.</footer>
    </main>
    <div className="fx-menu-toasted" aria-live="polite"><span className={message ? 'fx-menu-toast' : ''}>{message}</span></div>
    {cartReady && count > 0 && canOrder && <aside className="fx-menu-floating">
      <button type="button" aria-label={`Ver pedido, ${count} unidades`} onClick={() => setCheckout(true)}>
        <ShoppingBag size={20} aria-hidden="true" /><span>Ver pedido <small>{count}</small></span><strong>{money.format(subtotal)}</strong><ChevronRight size={18} aria-hidden="true" />
      </button>
    </aside>}
    {selected && <ProductDialog product={selected} canOrder={canOrder && cartReady} onClose={() => setSelected(null)} onAdd={add} />}
    {checkout && <Checkout lines={lines} products={productMap} store={store} mode={mode} setMode={setMode} modes={modes} demo={demo} initialTable={initialTable}
      onClose={() => setCheckout(false)} onQuantity={(id, delta) => setCart((previous) => previous.map((line) => key(line) === id ? { ...line, quantity: Math.min(maxQuantity, line.quantity + delta) } : line).filter((line) => line.quantity > 0))}
      onDone={(done) => { try { localStorage.removeItem(storageKey); } catch { /* disabled */ } setCart([]); setCheckout(false); setReceipt(done); }} />}
    {receipt && <Modal title={demo ? 'Pedido de demostración' : 'Pedido recibido'} labelId="fx-receipt-title" onClose={() => setReceipt(null)}>
      <p className="fx-menu-receipt-sign"><Check size={27} aria-hidden="true" /></p>
      <p>{demo ? 'Tu pedido de prueba no se envió a ningún comercio.' : `El comercio recibió tu pedido #${receipt.number}.`}</p>
      <p className="fx-menu-dialog-price">{money.format(receipt.total)}</p>
      {!demo && whatsApp.length >= 8 && whatsApp.length <= 15 && <a className="fx-menu-primary" href={`https://wa.me/${whatsApp}?text=${encodeURIComponent(`Hola, hice el pedido #${receipt.number} en ${store.name}.`)}`} target="_blank" rel="noopener noreferrer">Consultar por WhatsApp <ArrowRight size={17} /></a>}
    </Modal>}
  </div>;
}
