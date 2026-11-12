"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type MotionMode = "full" | "reduced";
export type MotionSource = "url" | "toggle" | "os";

interface MotionContextType {
  motionMode: MotionMode;
  source: MotionSource;
  toggleMotion: () => void;
  debug: boolean;
}

const MotionContext = createContext<MotionContextType>({
  motionMode: "full",
  source: "os",
  toggleMotion: () => {},
  debug: false,
});

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [motionMode, setMotionMode] = useState<MotionMode>("full");
  const [source, setSource] = useState<MotionSource>("os");
  const [debug, setDebug] = useState(false);

  useEffect(() => {
    // Check URL parameters
    const params = new URLSearchParams(window.location.search);
    const urlMotion = params.get("motion");
    const isDebug = params.get("debug") === "1";
    setDebug(isDebug);

    if (urlMotion === "full" || urlMotion === "reduced") {
      setMotionMode(urlMotion);
      setSource("url");
      document.documentElement.setAttribute("data-motion", urlMotion);
      return;
    }

    // Check localStorage toggle
    try {
      const stored = localStorage.getItem("adscreen_motion");
      if (stored === "full" || stored === "reduced") {
        setMotionMode(stored);
        setSource("toggle");
        document.documentElement.setAttribute("data-motion", stored);
        return;
      }
    } catch {
      // localStorage unavailable (e.g. sandboxed iframe or private mode)
    }

    // Fallback to OS preference
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const initialMode: MotionMode = mediaQuery.matches ? "reduced" : "full";
    setMotionMode(initialMode);
    setSource("os");
    document.documentElement.setAttribute("data-motion", initialMode);

    const handler = (e: MediaQueryListEvent) => {
      // Only update if user hasn't explicitly set localStorage or url
      try {
        if (!localStorage.getItem("adscreen_motion")) {
          const newMode: MotionMode = e.matches ? "reduced" : "full";
          setMotionMode(newMode);
          setSource("os");
          document.documentElement.setAttribute("data-motion", newMode);
        }
      } catch {
        const newMode: MotionMode = e.matches ? "reduced" : "full";
        setMotionMode(newMode);
        setSource("os");
        document.documentElement.setAttribute("data-motion", newMode);
      }
    };

    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);

  const toggleMotion = () => {
    const nextMode: MotionMode = motionMode === "full" ? "reduced" : "full";
    setMotionMode(nextMode);
    setSource("toggle");
    document.documentElement.setAttribute("data-motion", nextMode);
    try {
      localStorage.setItem("adscreen_motion", nextMode);
    } catch {
      // Ignore localStorage errors
    }
  };

  return (
    <MotionContext.Provider value={{ motionMode, source, toggleMotion, debug }}>
      {children}
      {debug && (
        <div
          id="motion-debug-chip"
          className="fixed bottom-4 left-4 z-50 bg-black/90 text-white font-mono text-xs px-3 py-2 rounded-lg shadow-xl border border-white/20 flex items-center gap-2"
        >
          <span>
            motion: <strong>{motionMode}</strong> ({source})
          </span>
          <button
            type="button"
            onClick={toggleMotion}
            className="px-2 py-0.5 rounded bg-red text-white text-[11px] font-bold hover:bg-red-dark"
          >
            Toggle
          </button>
        </div>
      )}
    </MotionContext.Provider>
  );
}

export function useMotionPreference() {
  return useContext(MotionContext);
}
