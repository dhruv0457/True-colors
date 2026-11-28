import type { Metadata } from 'next';
import {
  Bricolage_Grotesque,
  Plus_Jakarta_Sans,
  IBM_Plex_Mono,
} from 'next/font/google';
import './globals.css';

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

export const metadata: Metadata = {
  title: 'True Colors — Color, Craft and Print from Gwalior',
  description:
    'True Colors Gwalior brings three dedicated stores under one login: Stationery & Bulk Paper, Custom Print Studio with live preview, and Curated & Custom Gifts across India.',
  openGraph: {
    title: 'True Colors — Color, Craft and Print from Gwalior',
    description:
      'True Colors Gwalior brings three dedicated stores under one login: Stationery & Bulk Paper, Custom Print Studio with live preview, and Curated & Custom Gifts across India.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'True Colors — Color, Craft and Print from Gwalior',
    description:
      'True Colors Gwalior brings three dedicated stores under one login: Stationery & Bulk Paper, Custom Print Studio with live preview, and Curated & Custom Gifts across India.',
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
      </body>
    </html>
  );
}
