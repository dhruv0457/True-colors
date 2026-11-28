import type { Metadata } from 'next';
import IsolatedStorePage from '@/components/IsolatedStorePage';

export const metadata: Metadata = {
  title: 'True Colors Gifts Store — Curated Hampers & Custom Keepsakes | Gwalior',
  description:
    'Explore Ready-to-Gift festive hampers and custom engraved keepsakes with complimentary 300gsm gift note cards from True Colors Gwalior.',
};

export default function GiftsStorePage() {
  return <IsolatedStorePage storeKey="gifts" />;
}
