'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import type { Category, ModifierGroup, Product, Store } from './types';

function Field({ label, children }: {label:string;children:ReactNode}) {
  return <label className="fxp-field"><span>{label}</span>{children}</label>;
}
function Toggle({ name, children, value }: {name:string;children:string;value?:boolean}) {
  return <label className="fxp-check"><input type="checkbox" name={name} defaultChecked={value}/><span>{children}</span></label>;
}
function read(data:FormData,key:string) { return String(data.get(key) ?? '').trim(); }
export type StoreInput=Omit<Store,'id'|'owner_id'|'created_at'|'is_open'|'is_published'>;
export type CategoryInput=Omit<Category,'id'|'store_id'>;
export type ProductInput=Omit<Product,'id'|'store_id'>;

export function StoreForm({store,onSave,busy}:{store?:Store;onSave:(v:StoreInput)=>Promise<void>;busy:boolean}) {
  const [localError,setLocalError]=useState('');
  const [slug,setSlug]=useState(store?.slug ?? '');
  const [slugEdited,setSlugEdited]=useState(Boolean(store));
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d=new FormData(e.currentTarget);
    setLocalError('');
    const pickup=d.has('pickup'), delivery=d.has('delivery'), dine=d.has('dine');
    if (!pickup && !delivery && !dine) return setLocalError('Activá al menos una forma de entrega.');
    void onSave({name:read(d,'name'),slug:read(d,'slug'),description:read(d,'description'),address:read(d,'address'),whatsapp:read(d,'whatsapp'),pickup_enabled:pickup,delivery_enabled:delivery,dine_in_enabled:dine,delivery_fee:Number(read(d,'fee'))});
  }
  return <form className="fxp-form" onSubmit={submit}>
    <div className="fxp-form-grid">
      <Field label="Nombre del local"><input name="name" maxLength={80} required defaultValue={store?.name} onChange={e=>{if(!slugEdited) setSlug(e.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48).replace(/-$/,''));}}/></Field>
      <Field label="Enlace del menú"><input name="slug" required minLength={3} maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} readOnly={Boolean(store)} onChange={e=>{setSlugEdited(true);setSlug(e.target.value)}} aria-describedby="fxp-slug-note"/></Field>
    </div>
    <small id="fxp-slug-note">Solo minúsculas, números y guiones. {store ? 'El enlace no cambia para no romper los accesos compartidos.' : 'Ejemplo: cafe-del-barrio.'}</small>
    <Field label="Descripción"><textarea name="description" rows={3} maxLength={500} defaultValue={store?.description}/></Field>
    <div className="fxp-form-grid">
      <Field label="Dirección del local"><input name="address" maxLength={180} defaultValue={store?.address}/></Field>
      <Field label="WhatsApp (opcional)"><input name="whatsapp" type="tel" placeholder="5493511234567" pattern="[+]?[0-9]{8,15}" maxLength={16} defaultValue={store?.whatsapp}/></Field>
    </div>
    <fieldset className="fxp-fieldset"><legend>Formas de recibir pedidos</legend>
      <div className="fxp-checks"><Toggle name="pickup" value={store?.pickup_enabled ?? true}>Retiro en el local</Toggle><Toggle name="delivery" value={store?.delivery_enabled}>Envío a domicilio</Toggle><Toggle name="dine" value={store?.dine_in_enabled}>Pedido en mesa</Toggle></div>
      <Field label="Costo fijo de envío ($ ARS)"><input name="fee" type="number" min={0} max={1000000} step={1} defaultValue={store?.delivery_fee ?? 0} required/></Field>
    </fieldset>
    {localError&&<p role="alert" className="fxp-error">{localError}</p>}
    <div className="fxp-form-actions"><button className="fxp-primary" disabled={busy}>{busy?'Guardando…':store?'Guardar cambios':'Crear mi local'}</button></div>
  </form>;
}

export function CategoryForm({category,onSave,onCancel,busy,position}:{category?:Category;onSave:(v:CategoryInput)=>Promise<void>;onCancel:()=>void;busy:boolean;position:number}) {
 return <form className="fxp-form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);void onSave({name:read(d,'name'),position:Number(read(d,'position')),is_active:d.has('active')})}}>
  <div className="fxp-form-grid"><Field label="Nombre"><input name="name" required maxLength={80} defaultValue={category?.name}/></Field><Field label="Orden (menor primero)"><input name="position" type="number" min={0} max={10000} step={1} defaultValue={category?.position ?? position} required/></Field></div>
  <Toggle name="active" value={category?.is_active ?? true}>Mostrar en el menú</Toggle>
  <div className="fxp-form-actions"><button className="fxp-muted" type="button" onClick={onCancel} disabled={busy}>Cancelar</button><button className="fxp-primary" disabled={busy}>{busy?'Guardando…':'Guardar categoría'}</button></div>
 </form>
}

