import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMenu } from '@/lib/flowix';
import { demoMenu } from './demo';
import MenuClient from './menu-client';
import './menu.css';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const menu = slug === 'demo' ? demoMenu : await getMenu(slug);
  return menu
    ? { title: `${menu.store.name} · Carta`, description: menu.store.description, robots: slug === 'demo' ? { index: false } : undefined }
    : { title: 'Carta no disponible', robots: { index: false } };
}

export default async function MenuPage({ params }: Props) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 48) notFound();
  const demo = slug === 'demo';
  const menu = demo ? demoMenu : await getMenu(slug);
  if (!menu) notFound();
  return <MenuClient menu={menu} demo={demo} />;
}
