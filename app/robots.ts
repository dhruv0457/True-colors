import type { MetadataRoute } from 'next';
import { resolveSiteUrl } from '@/lib/site-url';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/stationery', '/print', '/gifts'],
        disallow: ['/shopkeeper', '/shopkeeper/', '/api/'],
      },
    ],
    ...(baseUrl ? { sitemap: `${baseUrl}/sitemap.xml` } : {}),
  };
}
