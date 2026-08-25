import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Technocore Memory MCP — Encrypted cross-session agent memory',
  description:
    'Encrypted, DID-signed checkpoints for MCP agents, carried over FLOP Labs Technocore.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
