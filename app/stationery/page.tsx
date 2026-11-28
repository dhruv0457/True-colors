import type { Metadata } from 'next';
import IsolatedStorePage from '@/components/IsolatedStorePage';

export const metadata: Metadata = {
  title: 'True Colors Stationery Store — Notebooks, Pens & Bulk Paper | Gwalior',
  description:
    'Shop archival 120gsm notebooks, fountain pens, desk accessories, and institutional bulk A4 paper packs with instant tier savings and GST invoicing from True Colors Gwalior.',
};

export default function StationeryStorePage() {
  return <IsolatedStorePage storeKey="stationery" />;
}
