import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: 'https://technocore-memory-mcp.mkuru0.chatgpt.site',
      lastModified: new Date('2026-08-26T00:00:00Z'),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
