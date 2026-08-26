import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: 'https://technocore-memory-mcp.mkuru0.chatgpt.site/sitemap.xml',
  };
}
