import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import '@ui-sdk/core/web.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Survey Planner',
  description: 'Drone survey planning for field teams, offline-ready',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
