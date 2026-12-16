import React from "react";
import { ArrowRight, MapPin, ExternalLink } from "lucide-react";
import useStore from "../../store/store";
import BrandMark from "../brand/BrandMark";
import EditorialButton from "../ui/EditorialButton";
import StoreLocationMap, {
  STORE_ADDRESS,
  STORE_MAP_LINK_URL,
} from "../ui/StoreLocationMap";

export default function StoreStory() {
  const settings = useStore((s) => s.settings);

  const address =
    settings?.address?.trim() || STORE_ADDRESS;
  const phone = settings?.phone?.trim() || "+91 91096-76562";
  const email = settings?.supportEmail?.trim() || "contact@revakalp.com";

  return (
    <section
      aria-label="Our Indore Storefront"
      className="py-12 sm:py-24 bg-[#FBF7EE] border-b border-[#38131E]/12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Official Brand Plaque */}
          <div className="lg:col-span-5" data-reveal="card">
            <div className="rounded-[2px] bg-[#F7F1E5] border border-[#D4AF63]/65 p-5 sm:p-10 space-y-5 sm:space-y-6">
              <div className="flex justify-center py-3 sm:py-4 border-b border-[#38131E]/12">
                <BrandMark variant="primaryLight" className="w-44 sm:w-64" />
              </div>

              <div className="space-y-4 text-sm text-[#1A1718]/85">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#38131E]/60 font-semibold mb-0.5">
                    Indore Retail Store
                  </p>
                  <p className="leading-relaxed">{address}</p>
                </div>

                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#38131E]/60 font-semibold mb-0.5">
                    Boutique Hours
                  </p>
                  <p>Mon – Sat: 10:30 AM – 8:30 PM</p>
                </div>

                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#38131E]/60 font-semibold mb-0.5">
                    Phone / WhatsApp
                  </p>
                  <p>{phone}</p>
                </div>

                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#38131E]/60 font-semibold mb-0.5">
                    Email
                  </p>
                  <a
                    href={`mailto:${email}`}
                    className="text-[#38131E] font-medium hover:underline break-all sm:break-normal"
                  >
                    {email}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Store Story */}
          <div className="lg:col-span-7 space-y-5" data-reveal="card">
            <p className="uppercase tracking-[0.3em] text-[10px] sm:text-[11px] font-medium text-[#38131E]/75">
              Our Indore Store
            </p>

            <h2
              data-reveal="heading"
              className="font-serif text-[clamp(2rem,4vw,3.3rem)] text-[#38131E] leading-[1.08]"
            >
              Drop by,{" "}
              <span className="italic font-normal">say hello.</span>
            </h2>

            <p className="text-sm sm:text-base text-[#1A1718]/80 leading-relaxed max-w-2xl">
              {settings?.storeDescription?.trim() ||
                "Revakalp is an Indore store bringing together sarees, lehengas, Indo-Western pieces, and everyday tees — online and in Rajendra Nagar."}
            </p>

            <div className="pt-3 flex flex-col sm:flex-row flex-wrap gap-3">
              <EditorialButton to="/about" variant="primary" className="w-full sm:w-auto">
                <span>Our Story</span>
                <ArrowRight className="w-4 h-4" />
              </EditorialButton>
              <EditorialButton to="/contact" variant="secondary" className="w-full sm:w-auto">
                <span>Get in Touch</span>
              </EditorialButton>
              <a
                href={STORE_MAP_LINK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-[2px] border border-[#38131E]/25 bg-[#F7F1E5] hover:border-[#38131E] text-xs uppercase tracking-[0.18em] font-semibold text-[#38131E] transition-colors w-full sm:w-auto"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Get Directions</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-8 sm:mt-12" data-reveal="card">
          <StoreLocationMap
            compact
            heightClass="h-[240px] sm:h-[280px]"
            address={address}
          />
        </div>
      </div>
    </section>
  );
}
