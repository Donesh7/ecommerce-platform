import { useState } from 'react';

type ProductImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
};

/** Keep catalog layouts intact when a remote product photo is missing or unavailable. */
export function ProductImage({ src, alt, className = '', loading = 'lazy' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  return (
    <img
      src={failed || !src ? '/placeholder-product.svg' : src}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => setFailed(true)}
    />
  );
}
