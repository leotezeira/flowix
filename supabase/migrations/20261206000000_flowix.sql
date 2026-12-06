-- Flowix: additive migration for Supabase. Does not read or change legacy business tables.
-- Prices are whole Argentine pesos. A price snapshot is immutable once an order is placed.
begin;

create table public.fx_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 48 and slug <> 'demo'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 600),
  address text not null default '' check (char_length(address) <= 240),
  whatsapp text not null default '' check (whatsapp = '' or whatsapp ~ '^[+0-9 ()-]{8,25}$'),
  is_open boolean not null default false,
  is_published boolean not null default false,
  pickup_enabled boolean not null default true,
  delivery_enabled boolean not null default false,
  dine_in_enabled boolean not null default false,
  delivery_fee integer not null default 0 check (delivery_fee between 0 and 1000000),
  created_at timestamptz not null default now()
);
create index fx_stores_owner on public.fx_stores(owner_id, created_at desc);

create table public.fx_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.fx_stores(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  position integer not null default 0 check (position between 0 and 1000000),
  is_active boolean not null default true,
  unique (store_id, id)
);
create index fx_categories_catalog on public.fx_categories(store_id, position, id);

create function public.fx_valid_modifier_groups(p_groups jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  g jsonb;
  o jsonb;
  seen_groups text[] := '{}';
  seen_options text[];
  label text;
  lim_min integer;
  lim_max integer;
begin
  if p_groups is null or jsonb_typeof(p_groups) is distinct from 'array' then return false; end if;
  if jsonb_array_length(p_groups) > 8 then return false; end if;
  for g in select value from jsonb_array_elements(p_groups) loop
    if jsonb_typeof(g) is distinct from 'object'
      or jsonb_typeof(g->'name') is distinct from 'string'
      or jsonb_typeof(g->'options') is distinct from 'array'
      or jsonb_typeof(g->'min') is distinct from 'number'
      or jsonb_typeof(g->'max') is distinct from 'number'
      or coalesce(g->>'min','') !~ '^[0-9]{1,2}$'
      or coalesce(g->>'max','') !~ '^[0-9]{1,2}$'
    then return false; end if;
    label := g->>'name';
    if char_length(btrim(label)) not between 1 and 60 or label <> btrim(label) or label = any(seen_groups) then return false; end if;
    seen_groups := array_append(seen_groups, label);
    lim_min := (g->>'min')::integer;
    lim_max := (g->>'max')::integer;
    if jsonb_array_length(g->'options') not between 1 and 16 or lim_min > lim_max
      or lim_max < 1 or lim_max > jsonb_array_length(g->'options') or lim_max > 8 then return false;
    end if;
    seen_options := '{}';
    for o in select value from jsonb_array_elements(g->'options') loop
      if jsonb_typeof(o) is distinct from 'object'
        or jsonb_typeof(o->'name') is distinct from 'string'
        or jsonb_typeof(o->'price') is distinct from 'number'
        or coalesce(o->>'price','') !~ '^[0-9]{1,7}$' then return false;
      end if;
      label := o->>'name';
      if char_length(btrim(label)) not between 1 and 60 or label <> btrim(label) or label = any(seen_options)
        or (o->>'price')::integer > 1000000 then return false;
      end if;
      seen_options := array_append(seen_options,label);
    end loop;
  end loop;
  return true;
end;
$$;

create table public.fx_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.fx_stores(id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 140),
  description text not null default '' check (char_length(description) <= 1000),
  image_url text not null default '' check (
    image_url = '' or (char_length(image_url) <= 800 and image_url ~ '^https://[A-Za-z0-9.-]+([/:?#]|$)' and image_url !~ '[[:space:][:cntrl:]]')
  ),
  price integer not null check (price between 0 and 10000000),
  position integer not null default 0 check (position between 0 and 1000000),
  is_active boolean not null default true,
  modifier_groups jsonb not null default '[]' check (
    octet_length(modifier_groups::text) <= 18000 and public.fx_valid_modifier_groups(modifier_groups)
  ),
  foreign key (store_id, category_id) references public.fx_categories(store_id, id) on delete no action
);
create index fx_products_catalog on public.fx_products(store_id, position, id);
create index fx_products_category on public.fx_products(store_id, category_id);

