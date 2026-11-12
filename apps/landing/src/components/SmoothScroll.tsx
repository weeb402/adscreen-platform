"use client";

import React, { useEffect, useRef } from "react";
import Lenis from "lenis";
import { useMotionPreference } from "@/context/MotionContext";

export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const { motionMode } = useMotionPreference();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (motionMode === "reduced") {
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
      return;
    }

    const lenis = new Lenis({
      duration: 0.85,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      touchMultiplier: 1.4,
      wheelMultiplier: 1.05,
      infinite: false,
      smoothWheel: true,
      syncTouch: false,
    });

    document.documentElement.classList.add("lenis", "lenis-smooth");
    lenisRef.current = lenis;

    let rafId = 0;
    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    // Smooth-scroll all in-page anchor links (#features, #how-it-works, #download, #lead-form)
    const handleAnchorClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;

      const hash = anchor.getAttribute("href");
      if (!hash || hash === "#") return;

      const section = document.querySelector(hash) as HTMLElement | null;
      if (section) {
        e.preventDefault();
        requestAnimationFrame(() => {
          const scrollOffset =
            hash === "#how-it-works" ? Math.round(window.innerHeight * 0.65) : -72;
          lenis.scrollTo(section, { offset: scrollOffset, duration: 0.95 });
        });
      }
    };

    document.addEventListener("click", handleAnchorClick);

    return () => {
      document.removeEventListener("click", handleAnchorClick);
      cancelAnimationFrame(rafId);
      document.documentElement.classList.remove("lenis", "lenis-smooth");
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [motionMode]);

  return <>{children}</>;
}
