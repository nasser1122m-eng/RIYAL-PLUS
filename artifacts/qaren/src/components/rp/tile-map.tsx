import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { TILE, latLngAt, worldPx } from "@/lib/deals";

/**
 * A small map for «عروضي» (26 Nov 2026): OpenStreetMap's picture tiles, drawn and dragged by this file alone, with
 * no map library. Enough for a trial: a real launch needs a paid tile provider, since OpenStreetMap's own tiles are
 * for light use. The marks are buttons, so each shop can be reached by keyboard and read by a screen reader.
 */
export interface MapMark {
  id: string;
  lat: number;
  lng: number;
  label: string;
  nameAr: string;
  strong?: boolean;
}

const MIN_ZOOM = 10;
const MAX_ZOOM = 16;

export function TileMap({ center, marks, me, onPick, picked }: { center: { lat: number; lng: number }; marks: MapMark[]; me: { lat: number; lng: number } | null; onPick: (id: string) => void; picked: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(12);
  const [at, setAt] = useState(center);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => setAt(center), [center.lat, center.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mid = worldPx(at.lat, at.lng, zoom);
  const left = mid.x - size.w / 2;
  const top = mid.y - size.h / 2;
  const tiles = useMemo(() => {
    if (!size.w) return [];
    const out: { key: string; x: number; y: number; url: string }[] = [];
    const n = 2 ** zoom;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size.w) / TILE); tx++) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size.h) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        out.push({ key: `${zoom}/${wx}/${ty}`, x: tx * TILE - left, y: ty * TILE - top, url: `https://tile.openstreetmap.org/${zoom}/${wx}/${ty}.png` });
      }
    }
    return out;
  }, [left, top, size.w, size.h, zoom]);

  const place = (p: { lat: number; lng: number }) => {
    const w = worldPx(p.lat, p.lng, zoom);
    return { left: w.x - left, top: w.y - top };
  };

  return (
    <div className="dl-map" dir="ltr" data-testid="deals-map">
      <div
        ref={box}
        className="dl-map-view"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, moved: false };
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
          d.moved = true;
          d.x = e.clientX;
          d.y = e.clientY;
          setAt(latLngAt(mid.x - dx, mid.y - dy, zoom));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {tiles.map((t) => (
          <img key={t.key} src={t.url} alt="" draggable={false} className="dl-map-tile" style={{ left: t.x, top: t.y }} onError={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = "hidden")} />
        ))}
        {me ? <span className="dl-map-me" style={place(me)} aria-label="موقعك" /> : null}
        {marks.map((m) => (
          <button key={m.id} type="button" className={`dl-map-mark${m.strong ? " is-strong" : ""}${picked === m.id ? " is-picked" : ""}`} style={place(m)} onClick={() => onPick(m.id)} aria-label={`${m.nameAr}، يرجع ${m.label}`} data-testid={`mark-${m.id}`}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="dl-map-zoom">
        <button type="button" onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))} disabled={zoom >= MAX_ZOOM} aria-label="قرّب الخريطة">
          <Plus aria-hidden />
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))} disabled={zoom <= MIN_ZOOM} aria-label="بعّد الخريطة">
          <Minus aria-hidden />
        </button>
      </div>
      <a className="dl-map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
        © OpenStreetMap
      </a>
    </div>
  );
}
