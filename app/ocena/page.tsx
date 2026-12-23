import type { Metadata } from 'next';
import { RatingClient } from './RatingClient';

export const metadata: Metadata = {
  title: 'Oceń kurs',
  robots: { index: false, follow: false },
};

export default function OcenaPage() {
  return <RatingClient />;
}
