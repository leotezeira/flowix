// Local PostgreSQL tests with simulated Supabase roles/auth.uid().
// npm ci --prefix apps/flowix-next && npm run test:db --prefix apps/flowix-next
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const resolveFromApp = createRequire(new URL('../../apps/flowix-next/package.json', import.meta.url));
const modulePath = process.env.FLOWIX_PGLITE || resolveFromApp.resolve('@electric-sql/pglite');
const { PGlite } = await import(pathToFileURL(modulePath).href);
const db = new PGlite();
const user = {
  a: '12345678-1111-4222-a111-111111111111',
  b: '12345678-2222-4333-a222-222222222222',
};
const as = async (role,id='') => {
  await db.exec(`reset role; set role ${role};`);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
};
const result = async (sql,params=[]) => (await db.query(sql,params)).rows;
const one = async (sql,params=[]) => (await result(sql,params))[0];
const count = async (table) => Number((await one(`select count(*) as n from public.${table}`)).n);
try {
  await db.exec(`
    create schema auth;
    create role anon;
    create role authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    create table public.legacy_products(name text);
    insert into public.legacy_products values ('keep me');
  `);
  await db.query('insert into auth.users(id) values ($1),($2)',[user.a,user.b]);
  const migration = new URL('../migrations/20261206000000_flowix.sql', import.meta.url);
  await db.exec(await readFile(migration, 'utf8'));
  assert.equal((await one('select name from public.legacy_products')).name, 'keep me');

  await as('authenticated',user.a);
  const {id: store} = await one("insert into public.fx_stores(name,slug,is_open,is_published,delivery_enabled,dine_in_enabled,delivery_fee) values ('Mesa Sur','mesa-sur',true,true,true,true,1500) returning id");
  assert.equal((await one('select owner_id from public.fx_stores')).owner_id,user.a);
  const {id: category} = await one("insert into public.fx_categories(store_id,name) values ($1,'Cocina') returning id",[store]);
  const {id: hiddenCategory} = await one("insert into public.fx_categories(store_id,name,is_active) values ($1,'Especiales',false) returning id",[store]);
  const groups = [{name:'Queso',min:1,max:1,options:[{name:'Cheddar',price:400},{name:'Sin queso',price:0}]}];
  const {id: product} = await one("insert into public.fx_products(store_id,category_id,name,price,modifier_groups) values ($1,$2,'Hamburguesa',5000,$3::jsonb) returning id",[store,category,JSON.stringify(groups)]);
  const {id: hidden} = await one("insert into public.fx_products(store_id,category_id,name,price) values ($1,$2,'Oculto',1300) returning id",[store,hiddenCategory]);
  await assert.rejects(result("update public.fx_products set modifier_groups = $1::jsonb where id = $2",[JSON.stringify([{name:'Falla',min:2,max:1,options:[{name:'X',price:0}]}]),product]), {code:'23514'});
  await assert.rejects(result("update public.fx_stores set owner_id=$1", [user.b]), {code:'42501'});

  await as('authenticated',user.b);
  const {id: other} = await one("insert into public.fx_stores(name,slug,is_open) values ('Otro','otro',true) returning id");
  await assert.rejects(result("insert into public.fx_categories(store_id,name) values ($1,'Ajena')",[store]), {code:'42501'});
  await assert.rejects(result("insert into public.fx_products(store_id,category_id,name,price) values ($1,$2,'Ajeno',1000)",[other,category]), {code:'23503'});
  const {id: otherProduct} = await one("insert into public.fx_products(store_id,name,price) values ($1,'Empanada',1200) returning id",[other]);
  assert.equal(await count('fx_products'),1);
  assert.equal(await count('fx_categories'),0);
  assert.equal((await result("update public.fx_products set price=1 where id = $1 returning id",[product])).length,0);

  const order = (id, items, extras={}) => {
    const { fulfillment='delivery', address='Calle 123', phone='351 123 4567', expectedTotal=fulfillment === 'delivery' ? 12300 : 10800 } = extras;
    return one("select public.fx_place_order('mesa-sur',$1,'Ana',$2,$3,$4,'sin sal',$5::jsonb,$6) as data",
      [id,phone,fulfillment,address,JSON.stringify(items),expectedTotal]);
  };
  const req = (i) => `947310e1-0d54-4083-9849-${String(i).padStart(12,'0')}`;
  const validItems = [{product_id:product,quantity:2,modifiers:[{group:'Queso',option:'Cheddar'}]}];

  await as('anon');
  const {menu} = await one("select public.fx_get_menu('mesa-sur') as menu");
  assert.ok(!('owner_id' in menu.store));
  assert.equal((await one("select public.fx_get_menu('otro') as menu")).menu,null); // draft
  assert.equal(menu.categories.length,1);
  assert.deepEqual(menu.products.map(({id})=>id),[product]);
  assert.equal(menu.products[0].modifier_groups[0].options[0].price,400);
  assert.equal((await one("select public.fx_get_menu('no-existe') as menu")).menu,null);
  await assert.rejects(result('select * from public.fx_orders'), {code:'42501'});
  await assert.rejects(result('select * from public.fx_order_items'), {code:'42501'});
  await assert.rejects(result('select * from public.fx_order_requests'), {code:'42501'});

  await assert.rejects(order(req(1),[{product_id:product,quantity:2}]),{code:'22023'});
  await assert.rejects(order(req(2),[{product_id:hidden,quantity:1}]),{code:'22023'});
  await assert.rejects(order(req(3),[{product_id:otherProduct,quantity:1}]),{code:'22023'});
  await assert.rejects(order(req(4),validItems,{fulfillment:'dine_in',address:''}),{code:'22023'});

  await assert.rejects(order(req(20),validItems,{expectedTotal:1000}),{code:'22023'});
  const first = (await order(req(5),validItems)).data;
  assert.deepEqual({number:first.number,total:first.total},{number:1,total:12300});
  assert.deepEqual((await order(req(5),validItems)).data,first);
  await assert.rejects(order(req(5),[{...validItems[0],quantity:1}]),{code:'22023'});
  const second = (await order(req(6), validItems,{fulfillment:'pickup'})).data;
  assert.deepEqual({number:second.number,total:second.total},{number:2,total:10800});
  const third = (await order(req(7), validItems,{fulfillment:'dine_in',address:'Mesa 4'})).data;
  assert.equal(third.total,10800);
  await assert.rejects(result('select public.fx_update_order($1,$2)',[first.id,'accepted']), {code:'42501'});

  await as('authenticated',user.b);
  assert.equal(await count('fx_orders'),0);
  assert.equal(await count('fx_order_items'),0);
  await assert.rejects(result('select public.fx_update_order($1,$2)',[first.id,'accepted']),{code:'P0002'});
  await as('authenticated',user.a);
  assert.equal(await count('fx_orders'),3);
  assert.equal(await count('fx_order_items'),3);
  assert.equal((await one('select address from public.fx_orders where id=$1',[third.id])).address,'Mesa 4');
  const line = await one('select product_name,unit_price,line_total,modifiers from public.fx_order_items where order_id=$1',[first.id]);
  assert.deepEqual(line,{product_name:'Hamburguesa',unit_price:5400,line_total:10800,modifiers:[{group:'Queso',option:'Cheddar',price:400}]});
  await assert.rejects(result("update public.fx_orders set status='completed' where id=$1",[first.id]),{code:'42501'});
  await assert.rejects(result("select public.fx_update_order($1,'completed')",[first.id]),{code:'22023'});
  for (const status of ['accepted','preparing','ready','completed']) {
    assert.equal((await one('select public.fx_update_order($1,$2) as data',[first.id,status])).data.status,status);
  }
  assert.equal((await one("select public.fx_update_order($1,'completed') as data",[first.id])).data.status,'completed');
  await assert.rejects(result("select public.fx_update_order($1,'cancelled')",[first.id]),{code:'22023'});
  await result('delete from public.fx_products where id=$1',[product]);
  const history = await one('select product_id,product_name,line_total from public.fx_order_items where order_id=$1',[first.id]);
  assert.deepEqual(history,{product_id:null,product_name:'Hamburguesa',line_total:10800});
  await assert.rejects(result('delete from public.fx_categories where id=$1',[hiddenCategory]),{code:'23503'});
  assert.equal((await one('select category_id from public.fx_products where id=$1',[hidden])).category_id,hiddenCategory);
  await result("update public.fx_stores set is_open=false where id=$1",[store]);

  await as('anon');
  assert.deepEqual((await order(req(5),validItems)).data,first);
  await assert.rejects(order(req(8),validItems),{code:'22023'});
  console.log('Flowix PostgreSQL checks passed: additive migration, merchant isolation, catalog, order modes, modifiers, history, status and idempotency.');
} finally {
  await db.close();
}
