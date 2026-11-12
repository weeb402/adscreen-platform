"use client";

import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { MonitorCheck, UploadCloud, ShieldCheck } from "lucide-react";
import { content } from "@/content/site";
import { VideoPlayer } from "./VideoPlayer";
import { useMotionPreference } from "@/context/MotionContext";
import { lerpRange } from "@/lib/motion";

const workflowSteps = [
  {
    step: "01",
    title: "Pair Screen",
    description: "Connect Windows or Android displays using a single-use 8-char code.",
    icon: MonitorCheck,
  },
  {
    step: "02",
    title: "Upload Ads",
    description: "Drop original-quality images & videos with custom slide durations.",
    icon: UploadCloud,
  },
  {
    step: "03",
    title: "Lock & Play",
    description: "Start kiosk lock mode or pause/stop screens remotely in real time.",
    icon: ShieldCheck,
  },
];

export function FullBleedSection() {
  const { headline, cardBody, video } = content.fullBleed;
  const sectionRef = useRef<HTMLElement>(null);
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";

  // Direct scroll-scrubbed sticky showcase (function transform bypasses motion v12 WAAPI ScrollTimeline bug)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  // 1. Billboard scene starts slightly inset and expands to full bleed (0 -> 0.35)
  const mediaScale = useTransform(scrollYProgress, (v) =>
    isReduced ? 1 : lerpRange(v, 0, 0.35, 0.92, 1)
  );

  // 2. Red card + 3-step workflow glides UP cleanly on the bottom-right so left highway billboard stays clearly visible
  const panelY = useTransform(scrollYProgress, (v) =>
    isReduced ? "0%" : `${lerpRange(v, 0.18, 0.62, 115, 0)}%`
  );
  const panelOpacity = useTransform(scrollYProgress, (v) =>
    isReduced ? 1 : lerpRange(v, 0.18, 0.42, 0, 1)
  );

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      className="relative w-full h-[200vh] bg-black"
    >
      {/* Pure sticky pinned viewport (no conflicting `relative` class) */}
      <div className="sticky top-0 h-screen w-full overflow-hidden flex items-end">
        {/* Expanding Full-Bleed Billboard Video Background */}
        <motion.div
          style={{
            scale: mediaScale,
            transformOrigin: "center center",
          }}
          className="absolute inset-0 w-full h-full overflow-hidden will-change-transform transform-gpu"
        >
          <VideoPlayer
            srcMp4={video.srcMp4}
            srcWebm={video.srcWebm}
            poster={video.poster}
            alt="Commercial illuminated highway electronic billboard display"
            aspectRatio="auto"
            className="w-full h-full rounded-none"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/20 pointer-events-none" />
        </motion.div>

        {/* Scroll-Scrubbed Sliding Red Panel + 3 Workflow Steps (aligned right on desktop so billboard remains clear on left) */}
        <div className="relative z-20 w-full max-w-[94vw] mx-auto px-4 sm:px-6 lg:px-8 pb-8 md:pb-12 flex justify-center lg:justify-end pointer-events-none">
          <motion.div
            style={{
              y: panelY,
              opacity: panelOpacity,
            }}
            className="pointer-events-auto bg-red text-white rounded-3xl p-6 sm:p-8 md:p-10 max-w-2xl w-full shadow-2xl will-change-transform transform-gpu border border-white/15 space-y-6"
          >
            <div>
              <span className="inline-block text-xs font-bold uppercase tracking-widest text-white/85 mb-2">
                How It Works &bull; Centralized Control
              </span>
              <h2 className="font-headline font-black uppercase text-2xl sm:text-3xl lg:text-4xl leading-[0.98] tracking-tight">
                {headline}
              </h2>
              <p className="mt-3 text-white/95 text-xs sm:text-sm md:text-base font-normal leading-relaxed">
                {cardBody}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-white/20">
              {workflowSteps.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="bg-black/30 border border-white/15 rounded-2xl p-3.5"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Icon className="w-4 h-4 text-white" />
                      <span className="font-headline font-black text-xs text-white/60">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="font-headline font-bold uppercase text-xs tracking-wide text-white mb-1">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-white/85 leading-snug">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
