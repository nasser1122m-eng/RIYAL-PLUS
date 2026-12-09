import { useEffect, useRef } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, ZoomControl, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { CATEGORY_COLOR, CATEGORY_LABEL } from "@/app/lib/cashback-meta";

function pinIcon(index, color, isNearest) {
  return L.divIcon({
    className: "sw-pin",
    html: `<span class="sw-pin__dot${isNearest ? " sw-pin__dot--nearest" : ""}" style="--pin:${color}">${index}</span>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

const meIcon = L.divIcon({
  className: "sw-me",
  html: '<span class="sw-me__dot"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const directionsUrl = (partner) =>
  `https://www.google.com/maps/dir/?api=1&destination=${partner.lat},${partner.lng}`;

function SelectionLayer({ center, selectedId, markers }) {
  const map = useMap();

  useEffect(() => {
    if (!center) return;
    map.flyTo([center.lat, center.lng], Math.max(map.getZoom(), 13), { duration: 0.8 });
  }, [center?.lat, center?.lng]);

  useEffect(() => {
    const marker = selectedId ? markers.current[selectedId] : null;
    if (marker) marker.openPopup();
  }, [selectedId]);

  return null;
}

export default function MapCanvas({ partners, center, focus, me, selectedId, onSelect }) {
  const markers = useRef({});

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={12}
      scrollWheelZoom
      zoomControl={false}
      className="h-full w-full"
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <ZoomControl position="bottomleft" />
      <SelectionLayer center={focus || center} selectedId={selectedId} markers={markers} />

      {me && <Marker position={[me.lat, me.lng]} icon={meIcon} />}

      {partners.map((partner, index) => (
        <Marker
          key={partner.id}
          ref={(instance) => {
            markers.current[partner.id] = instance;
          }}
          position={[partner.lat, partner.lng]}
          icon={pinIcon(index + 1, CATEGORY_COLOR[partner.category] || "#F36B4F", index === 0)}
          eventHandlers={{ click: () => onSelect?.(partner) }}
        >
          <Popup>
            <div dir="rtl" className="min-w-[180px] text-start">
              <p className="text-[13px] font-extrabold text-ink">{partner.name_ar}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-ink-soft">
                {CATEGORY_LABEL[partner.category] || "شريك"}
                {partner.distance != null ? ` · ${partner.distance} كم` : ""}
              </p>
              {partner.address_ar && <p className="mt-1 text-[11px] text-ink-faint">{partner.address_ar}</p>}
              <p className="mt-1.5 text-[12px] font-extrabold text-[#0F7B4E]">كاش باك {partner.cashback_pct}%</p>
              <a
                href={directionsUrl(partner)}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block rounded-full bg-brand px-3 py-1 text-[11px] font-bold text-white"
              >
                الاتجاهات
              </a>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}