type LocalOption={name:string;price:string};
type LocalGroup={name:string;min:string;max:string;options:LocalOption[]};
export function ProductForm({product,categories,onSave,onCancel,busy,position}:{product?:Product;categories:Category[];onSave:(v:ProductInput)=>Promise<void>;onCancel:()=>void;busy:boolean;position:number}) {
 const [groups,setGroups]=useState<LocalGroup[]>(()=> (product?.modifier_groups ?? []).map(g=>({...g,min:String(g.min),max:String(g.max),options:g.options.map(o=>({name:o.name,price:String(o.price)}))})));
 const [localError,setLocalError]=useState('');
 const changeGroup=(i:number,g:Partial<LocalGroup>)=>setGroups(prev=>prev.map((v,k)=>k===i?{...v,...g}:v));
 const changeOption=(i:number,j:number,p:Partial<LocalOption>)=>setGroups(prev=>prev.map((g,k)=>k!==i?g:{...g,options:g.options.map((o,m)=>m===j?{...o,...p}:o)}));
 function submit(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();setLocalError('');const d=new FormData(e.currentTarget);
  const url=read(d,'image_url');
  if(url){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)throw Error();}catch{return setLocalError('Usá una URL HTTPS de imagen sin credenciales.');}}
  const shaped:ModifierGroup[]=groups.map(g=>({name:g.name.trim(),min:Number(g.min),max:Number(g.max),options:g.options.map(o=>({name:o.name.trim(),price:Number(o.price)}))}));
  const duplicate=(values:string[])=>new Set(values.map(v=>v.toLocaleLowerCase('es-AR'))).size!==values.length;
  if(duplicate(shaped.map(g=>g.name)) || shaped.some(g=>!g.name||!g.options.length||g.min<0||g.max<1||g.min>g.max||g.max>g.options.length||duplicate(g.options.map(o=>o.name))||g.options.some(o=>!o.name)))return setLocalError('Revisá los nombres y el mínimo y máximo de cada grupo. No repitas nombres en un mismo nivel.');
  void onSave({name:read(d,'name'),description:read(d,'description'),image_url:url,price:Number(read(d,'price')),position:Number(read(d,'position')),category_id:read(d,'category')||null,is_active:d.has('active'),modifier_groups:shaped});
 }
 return <form className="fxp-form" onSubmit={submit}>
  <div className="fxp-form-grid"><Field label="Nombre"><input name="name" required maxLength={120} defaultValue={product?.name}/></Field><Field label="Precio ($ ARS)"><input name="price" type="number" min={0} max={10000000} step={1} required defaultValue={product?.price}/></Field></div>
  <Field label="Descripción"><textarea name="description" rows={2} maxLength={600} defaultValue={product?.description}/></Field>
  <Field label="URL pública de la imagen (opcional)"><input name="image_url" type="url" placeholder="https://…" maxLength={800} defaultValue={product?.image_url}/></Field>
  <div className="fxp-form-grid"><Field label="Categoría"><select name="category" defaultValue={product?.category_id ?? ''}><option value="">Sin categoría</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}{c.is_active?'':' (oculta)'}</option>)}</select></Field><Field label="Orden (menor primero)"><input name="position" type="number" min={0} max={10000} step={1} required defaultValue={product?.position ?? position}/></Field></div>
  <Toggle name="active" value={product?.is_active ?? true}>Producto disponible en el menú</Toggle>
  <fieldset className="fxp-fieldset"><legend>Opciones y extras</legend>
   <p className="fxp-help">Por ejemplo, tamaño, salsa o agregados. Usá mínimo 0 para opciones no obligatorias.</p>
   <div className="fxp-groups">{groups.map((g,i)=><div key={i} className="fxp-modifier">
    <div className="fxp-row"><strong>Grupo {i+1}</strong><button className="fxp-icon" type="button" aria-label={'Quitar grupo '+(i+1)} onClick={()=>setGroups(groups.filter((_,j)=>j!==i))}><X size={18}/></button></div>
    <Field label="Nombre del grupo"><input required maxLength={60} value={g.name} onChange={e=>changeGroup(i,{name:e.target.value})}/></Field>
    <div className="fxp-form-grid"><Field label="Mínimo"><input required type="number" min={0} max={g.options.length} value={g.min} onChange={e=>changeGroup(i,{min:e.target.value})}/></Field><Field label="Máximo"><input type="number" required min={1} max={g.options.length} value={g.max} onChange={e=>changeGroup(i,{max:e.target.value})}/></Field></div>
    {g.options.map((o,j)=><div className="fxp-option" key={j}><Field label={`Nombre de opción ${j+1}`}><input required maxLength={60} value={o.name} onChange={e=>changeOption(i,j,{name:e.target.value})}/></Field><Field label="Extra ($)"><input type="number" min={0} max={1000000} step={1} required value={o.price} onChange={e=>changeOption(i,j,{price:e.target.value})}/></Field><button className="fxp-icon" type="button" aria-label={`Quitar opción ${j+1}`} onClick={()=>changeGroup(i,{options:g.options.filter((_,k)=>k!==j)})} disabled={g.options.length<2}><X size={18}/></button></div>)}
    <button className="fxp-muted" type="button" disabled={g.options.length>=12} onClick={()=>changeGroup(i,{options:[...g.options,{name:'',price:'0'}]})}><Plus size={15}/>Opción</button>
   </div>)}</div>
   <button className="fxp-muted" type="button" disabled={groups.length>=8} onClick={()=>setGroups([...groups,{name:'',min:'0',max:'1',options:[{name:'',price:'0'}]}])}><Plus size={15}/>Agregar grupo</button>
  </fieldset>
  {localError&&<p role="alert" className="fxp-error">{localError}</p>}
  <div className="fxp-form-actions"><button className="fxp-muted" type="button" onClick={onCancel} disabled={busy}>Cancelar</button><button className="fxp-primary" disabled={busy}>{busy?'Guardando…':'Guardar producto'}</button></div>
 </form>
}
