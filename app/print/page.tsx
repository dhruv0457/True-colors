import type { Metadata } from 'next';
import IsolatedStorePage from '@/components/IsolatedStorePage';

export const metadata: Metadata = {
  title: 'True Colors Print Studio — Custom Apparel, Mugs & Cards | Gwalior',
  description:
    'Design and preview custom printed t-shirts, ceramic mugs, canvas totes, letterpress visiting cards, and corporate print runs live at True Colors Print Studio, Gwalior.',
};

export default function PrintStudioPage() {
  return <IsolatedStorePage storeKey="printing" />;
}
