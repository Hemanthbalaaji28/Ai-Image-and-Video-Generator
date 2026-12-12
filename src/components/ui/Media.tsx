/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/client/cn";

export function Media({
  src,
  alt,
  className,
  onClick,
}: {
  src: string | null;
  alt: string;
  className?: string;
  onClick?: () => void;
}) {
  if (!src) {
    return (
      <div
        className={cn(
          "flex h-full w-full flex-col items-center justify-center gap-1 bg-surface-container-high text-on-surface-variant",
          className,
        )}
      >
        <span className="material-symbols-outlined text-[28px]">image</span>
        <span className="text-label-md">No preview</span>
      </div>
    );
  }

  const image = (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={cn("h-full w-full object-cover", className)}
    />
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="h-full w-full text-left">
        {image}
      </button>
    );
  }

  return image;
}
