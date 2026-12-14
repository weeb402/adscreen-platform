"use client";

import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { CATALOGUE_PRODUCTS } from "@/data/products";
import { useMotionPreference } from "@/context/MotionContext";

export function CatalogueHero() {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";
  const heroProduct = CATALOGUE_PRODUCTS[0];

  const sectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });

  const standeeScale = useTransform(scrollYProgress, [0, 1], [1, 1.07]);
  const standeeY = useTransform(scrollYProgress, [0, 1], [0, -28]);
  const headlineOpacity = useTransform(scrollYProgress, [0, 0.72, 1], [1, 0.92, 0.4]);

  return (
    <section
      id="hero"
      ref={sectionRef}
      aria-label="Digital Signage Hub Overview"
      className="relative z-20 bg-ink overflow-hidden h-[100svh] min-h-[700px] max-h-[920px]"
    >
      <div className="relative h-full flex flex-col lg:flex-row lg:items-center">
        {/* Right-bleed standee contained inside the hero frame with soft dark floor fade */}
        <motion.div
          style={
            isReduced
              ? undefined
              : { scale: standeeScale, y: standeeY }
          }
          className="pointer-events-none order-2 lg:order-none relative lg:absolute mt-auto lg:mt-0 lg:inset-y-0 right-0 w-full lg:w-[48%] xl:w-[50%] h-[48vh] min-h-[320px] lg:h-full z-20 will-change-transform origin-bottom-right"
        >
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              maskImage:
                "linear-gradient(to right, transparent 0%, black 22%, black 100%)",
              WebkitMaskImage:
                "linear-gradient(to right, transparent 0%, black 22%, black 100%)",
            }}
          >
            <img
              src={heroProduct.heroImage}
              alt="Digital Signage Hub AI Virtual Try-On Standee in showroom"
              width={1728}
              height={2304}
              fetchPriority="high"
              className="w-full h-full object-cover object-top block select-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-ink via-ink/60 to-transparent"
            />
          </div>
        </motion.div>

        {/* Left text column */}
        <div className="order-1 lg:order-none relative z-30 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-6 lg:py-24 pointer-events-none">
          <motion.div
            style={isReduced ? undefined : { opacity: headlineOpacity }}
            className="w-full lg:max-w-[54%] pointer-events-auto"
          >
            <h1 className="font-body font-medium uppercase tracking-[-0.02em] text-white text-[clamp(36px,4.2vw,72px)] leading-[1.03]">
              Digital signage and AI try-on, made for Jaipur showrooms
            </h1>

            <p className="mt-6 text-base md:text-[17px] text-neutral-300 max-w-md leading-[1.6]">
              Commercial floor totems, easel displays, video walls, and check-in kiosks stocked and serviced across Jaipur.
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
