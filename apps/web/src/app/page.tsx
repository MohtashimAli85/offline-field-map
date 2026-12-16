'use client';

import dynamic from 'next/dynamic';

const MapScreen = dynamic(() => import('@/components/MapScreen'), {
  ssr: false,
  loading: () => <div className="boot">Loading map…</div>,
});

export default function Home() {
  return <MapScreen />;
}
