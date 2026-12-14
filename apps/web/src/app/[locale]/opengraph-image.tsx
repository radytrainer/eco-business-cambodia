import { ImageResponse } from 'next/og';

export const alt = 'Eco Business Cambodia — find eco-friendly businesses, recyclers and refill stations';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: '#f1f8f3', color: '#17241c', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 18, background: '#2f7d4f', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 44, fontWeight: 700 }}>e</div>
          <div style={{ fontSize: 40, fontWeight: 700 }}>Eco Business Cambodia</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, maxWidth: 950 }}>Find eco-friendly businesses across Cambodia</div>
          <div style={{ fontSize: 30, color: '#4b5f52' }}>Recyclers · Refill stations · Repair shops · Zero-waste stores</div>
        </div>
      </div>
    ),
    size,
  );
}
