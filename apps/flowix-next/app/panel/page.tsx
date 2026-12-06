import type { Metadata } from 'next';
import Panel from './panel';
import './panel.css';

export const metadata: Metadata = {title:'Panel de operaciones | Flowix',robots:{index:false,follow:false}};
export default function Page(){return <Panel/>}
