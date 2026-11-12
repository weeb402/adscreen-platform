"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, useInView } from "motion/react";
import { content } from "@/content/site";
import { useMotionPreference } from "@/context/MotionContext";

interface StatItemProps {
  stat: string;
  label: string;
  index: number;
}

function StatCountItem({ stat, label, index }: StatItemProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.3 });
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";

  // Parse numeric target and suffix
  // e.g. "100%" -> num 100, suffix "%"
  // e.g. "15m" -> num 15, suffix "m"
  // e.g. "1-click" -> num 1, suffix "\u2011click"
  const match = stat.match(/^(\d+)(.*)$/);
  const targetNum = match ? parseInt(match[1], 10) : 0;
  const rawSuffix = match ? match[2] : "";
  const suffix = rawSuffix.replace("-", "\u2011"); // Ensure non-breaking hyphen

  const [currentVal, setCurrentVal] = useState(isReduced ? targetNum : 0);

  useEffect(() => {
    if (!isInView || isReduced) {
      if (isReduced) setCurrentVal(targetNum);
      return;
    }

    const durationMs = 1200;
    const startTime = performance.now();

    function step(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Ease out cubic
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const val = Math.round(easeProgress * targetNum);
      setCurrentVal(val);

      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  }, [isInView, isReduced, targetNum]);

  return (
    <motion.div
      ref={ref}
      initial={isReduced ? false : { opacity: 0, y: 24 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{
        duration: 0.8,
        delay: isReduced ? 0 : index * 0.15,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="flex flex-col items-center text-center py-6 md:py-8"
    >
      <div
        className="font-headline font-black text-red text-[clamp(2.75rem,4.5vw,5.25rem)] leading-none tracking-tight select-none whitespace-nowrap"
        style={{ whiteSpace: "nowrap" }}
      >
        <span>{isReduced ? targetNum : currentVal}</span>
        <span className="font-headline font-black">{suffix}</span>
      </div>
      <p className="mt-4 text-neutral-600 font-sans text-sm md:text-base lg:text-lg max-w-xs leading-snug font-medium">
        {label}
      </p>
    </motion.div>
  );
}

export function FactsSection() {
  const { title, subtitle, items } = content.facts;

  return (
    <section id="stats" className="py-24 md:py-36 bg-white overflow-hidden border-t border-neutral-100">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Centered Title & Subtitle */}
        <div className="text-center max-w-3xl mx-auto mb-16 md:mb-24">
          <h2
            className="font-headline font-black text-red uppercase text-3xl md:text-5xl lg:text-6xl tracking-tight leading-tight select-none"
            style={{ textWrap: "balance" }}
          >
            {title}
          </h2>
          <p className="mt-4 text-neutral-700 text-base md:text-xl font-normal max-w-xl mx-auto">
            {subtitle}
          </p>
        </div>

        {/* 3 Stats: Centered, Equal Sizes across all stats, One big number per row on mobile */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12 items-start justify-items-center">
          {items.map((item, index) => (
            <StatCountItem
              key={index}
              stat={item.stat}
              label={item.label}
              index={index}
            />
          ))}
        </div>

      </div>
    </section>
  );
}
