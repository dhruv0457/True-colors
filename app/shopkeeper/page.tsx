import type { Metadata } from 'next';
import ShopkeeperPortal from '@/components/ShopkeeperPortal';

export const metadata: Metadata = {
  title: 'Website Designer — True Colors Shopkeeper',
  description:
    'Interactive full-screen visual website designer for True Colors: click any text to edit live and drag buttons or elements anywhere.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function ShopkeeperPage() {
  return <ShopkeeperPortal />;
}
