import type { Menu } from '@/lib/flowix';

const storeId = 'demo-store';
const categories = [
  ['burgers', 'Hamburguesas'],
  ['acompanamientos', 'Para acompañar'],
  ['bebidas', 'Bebidas'],
] as const;

export const demoMenu: Menu = {
  store: {
    id: storeId, slug: 'demo', name: 'Patio Norte',
    description: 'Burgers a la plancha, papas para compartir y algo frío. Pedí para llevar, a tu mesa o a domicilio.',
    address: 'Córdoba, Argentina', whatsapp: '', is_open: true,
    pickup_enabled: true, delivery_enabled: true, dine_in_enabled: true, delivery_fee: 1800,
  },
  categories: categories.map(([id, name], position) => ({ id, name, store_id: storeId, is_active: true, position })),
  products: [
    { id: 'patio', category_id: 'burgers', name: 'Smash del Patio', description: 'Doble smash, cheddar, cebolla dorada, pepinillos y salsa de la casa.', image_url: '/menu/smash.svg', price: 12500, modifier_groups: [
      { name: 'Pan', min: 1, max: 1, options: [{ name: 'Brioche', price: 0 }, { name: 'De papa', price: 0 }] },
      { name: 'Extras', min: 0, max: 2, options: [{ name: 'Cheddar', price: 1200 }, { name: 'Panceta', price: 1800 }] },
    ] },
    { id: 'verde', category_id: 'burgers', name: 'Verde Norte', description: 'Medallón de lentejas, rúcula, tomate, cebolla morada y alioli.', image_url: '/menu/verde.svg', price: 10900, modifier_groups: [] },
    { id: 'papas', category_id: 'acompanamientos', name: 'Papas del Patio', description: 'Papas crocantes con sal marina y dip de la casa.', image_url: '/menu/papas.svg', price: 5800, modifier_groups: [
      { name: 'Dip extra', min: 0, max: 1, options: [{ name: 'Alioli', price: 700 }, { name: 'Barbacoa', price: 700 }] },
    ] },
    { id: 'limonada', category_id: 'bebidas', name: 'Limonada casera', description: 'Lima, limón y menta. Bien fría.', image_url: '/menu/limonada.svg', price: 4200, modifier_groups: [] },
  ].map((item, position) => ({ ...item, position, is_active: true, store_id: storeId })),
};