create table public.fx_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.fx_stores(id) on delete cascade,
  number bigint not null check (number > 0),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 100),
  phone text not null check (phone ~ '^[0-9]{8,15}$'),
  fulfillment text not null check (fulfillment in ('pickup', 'delivery', 'dine_in')),
  address text not null default '' check (char_length(address) <= 240),
  note text not null default '' check (char_length(note) <= 500),
  subtotal integer not null check (subtotal >= 0),
  delivery_fee integer not null check (delivery_fee >= 0),
  total integer not null check (total >= 0 and total::bigint = subtotal::bigint + delivery_fee::bigint),
  status text not null default 'new' check (status in ('new', 'accepted', 'preparing', 'ready', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (store_id, number)
);
create index fx_orders_queue on public.fx_orders(store_id, created_at desc, id);
create index fx_orders_status on public.fx_orders(store_id, status, created_at desc);
create index fx_orders_phone_recent on public.fx_orders(store_id, phone, created_at desc);

create table public.fx_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.fx_orders(id) on delete cascade,
  product_id uuid references public.fx_products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity between 1 and 20),
  unit_price integer not null check (unit_price >= 0),
  modifiers jsonb not null default '[]',
  line_total integer not null check (line_total >= 0 and line_total::bigint = unit_price::bigint * quantity)
);
create index fx_order_items_order on public.fx_order_items(order_id);
create index fx_order_items_product on public.fx_order_items(product_id);

create table public.fx_order_requests (
  store_id uuid not null references public.fx_stores(id) on delete cascade,
  request_id uuid not null,
  order_id uuid not null unique references public.fx_orders(id) on delete cascade,
  -- Hash canonical JSON to detect reuse without duplicating the customer data.
  request_hash bytea not null,
  primary key (store_id, request_id)
);

alter table public.fx_stores enable row level security;
alter table public.fx_categories enable row level security;
alter table public.fx_products enable row level security;
alter table public.fx_orders enable row level security;
alter table public.fx_order_items enable row level security;
alter table public.fx_order_requests enable row level security;

revoke all on public.fx_stores, public.fx_categories, public.fx_products, public.fx_orders, public.fx_order_items,
  public.fx_order_requests from public, anon, authenticated;
grant select on public.fx_stores, public.fx_categories, public.fx_products, public.fx_orders,
  public.fx_order_items to authenticated;
grant insert (slug,name,description,address,whatsapp,is_open,is_published,pickup_enabled,delivery_enabled,dine_in_enabled,delivery_fee),
 update (slug,name,description,address,whatsapp,is_open,is_published,pickup_enabled,delivery_enabled,dine_in_enabled,delivery_fee)
 on public.fx_stores to authenticated;
grant insert (store_id,name,position,is_active), update (name,position,is_active), delete on public.fx_categories to authenticated;
grant insert (store_id,category_id,name,description,image_url,price,position,is_active,modifier_groups),
 update (category_id,name,description,image_url,price,position,is_active,modifier_groups), delete on public.fx_products to authenticated;

