'use client';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/feedback';

/** Leaflet needs `window`; load map components on the client only. */
export const EcoMap = dynamic(() => import('./eco-map'), { ssr: false, loading: () => <Skeleton className="h-[480px] w-full" /> });
export const LocationPicker = dynamic(() => import('./location-picker'), { ssr: false, loading: () => <Skeleton className="h-80 w-full" /> });
