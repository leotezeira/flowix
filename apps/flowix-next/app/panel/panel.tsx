'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, ChefHat, CircleDot, ClipboardList, Copy, DoorOpen, ExternalLink, Link2, Package, Plus, QrCode, RefreshCw, Settings2, ShoppingBag, Store as StoreIcon } from 'lucide-react';
import { getSupabase } from '@/lib/flowix';
import { CategoryForm, ProductForm, StoreForm, type CategoryInput, type ProductInput, type StoreInput } from './editors';
import { columns, fulfillments, labels, money, nextLabel, progress, time, type Category, type Item, type Order, type Product, type Status, type Store, type Tab } from './types';

type Client = NonNullable<ReturnType<typeof getSupabase>>;
type DbError = { code?: string; message?: string } | null;
type Notice = {text:string;kind:'notice'|'error'};
const LIMIT=60;
const tabs = [{id:'orders',label:'Pedidos',icon:ClipboardList},{id:'catalog',label:'Catálogo',icon:ShoppingBag},{id:'store',label:'Mi local',icon:Settings2}] as const;

function Intro({title,children}:{title:string;children:ReactNode}){
 return <main className="fxp-root fxp-intro"><div className="fxp-card"><Link className="fxp-brand" href="/"><ChefHat size={22}/>Flowix</Link><h1>{title}</h1>{children}</div></main>;
}
function ErrorNote({notice}:{notice:Notice|null}) {
 if(!notice)return null;
 return <div className={notice.kind==='error'?'fxp-error':'fxp-notice'} role={notice.kind==='error'?'alert':'status'}>{notice.text}</div>;
}
function readable(error:DbError,fallback:string){
 if(error?.code==='23505')return 'Ese nombre o enlace ya está en uso. Probá con otro.';
 if(error?.code==='42501'||error?.code==='PGRST301')return 'Tu cuenta no tiene permiso o la sesión expiró. Volvé a ingresar.';
 if(error?.code==='23514'||error?.code==='22023')return 'Revisá los datos ingresados: alguno no cumple el formato permitido.';
 return fallback;
}

