import type { Metadata, Viewport } from 'next';
import PortfolioClicks from './portfolio-clicks';
import PromoVisitTracker from '@/components/promo-visit-tracker';
import { ToastProvider } from '@/components/toast-provider';
import { SITE_URL, absoluteUrl } from '@/lib/site-url';
import './globals.css';
import './portfolio-teaser.css';
import Script from 'next/script';
import { getSiteDisplayMode } from '@/lib/site-display-mode';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Eryawan Agung | Interior & Residential Design Portfolio',
  description: 'Portfolio personal Eryawan Agung untuk karya interior, arsitektur hunian, wawasan desain, dan proses berpikir Decision-Based Design.',
  authors: [{ name: 'Eryawan Agung', url: SITE_URL }],
  creator: 'Eryawan Agung',
  publisher: 'Eryawan Agung',
  keywords: ['Eryawan Agung', 'Interior & Residential Design', 'Decision-Based Design', 'portfolio desain interior', 'arsitektur hunian', 'modern residential design'],
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: '/ea-favicon.svg', type: 'image/svg+xml' },
    ],
  },
  alternates: {
    canonical: absoluteUrl('/'),
  },
  openGraph: {
    title: 'Eryawan Agung | Interior & Residential Design Portfolio',
    description: 'Portfolio personal Eryawan Agung untuk karya interior, arsitektur hunian, wawasan desain, dan proses berpikir Decision-Based Design.',
    url: absoluteUrl('/'),
    siteName: 'Eryawan Agung',
    locale: 'id_ID',
    type: 'website',
    images: [
      {
        url: absoluteUrl('/opengraph-image'),
        width: 1200,
        height: 630,
        alt: 'Eryawan Agung Interior & Residential Design Portfolio',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Eryawan Agung | Interior & Residential Design Portfolio',
    description: 'Portfolio personal Eryawan Agung untuk karya interior, arsitektur hunian, wawasan desain, dan proses berpikir Decision-Based Design.',
    images: [absoluteUrl('/opengraph-image')],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#080807',
  colorScheme: 'dark',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const siteMode = await getSiteDisplayMode();
  return (
    <html lang="id">
      <body
        data-site-mode={siteMode}
        style={{
          ['--font-inter' as string]: 'Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
          ['--font-display' as string]: 'Belleza, Inter, ui-sans-serif, system-ui, sans-serif',
          ['--font-signature' as string]: '"Great Vibes", "Segoe Script", "Brush Script MT", cursive',
        }}
        className="bg-[#080807] text-[#f5f1e8] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[9999] focus:rounded-full focus:border focus:border-[#D4AF37]/50 focus:bg-black focus:px-5 focus:py-3 focus:font-sans focus:text-sm focus:font-semibold focus:text-[#D4AF37] focus:outline-none"
        >
          Lewati ke konten utama
        </a>
        <ToastProvider>
          {children}
          <PromoVisitTracker />
          <PortfolioClicks />
          <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />
        </ToastProvider>
      </body>
    </html>
  );
}
