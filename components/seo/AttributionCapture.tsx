'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { captureAttribution } from '@/lib/attribution';
import { rememberLandingPage } from '@/components/seo/SeoClient';

/**
 * Zapisuje UTM z adresu do cookie first-touch (lib/attribution.ts) i stronę wejścia
 * sesji do sessionStorage (parametr landing_page zdarzenia price_view). Nic nie renderuje.
 */
export function AttributionCapture() {
  const pathname = usePathname();
  useEffect(() => {
    rememberLandingPage();
    captureAttribution();
  }, [pathname]);
  return null;
}