export default function Panel(){
 const [db,setDb]=useState<Client|null>(null);
 const [user,setUser]=useState<{id:string;email:string}|null>(null);
 const [stage,setStage]=useState<'loading'|'configuration'|'signin'|'ready'|'error'>('loading');
 const [stores,setStores]=useState<Store[]>([]);
 const [storeId,setStoreId]=useState('');
 const [creating,setCreating]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState<Notice|null>(null);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let active=true;
  const client=getSupabase();
  if(!client){setStage('configuration');return;}
  setDb(client);
  async function init(){
   if(!client)return;
   try{
    const {data,error:authError}=await client.auth.getUser();
    if(!active)return;
    if(!data.user){setStage(authError?.name==='AuthSessionMissingError'||!authError?'signin':'error');return;}
    const {data:rows,error}=await client.from('fx_stores').select(columns.store).order('created_at',{ascending:true});
    if(!active)return;
    if(error){setStage('error');return;}
    const list=(rows??[]) as Store[];
    setStores(list);setStoreId(list[0]?.id??'');setUser({id:data.user.id,email:data.user.email??''});setStage('ready');
   }catch{if(active)setStage('error');}
  }
  void init();
  const {data:{subscription}}=client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&active){setUser(null);setStage('signin');}});
  return ()=>{active=false;subscription.unsubscribe();};
 },[attempt]);
 async function createStore(input:StoreInput){
  if(!db||!user||busy)return;
  if(input.slug==='demo'){setNotice({text:'El enlace «demo» está reservado. Elegí otro.',kind:'error'});return;}
  setBusy(true);setNotice(null);
  try {
   const {data,error}=await db.from('fx_stores').insert({...input,is_open:false}).select(columns.store).single();
   if(error||!data){setNotice({text:readable(error,'No se pudo crear el local. Probá de nuevo.'),kind:'error'});return;}
   const store=data as Store;
   setStores(prev=>[...prev,store]);setStoreId(store.id);setCreating(false);
  }catch{setNotice({text:'Se interrumpió la conexión. Actualizá el panel antes de intentar de nuevo.',kind:'error'});}
  finally{setBusy(false);}
 }
 async function logout(){if(db){const {error}=await db.auth.signOut({scope:'local'});if(!error){setStage('signin');setUser(null);}else setNotice({kind:'error',text:'No se pudo cerrar sesión. Intentá de nuevo.'});}}
 if(stage==='loading')return <Intro title="Preparando tu panel"><p role="status">Cargando tu cuenta y tus locales…</p></Intro>;
 if(stage==='configuration')return <Intro title="Base de datos sin conectar"><p>Configurá Supabase para administrar tus locales. Podés explorar el menú de muestra sin conexión.</p><Link className="fxp-primary" href="/menu/demo">Ver menú de muestra <ArrowUpRight size={16}/></Link></Intro>;
 if(stage==='signin')return <Intro title="Tu local, en un solo lugar"><p>Ingresá a tu cuenta para abrir el tablero, editar el catálogo y gestionar pedidos.</p><Link className="fxp-primary" href="/entrar">Ingresar <ArrowUpRight size={16}/></Link></Intro>;
 if(stage==='error'||!db||!user)return <Intro title="No pudimos cargar el panel"><p>Revisá tu conexión y que el esquema de Flowix esté instalado en Supabase.</p><button className="fxp-primary" onClick={()=>{setStage('loading');setAttempt(v=>v+1)}}>Reintentar</button> <Link className="fxp-muted" href="/entrar">Volver al ingreso</Link></Intro>;
 const selected=stores.find(s=>s.id===storeId);
 if(!selected||creating)return <Intro title={stores.length===0?'Creá tu primer local':'Sumá otro local'}>
  <p>Empezá con una dirección y un enlace para la carta. La carta empieza como borrador. Podés agregar productos antes de publicarla y abrir los pedidos.</p>
  <ErrorNote notice={notice}/><StoreForm onSave={createStore} busy={busy}/>
  <div className="fxp-form-actions">{selected&&<button className="fxp-muted" onClick={()=>{setCreating(false);setNotice(null)}} disabled={busy}>Volver al panel</button>}<button className="fxp-muted" onClick={logout} disabled={busy}><DoorOpen size={16}/>Salir</button></div>
 </Intro>;
 return <StorePanel key={selected.id} db={db} store={selected} stores={stores} email={user.email} accountNotice={notice} onChange={s=>setStores(list=>list.map(v=>v.id===s.id?s:v))} onSwitch={setStoreId} onCreate={()=>{setCreating(true);setNotice(null)}} onLogout={logout}/>;
}

