import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type StorePublic = {
  id: string; slug: string; name: string; description: string; address: string; whatsapp: string;
  is_open: boolean; pickup_enabled: boolean; delivery_enabled: boolean; dine_in_enabled: boolean;
  delivery_fee: number;
};
export type Category = { id: string; store_id?: string; name: string; position: number; is_active?: boolean };
export type ModifierGroup = { name: string; min: number; max: number; options: { name: string; price: number }[] };
export type Product = {
  id: string; store_id?: string; category_id: string | null; name: string; description: string;
  image_url: string; price: number; position: number; is_active?: boolean; modifier_groups: ModifierGroup[];
};
export type Menu = { store: StorePublic; categories: Category[]; products: Product[] };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export function isSupabaseConfigured(): boolean {
  if (!url || !key || !key.startsWith('sb_publishable_')) return false;
  try {
    const u = new URL(url);
    return (u.protocol === 'https:' || ((u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.protocol === 'http:')) &&
      !u.username && !u.password && !u.search && !u.hash && u.pathname === '/';
  } catch { return false; }
}

let browser: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (typeof window === 'undefined' || !isSupabaseConfigured()) return null;
  browser ??= createClient(url!, key!, { auth: { flowType: 'pkce', detectSessionInUrl: false } });
  return browser;
}

export async function getMenu(slug: string): Promise<Menu | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 48 || !isSupabaseConfigured()) return null;
  try {
    const response = await fetch(new URL('/rest/v1/rpc/fx_get_menu', url!), {
      method: 'POST',
      headers: { apikey: key!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug }),
      next: { revalidate: 20 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error('Menu lookup failed');
    const menu: Menu | null = await response.json();
    if (!menu) return null;
    if (!menu.store || !Array.isArray(menu.categories) || !Array.isArray(menu.products)) throw new Error('Unexpected menu format');
    return menu;
  } catch {
    // An outage is not a nonexistent or closed restaurant. Let the route show a retry.
    throw new Error('No pudimos cargar el menú ahora. Volvé a intentar.');
  }
}
