import { ImageResponse } from "next/og";
import { getDish } from "@/lib/repo";
import { site } from "@/lib/site";

/**
 * 1080×1080 image for a dish without a photo, used in the WhatsApp (Meta)
 * catalog, which needs images of at least 500×500 and rejects near-identical
 * ones. Shows the dish name, price and veg/egg/non-veg mark on the brand
 * background with the logo.
 */

const DIET_COLOR = { veg: "#2E9E5B", egg: "#E0A526", non: "#C8423B" } as const;
const DIET_LABEL = { veg: "VEG", egg: "EGG", non: "NON-VEG" } as const;

export async function GET(req: Request, ctx: { params: Promise<{ sku: string }> }) {
  const { sku } = await ctx.params;
  if (!/^[a-z0-9-]{1,60}$/.test(sku)) return new Response("Not found", { status: 404 });
  const dish = await getDish(sku).catch(() => null);
  if (!dish) return new Response("Not found", { status: 404 });

  const logo = await fetch(new URL("/logo.png", req.url))
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);
  const logoSrc = logo ? `data:image/png;base64,${Buffer.from(logo).toString("base64")}` : null;
  const color = DIET_COLOR[dish.diet];
  const nameSize = dish.name.length > 34 ? 64 : dish.name.length > 22 ? 78 : 92;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 90,
          background: "linear-gradient(160deg, #1C1814 0%, #0B0A09 70%)",
          color: "#F3E9DD",
          border: "14px solid #3A3129",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          {logoSrc && <img src={logoSrc} width={150} height={150} style={{ borderRadius: 75 }} />}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 40, fontWeight: 700 }}>{site.shortName}</span>
            <span style={{ fontSize: 30, color: "#D08B57" }}>Alwarpet · {site.hours.label}</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                width: 46,
                height: 46,
                border: `5px solid ${color}`,
                borderRadius: 6,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ width: 22, height: 22, borderRadius: 11, background: color }} />
            </div>
            <span style={{ fontSize: 32, fontWeight: 700, color, letterSpacing: 2 }}>{DIET_LABEL[dish.diet]}</span>
          </div>
          <span style={{ fontSize: nameSize, fontWeight: 700, lineHeight: 1.1 }}>{dish.name}</span>
          {dish.price !== null && <span style={{ fontSize: 84, fontWeight: 700, color: "#D08B57" }}>Rs. {dish.price}</span>}
        </div>

        <span style={{ fontSize: 30, color: "#B8A99A" }}>TTK Road, Alwarpet, Chennai · Order on WhatsApp</span>
      </div>
    ),
    {
      width: 1080,
      height: 1080,
      headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
    },
  );
}
