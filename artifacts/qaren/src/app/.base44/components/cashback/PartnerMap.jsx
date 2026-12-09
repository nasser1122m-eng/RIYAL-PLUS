import { MapPin } from "lucide-react";

export default function PartnerMap({ center, partners }) {
  const src = `https://www.google.com/maps?q=${center.lat},${center.lng}&z=13&output=embed`;

  return (
    <section className="panel overflow-hidden p-2">
      <iframe
        key={src}
        title="خريطة شركاء الكاش باك"
        src={src}
        className="h-[300px] w-full rounded-[22px] border-0 sm:h-[420px]"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <p className="flex items-center gap-1.5 px-2 py-2 text-[10.5px] font-semibold text-ink-faint">
        <MapPin className="h-3 w-3" /> {partners} شريكاً حولك على الخريطة
      </p>
    </section>
  );
}