function StorePanel({db,store,stores,email,accountNotice,onChange,onSwitch,onCreate,onLogout}:{db:Client;store:Store;stores:Store[];email:string;accountNotice:Notice|null;onChange:(s:Store)=>void;onSwitch:(id:string)=>void;onCreate:()=>void;onLogout:()=>void}) {
 const [tab,setTab]=useState<Tab>('orders');
 const [orders,setOrders]=useState<Order[]>([]);
 const [categories,setCategories]=useState<Category[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [loading,setLoading]=useState(true);
 const [catalogLoading,setCatalogLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState<Notice|null>(null);
 const [ordersError,setOrdersError]=useState(false);
 const [catalogError,setCatalogError]=useState(false);
 const [isHydrated,setHydrated]=useState(false);
 const [filter,setFilter]=useState<'active'|'all'|Status>('active');
 const [fulfillment,setFulfillment]=useState<'all'|Order['fulfillment']>('all');
 const [search,setSearch]=useState('');
 const [catalogSearch,setCatalogSearch]=useState('');
 const [expanded,setExpanded]=useState('');
 const [editProduct,setEditProduct]=useState<Product|'new'|null>(null);
 const [editCategory,setEditCategory]=useState<Category|'new'|null>(null);
 const [cancelId,setCancelId]=useState('');
 const [qrVisible,setQrVisible]=useState(false);
 const [qrSrc,setQrSrc]=useState('');
 const orderVersion=useRef(0);
 const catalogVersion=useRef(0);
 const orderLoad=useRef(false);
 const setError=(text:string)=>setNotice({kind:'error',text});
 const setOkay=(text:string)=>setNotice({kind:'notice',text});

 const getOrders=useCallback(async(force=false)=>{
  if(orderLoad.current&&!force)return;
  orderLoad.current=true;
  const version=++orderVersion.current;
  try{
   const base=()=>db.from('fx_orders').select(columns.orders).eq('store_id',store.id).order('created_at',{ascending:false}).limit(LIMIT);
   // Keep active tickets accessible even when there are many recently closed tickets.
   const [recent,active] = await Promise.all([base(),base().in('status',['new','accepted','preparing','ready'])]);
   if(version!==orderVersion.current)return;
   if(recent.error||active.error){setOrdersError(true);return;}
   const rows=[...(recent.data??[]),...(active.data??[])] as Order[];
   setOrders([...new Map(rows.map(v=>[v.id,v])).values()].sort((a,b)=>b.created_at.localeCompare(a.created_at)));
   setOrdersError(false);
  }catch{if(version===orderVersion.current)setOrdersError(true);}
  finally{if(version===orderVersion.current){orderLoad.current=false;setLoading(false);}}
 },[db,store.id]);
 const getCatalog=useCallback(async()=>{
  const version=++catalogVersion.current;
  try{
   const [cats,prods]=await Promise.all([
    db.from('fx_categories').select(columns.categories).eq('store_id',store.id).order('position').order('name').limit(500),
    db.from('fx_products').select(columns.products).eq('store_id',store.id).order('position').order('name').limit(1000),
   ]);
   if(version!==catalogVersion.current)return;
   if(cats.error||prods.error){setCatalogError(true);return;}
   setCategories((cats.data??[]) as Category[]);setProducts((prods.data??[]) as Product[]);setCatalogError(false);
  }catch{if(version===catalogVersion.current)setCatalogError(true);}
  finally{if(version===catalogVersion.current)setCatalogLoading(false);}
 },[db,store.id]);

 useEffect(()=>{setHydrated(true);},[]);
 useEffect(()=>{
   void getOrders();
   function refreshVisible(){if(tab==='orders'&&!document.hidden)void getOrders();}
   const timer=setInterval(refreshVisible,20000);
   document.addEventListener('visibilitychange',refreshVisible);
   return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refreshVisible);orderVersion.current++;orderLoad.current=false;};
 },[getOrders,tab]);
 useEffect(()=>{if(tab==='catalog')void getCatalog();return ()=>{catalogVersion.current++;};},[getCatalog,tab]);

 const menuPath='/menu/'+encodeURIComponent(store.slug);
 const shareUrl=isHydrated?new URL(menuPath,window.location.origin).href:'';
 useEffect(()=>{
  let valid=true;
  if(!qrVisible||!shareUrl)return;
  import('qrcode').then(q=>q.toDataURL(shareUrl,{width:512,margin:4,errorCorrectionLevel:'M',color:{dark:'#19251f',light:'#ffffff'}})).then(result=>{if(valid)setQrSrc(result)}).catch(()=>{if(valid)setQrSrc('error')});
  return ()=>{valid=false;};
 },[qrVisible,shareUrl]);
 async function copy(){
  try { if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(shareUrl);setOkay('Enlace del menú copiado.'); }
  catch{setError('No se pudo copiar automáticamente. Podés seleccionar y copiar el enlace.');}
 }
 async function saveStore(input:StoreInput){
  if(busy)return;
  setBusy(true);setNotice(null);
  try{
   const {data,error}=await db.from('fx_stores').update(input).eq('id',store.id).select(columns.store).single();
   if(error||!data)setError(readable(error,'No se pudieron guardar los cambios.'));
   else{onChange(data as Store);setOkay('Datos del local guardados.');}
  }catch{setError('Se interrumpió la conexión. Revisá los datos antes de reintentar.');}
  finally{setBusy(false);}
 }
 async function toggleStore(){
  if(busy)return;
  setBusy(true);setNotice(null);
  try{
   if(!store.is_open){
    if(!store.is_published){setError('Publicá tu carta desde Mi local antes de abrir los pedidos.');return;}
    const {data,error}=await db.rpc('fx_get_menu',{p_slug:store.slug});
    if(error||!data){setError('No se pudo verificar el menú. Revisá la conexión antes de abrir.');return;}
    if(!Array.isArray(data.products)||!data.products.length){setError('Agregá al menos un producto disponible en el catálogo antes de abrir.');return;}
   }
   const {data,error}=await db.from('fx_stores').update({is_open:!store.is_open}).eq('id',store.id).select(columns.store).single();
   if(error||!data)setError(readable(error,'No se pudo actualizar la apertura del local.'));
   else{onChange(data as Store);setOkay(store.is_open?'Pedidos pausados. El menú sigue visible.':'Local abierto: ya podés recibir pedidos.');}
  }catch{setError('Se interrumpió la conexión. Revisá el estado antes de reintentar.');}
  finally{setBusy(false);}
 }
 async function togglePublished(){
  if(busy)return;
  setBusy(true);setNotice(null);
  try{
   const patch=store.is_published?{is_published:false,is_open:false}:{is_published:true};
   const {data,error}=await db.from('fx_stores').update(patch).eq('id',store.id).select(columns.store).single();
   if(error||!data)setError(readable(error,'No se pudo cambiar la publicación de la carta.'));
   else{onChange(data as Store);setOkay(store.is_published?'Carta oculta y pedidos pausados.':'Carta publicada. Abrí pedidos cuando estés listo.');}
  }catch{setError('Se interrumpió la conexión. Revisá el estado antes de reintentar.');}
  finally{setBusy(false);}
 }
 async function saveCategory(value:CategoryInput, category?:Category){
  if(busy)return;
  setBusy(true);setNotice(null);
  try{
   const table=db.from('fx_categories');
   const {data,error}=await (category?table.update(value).eq('id',category.id).eq('store_id',store.id):table.insert({...value,store_id:store.id})).select(columns.categories).single();
   if(error||!data)setError(readable(error,'No se pudo guardar la categoría.'));
   else{setEditCategory(null);await getCatalog();setOkay('Categoría guardada.');}
  }catch{setError('Se interrumpió la conexión. Actualizá el catálogo antes de reintentar.');}
  finally{setBusy(false);}
 }
 async function saveProduct(value:ProductInput,product?:Product){
  if(busy)return;
  setBusy(true);setNotice(null);
  try{
   const table=db.from('fx_products');
   const {data,error}=await (product?table.update(value).eq('id',product.id).eq('store_id',store.id):table.insert({...value,store_id:store.id})).select(columns.products).single();
   if(error||!data)setError(readable(error,'No se pudo guardar el producto.'));
   else{setEditProduct(null);await getCatalog();setOkay('Producto guardado.');}
  }catch{setError('Se interrumpió la conexión. Actualizá el catálogo antes de reintentar.');}
  finally{setBusy(false);}
 }
 async function updateOrder(order:Order,status:Status){
  if(busy)return;
  setBusy(true);setNotice(null);
  try{
   const {error}=await db.rpc('fx_update_order',{p_order_id:order.id,p_status:status});
   if(error){setError(readable(error,'No se pudo cambiar el estado. Actualizá y revisá si cambió en otra pantalla.'));void getOrders(true);}
   else {setOrders(prev=>prev.map(o=>o.id===order.id?{...o,status}:o));setCancelId('');setOkay(`Pedido #${order.number}: ${labels[status].toLowerCase()}.`);await getOrders(true);}
  }catch{setError('Se interrumpió la conexión. Actualizá los pedidos antes de reintentar.');}
  finally{setBusy(false);}
 }
 function showTab(next:Tab){setNotice(null);setTab(next);}
 const active=orders.filter(o=>o.status!=='completed'&&o.status!=='cancelled');
 const visible=orders.filter(o=>(filter==='all'||(filter==='active'&&active.includes(o))||o.status===filter)&&(fulfillment==='all'||o.fulfillment===fulfillment)&&(`${o.number} ${o.customer_name} ${o.phone}`.toLocaleLowerCase('es-AR').includes(search.trim().toLocaleLowerCase('es-AR'))));
 const completed=orders.filter(o=>o.status==='completed');
 const visibleProducts=products.filter(p=>p.name.toLocaleLowerCase('es-AR').includes(catalogSearch.trim().toLocaleLowerCase('es-AR')));
 return <div className="fxp-root">
  <a href="#fxp-content" className="fxp-skip">Saltar al contenido</a>
  <header className="fxp-header">
   <Link className="fxp-brand" href="/"><ChefHat size={23}/>Flowix</Link>
   <label className="fxp-picker"><StoreIcon size={17} aria-hidden="true"/><span className="fxp-sr">Seleccioná el local</span><select value={store.id} onChange={e=>onSwitch(e.target.value)} disabled={busy}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <div className="fxp-account"><span title={email}>{email}</span><button type="button" className="fxp-muted fxp-exit" onClick={onLogout} disabled={busy}><DoorOpen size={17}/>Salir</button></div>
  </header>
  <div className="fxp-shell">
   <aside className="fxp-nav">
    <p>ESPACIO DE TRABAJO</p>
    <nav aria-label="Panel de operación">{tabs.map(({id,label,icon:Icon})=><button key={id} className={id===tab?'fxp-nav-active':''} type="button" aria-current={id===tab?'page':undefined} onClick={()=>showTab(id)}><Icon size={19}/><span>{label}</span>{id==='orders'&&active.length>0&&<span className="fxp-counter">{active.length}</span>}</button>)}</nav>
    <button className="fxp-muted fxp-add-store" type="button" disabled={busy} onClick={onCreate}><Plus size={17}/>Otro local</button>
   </aside>
   <main id="fxp-content" className="fxp-content" tabIndex={-1}>
    <section className="fxp-hero">
     <div><p className="fxp-eyebrow"><CircleDot size={14}/> CENTRAL DE OPERACIONES</p><h1>{store.name}</h1><p>Gestioná tu carta y seguí cada pedido desde un mismo lugar.</p></div>
     <div className="fxp-hero-actions"><span className={`fxp-pill ${store.is_open?'fxp-open':'fxp-closed'}`}>{store.is_open?'Abierto':store.is_published?'Cerrado a pedidos':'Carta en borrador'}</span>{store.is_published?<button className="fxp-primary" type="button" disabled={busy} onClick={toggleStore}>{store.is_open?'Pausar pedidos':'Abrir pedidos'}</button>:<button className="fxp-primary" type="button" onClick={()=>showTab('store')}>Administrar carta</button>}</div>
    </section>
    <ErrorNote notice={notice??accountNotice}/>
    {tab==='orders'&&<>
     <section aria-label="Resumen de pedidos" className="fxp-stats">
      <div className="fxp-card"><small>Nuevos</small><strong>{orders.filter(o=>o.status==='new').length}</strong><span>Por aceptar</span></div>
      <div className="fxp-card"><small>En operación</small><strong>{active.filter(o=>o.status!=='new').length}</strong><span>Aceptados, en cocina o listos</span></div>
      <div className="fxp-card"><small>Entregados recientes</small><strong>{money.format(completed.reduce((sum,o)=>sum+o.total,0))}</strong><span>Pedidos entregados de los últimos {LIMIT}</span></div>
     </section>
     <section className="fxp-card" aria-labelledby="fxp-orders-title">
      <div className="fxp-row"><div><p className="fxp-eyebrow">COCINA Y MOSTRADOR</p><h2 id="fxp-orders-title">Pedidos</h2></div><button className="fxp-muted" type="button" disabled={loading||busy} onClick={()=>void getOrders(true)}><RefreshCw size={16}/>Actualizar</button></div>
      <div className="fxp-filters">
       <label className="fxp-field"><span>Estado</span><select value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="active">En curso</option><option value="all">Todos los recientes</option>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
       <label className="fxp-field"><span>Modalidad</span><select value={fulfillment} onChange={e=>setFulfillment(e.target.value as typeof fulfillment)}><option value="all">Todas</option>{Object.entries(fulfillments).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
       <label className="fxp-field"><span>Buscar</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nombre, número o teléfono"/></label>
      </div>
      {ordersError&&<p className="fxp-error" role="alert">No se pudo actualizar la lista. Puede estar desactualizada.</p>}
      {loading?<p role="status" className="fxp-empty">Cargando pedidos…</p>:visible.length===0?<p className="fxp-empty"><Package size={24}/>No hay pedidos para esta vista.</p>:<div className="fxp-order-list">
       {visible.map(o=><article className="fxp-order" key={o.id}>
        <div className="fxp-row"><div><div className="fxp-order-label"><strong>#{o.number} · {o.customer_name}</strong><span className={`fxp-pill fxp-status-${o.status}`}>{labels[o.status]}</span></div><small>{time.format(new Date(o.created_at))} · {fulfillments[o.fulfillment]}</small></div><strong>{money.format(o.total)}</strong></div>
        <div className="fxp-order-actions"><button className="fxp-muted" type="button" aria-expanded={expanded===o.id} onClick={()=>setExpanded(expanded===o.id?'':o.id)}>{expanded===o.id?'Ocultar detalle':'Ver detalle'}</button>
         {progress[o.status]&&<button className="fxp-primary" type="button" disabled={busy} onClick={()=>void updateOrder(o,progress[o.status]!)}>{nextLabel[o.status]}</button>}
         {progress[o.status]&&<button className="fxp-text-danger" type="button" disabled={busy} onClick={()=>setCancelId(cancelId===o.id?'':o.id)}>Cancelar pedido</button>}
        </div>
        {cancelId===o.id&&progress[o.status]&&<div className="fxp-confirm" role="group" aria-label="Confirmar cancelación"><span>¿Cancelar el pedido #{o.number}? Esta acción es definitiva.</span><button className="fxp-danger" type="button" disabled={busy} onClick={()=>void updateOrder(o,'cancelled')}>Sí, cancelar</button><button className="fxp-muted" type="button" disabled={busy} onClick={()=>setCancelId('')}>Volver</button></div>}
        {expanded===o.id&&<OrderDetails db={db} order={o}/>}
       </article>)}
      </div>}
     </section>
    </>}
    {tab==='catalog'&&<div className="fxp-cat-grid">
     <section className="fxp-card" aria-labelledby="fxp-categories-title">
      <div className="fxp-row"><h2 id="fxp-categories-title">Categorías</h2><button type="button" className="fxp-muted" disabled={busy} onClick={()=>{setNotice(null);setEditCategory('new');}}><Plus size={16}/>Nueva</button></div>
      {catalogError&&<div className="fxp-error" role="alert">No se pudo actualizar el catálogo. <button className="fxp-inline" type="button" onClick={()=>void getCatalog()}>Reintentar</button></div>}
      {editCategory&&<div className="fxp-editor"><h3>{editCategory==='new'?'Nueva categoría':'Editar categoría'}</h3><CategoryForm key={editCategory==='new'?'new':editCategory.id} category={editCategory==='new'?undefined:editCategory} onSave={v=>saveCategory(v,editCategory==='new'?undefined:editCategory)} position={Math.min(10000,(categories.at(-1)?.position??0)+1)} busy={busy} onCancel={()=>setEditCategory(null)}/></div>}
      {catalogLoading?<p role="status">Cargando categorías…</p>:categories.length===0?<p className="fxp-empty">Todavía no hay categorías.</p>:<div className="fxp-list">{categories.map(c=><div className="fxp-list-row" key={c.id}><div><strong>{c.name}</strong><small>{c.is_active?'Visible':'Oculta'} · orden {c.position}</small></div><button type="button" className="fxp-muted" disabled={busy} onClick={()=>{setNotice(null);setEditCategory(c);}} aria-label={'Editar categoría '+c.name}>Editar</button></div>)}</div>}
     </section>
     <section className="fxp-card" aria-labelledby="fxp-products-title">
      <div className="fxp-row"><h2 id="fxp-products-title">Productos</h2><button className="fxp-primary" type="button" disabled={busy} onClick={()=>{setNotice(null);setEditProduct('new');}}><Plus size={16}/>Nuevo</button></div>
      {editProduct&&<div className="fxp-editor"><h3>{editProduct==='new'?'Nuevo producto':'Editar producto'}</h3><ProductForm key={editProduct==='new'?'new':editProduct.id} product={editProduct==='new'?undefined:editProduct} categories={categories} onSave={v=>saveProduct(v,editProduct==='new'?undefined:editProduct)} position={Math.min(10000,(products.at(-1)?.position??0)+1)} busy={busy} onCancel={()=>setEditProduct(null)}/></div>}
      {products.length>0&&<label className="fxp-field"><span>Buscar producto</span><input type="search" placeholder="Ej. Hamburguesa" value={catalogSearch} onChange={e=>setCatalogSearch(e.target.value)}/></label>}
      {catalogLoading?<p role="status">Cargando productos…</p>:visibleProducts.length===0?<p className="fxp-empty">{products.length?'No hay productos con ese nombre.':'Agregá un producto para armar tu carta.'}</p>:<div className="fxp-list">
       {visibleProducts.map(p=><div className="fxp-list-row" key={p.id}><div><strong>{p.name}</strong><small>{money.format(p.price)} · {categories.find(c=>c.id===p.category_id)?.name??'Sin categoría'} · {p.is_active?'Disponible':'Oculto'}</small></div><button type="button" className="fxp-muted" disabled={busy} onClick={()=>{setNotice(null);setEditProduct(p);}} aria-label={'Editar producto '+p.name}>Editar</button></div>)}
      </div>}
     </section>
    </div>}
    {tab==='store'&&<div className="fxp-settings-grid">
     <section className="fxp-card" aria-labelledby="fxp-store-title"><h2 id="fxp-store-title">Datos del local</h2><StoreForm key={store.id} store={store} busy={busy} onSave={saveStore}/></section>
     <section className="fxp-card fxp-share" aria-labelledby="fxp-share-title"><p className="fxp-eyebrow"><Link2 size={15}/> MENÚ PÚBLICO</p><h2 id="fxp-share-title">Compartí tu carta</h2><p>{store.is_published?'Mandá el enlace por WhatsApp o descargá el QR para imprimir en tus mesas.':'Tu carta está en borrador. Publicala para compartir el enlace y el código QR.'}</p>
      <button className={store.is_published?'fxp-muted':'fxp-primary'} type="button" disabled={busy} onClick={togglePublished}>{store.is_published?'Ocultar carta y pausar pedidos':'Publicar carta'}</button>{store.is_published&&<>
      <label className="fxp-field"><span>Enlace público</span><input readOnly value={shareUrl||menuPath} onFocus={e=>e.currentTarget.select()}/></label>
      <div className="fxp-form-actions"><button className="fxp-muted" type="button" disabled={!shareUrl} onClick={copy}><Copy size={16}/>Copiar</button><a className="fxp-muted" href={menuPath} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>Abrir menú</a></div>
      <button type="button" className="fxp-muted" aria-expanded={qrVisible} onClick={()=>setQrVisible(v=>!v)} disabled={!shareUrl}><QrCode size={17}/>{qrVisible?'Ocultar QR':'Mostrar QR'}</button>
      {qrVisible&&<div className="fxp-qr">{qrSrc==='error'?<span role="alert">No se pudo generar el QR. El enlace sigue disponible.</span>:!qrSrc?<span role="status">Generando QR…</span>:<><img src={qrSrc} width={180} height={180} alt={`Código QR del menú de ${store.name}`}/><a className="fxp-primary" href={qrSrc} download={`flowix-${store.slug}-qr.png`}>Descargar QR</a></>}</div>}
      </>}
     </section>
    </div>}
   </main>
  </div>
 </div>;
}

function OrderDetails({db,order}:{db:Client;order:Order}){
 const [items,setItems]=useState<Item[]|null>(null);
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let mounted=true;
  void (async()=>{try{
   const {data,error}=await db.from('fx_order_items').select(columns.items).eq('order_id',order.id).order('id').limit(100);
   if(mounted){setFailed(Boolean(error));setItems(error?null:(data??[]) as Item[]);}
  }catch{if(mounted)setFailed(true);}})();
  return ()=>{mounted=false;};
 },[db,order.id,attempt]);
 return <div className="fxp-order-detail">
  <div className="fxp-detail-meta"><span>{fulfillments[order.fulfillment]}{order.address?`: ${order.address}`:''}</span><span>Teléfono: {order.phone||'No indicado'}</span>{order.note&&<span>Nota: {order.note}</span>}</div>
  {failed?<p role="alert" className="fxp-error">No se pudo cargar el detalle. <button type="button" className="fxp-inline" onClick={()=>{setFailed(false);setAttempt(v=>v+1)}}>Reintentar</button></p>:items===null?<p role="status">Cargando detalle…</p>:items.length===0?<p>No hay renglones disponibles para este pedido.</p>:<ul className="fxp-items">{items.map(item=><li key={item.id}><div><b>{item.quantity}× {item.product_name}</b><ModifierDetails options={item.modifiers}/></div><span>{money.format(item.line_total)}</span></li>)}</ul>}
  <dl className="fxp-totals"><div><dt>Productos</dt><dd>{money.format(order.subtotal)}</dd></div>{order.delivery_fee>0&&<div><dt>Envío</dt><dd>{money.format(order.delivery_fee)}</dd></div>}<div><dt>Total</dt><dd>{money.format(order.total)}</dd></div></dl>
 </div>;
}

function ModifierDetails({options}:{options:unknown}){
 if(!Array.isArray(options))return null;
 const names=options.flatMap(v=>v&&typeof v==='object'&&typeof v.option==='string'?[typeof v.group==='string'?`${v.group}: ${v.option}`:v.option]:[]);
 return names.length?<small>{names.join(' · ')}</small>:null;
}
