"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Banner } from "@/lib/menu";
import { track } from "@/lib/track";
import styles from "./BannerCarousel.module.css";

const INTERVAL_MS = 5000;

export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const seen = useRef(new Set<number>());
  const count = banners.length;

  const goTo = useCallback(
    (i: number) => {
      const el = trackRef.current;
      if (!el || count === 0) return;
      const next = (i + count) % count;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    },
    [count],
  );

  // Keep the dots in sync with swipes and scrolls.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Auto-advance, unless paused, hidden, or the visitor prefers reduced motion.
  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") goTo(index + 1);
    }, INTERVAL_MS);
    return () => clearInterval(t);
  }, [count, paused, index, goTo]);

  // Record each offer the visitor actually sees (once per page load).
  useEffect(() => {
    const b = banners[index];
    if (b && !seen.current.has(b.id)) {
      seen.current.add(b.id);
      track("banner_view", { target: String(b.id) });
    }
  }, [index, banners]);

  if (count === 0) return null;

  return (
    <section
      className={`container ${styles.wrap}`}
      aria-roledescription="carousel"
      aria-label="Offers"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div className={styles.track} ref={trackRef}>
        {banners.map((b, i) => (
          <div
            key={b.id}
            className={styles.slide}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== index}
          >
            {b.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.image} alt="" className={styles.image} loading={i === 0 ? "eager" : "lazy"} />
            ) : (
              <svg className={styles.motif} viewBox="0 0 64 64" fill="none" stroke="#D08B57" strokeWidth="1" aria-hidden="true">
                <circle cx="32" cy="34" r="24" />
                <circle cx="32" cy="34" r="16" strokeDasharray="2 3" />
                <path d="M24 12c0-4 4-4 4-8M34 12c0-4 4-4 4-8" />
              </svg>
            )}
            <div className={styles.content}>
              <span className={styles.tag}>Offer</span>
              <h2 className={`display ${styles.title}`}>{b.title}</h2>
              {b.subtitle && <p className={styles.subtitle}>{b.subtitle}</p>}
              {b.ctaLabel && b.ctaHref && (
                <Link
                  href={b.ctaHref}
                  className="btn btn-primary btn-lg"
                  tabIndex={i === index ? 0 : -1}
                  data-track="banner_click"
                  data-track-target={String(b.id)}
                >
                  {b.ctaLabel} →
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button type="button" className={`${styles.arrow} ${styles.prev}`} aria-label="Previous offer" onClick={() => goTo(index - 1)}>
            ‹
          </button>
          <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label="Next offer" onClick={() => goTo(index + 1)}>
            ›
          </button>
          <div className={styles.dots}>
            {banners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                className={`${styles.dot} ${i === index ? styles.dotOn : ""}`}
                aria-label={`Show offer ${i + 1}`}
                aria-current={i === index}
                onClick={() => goTo(i)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
