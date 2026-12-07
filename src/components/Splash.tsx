"use client";

import { useEffect, useState } from "react";
import { site } from "@/lib/site";

const SEEN_KEY = "ame-splash-seen";
const MIN_MS = 1200; // long enough to register the logo
const FADE_MS = 450;

/**
 * Full-screen logo loader shown on the first page of each visit.
 * Rendered by the server so it appears before any JavaScript runs;
 * the inline script hides it straight away on later pages of the same visit.
 */
export function Splash() {
  const [phase, setPhase] = useState<"show" | "out" | "gone">("show");

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {}
    if (seen) {
      setPhase("gone");
      return;
    }

    let fadeTimer: ReturnType<typeof setTimeout>;
    let goneTimer: ReturnType<typeof setTimeout>;
    const finish = () => {
      const wait = Math.max(0, MIN_MS - performance.now());
      fadeTimer = setTimeout(() => {
        setPhase("out");
        try {
          sessionStorage.setItem(SEEN_KEY, "1");
        } catch {}
        goneTimer = setTimeout(() => setPhase("gone"), FADE_MS);
      }, wait);
    };
    if (document.readyState === "complete") finish();
    else window.addEventListener("load", finish, { once: true });
    return () => {
      window.removeEventListener("load", finish);
      clearTimeout(fadeTimer);
      clearTimeout(goneTimer);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <>
      <script
        // Runs during HTML parsing, before hydration: skip the loader on later pages of a visit.
        dangerouslySetInnerHTML={{
          __html: `try{if(sessionStorage.getItem("${SEEN_KEY}")==="1")document.documentElement.setAttribute("data-splash","off")}catch(e){}`,
        }}
      />
      <div className={`splash${phase === "out" ? " splash--out" : ""}`} role="status" aria-label={`Loading ${site.name}`}>
        <div className="splash__mark">
          <svg className="splash__ring" viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="94" fill="none" stroke="#3A3129" strokeWidth="3" />
            <circle
              cx="100"
              cy="100"
              r="94"
              fill="none"
              stroke="#D08B57"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="150 441"
            />
          </svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={150} height={150} className="splash__logo" fetchPriority="high" />
        </div>
        <span className="splash__text">Firing up the tawa…</span>
      </div>
    </>
  );
}
