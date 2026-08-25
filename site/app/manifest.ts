import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Technocore Memory MCP',
    short_name: 'Memory MCP',
    description: 'Encrypted, DID-signed cross-session memory for MCP agents over Technocore.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f4f1e8',
    theme_color: '#141410',
  };
}
