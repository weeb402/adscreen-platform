"use client";

import React, { useRef, useState } from "react";
import { MoveHorizontal } from "lucide-react";
import {
  motion,
  useMotionValue,
  useScroll,
  useTransform,
  useMotionValueEvent,
} from "motion/react";
import { useMotionPreference } from "@/context/MotionContext";

export function ScreenWipeSection() {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";
  const containerRef = useRef<HTMLDivElement>(null);

  const isDraggingRef = useRef(false);
  const manualHoldRef = useRef<{ active: boolean; scrollAnchor: number }>({
    active: false,
    scrollAnchor: 0,
  });
  const [sliderValue, setSliderValue] = useState(52);
  const wipeFraction = useMotionValue(isReduced ? 0.52 : 0.22);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 0.85", "end 0.15"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (isReduced || isDraggingRef.current) return;

    if (manualHoldRef.current.active) {
      if (Math.abs(latest - manualHoldRef.current.scrollAnchor) < 0.025) {
        return;
      }
      manualHoldRef.current.active = false;
    }

    const mapped = 0.18 + Math.min(1, Math.max(0, latest)) * 0.66;
    wipeFraction.set(mapped);
    setSliderValue(Math.round(mapped * 100));
  });

  const outerX = useTransform(wipeFraction, (v) => `${(v - 1) * 100}%`);
  const innerX = useTransform(wipeFraction, (v) => `${(1 - v) * 100}%`);
  const lineX = useTransform(wipeFraction, (v) => `${v * 100}%`);

  function updateFromClientX(clientX: number) {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clamped = Math.min(0.94, Math.max(0.06, (clientX - rect.left) / rect.width));
    manualHoldRef.current = {
      active: true,
      scrollAnchor: scrollYProgress.get(),
    };
    wipeFraction.set(clamped);
    setSliderValue(Math.round(clamped * 100));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    isDraggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    updateFromClientX(e.clientX);
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    manualHoldRef.current = {
      active: true,
      scrollAnchor: scrollYProgress.get(),
    };
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    let next = sliderValue;
    if (e.key === "ArrowLeft") next = Math.max(6, sliderValue - 4);
    else if (e.key === "ArrowRight") next = Math.min(94, sliderValue + 4);
    else if (e.key === "Home") next = 6;
    else if (e.key === "End") next = 94;
    else return;

    e.preventDefault();
    manualHoldRef.current = {
      active: true,
      scrollAnchor: scrollYProgress.get(),
    };
    setSliderValue(next);
    wipeFraction.set(next / 100);
  }

  return (
    <section
      aria-labelledby="wipe-heading"
      className="bg-paper text-ink py-6 lg:py-[44px] border-t border-ink/10"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-block text-[12px] font-medium uppercase tracking-[0.18em] text-red mb-2">
            Panel Contrast &amp; Bezel Join
          </span>
          <h2
            id="wipe-heading"
            className="font-body font-medium uppercase tracking-[-0.025em] text-2xl sm:text-3xl lg:text-4xl text-ink"
          >
            Standby glass to full brightness
          </h2>
        </div>
      </div>

      {/* Full-bleed interactive wipe stage */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="relative w-full h-[52vw] min-h-[240px] max-h-[500px] overflow-hidden select-none cursor-ew-resize bg-ink touch-pan-y"
      >
        {/* Base Layer: Screen Off state (using dark neutral glass overlay mapped strictly to 3x3 screen polygon) */}
        <div className="absolute inset-0">
          <img
            src="/catalogue/dsh-video-wall.webp"
            alt="Digital Signage Hub 3x3 Video Wall powered off"
            width={1344}
            height={756}
            loading="lazy"
            className="w-full h-full object-cover block"
          />

          <svg
            viewBox="0 0 1344 756"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            <defs>
              <linearGradient id="vw-off-glass" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#09090B" stopOpacity="0.96" />
                <stop offset="55%" stopColor="#141518" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#0B0B0D" stopOpacity="0.96" />
              </linearGradient>
              <clipPath id="vw-array-clip">
                <polygon points="419,208 952,98 952,592 419,528" />
              </clipPath>
            </defs>

            <g clipPath="url(#vw-array-clip)">
              <rect width="1344" height="756" fill="url(#vw-off-glass)" />
              {/* Subtle 3x3 modular seam hairlines visible when screen is powered off */}
              <line x1="596" y1="100" x2="596" y2="620" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
              <line x1="774" y1="100" x2="774" y2="620" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
              <line x1="400" y1="315" x2="970" y2="263" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
              <line x1="400" y1="421" x2="970" y2="427" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
            </g>
          </svg>
        </div>

        {/* Revealed Layer: Screen On full-brightness playback clipped via pure GPU translateX pair */}
        <motion.div
          style={{ x: outerX }}
          className="absolute inset-0 overflow-hidden will-change-transform pointer-events-none"
        >
          <motion.div
            style={{ x: innerX }}
            className="w-full h-full will-change-transform"
          >
            <img
              src="/catalogue/dsh-video-wall.webp"
              alt="Digital Signage Hub 3x3 Video Wall powered on"
              width={1344}
              height={756}
              loading="lazy"
              className="w-full h-full object-cover block"
            />
          </motion.div>
        </motion.div>

        {/* Quiet Corner State Labels */}
        <span className="pointer-events-none absolute top-4 left-4 sm:top-6 sm:left-8 z-20 px-3 py-1 rounded-full bg-ink/85 text-white text-[11px] font-medium uppercase tracking-[0.16em]">
          Screen On
        </span>
        <span className="pointer-events-none absolute top-4 right-4 sm:top-6 sm:right-8 z-20 px-3 py-1 rounded-full bg-paper/90 text-ink text-[11px] font-medium uppercase tracking-[0.16em]">
          Screen Off
        </span>

        {/* Thin vertical wipe line + accessible slider thumb (GPU transform only) */}
        <motion.div
          style={{ x: lineX }}
          className="pointer-events-none absolute inset-0 z-30 will-change-transform"
        >
          <div
            role="slider"
            tabIndex={0}
            aria-label="Compare screen on and screen off states"
            aria-valuemin={6}
            aria-valuemax={94}
            aria-valuenow={sliderValue}
            onKeyDown={handleKeyDown}
            className="pointer-events-auto absolute inset-y-0 left-0 -translate-x-1/2 flex items-center justify-center focus-visible:outline-none group px-3"
          >
            <div className="w-[1.5px] h-full bg-white shadow-sm" />
            <div className="absolute w-9 h-9 rounded-full bg-paper text-ink border border-ink/20 flex items-center justify-center group-focus-visible:ring-2 group-focus-visible:ring-red">
              <MoveHorizontal className="w-4 h-4" />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
