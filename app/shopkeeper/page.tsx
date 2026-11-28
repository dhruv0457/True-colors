import type { Metadata } from 'next';
import ShopkeeperPortal from '@/components/ShopkeeperPortal';

export const metadata: Metadata = {
  title: 'Owner Backoffice — True Colors',
  description: 'Private shopkeeper inventory, order fulfillment, and legal compliance portal for True Colors.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function ShopkeeperPage() {
  return <ShopkeeperPortal />;
}