create policy fx_stores_owner_select on public.fx_stores for select to authenticated using (owner_id = (select auth.uid()));
create policy fx_stores_owner_insert on public.fx_stores for insert to authenticated with check (owner_id = (select auth.uid()));
create policy fx_stores_owner_update on public.fx_stores for update to authenticated
 using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy fx_categories_owner on public.fx_categories for all to authenticated
 using (exists (select 1 from public.fx_stores s where s.id = store_id and s.owner_id = (select auth.uid())))
 with check (exists (select 1 from public.fx_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy fx_products_owner on public.fx_products for all to authenticated
 using (exists (select 1 from public.fx_stores s where s.id = store_id and s.owner_id = (select auth.uid())))
 with check (exists (select 1 from public.fx_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy fx_orders_owner on public.fx_orders for select to authenticated
 using (exists (select 1 from public.fx_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy fx_order_items_owner on public.fx_order_items for select to authenticated
 using (exists (
   select 1 from public.fx_orders o join public.fx_stores s on s.id = o.store_id
   where o.id = order_id and s.owner_id = (select auth.uid())
 ));

create function public.fx_get_menu(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'store', jsonb_build_object(
      'id',s.id,'slug',s.slug,'name',s.name,'description',s.description,'address',s.address,'whatsapp',s.whatsapp,
      'is_open',s.is_open,'pickup_enabled',s.pickup_enabled,'delivery_enabled',s.delivery_enabled,
      'dine_in_enabled',s.dine_in_enabled,'delivery_fee',s.delivery_fee
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'position',c.position) order by c.position,c.id)
      from public.fx_categories c where c.store_id = s.id and c.is_active
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',p.id,'category_id',p.category_id,'name',p.name,'description',p.description,'image_url',p.image_url,
        'price',p.price,'position',p.position,
        'modifier_groups',coalesce((
          select jsonb_agg(jsonb_build_object(
            'name',g.value->'name','min',g.value->'min','max',g.value->'max',
            'options',(select jsonb_agg(jsonb_build_object('name',o.value->'name','price',o.value->'price') order by o.ord)
                       from jsonb_array_elements(g.value->'options') with ordinality o(value,ord))
          ) order by g.ord) from jsonb_array_elements(p.modifier_groups) with ordinality g(value,ord)
        ),'[]'::jsonb)
      ) order by p.position,p.id)
      from public.fx_products p
      left join public.fx_categories pc on pc.store_id = p.store_id and pc.id = p.category_id
      where p.store_id = s.id and p.is_active and (p.category_id is null or pc.is_active)
    ),'[]'::jsonb)
  )
  from public.fx_stores s where s.slug = p_slug and s.is_published;
$$;

create function public.fx_place_order(
  p_slug text, p_request_id uuid, p_customer_name text, p_phone text, p_fulfillment text,
  p_address text, p_note text, p_items jsonb, p_expected_total integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_store public.fx_stores%rowtype;
  v_product public.fx_products%rowtype;
  v_order public.fx_orders%rowtype;
  v_saved_request bytea;
  v_saved_order_id uuid;
  v_request bytea;
  v_line jsonb;
  v_selection jsonb;
  v_group jsonb;
  v_option jsonb;
  v_modifiers jsonb;
  v_lines jsonb := '[]';
  v_customer text := btrim(coalesce(p_customer_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
  v_address text := btrim(coalesce(p_address, ''));
  v_note text := btrim(coalesce(p_note, ''));
  v_quantity integer;
  v_count integer;
  v_total_units integer := 0;
  v_unit_price bigint;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_delivery integer := 0;
  v_number bigint;
  v_product_id uuid;
begin
  if p_slug is null or char_length(p_slug) > 48 or p_request_id is null
    or char_length(v_customer) not between 1 and 100
    or char_length(coalesce(p_phone,'')) > 30 or v_phone !~ '^[0-9]{8,15}$'
    or p_fulfillment is null or p_fulfillment not in ('pickup','delivery','dine_in')
    or char_length(v_address) > 240 or char_length(v_note) > 500
    or jsonb_typeof(p_items) is distinct from 'array'
    or octet_length(p_items::text) > 50000
    or p_expected_total is null or p_expected_total not between 0 and 51000000 then
    raise exception using errcode = '22023', message = 'Datos del pedido incompletos o inválidos.';
  end if;
  if jsonb_array_length(p_items) not between 1 and 30 then
    raise exception using errcode = '22023', message = 'El pedido debe tener entre 1 y 30 líneas.';
  end if;
  if p_fulfillment in ('delivery','dine_in') and v_address = '' then
    raise exception using errcode = '22023', message = 'Indicá la dirección o la referencia de mesa.';
  end if;
  if p_fulfillment = 'pickup' then v_address := ''; end if;

  -- Serialize order creation per shop to protect idempotency, sequence and rate limits.
  select s.* into v_store from public.fx_stores s where s.slug = p_slug for no key update;
  if not found then raise exception using errcode = '22023', message = 'El comercio no existe.'; end if;
  v_request := sha256(convert_to(jsonb_build_object(
    'customer_name',v_customer,'phone',v_phone,'fulfillment',p_fulfillment,'address',v_address,'note',v_note,'items',p_items,'expected_total',p_expected_total
  )::text, 'UTF8'));

  select r.request_hash, r.order_id
    into v_saved_request, v_saved_order_id
    from public.fx_order_requests r
    where r.store_id = v_store.id and r.request_id = p_request_id;
  if found then
    if v_saved_request is distinct from v_request then
      raise exception using errcode = '22023', message = 'El número de solicitud corresponde a otro pedido.';
    end if;
    select o.* into v_order from public.fx_orders o where o.id = v_saved_order_id;
    return jsonb_build_object('id',v_order.id,'number',v_order.number,'total',v_order.total);
  end if;

  if not v_store.is_published or not v_store.is_open or (p_fulfillment = 'pickup' and not v_store.pickup_enabled)
    or (p_fulfillment = 'delivery' and not v_store.delivery_enabled)
    or (p_fulfillment = 'dine_in' and not v_store.dine_in_enabled) then
    raise exception using errcode = '22023', message = 'El comercio no toma pedidos para esta modalidad.';
  end if;

  -- Best-effort abuse caps, not equivalent to verifying a phone or internet-wide protection.
  if (select count(*) from public.fx_orders o where o.store_id = v_store.id
        and o.phone = v_phone and o.created_at >= now() - interval '2 minutes') >= 5
    or (select count(*) from public.fx_orders o where o.store_id = v_store.id
        and o.created_at >= now() - interval '1 minute') >= 180 then
    raise exception using errcode = 'P0001', message = 'Hay demasiados pedidos recientes. Intentá en un minuto.';
  end if;

  for v_line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_line) is distinct from 'object'
      or jsonb_typeof(v_line->'product_id') is distinct from 'string'
      or coalesce(v_line->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(v_line->'quantity') is distinct from 'number'
      or coalesce(v_line->>'quantity','') !~ '^[0-9]{1,2}$'
      or jsonb_typeof(coalesce(v_line->'modifiers','[]'::jsonb)) is distinct from 'array' then
      raise exception using errcode = '22023', message = 'Una línea del pedido es inválida.';
    end if;
    v_quantity := (v_line->>'quantity')::integer;
    v_total_units := v_total_units + v_quantity;
    if v_quantity not between 1 and 20 or v_total_units > 100
      or jsonb_array_length(coalesce(v_line->'modifiers','[]'::jsonb)) > 32 then
      raise exception using errcode = '22023', message = 'El pedido supera el límite de unidades u opciones.';
    end if;

    v_product_id := (v_line->>'product_id')::uuid;
    select p.* into v_product from public.fx_products p
      where p.id = v_product_id and p.store_id = v_store.id and p.is_active
      for share;
    if not found then raise exception using errcode = '22023', message = 'Un producto ya no está disponible.'; end if;
    if v_product.category_id is not null then
      perform 1 from public.fx_categories c where c.id = v_product.category_id and c.store_id = v_store.id and c.is_active for share;
      if not found then raise exception using errcode = '22023', message = 'Un producto ya no está disponible.'; end if;
    end if;

    v_unit_price := v_product.price;
    v_modifiers := '[]';
    for v_selection in select value from jsonb_array_elements(coalesce(v_line->'modifiers','[]'::jsonb)) loop
      if jsonb_typeof(v_selection) is distinct from 'object'
        or jsonb_typeof(v_selection->'group') is distinct from 'string'
        or jsonb_typeof(v_selection->'option') is distinct from 'string' then
        raise exception using errcode = '22023', message = 'Una opción elegida es inválida.';
      end if;
      if exists (
        select 1 from jsonb_array_elements(v_modifiers) selected
        where selected->>'group' = v_selection->>'group' and selected->>'option' = v_selection->>'option'
      ) then raise exception using errcode = '22023', message = 'Una opción está repetida.'; end if;
      select g.value into v_group from jsonb_array_elements(v_product.modifier_groups) g where g.value->>'name' = v_selection->>'group';
      if not found then raise exception using errcode = '22023', message = 'Un grupo de opciones ya no está disponible.'; end if;
      select o.value into v_option from jsonb_array_elements(v_group->'options') o where o.value->>'name' = v_selection->>'option';
      if not found then raise exception using errcode = '22023', message = 'Una opción ya no está disponible.'; end if;
      v_unit_price := v_unit_price + (v_option->>'price')::integer;
      v_modifiers := v_modifiers || jsonb_build_array(jsonb_build_object(
        'group',v_group->>'name','option',v_option->>'name','price',(v_option->>'price')::integer
      ));
    end loop;

    for v_group in select value from jsonb_array_elements(v_product.modifier_groups) loop
      select count(*) into v_count from jsonb_array_elements(v_modifiers) chosen where chosen->>'group' = v_group->>'name';
      if v_count not between (v_group->>'min')::integer and (v_group->>'max')::integer then
        raise exception using errcode = '22023', message = 'Revisá la cantidad de opciones elegidas.';
      end if;
    end loop;

    v_line_total := v_unit_price * v_quantity;
    v_subtotal := v_subtotal + v_line_total;
    if v_subtotal > 50000000 then raise exception using errcode = '22023', message = 'El pedido excede el total máximo.'; end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id',v_product.id,'product_name',v_product.name,'quantity',v_quantity,'unit_price',v_unit_price,
      'modifiers',v_modifiers,'line_total',v_line_total
    ));
  end loop;

  if p_fulfillment = 'delivery' then v_delivery := v_store.delivery_fee; end if;
  if p_expected_total <> v_subtotal + v_delivery then
    raise exception using errcode = '22023', message = 'Cambió el total. Actualizá la carta y revisá el pedido antes de enviarlo.';
  end if;
  select coalesce(max(o.number),0) + 1 into v_number from public.fx_orders o where o.store_id = v_store.id;
  insert into public.fx_orders(store_id,number,customer_name,phone,fulfillment,address,note,subtotal,delivery_fee,total)
    values(v_store.id,v_number,v_customer,v_phone,p_fulfillment,v_address,v_note,v_subtotal,v_delivery,v_subtotal+v_delivery)
    returning * into v_order;
  insert into public.fx_order_items(order_id,product_id,product_name,quantity,unit_price,modifiers,line_total)
    select v_order.id,l.product_id,l.product_name,l.quantity,l.unit_price,l.modifiers,l.line_total
    from jsonb_to_recordset(v_lines) as l(product_id uuid,product_name text,quantity integer,unit_price integer,modifiers jsonb,line_total integer);
  insert into public.fx_order_requests(store_id,request_id,order_id,request_hash) values(v_store.id,p_request_id,v_order.id,v_request);
  return jsonb_build_object('id',v_order.id,'number',v_order.number,'total',v_order.total);
end;
$$;

create function public.fx_update_order(p_order_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_order public.fx_orders%rowtype;
begin
  select o.* into v_order from public.fx_orders o join public.fx_stores s on s.id = o.store_id
    where o.id = p_order_id and s.owner_id = auth.uid() for update of o;
  if not found then raise exception using errcode = 'P0002', message = 'Pedido no encontrado.'; end if;
  if p_status = v_order.status then return jsonb_build_object('id',v_order.id,'status',v_order.status); end if;
  if not coalesce((
    (v_order.status = 'new' and p_status in ('accepted','cancelled'))
    or (v_order.status = 'accepted' and p_status in ('preparing','cancelled'))
    or (v_order.status = 'preparing' and p_status in ('ready','cancelled'))
    or (v_order.status = 'ready' and p_status in ('completed','cancelled'))
  ),false) then raise exception using errcode = '22023', message = 'Ese cambio de estado no es válido.'; end if;
  update public.fx_orders set status = p_status where id = v_order.id returning * into v_order;
  return jsonb_build_object('id',v_order.id,'status',v_order.status);
end;
$$;

revoke all on function public.fx_valid_modifier_groups(jsonb) from public, anon, authenticated;
revoke all on function public.fx_get_menu(text) from public, anon, authenticated;
revoke all on function public.fx_place_order(text,uuid,text,text,text,text,text,jsonb,integer) from public, anon, authenticated;
revoke all on function public.fx_update_order(uuid,text) from public, anon, authenticated;
grant execute on function public.fx_valid_modifier_groups(jsonb) to authenticated;
grant execute on function public.fx_get_menu(text) to anon, authenticated;
grant execute on function public.fx_place_order(text,uuid,text,text,text,text,text,jsonb,integer) to anon, authenticated;
grant execute on function public.fx_update_order(uuid,text) to authenticated;

commit;
