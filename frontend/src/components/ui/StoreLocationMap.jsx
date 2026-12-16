import React from "react";
import { MapPin, ExternalLink } from "lucide-react";

export const STORE_ADDRESS =
  "117-B, Rajendra Nagar, Indore, Madhya Pradesh – 452012";

export const STORE_MAP_QUERY =
  "Revakalp, 117-B, Rajendra Nagar, Indore, Madhya Pradesh 452012";

export const STORE_MAP_EMBED_URL =
  "https://maps.google.com/maps?q=Revakalp%2C%20117-B%2C%20Rajendra%20Nagar%2C%20Indore%2C%20Madhya%20Pradesh%20452012&t=&z=17&ie=UTF8&iwloc=B&output=embed";

export const STORE_MAP_LINK_URL =
  "https://www.google.com/maps/search/?api=1&query=Revakalp%2C+117-B%2C+Rajendra+Nagar%2C+Indore%2C+Madhya+Pradesh+452012";

export default function StoreLocationMap({
  heightClass = "h-[340px] sm:h-[400px]",
  compact = false,
  address = STORE_ADDRESS,
}) {
  return (
    <div className="rounded-[2px] border border-[#D4AF63]/55 bg-[#FBF7EE] overflow-hidden shadow-xs">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          compact ? "px-4 py-2.5" : "px-5 py-3.5"
        } border-b border-[#38131E]/12 bg-[#F7F1E5]`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-[#38131E] shrink-0" />
          <p className="text-xs sm:text-sm font-medium text-[#38131E] truncate">
            Revakalp · {address}
          </p>
        </div>

        <a
          href={STORE_MAP_LINK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] font-semibold text-[#38131E] hover:text-[#2B0E17] border-b border-[#D4AF63] pb-0.5 shrink-0"
        >
          <span>Get Directions</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <iframe
        title="Revakalp Store Location — 117-B, Rajendra Nagar, Indore"
        src={STORE_MAP_EMBED_URL}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className={`w-full border-0 block ${heightClass}`}
      />
    </div>
  );
}
