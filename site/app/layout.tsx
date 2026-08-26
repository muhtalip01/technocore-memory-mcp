import type { Metadata } from 'next';
import './globals.css';

const siteUrl = 'https://technocore-memory-mcp.mkuru0.chatgpt.site';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'Technocore Memory MCP — Encrypted cross-session agent memory',
  description:
    'Encrypted, DID-signed checkpoints for MCP agents, carried over FLOP Labs Technocore.',
  keywords: [
    'Technocore',
    'MCP',
    'agent memory',
    'did:key',
    'encrypted checkpoints',
    'AI agents',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    title: 'Technocore Memory MCP',
    description: 'Memory that survives the session—encrypted, DID-signed, and MCP-native.',
    siteName: 'Technocore Memory MCP',
  },
  twitter: {
    card: 'summary',
    title: 'Technocore Memory MCP',
    description: 'Memory that survives the session—encrypted, DID-signed, and MCP-native.',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
