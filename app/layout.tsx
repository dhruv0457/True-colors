import type { Metadata, Viewport } from 'next';
import {
  Bricolage_Grotesque,
  Plus_Jakarta_Sans,
  IBM_Plex_Mono,
} from 'next/font/google';
import './globals.css';
import VisualEditsRuntime from '@/components/VisualEditsRuntime';
import { resolveSiteUrl } from '@/lib/site-url';

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['600', '700', '800'],
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '600'],
  display: 'swap',
});

function resolveMetadataBase(): URL | undefined {
  const origin = resolveSiteUrl();
  if (!origin) return undefined;
  try {
    return new URL(origin);
  } catch {
    return undefined;
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#172554',
};

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: 'True Colors Shop — Stationery, Custom Print & Gifts from Gwalior',
  description:
    'True Colors Shop Gwalior brings three dedicated stores under one login: Fine Stationery & Office Supplies, Custom Print Studio with live preview, and Curated & Custom Gifts across India.',
  icons: {
    icon: '/assets/aistudio/image_5a10787e.png',
    apple: '/assets/aistudio/image_5a10787e.png',
  },
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'True Colors — Stationery, Custom Print & Gifts from Gwalior',
    description:
      'True Colors Gwalior brings three dedicated stores under one login: Fine Stationery & Office Supplies, Custom Print Studio with live preview, and Curated & Custom Gifts across India.',
    siteName: 'True Colors',
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'True Colors — Stationery, Custom Print & Gifts from Gwalior',
    description:
      'True Colors Gwalior brings three dedicated stores under one login: Fine Stationery & Office Supplies, Custom Print Studio with live preview, and Curated & Custom Gifts across India.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${bricolageGrotesque.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable} scroll-smooth`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#F7F5EE] text-[#111827] font-sans antialiased selection:bg-[#D9F238] selection:text-[#111827]"
      >
        {children}
        <VisualEditsRuntime />
      </body>
    </html>
  );
}
