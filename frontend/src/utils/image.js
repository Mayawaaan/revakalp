/**
 * Responsive delivery for Cloudinary-hosted images.
 *
 * Product photos are uploaded as ~3 MB originals. Requesting them through
 * Cloudinary with f_auto (WebP/AVIF when the browser supports it), q_auto and
 * a width cap cuts each image to roughly 5–10% of the original bytes. Non-Cloudinary
 * URLs (local /public files, data URLs, other hosts) are returned unchanged.
 */
const CLOUDINARY_UPLOAD = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i;
// A leading path segment such as "w_400,c_fill" means the URL already carries transformations.
const TRANSFORM_SEGMENT = /^[a-z]{1,4}_[^/,]+(?:,[a-z]{1,4}_[^/,]+)*$/i;

export const PRODUCT_IMAGE_WIDTHS = [320, 480, 640, 800, 1080, 1440];
export const THUMB_IMAGE_WIDTHS = [96, 160, 240, 320];

/** Main product-detail image: shared by ProductDetailsPage and the build-time prerender preload. */
export const PRODUCT_HERO_IMAGE = {
  widths: PRODUCT_IMAGE_WIDTHS,
  sizes: "(min-width: 1024px) 45vw, 100vw",
  fallbackWidth: 800,
};

export function isCloudinaryUrl(url) {
  return typeof url === "string" && CLOUDINARY_UPLOAD.test(url);
}

export function cloudinaryUrl(url, width) {
  if (!isCloudinaryUrl(url) || !width) return url;
  const [, base, rest] = url.match(CLOUDINARY_UPLOAD);
  if (TRANSFORM_SEGMENT.test(rest.split("/")[0])) return url;
  return `${base}f_auto,q_auto,c_limit,w_${Math.round(width)}/${rest}`;
}

export function cloudinarySrcSet(url, widths = PRODUCT_IMAGE_WIDTHS) {
  if (!isCloudinaryUrl(url)) return undefined;
  return widths.map((w) => `${cloudinaryUrl(url, w)} ${w}w`).join(", ");
}

/**
 * Props for an <img>: optimized src, srcSet and sizes for Cloudinary URLs;
 * just { src } for anything else.
 */
export function responsiveImageProps(
  url,
  { widths = PRODUCT_IMAGE_WIDTHS, sizes = "100vw", fallbackWidth = 800 } = {}
) {
  if (!isCloudinaryUrl(url)) return { src: url };
  return {
    src: cloudinaryUrl(url, fallbackWidth),
    srcSet: cloudinarySrcSet(url, widths),
    sizes,
  };
}
