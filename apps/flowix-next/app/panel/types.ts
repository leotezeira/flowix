export type Store = {
  id: string; owner_id: string; slug: string; name: string; description: string;
  address: string; whatsapp: string; is_open: boolean; is_published: boolean; pickup_enabled: boolean;
  delivery_enabled: boolean; dine_in_enabled: boolean; delivery_fee: number; created_at: string;
};
export type Category = { id: string; store_id: string; name: string; position: number; is_active: boolean };
export type ModifierGroup = { name: string; min: number; max: number; options: { name: string; price: number }[] };
export type Product = {
  id: string; store_id: string; category_id: string | null; name: string; description: string;
  image_url: string; price: number; position: number; is_active: boolean; modifier_groups: ModifierGroup[];
};
export type Status = 'new' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type Order = {
  id: string; store_id: string; number: number; customer_name: string; phone: string;
  fulfillment: 'pickup' | 'delivery' | 'dine_in'; address: string; note: string;
  subtotal: number; delivery_fee: number; total: number; status: Status; created_at: string;
};
export type Item = {
  id: string; order_id: string; product_name: string; quantity: number; unit_price: number;
  modifiers: unknown; line_total: number;
};
export type Tab = 'orders' | 'catalog' | 'store';
export const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
export const time = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Cordoba', dateStyle: 'short', timeStyle: 'short' });
export const labels: Record<Status,string> = { new:'Nuevo', accepted:'Aceptado', preparing:'En preparación', ready:'Listo', completed:'Entregado', cancelled:'Cancelado' };
export const progress: Partial<Record<Status, Status>> = {new:'accepted', accepted:'preparing', preparing:'ready', ready:'completed'};
export const nextLabel: Partial<Record<Status,string>> = {new:'Aceptar pedido', accepted:'Empezar a preparar', preparing:'Marcar listo', ready:'Marcar entregado'};
export const fulfillments: Record<Order['fulfillment'],string> = {pickup:'Retiro',delivery:'Envío',dine_in:'En mesa'};
export const columns = {
  store:'id,owner_id,slug,name,description,address,whatsapp,is_open,is_published,pickup_enabled,delivery_enabled,dine_in_enabled,delivery_fee,created_at',
  categories:'id,store_id,name,position,is_active',
  products:'id,store_id,category_id,name,description,image_url,price,position,is_active,modifier_groups',
  orders:'id,store_id,number,customer_name,phone,fulfillment,address,note,subtotal,delivery_fee,total,status,created_at',
  items:'id,order_id,product_name,quantity,unit_price,modifiers,line_total'
} as const;
