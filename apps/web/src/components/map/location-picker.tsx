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
    // Zoom in to street level when the pin is far away or the map still shows the whole country.
    if (!map.getBounds().contains([lat, lng]) || map.getZoom() < 13) map.setView([lat, lng], Math.max(map.getZoom(), 16));
  }, [lat, lng, map]);
  return null;
}

/** Re-measures the map when its box changes size (e.g. inside a dialog that is still opening), so tiles fill it. */
function KeepSized() {
  const map = useMap();
  React.useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/** `readOnly` shows the pin without letting the user move it (e.g. when reviewing a listing). */
export default function LocationPicker({ lat, lng, onChange, readOnly = false, className }: { lat?: number; lng?: number; onChange?: (lat: number, lng: number) => void; readOnly?: boolean; className?: string }) {
  const has = lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng);
  return (
    <MapContainer center={has ? [lat, lng] : CAMBODIA_CENTER} zoom={has ? 15 : 7} className={className ?? 'h-80 w-full rounded-lg border border-line'}>
      <TileLayer url={TILE_URL} attribution="&copy; OpenStreetMap contributors" />
      <KeepSized />
      {!readOnly && onChange && <ClickToSet onChange={(a, b) => onChange(+a.toFixed(6), +b.toFixed(6))} />}
      {has && (
        <>
          <Recenter lat={lat} lng={lng} />
          <Marker position={[lat, lng]} icon={pin} draggable={!readOnly} eventHandlers={readOnly ? {} : { dragend: (e) => { const p = (e.target as L.Marker).getLatLng(); onChange?.(+p.lat.toFixed(6), +p.lng.toFixed(6)); } }} />
        </>
      )}
    </MapContainer>
  );
}
