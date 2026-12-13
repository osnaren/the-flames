import { CONTENT_UPDATED } from '@/lib/seo/content';
import type { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://theflames.app';

/**
 * Dynamic Sitemap Generator
 * Generates a comprehensive sitemap for all pages with proper SEO priorities
 */
export default function sitemap(): MetadataRoute.Sitemap {
  // Static pages with their SEO priorities and change frequencies
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/about`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/flames-meaning`,
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/how-it-works`,
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/charts`,
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/manual`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/api-docs`,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/privacy`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  // Content pages carry the real date the guide content last changed. The live
  // charts page gets no lastmod: a build timestamp would be a synthetic date.
  const lastModified = new Date(`${CONTENT_UPDATED}T00:00:00Z`);
  const guides = new Set([BASE_URL + '/', BASE_URL + '/how-it-works', BASE_URL + '/flames-meaning']);
  return staticPages.map((page) => (guides.has(page.url) ? { ...page, lastModified } : page));
}
