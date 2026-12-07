import Image from "next/image";
import { DIET, type Diet } from "@/lib/menu";
import { isPlaceholderLink, site } from "@/lib/site";

export function Logo({ size, priority = false, decorative = false }: { size: number; priority?: boolean; decorative?: boolean }) {
  return (
    <Image
      src="/logo.png"
      alt={decorative ? "" : `${site.name} logo`}
      width={size}
      height={size}
      className="logo"
      priority={priority}
    />
  );
}

export function FoodMark({ diet }: { diet: Diet }) {
  const d = DIET[diet];
  return <span className="food-mark" style={{ color: d.color }} role="img" aria-label={d.label} />;
}

/** Swiggy / Zomato link, showing "· [LINK]" until a real URL is configured. */
export function AppLink({
  app,
  prefix = "",
  className = "btn btn-dashed",
}: {
  app: "Swiggy" | "Zomato";
  prefix?: string;
  className?: string;
}) {
  const href = app === "Swiggy" ? site.swiggyUrl : site.zomatoUrl;
  const placeholder = isPlaceholderLink(href);
  return (
    <a
      href={href}
      className={className}
      data-track="delivery_app"
      data-track-target={app.toLowerCase()}
      {...(placeholder ? {} : { target: "_blank", rel: "noopener noreferrer" })}
    >
      {prefix}
      {app}
      {placeholder ? " · [LINK]" : ""}
    </a>
  );
}

/** Uploaded dish photo, or the design's grey "Photo" placeholder. */
export function DishPhoto({ src, className = "", label = "Photo" }: { src: string | null; className?: string; label?: string }) {
  if (!src) return <div className={`photo-placeholder ${className}`}>{label}</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" className={className} style={{ objectFit: "cover" }} />;
}

export function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 7h14l-1.5 12h-11z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </svg>
  );
}
