"use client";

import React, { useEffect, useState } from "react";
import { ArrowDownRight } from "lucide-react";
import { motion, useMotionValue, useSpring } from "motion/react";
import { CATALOGUE_CATEGORIES, CATALOGUE_PRODUCTS } from "@/data/products";
import { useMotionPreference } from "@/context/MotionContext";
import { CATALOGUE_EASE } from "@/lib/motion";

interface TiltTileProps {
  title: string;
  description: string;
  image: string;
  anchorId: string;
  modelCount: number;
  className?: string;
  imgWidth: number;
  imgHeight: number;
  index: number;
}

function TiltCategoryTile({
  title,
  description,
  image,
  anchorId,
  modelCount,
  className = "",
  imgWidth,
  imgHeight,
  index,
}: TiltTileProps) {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";
  const [finePointer, setFinePointer] = useState(false);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 220, damping: 24, mass: 0.5 });
  const rotateY = useSpring(rawRotateY, { stiffness: 220, damping: 24, mass: 0.5 });

  useEffect(() => {
    const mq = window.matchMedia("(pointer: fine)");
    setFinePointer(mq.matches);
    const onChange = () => setFinePointer(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function handlePointerMove(e: React.PointerEvent<HTMLAnchorElement>) {
    if (!finePointer || isReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(nx * 7);
    rawRotateX.set(-ny * 7);
  }

  function handlePointerLeave() {
    rawRotateX.set(0);
    rawRotateY.set(0);
  }

  return (
    <motion.a
      href={`#${anchorId}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      initial={isReduced ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        duration: isReduced ? 0 : 0.6,
        delay: isReduced ? 0 : index * 0.08,
        ease: CATALOGUE_EASE,
      }}
      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-mist p-8 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${className}`}
    >
      {/* Top meta row */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <p className="text-[14px] text-ink/75 max-w-[30ch] leading-snug">
          {description}
        </p>
        <span className="text-[12px] font-medium uppercase tracking-[0.14em] text-ink/65 whitespace-nowrap tabular-nums">
          {modelCount} {modelCount === 1 ? "model" : "models"}
        </span>
      </div>

      {/* Product centred vertically occupying ~72% of tile height with generous top/bottom safe zones */}
      <div
        className="pointer-events-none absolute inset-x-8 top-[68px] bottom-[68px] flex items-center justify-center"
        style={{ perspective: 900 }}
      >
        <motion.div
          style={finePointer && !isReduced ? { rotateX, rotateY } : undefined}
          className="h-full w-full flex items-center justify-center will-change-transform"
        >
          <img
            src={image}
            alt={`${title} commercial hardware`}
            width={imgWidth}
            height={imgHeight}
            loading="lazy"
            className="h-[92%] w-auto max-w-full object-contain select-none rounded-lg transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        </motion.div>
      </div>

      {/* Pinned pill button strictly bottom-left inside tile */}
      <div className="relative z-10 mt-auto flex items-center justify-start">
        <span className="inline-flex items-center gap-2 rounded-full bg-paper text-ink px-5 py-2.5 text-[13px] font-medium uppercase tracking-[0.1em] border border-ink/15 transition-colors duration-200 group-hover:bg-ink group-hover:text-white">
          <span>{title}</span>
          <ArrowDownRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
        </span>
      </div>
    </motion.a>
  );
}

export function CategoryTiles() {
  const standeeCount = CATALOGUE_PRODUCTS.filter((p) => p.category === "standees").length;
  const kioskCount = CATALOGUE_PRODUCTS.filter((p) => p.category === "kiosks").length;
  const wallCount = CATALOGUE_PRODUCTS.filter((p) => p.category === "video-walls").length;

  const [standeesCat, kiosksCat, wallsCat] = CATALOGUE_CATEGORIES;

  return (
    <section
      aria-labelledby="categories-heading"
      className="bg-paper text-ink py-6 md:py-[44px]"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <span className="inline-block text-[12px] font-medium uppercase tracking-[0.18em] text-red mb-2.5">
              Hardware Groups
            </span>
            <h2
              id="categories-heading"
              className="font-body font-medium uppercase tracking-[-0.025em] text-2xl sm:text-3xl lg:text-4xl text-ink"
            >
              Browse by installation format
            </h2>
          </div>
        </div>

        {/* 12-col asymmetric grid: 7 cols large tile left, 5 cols stacked right, 24px gutters */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <TiltCategoryTile
            index={0}
            title={standeesCat.label}
            description={standeesCat.description}
            image={standeesCat.image}
            anchorId={standeesCat.anchorId}
            modelCount={standeeCount}
            imgWidth={1728}
            imgHeight={2304}
            className="lg:col-span-7 h-[300px] sm:h-[420px] lg:h-[584px]"
          />

          <div className="lg:col-span-5 grid grid-cols-1 gap-6">
            <TiltCategoryTile
              index={1}
              title={kiosksCat.label}
              description={kiosksCat.description}
              image={kiosksCat.image}
              anchorId={kiosksCat.anchorId}
              modelCount={kioskCount}
              imgWidth={1728}
              imgHeight={2304}
              className="h-[250px] sm:h-[300px] lg:h-[280px]"
            />

            <TiltCategoryTile
              index={2}
              title={wallsCat.label}
              description={wallsCat.description}
              image={wallsCat.image}
              anchorId={wallsCat.anchorId}
              modelCount={wallCount}
              imgWidth={2688}
              imgHeight={1512}
              className="h-[250px] sm:h-[300px] lg:h-[280px]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
