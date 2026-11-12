"use client";

import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { content } from "@/content/site";
import { VideoPlayer } from "./VideoPlayer";
import { useMotionPreference } from "@/context/MotionContext";
import { lerpRange } from "@/lib/motion";

export function HeroSection() {
  const containerRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";

  // Direct scroll-scrub for the below-the-fold tilted media card
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  // On scroll: card lifts up, straightens from -3.5deg -> 0deg, and scales 0.92 -> 1
  const cardScale = useTransform(scrollYProgress, (v) =>
    isReduced ? 1 : lerpRange(v, 0, 0.45, 0.92, 1)
  );
  const cardRotate = useTransform(scrollYProgress, (v) =>
    isReduced ? 0 : lerpRange(v, 0, 0.45, -3.5, 0)
  );
  const cardY = useTransform(scrollYProgress, (v) =>
    isReduced ? 0 : lerpRange(v, 0, 0.45, 44, 0)
  );

  const headlineLines = ["TURN ANY", "SCREEN INTO", "AN AD SCREEN"];
  const video = content.hero.video;

  return (
    <section
      ref={containerRef}
      className="relative pt-28 pb-20 md:pt-36 md:pb-28 overflow-hidden bg-white"
    >
      <div className="w-full max-w-[94vw] mx-auto px-4 sm:px-6 lg:px-8">
        {/* 1. Hero Text Header: Staggered Line Mask Reveal, Sub-line, and Single Pill CTA */}
        <div className="max-w-5xl mx-auto text-center flex flex-col items-center">
          <h1 className="font-headline font-black text-red uppercase tracking-tight text-[clamp(2.75rem,8.5vw,9.5rem)] leading-[0.92] select-none">
            {headlineLines.map((line, idx) => (
              <span key={idx} className="block overflow-hidden pb-1">
                <motion.span
                  initial={isReduced ? false : { y: "105%" }}
                  animate={{ y: 0 }}
                  transition={{
                    duration: 0.8,
                    ease: [0.22, 1, 0.36, 1],
                    delay: isReduced ? 0 : idx * 0.08,
                  }}
                  className="block will-change-transform"
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>

          <motion.p
            initial={isReduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: isReduced ? 0 : 0.3,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-6 md:mt-8 text-neutral-800 font-sans text-[clamp(1.1rem,1.8vw,1.75rem)] leading-snug max-w-2xl text-center"
          >
            {content.hero.subhead}
          </motion.p>

          <motion.div
            initial={isReduced ? false : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{
              duration: 0.5,
              delay: isReduced ? 0 : 0.45,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-8 md:mt-10"
          >
            <a
              href={content.hero.ctaPrimary.href}
              className="inline-flex items-center justify-center min-h-[52px] px-10 py-3.5 rounded-full font-bold text-base md:text-lg bg-red text-white hover:bg-red-dark transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.03] active:scale-[0.98] focus:outline-none focus:ring-4 focus:ring-red/30"
            >
              {content.hero.ctaPrimary.label}
            </a>
          </motion.div>
        </div>

        {/* 2. Below-The-Fold Media Card Stack: Rotated (-3.5deg), Soft Shadow, Straightens & Scales on Scroll */}
        <div ref={cardRef} className="mt-14 md:mt-20 max-w-5xl mx-auto">
          <motion.div
            style={{
              scale: cardScale,
              rotateZ: cardRotate,
              y: cardY,
              transformOrigin: "center center",
            }}
            initial={isReduced ? false : { opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: isReduced ? 0 : 0.4 }}
            className="relative overflow-hidden rounded-2xl md:rounded-3xl shadow-2xl border border-neutral-200/90 bg-black will-change-transform transform-gpu"
          >
            <VideoPlayer
              srcMp4={video.srcMp4}
              srcWebm={video.srcWebm}
              poster={video.poster}
              alt="AdScreen Digital Standee Player displaying promotional ad"
              aspectRatio="16/9"
              priority={true}
              className="w-full"
            />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
