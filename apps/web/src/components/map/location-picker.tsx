'use client';
import L from 'leaflet';
import * as React from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { CAMBODIA_CENTER } from './eco-map';

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const pin = L.divIcon({ className: '', html: '<div class="eco-marker" style="width:28px;height:28px;background:#2f7d4f"></div>', iconSize: [28, 28], iconAnchor: [14, 14] });

function ClickToSet({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onChange(e.latlng.lat, e.latlng.lng) });
  return null;
}
function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  React.useEffect(() => {
    if (!map.getBounds().contains([lat, lng])) map.setView([lat, lng], Math.max(map.getZoom(), 13));
  }, [lat, lng, map]);
  return null;
}

export default function LocationPicker({ lat, lng, onChange }: { lat?: number; lng?: number; onChange: (lat: number, lng: number) => void }) {
  const has = lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng);
  return (
    <MapContainer center={has ? [lat, lng] : CAMBODIA_CENTER} zoom={has ? 15 : 7} className="h-80 w-full rounded-lg border border-line">
      <TileLayer url={TILE_URL} attribution="&copy; OpenStreetMap contributors" />
      <ClickToSet onChange={(a, b) => onChange(+a.toFixed(6), +b.toFixed(6))} />
      {has && (
        <>
          <Recenter lat={lat} lng={lng} />
          <Marker position={[lat, lng]} icon={pin} draggable eventHandlers={{ dragend: (e) => { const p = (e.target as L.Marker).getLatLng(); onChange(+p.lat.toFixed(6), +p.lng.toFixed(6)); } }} />
        </>
      )}
    </MapContainer>
  );
}
