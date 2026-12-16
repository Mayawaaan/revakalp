import React, { useMemo } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { ArrowRight, ChevronLeft } from "lucide-react";
import useStore from "../../store/store";
import Breadcrums from "../../components/globalComponents/Breadcrums";
import PageHero from "../../components/globalComponents/PageHero";
import LoadingSkeleton from "../../components/ui/LoadingSkeleton";
import EditorialButton from "../../components/ui/EditorialButton";
import {
  STOREFRONT_LEHENGA_ONLY_MODE,
  getCategoryTileArt,
  getSareeTypeTileArt,
  isRedundantAllEntry,
} from "../../config/storefrontCategories";
import { buildBreadcrumbSchema, useSeoMeta } from "../../utils/seo";

const CATEGORY_META = {
  saree: {
    heading: "Saree Traditions",
    subheading: "Weaves, prints, and draping styles from across India.",
  },
  suit: {
    heading: "Suits & Sets",
    subheading: "Salwar suits and festive sets made to wear easily.",
  },
  kurta: {
    heading: "Kurta Styles",
    subheading: "Easy everyday kurtas and festive menswear.",
  },
};

const DIRECT_LIST_ALIASES = new Set([
  "indo-western",
  "lehenga",
  "lehengas",
  "suit",
  "suits",
  "kurta",
  "kurtas",
  "kurta-pajama",
  "jodhpuri",
  "printed-tees",
  "all",
]);

const SubCategoryPage = () => {
  const { category } = useParams();
  const normalized = (category || "").toLowerCase();
  const { sareeTypes, suitTypes, kurtaTypes, loading, collections } = useStore();

  const isDirectRedirect =
    STOREFRONT_LEHENGA_ONLY_MODE ||
    DIRECT_LIST_ALIASES.has(normalized) ||
    (normalized !== "saree" && normalized !== "suit" && normalized !== "kurta");

  const types =
    normalized === "saree"
      ? sareeTypes
      : normalized === "suit"
        ? suitTypes
        : normalized === "kurta"
          ? kurtaTypes
          : [];

  const visibleTypes = (types || []).filter(
    (t) => !isRedundantAllEntry(t, normalized)
  );
  const pluralLabel =
    { saree: "Sarees", suit: "Suits", kurta: "Kurtas" }[normalized] ||
    normalized.charAt(0).toUpperCase() + normalized.slice(1);

  const matchedCollection = (collections || []).find(
    (c) => c.id?.toLowerCase() === normalized
  );
  const meta = CATEGORY_META[normalized] || {
    heading: matchedCollection?.name || "Collections",
    subheading: matchedCollection?.description || "Curated styles from Revakalp.",
  };

  const pageJsonLd = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: meta.heading,
        description: meta.subheading,
        url: origin ? `${origin}/shop/${normalized}` : undefined,
      },
      buildBreadcrumbSchema(origin, [
        { name: "Home", path: "/" },
        { name: "Collections", path: "/shop" },
        { name: pluralLabel, path: `/shop/${normalized}` },
      ]),
    ];
  }, [meta.heading, meta.subheading, normalized, pluralLabel]);

  useSeoMeta({
    title: meta.heading,
    description: meta.subheading,
    canonicalPath: `/shop/${normalized}`,
    ogImage:
      normalized === "saree"
        ? "/saree-tiles/all-sarees.webp"
        : getCategoryTileArt(normalized),
    jsonLd: isDirectRedirect ? null : pageJsonLd,
  });

  if (isDirectRedirect) {
    return <Navigate to={`/shop/${normalized || "all"}/all`} replace />;
  }

  return (
    <div className="bg-[#F7F1E5] min-h-screen">
      <PageHero
        label={`${normalized} Collections`}
        title={meta.heading}
        subtitle={meta.subheading}
      >
        <EditorialButton to={`/shop/${normalized}/all`} variant="gold">
          <span>View All {pluralLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </EditorialButton>

        {normalized === "saree" && (
          <EditorialButton to="/heritage" variant="outlineDark">
            <span>Indian Textile Guide</span>
          </EditorialButton>
        )}
      </PageHero>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
          <Breadcrums />
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[2px] bg-[#FBF7EE] border border-[#38131E]/18 text-[11px] uppercase tracking-[0.18em] font-medium text-[#38131E] hover:border-[#38131E] transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Back to Collections
          </Link>
        </div>

        {loading && !types?.length ? (
          <LoadingSkeleton count={6} />
        ) : visibleTypes.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-6">
            <Link
              to={`/shop/${normalized}/all`}
              className="group relative aspect-[9/16] rounded-[2px] overflow-hidden bg-[#2B0E17] border border-[#D4AF63]/45 hover:border-[#F1D889] transition-colors duration-500 flex items-end"
            >
              <img
                src={
                  normalized === "saree"
                    ? "/saree-tiles/all-sarees.webp"
                    : getCategoryTileArt(normalized)
                }
                alt={`All ${pluralLabel}`}
                className="absolute inset-0 w-full h-full object-contain transition-transform duration-700 group-hover:scale-[1.02]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#2B0E17]/95 via-[#2B0E17]/40 to-transparent"
              />
              <div className="relative z-10 w-full p-3.5 sm:p-6 flex items-end justify-between gap-2 text-[#F7F1E5]">
                <div className="min-w-0">
                  <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.18em] sm:tracking-[0.22em] text-[#F1D889] mb-1">
                    Complete Edit
                  </p>
                  <h3 className="font-serif text-lg sm:text-3xl leading-tight">
                    View All {pluralLabel}
                  </h3>
                </div>
                <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#F1D889] shrink-0 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>

            {visibleTypes.map((type) => {
              const typeImg =
                normalized === "saree"
                  ? getSareeTypeTileArt(type.slug || type.name, type.image)
                  : type.image || getCategoryTileArt(normalized);

              return (
                <Link
                  key={type.slug || type._id}
                  to={`/shop/${normalized}/${type.slug}`}
                  className="group relative aspect-[9/16] rounded-[2px] overflow-hidden bg-[#2B0E17] border border-[#38131E]/15 hover:border-[#D4AF63] transition-colors duration-500 flex items-end"
                >
                  <img
                    src={typeImg}
                    alt={type.name}
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-contain transition-transform duration-700 group-hover:scale-[1.02]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#2B0E17]/95 via-[#2B0E17]/40 to-transparent"
                  />
                  <div className="relative z-10 w-full p-3.5 sm:p-6 flex items-end justify-between gap-2 text-[#F7F1E5]">
                    <div className="min-w-0">
                      <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.18em] sm:tracking-[0.22em] text-[#F1D889] mb-1">
                        {normalized}
                      </p>
                      <h3 className="font-serif text-lg sm:text-3xl leading-tight truncate">
                        {type.name}
                      </h3>
                    </div>
                    <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#F1D889] shrink-0 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <Navigate to={`/shop/${normalized}/all`} replace />
        )}
      </div>
    </div>
  );
};

export default SubCategoryPage;
