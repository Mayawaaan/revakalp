import React, { useState, useEffect } from "react";
import { responsiveImageProps } from "../../utils/image";

// Product grid cards: 2 columns on phones, 3 on tablets, 4 on desktop.
const CARD_SIZES = "(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw";

export default function ImageWithFallback({
  src,
  fallbackSrc = "/category-tiles/sarees.webp",
  alt = "",
  className = "",
  loading = "lazy",
  sizes = CARD_SIZES,
  ...props
}) {
  const [imgSrc, setImgSrc] = useState(src || fallbackSrc);

  useEffect(() => {
    setImgSrc(src || fallbackSrc);
  }, [src, fallbackSrc]);

  const responsive = responsiveImageProps(imgSrc, { sizes });

  return (
    <img
      {...responsive}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => {
        if (imgSrc !== fallbackSrc) setImgSrc(fallbackSrc);
      }}
      className={className}
      {...props}
    />
  );
}
