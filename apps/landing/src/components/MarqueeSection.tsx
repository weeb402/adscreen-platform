"use client";

import React, { useRef, useState, useEffect } from "react";
import { content } from "@/content/site";
import { useMotionPreference } from "@/context/MotionContext";

export function MarqueeSection() {
  const { text, scatterWords } = content.marquee;
  const marqueeContainerRef = useRef<HTMLDivElement>(null);
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";

  const [isInView, setIsInView] = useState(true);

  useEffect(() => {
    const el = marqueeContainerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const shouldPlay = !isReduced && isInView;

  // Split words for the two opposing rows
  const row1Words = ["RETAIL", "CAFE", "SHOWROOM", "STANDBY", "OFFLINE", "KIOSK", "PLAYLIST", "DIRECT"];
  const row2Words = ["STANDBY", "DIRECT", "RETAIL", "OFFLINE", "CAFE", "KIOSK", "SHOWROOM", "PLAYLIST"];

  return (
    <section
      id="marquee"
      ref={marqueeContainerRef}
      className="py-16 md:py-28 bg-white overflow-hidden border-t border-b border-neutral-100 select-none"
    >
      <div className="relative w-full space-y-4 md:space-y-6">
        
        {/* ROW 1: Moves Left */}
        <div className="relative w-full overflow-hidden whitespace-nowrap group">
          <div
            className="inline-flex w-max animate-marquee"
            style={{
              animationPlayState: shouldPlay ? "running" : "paused",
              animationDuration: "28s",
            }}
          >
            {/* Copy 1 */}
            <div className="flex items-center shrink-0">
              {row1Words.map((word, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center font-headline font-black uppercase text-[clamp(2.75rem,7vw,6.5rem)] tracking-tight leading-none text-black mx-4 md:mx-6 hover:text-red transition-colors"
                >
                  <span>{word}</span>
                  <span className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 rounded-full bg-red ml-8 md:ml-12 shrink-0" />
                </span>
              ))}
            </div>
            {/* Copy 2 (identical for seamless -50% loop) */}
            <div className="flex items-center shrink-0">
              {row1Words.map((word, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center font-headline font-black uppercase text-[clamp(2.75rem,7vw,6.5rem)] tracking-tight leading-none text-black mx-4 md:mx-6 hover:text-red transition-colors"
                >
                  <span>{word}</span>
                  <span className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 rounded-full bg-red ml-8 md:ml-12 shrink-0" />
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ROW 2: Moves Right (Opposite Direction) */}
        <div className="relative w-full overflow-hidden whitespace-nowrap group">
          <div
            className="inline-flex w-max animate-marquee-reverse"
            style={{
              animationPlayState: shouldPlay ? "running" : "paused",
              animationDuration: "32s",
            }}
          >
            {/* Copy 1 */}
            <div className="flex items-center shrink-0">
              {row2Words.map((word, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center font-headline font-black uppercase text-[clamp(2.75rem,7vw,6.5rem)] tracking-tight leading-none text-red mx-4 md:mx-6 hover:text-black transition-colors"
                >
                  <span>{word}</span>
                  <span className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 rounded-full bg-black ml-8 md:ml-12 shrink-0" />
                </span>
              ))}
            </div>
            {/* Copy 2 (identical for seamless loop) */}
            <div className="flex items-center shrink-0">
              {row2Words.map((word, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center font-headline font-black uppercase text-[clamp(2.75rem,7vw,6.5rem)] tracking-tight leading-none text-red mx-4 md:mx-6 hover:text-black transition-colors"
                >
                  <span>{word}</span>
                  <span className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 rounded-full bg-black ml-8 md:ml-12 shrink-0" />
                </span>
              ))}
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
