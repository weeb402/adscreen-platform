"use client";

import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { content } from "@/content/site";
import { VideoPlayer } from "./VideoPlayer";
import { useMotionPreference } from "@/context/MotionContext";

interface ScrollCardProps {
  item: {
    id: string;
    caption: string;
    srcMp4: string;
    srcWebm: string;
    poster: string;
  };
  index: number;
}

function FeatureCardItem({ item, index }: ScrollCardProps) {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";
  const initialRotate = (index % 2 === 0 ? -1 : 1) * 2.5;
  const isMediaLeft = index % 2 === 0;

  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    setIsDesktop(mql.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  // Signature opposing slide-in + tilt straighten entrance
  const mediaInitial = isReduced
    ? false
    : isDesktop
    ? { opacity: 0, x: isMediaLeft ? -48 : 48, y: 0, rotateZ: initialRotate }
    : { opacity: 0, y: 36, x: 0, rotateZ: initialRotate };

  const mediaAnimate = { opacity: 1, x: 0, y: 0, rotateZ: 0 };

  const textInitial = isReduced
    ? false
    : isDesktop
    ? { opacity: 0, x: isMediaLeft ? 48 : -48, y: 0 }
    : { opacity: 0, y: 24, x: 0 };

  const textAnimate = { opacity: 1, x: 0, y: 0 };

  return (
    <div className="py-12 md:py-20 lg:py-28 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 md:gap-12 lg:gap-16 xl:gap-20">
        {/* Media Card (alternating left/right on desktop) */}
        <div className={`w-full lg:col-span-7 ${isMediaLeft ? "lg:order-1" : "lg:order-2"}`}>
          <motion.div
            initial={mediaInitial}
            whileInView={mediaAnimate}
            viewport={{ once: true, amount: "some" }}
            transition={{
              duration: 0.75,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative overflow-hidden rounded-2xl md:rounded-3xl shadow-2xl border border-neutral-200/90 bg-black will-change-transform transform-gpu"
          >
            <VideoPlayer
              srcMp4={item.srcMp4}
              srcWebm={item.srcWebm}
              poster={item.poster}
              alt={item.caption}
              aspectRatio="16/9"
              className="w-full"
            />
          </motion.div>
        </div>

        {/* Text Block (opposite side) */}
        <div className={`w-full lg:col-span-5 ${isMediaLeft ? "lg:order-2" : "lg:order-1"}`}>
          <motion.div
            initial={textInitial}
            whileInView={textAnimate}
            viewport={{ once: true, amount: "some" }}
            transition={{
              duration: 0.65,
              delay: isReduced ? 0 : 0.12,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="flex flex-col justify-center max-w-xl will-change-transform"
          >
            <span className="inline-block text-xs md:text-sm font-bold uppercase tracking-widest text-red">
              Feature 0{index + 1}
            </span>
            <h2
              className="mt-3 md:mt-4 font-headline font-black text-ink uppercase text-[clamp(1.75rem,3.2vw,3.25rem)] leading-[0.98] tracking-tight"
              style={{ overflowWrap: "break-word" }}
            >
              {item.caption}
            </h2>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

export function ScrollStackSection() {
  const { videos } = content.scrollStack;

  return (
    <section id="features" className="py-12 md:py-20 bg-white overflow-hidden">
      <div className="w-full max-w-[94vw] mx-auto px-4 sm:px-6 lg:px-8">
        {videos.map((item, index) => (
          <FeatureCardItem key={item.id} item={item} index={index} />
        ))}
      </div>
    </section>
  );
}
