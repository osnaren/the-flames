import { OG_VALIDATION, truncateText } from '@/lib/og';
import type { Metadata } from 'next';
import { siteConfig } from './config';

// FLAMES result meanings for metadata generation
const FLAMES_MEANINGS: Record<string, { label: string; emoji: string }> = {
  F: { label: 'Friendship', emoji: '🤝' },
  L: { label: 'Love', emoji: '❤️' },
  A: { label: 'Affection', emoji: '🥰' },
  M: { label: 'Marriage', emoji: '💍' },
  E: { label: 'Enemy', emoji: '⚔️' },
  S: { label: 'Siblings', emoji: '👫' },
};

/**
 * Base metadata that applies to all pages
 */
export const baseMetadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  authors: [{ name: siteConfig.author.name, url: siteConfig.author.url }],
  creator: siteConfig.creator,
  publisher: siteConfig.publisher,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  category: siteConfig.category,
  classification: siteConfig.classification,
  referrer: 'origin-when-cross-origin',
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: siteConfig.locale,
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
    images: [
      {
        url: siteConfig.ogImage,
        width: 1200,
        height: 630,
        alt: `${siteConfig.name} - Play the classic relationship game online`,
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: siteConfig.name,
    description: siteConfig.description,
    images: [siteConfig.twitterImage],
    creator: siteConfig.author.twitter,
    site: siteConfig.author.twitter,
  },
  icons: {
    icon: [
      { url: 'https://cdn.osnaren.com/the-flames/v1/favicon/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
      { url: 'https://cdn.osnaren.com/the-flames/v1/favicon/favicon.svg', type: 'image/svg+xml' },
      { url: 'https://cdn.osnaren.com/the-flames/v1/favicon/favicon.ico' },
    ],
    apple: [{ url: 'https://cdn.osnaren.com/the-flames/v1/favicon/apple-touch-icon.png', sizes: '180x180' }],
    shortcut: 'https://cdn.osnaren.com/the-flames/v1/favicon/favicon.ico',
  },
  manifest: '/favicon/site.webmanifest',
  // English-only site: a self-referencing hreflang adds nothing, so only the canonical is set.
  alternates: {
    canonical: '/',
  },
  verification: {},
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: siteConfig.shortName,
  },
  applicationName: siteConfig.name,
};

/**
 * Viewport configuration
 */
export const viewportConfig = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#1a1a2e' },
  ],
};

/**
 * Generate page-specific metadata
 */
export function generatePageMetadata(options: {
  title: string;
  description: string;
  keywords?: string[];
  path?: string;
  ogImage?: string;
  noIndex?: boolean;
}): Metadata {
  const { title, description, keywords = [], path = '', ogImage, noIndex = false } = options;
  const url = `${siteConfig.url}${path}`;

  return {
    // Avoid repeating the layout's brand suffix on already branded guides.
    title: title.includes('FLAMES Game') ? { absolute: title } : title,
    description,
    keywords: [...siteConfig.keywords, ...keywords],
    alternates: {
      canonical: url,
    },
    openGraph: {
      title,
      description,
      url,
      type: 'website',
      siteName: siteConfig.name,
      images: ogImage
        ? [
            {
              url: ogImage,
              width: 1200,
              height: 630,
              alt: title,
            },
          ]
        : undefined,
    },
    twitter: {
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
    robots: noIndex
      ? {
          index: false,
          follow: false,
        }
      : undefined,
  };
}

/**
 * Generate dynamic result page metadata for shared results
 * Includes custom OG image URL with names and result for social preview
 */
export function generateResultMetadata(name1: string, name2: string, result: string): Metadata {
  const letter = result.toUpperCase();
  const resultInfo = FLAMES_MEANINGS[letter] || { label: result, emoji: '✨' };
  const displayName1 = truncateText(name1, OG_VALIDATION.maxNameLength);
  const displayName2 = truncateText(name2, OG_VALIDATION.maxNameLength);
  const title = `${displayName1} & ${displayName2}: ${resultInfo.emoji} ${resultInfo.label} | FLAMES Result`;
  const description = `${displayName1} and ${displayName2} got "${resultInfo.label}" in the FLAMES game! ${resultInfo.emoji} Play now to discover your relationship compatibility.`;

  const ogImageUrl = generateResultOGImageUrl(name1, name2, letter);
  const shareParams = new URLSearchParams({ name1, name2, result: letter });

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: siteConfig.name,
      url: `${siteConfig.url}/share?${shareParams}`,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${displayName1} & ${displayName2} FLAMES Result: ${resultInfo.label}`,
          type: 'image/png',
        },
      ],
    },
    twitter: {
      title,
      description,
      card: 'summary_large_image',
      images: [ogImageUrl],
    },
  };
}

/**
 * Generate dynamic OG image URL for any page
 * @param page - Page identifier (home, about, how-it-works, charts, manual, api-docs)
 * @returns Full URL to the dynamic OG image
 */
export function generatePageOGImageUrl(page: string): string {
  return `${siteConfig.url}/api/og/page?page=${encodeURIComponent(page)}`;
}

/**
 * Generate dynamic result OG image URL
 * @param name1 - First name
 * @param name2 - Second name
 * @param result - Optional FLAMES result character
 * @returns Full URL to the dynamic result OG image
 */
export function generateResultOGImageUrl(name1: string, name2: string, result?: string): string {
  const params = new URLSearchParams();
  params.set('name1', name1);
  params.set('name2', name2);
  if (result) {
    params.set('result', result.toUpperCase());
  }
  return `${siteConfig.url}/api/og/result?${params.toString()}`;
}
