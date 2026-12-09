// A plain picture. (The Base44 app's own Image asks its image service for resized copies; the site's
// pictures are ordinary files.)
import * as React from "react";
import { cn } from "@/app/lib/utils";

export const Image = React.forwardRef(function Image({ src, alt = "", className, fittingType, style, ...props }, ref) {
  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={cn("block", fittingType === "fit" ? "object-contain" : "object-cover", className)}
      style={style}
      {...props}
    />
  );
});
