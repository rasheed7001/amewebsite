"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isEventType } from "@/lib/events";
import { track } from "@/lib/track";

/**
 * Records a page view on every route change, and any click on an element
 * marked with data-track="<event type>" (optional data-track-target).
 */
export function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    track("page_view");
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-track]");
      if (!el) return;
      const type = el.getAttribute("data-track");
      if (isEventType(type)) track(type, { target: el.getAttribute("data-track-target") ?? undefined });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
