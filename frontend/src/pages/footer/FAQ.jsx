import React, { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import PageHero from "../../components/globalComponents/PageHero";
import EditorialButton from "../../components/ui/EditorialButton";
import { buildFaqSchema, useSeoMeta } from "../../utils/seo";
import { FAQS } from "../../data/faqs";

const FAQ = () => {
  const [open, setOpen] = useState(null);
  const faqSchema = useMemo(() => buildFaqSchema(FAQS), []);

  useSeoMeta({
    title: "Frequently Asked Questions",
    description:
      "Answers about Revakalp collections, hand-checked quality, Indore boutique hours, 3–5 day shipping, cancellations, and payment options.",
    canonicalPath: "/faq",
    jsonLd: faqSchema,
  });

  return (
    <div className="bg-[#F7F1E5] text-[#1A1718]">
      <PageHero
        label="Support"
        title="Frequently Asked Questions"
        subtitle="Everything you need to know about shopping with Revakalp."
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-12">
        <div className="space-y-3">
          {FAQS.map((item, i) => {
            const isOpen = open === i;
            return (
              <div
                key={item.q}
                className={`rk-surface-card overflow-hidden transition-colors ${
                  isOpen ? "border-[#38131E]" : ""
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="w-full text-left px-6 py-5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <span className="font-serif text-lg sm:text-xl text-[#38131E]">
                    {item.q}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-[2px] flex items-center justify-center shrink-0 transition-transform duration-200 ${
                      isOpen
                        ? "bg-[#38131E] text-[#F1D889] rotate-45"
                        : "bg-[#EFE6D5] text-[#38131E]"
                    }`}
                  >
                    <Plus size={16} />
                  </span>
                </button>

                {isOpen && (
                  <div className="px-6 pb-5 pt-2 border-t border-[#38131E]/10">
                    <p className="text-sm text-[#1A1718]/80 leading-relaxed">{item.a}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-[2px] bg-[#2B0E17] text-[#F7F1E5] p-8 sm:p-12 text-center border border-[#D4AF63]/35">
          <h2 className="font-serif text-2xl sm:text-3xl mb-2">Still have a question?</h2>
          <p className="text-sm text-[#F7F1E5]/75 mb-6">
            Drop us a note at <strong>contact@revakalp.com</strong> and we&apos;ll be glad to help.
          </p>
          <EditorialButton to="/contact" variant="gold">
            Contact Us
          </EditorialButton>
        </div>
      </div>
    </div>
  );
};

export default FAQ;
