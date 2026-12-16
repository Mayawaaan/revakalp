import React from "react";
import { Link } from "react-router-dom";
import useStore from "../../store/store";
import PageHero from "../../components/globalComponents/PageHero";
import EditorialButton from "../../components/ui/EditorialButton";
import { useSeoMeta } from "../../utils/seo";

const Returns = () => {
  const settings = useStore((s) => s.settings);
  const supportEmail = settings?.supportEmail?.trim() || "contact@revakalp.com";
  const phone = settings?.phone?.trim() || "+91 91096-76562";

  useSeoMeta({
    title: "Cancellation & No-Return Policy",
    description:
      "Revakalp cancellation, all-sales-final no-return/no-exchange policy, and defective delivery review terms under Consumer Protection (E-Commerce) Rules, 2020.",
    canonicalPath: "/returns-exchanges",
  });

  return (
    <div className="bg-[#F7F1E5] text-[#1A1718]">
      <PageHero
        label="Consumer Protection Policy"
        title="Cancellation & No-Return Policy"
        subtitle="Clear terms on pre-dispatch cancellations, final-sale purchases, and damaged or incorrect deliveries."
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8">
        <div className="rk-surface-card p-6 border-[#D4AF63]/60">
          <p className="font-serif text-xl text-[#38131E] mb-1">No Returns or Exchanges</p>
          <p className="text-sm text-[#1A1718]/75">
            All sales are final once an order is delivered. We do not offer returns or exchanges
            after delivery. Orders may be cancelled prior to dispatch.
          </p>
        </div>

        <div className="rk-surface-card p-6 sm:p-10 md:p-12 divide-y divide-[#38131E]/10">
          <div className="pb-6">
            <h2 className="font-serif text-2xl text-[#38131E] mb-3">
              Cancelling Before Dispatch
            </h2>
            <p className="text-sm text-[#1A1718]/80 leading-relaxed">
              You may request an order cancellation before your parcel leaves our Indore store by
              emailing{" "}
              <a href={`mailto:${supportEmail}`} className="text-[#38131E] font-semibold underline">
                {supportEmail}
              </a>{" "}
              or calling <strong className="text-[#38131E]">{phone}</strong> with your order ID.
              No cancellation fee applies prior to dispatch, and any prepaid amount is refunded in
              full to your original payment method.
            </p>
          </div>

          <div className="py-6">
            <h2 className="font-serif text-2xl text-[#38131E] mb-3">
              All Sales Final (No Returns or Exchanges)
            </h2>
            <p className="text-sm text-[#1A1718]/80 leading-relaxed mb-3">
              Due to the curated, boutique nature of our garments, all delivered orders are final
              and we do not accept returns or exchanges after delivery for preference, sizing, or
              subtle visual differences.
            </p>
            <p className="text-sm text-[#1A1718]/80 leading-relaxed">
              Product images on the store include AI-enhanced studio visuals rendered to preserve
              each garment faithfully; subtle variations in tone, embroidery, or drape may occur in
              the physical piece. We encourage you to contact our Indore store before ordering for
              sizing guidance or live photos/videos of the actual garment.
            </p>
          </div>

          <div className="py-6">
            <h2 className="font-serif text-2xl text-[#38131E] mb-3">
              Damaged, Defective, or Incorrect Delivery
            </h2>
            <p className="text-sm text-[#1A1718]/80 leading-relaxed">
              In compliance with the Consumer Protection (E-Commerce) Rules, 2020, if an item
              arrives damaged, defective, materially different from its description, or incorrectly
              sent, contact{" "}
              <a href={`mailto:${supportEmail}`} className="text-[#38131E] font-semibold underline">
                {supportEmail}
              </a>{" "}
              or <strong className="text-[#38131E]">{phone}</strong> promptly upon delivery with your
              order ID and a clear, continuous 360-degree unboxing video for review.
            </p>
          </div>

          <div className="py-6">
            <h2 className="font-serif text-2xl text-[#38131E] mb-2">Refunds</h2>
            <p className="text-sm text-[#1A1718]/80 leading-relaxed">
              Approved refunds for pre-dispatch cancellations or verified damaged, defective, or
              incorrect deliveries are initiated within{" "}
              <strong className="text-[#38131E]">7–10 business days</strong> to your original
              payment method. Eligible Cash on Delivery refunds are transferred via UPI or bank
              transfer after confirming your details.
            </p>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-sm text-[#1A1718]/75">
              Unresolved issue? Escalate via our{" "}
              <Link to="/grievance-redressal" className="text-[#38131E] font-semibold underline">
                Grievance Redressal
              </Link>{" "}
              desk.
            </p>
            <EditorialButton to="/contact" variant="primary">
              Contact Us
            </EditorialButton>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Returns;
