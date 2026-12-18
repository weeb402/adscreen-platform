"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ProductItem } from "@/data/products";
import { useMotionPreference } from "@/context/MotionContext";
import { CATALOGUE_EASE } from "@/lib/motion";
import { SpecTable } from "./SpecTable";

interface ModelSectionProps {
  product: ProductItem;
  index: number;
  totalCount?: number;
  isFirstInCategory?: boolean;
  onOpenQuote: (product: ProductItem, model?: string) => void;
}

const COMPACT_SLUGS = new Set([
  "dsh-table-top",
  "dsh-self-kiosk",
  "dsh-collage-signage",
]);

const IMAGE_DIMENSIONS: Record<
  string,
  { width: number; height: number; aspectClass: string }
> = {
  "/catalogue/dsh-video-wall.webp": {
    width: 2688,
    height: 1512,
    aspectClass: "aspect-[16/9]",
  },
  "/catalogue/dsh-wall-mount.webp": {
    width: 2304,
    height: 1728,
    aspectClass: "aspect-[4/3]",
  },
  "/catalogue/dsh-table-top.webp": {
    width: 1710,
    height: 2400,
    aspectClass: "aspect-[1710/2400]",
  },
};

const DEFAULT_PORTRAIT_DIM = {
  width: 1728,
  height: 2304,
  aspectClass: "aspect-[3/4]",
};

export function ModelSection({
  product,
  index,
  totalCount = 10,
  isFirstInCategory = false,
  onOpenQuote,
}: ModelSectionProps) {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";

  const [sizeIndex, setSizeIndex] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const [showCompareTable, setShowCompareTable] = useState(false);

  const activeModel = product.models[sizeIndex] || product.models[0];
  const shortTitle = product.title.replace("Digital Signage Hub ", "");
  const indexLabel = String(index + 1).padStart(2, "0");
  const totalLabel = String(totalCount).padStart(2, "0");

  const isVideoWall = product.slug === "dsh-video-wall";
  const isCompact = COMPACT_SLUGS.has(product.slug);
  const imageOnRight = !isVideoWall && index % 2 === 1;
  const imageDims = IMAGE_DIMENSIONS[product.heroImage] ?? DEFAULT_PORTRAIT_DIM;
  const isLandscape = imageDims.width > imageDims.height;

  const primaryFeatures = product.features.slice(0, 4);
  const extraFeatures = product.features.slice(4);
  const primarySpecs = showCompareTable
    ? product.specs
    : product.specs.slice(0, 6);

  const headerBlock = (
    <div>
      <div className="flex items-center justify-between gap-4 text-[14px] md:text-[13px] font-medium uppercase tracking-[0.16em] text-ink/65">
        <span className="tabular-nums text-red">
          {indexLabel} / {totalLabel}
        </span>
        {product.badge && <span>{product.badge}</span>}
      </div>
      <div className="mt-2 mb-3.5 h-[2px] w-full bg-ink/10 overflow-hidden">
        <div
          className="h-full bg-ink origin-left"
          style={{ transform: `scaleX(${(index + 1) / totalCount})` }}
        />
      </div>

      <h2
        id={`${product.slug}-heading`}
        className="font-body font-medium uppercase tracking-[-0.025em] text-[30px] sm:text-[clamp(40px,4.2vw,64px)] leading-[1.04] text-ink"
      >
        {shortTitle}
      </h2>

      <p className="mt-2.5 text-[16px] lg:text-[17px] leading-[1.55] text-ink/80 max-w-2xl">
        {product.subtitle} {product.description}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onOpenQuote(product, activeModel)}
          className="h-11 px-6 rounded-full bg-red text-white text-[14px] md:text-[13px] font-medium uppercase tracking-[0.1em] hover:bg-[#b50002] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          Request quote
        </button>

        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          aria-expanded={showDetails}
          aria-controls={`${product.slug}-details`}
          className="h-11 px-5 rounded-full bg-mist text-ink text-[14px] md:text-[13px] font-medium uppercase tracking-[0.08em] inline-flex items-center gap-1.5 hover:bg-ink hover:text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
        >
          <span>{showDetails ? "Hide details" : "Check details"}</span>
          {showDetails ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );

  const featuresAndSpecsBlock = (
    <div className="space-y-4">
      {/* 4 key highlights in a clean 2x2 grid + expandable accordion for the rest */}
      <div>
        <div className="grid grid-cols-2 gap-x-4 sm:gap-x-6 gap-y-2.5 pt-3 border-t border-ink/10">
          {primaryFeatures.map((feat) => (
            <div key={feat.id} className="pb-2 border-b border-ink/10">
              <div className="text-[14px] sm:text-[15px] font-medium text-ink leading-snug">
                {feat.label}
              </div>
              {feat.description && (
                <div className="mt-0.5 text-[14px] text-ink/70 leading-snug hidden sm:block">
                  {feat.description}
                </div>
              )}
            </div>
          ))}
        </div>

        {extraFeatures.length > 0 && (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setShowAllFeatures((prev) => !prev)}
              aria-expanded={showAllFeatures}
              className="inline-flex items-center gap-1.5 text-[14px] md:text-[13px] font-medium text-ink/80 hover:text-red transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red rounded px-1 -ml-1"
            >
              <span>
                {showAllFeatures
                  ? "Hide extra features"
                  : `All features (+${extraFeatures.length})`}
              </span>
              {showAllFeatures ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showAllFeatures && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 pb-2.5 border-b border-ink/10">
                {extraFeatures.map((feat) => (
                  <div key={feat.id}>
                    <div className="text-[15px] font-medium text-ink">
                      {feat.label}
                    </div>
                    {feat.description && (
                      <div className="mt-0.5 text-[14px] text-ink/70 leading-snug">
                        {feat.description}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 6-row spec list */}
      <div>
        <AnimatePresence mode="wait">
          <motion.dl
            key={activeModel}
            initial={isReduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={isReduced ? undefined : { opacity: 0 }}
            transition={{ duration: isReduced ? 0 : 0.22, ease: CATALOGUE_EASE }}
            className="divide-y divide-ink/10 border-t border-b border-ink/10"
          >
            {primarySpecs.map((spec) => (
              <div
                key={spec.label}
                className="py-1.5 flex items-baseline justify-between gap-4"
              >
                <dt className="text-[14px] md:text-[13px] uppercase tracking-[0.06em] text-ink/65 shrink-0">
                  {spec.label}
                </dt>
                <dd className="text-[14px] sm:text-[15px] font-medium text-ink text-right">
                  {spec.values[activeModel] || "-"}
                </dd>
              </div>
            ))}
          </motion.dl>
        </AnimatePresence>

        {/* Action buttons row */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowCompareTable((prev) => !prev)}
            aria-expanded={showCompareTable}
            className="h-11 px-5 rounded-full bg-mist text-ink text-[14px] md:text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-ink hover:text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
          >
            <span>
              {showCompareTable ? "Hide all specs" : "Compare all sizes"}
            </span>
            {showCompareTable ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {showCompareTable && (
          <div className="mt-5">
            <SpecTable
              models={product.models}
              specs={product.specs}
              selectedIndex={sizeIndex}
              onChangeSelectedIndex={setSizeIndex}
              onSelectModel={(modelCode) => onOpenQuote(product, modelCode)}
            />
          </div>
        )}
      </div>
    </div>
  );

  const collapsibleDetails = (
    <AnimatePresence initial={false}>
      {showDetails && (
        <motion.div
          id={`${product.slug}-details`}
          initial={isReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={isReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
          transition={{ duration: isReduced ? 0 : 0.25, ease: CATALOGUE_EASE }}
          className="pt-2"
        >
          {featuresAndSpecsBlock}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <section
      id={product.slug}
      aria-labelledby={`${product.slug}-heading`}
      className="relative bg-paper text-ink py-7 lg:py-[40px] border-t border-ink/10 scroll-mt-16"
    >
      {isFirstInCategory && (
        <div
          id={`group-${product.category}`}
          className="scroll-mt-20 pointer-events-none"
          aria-hidden="true"
        />
      )}

      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {isVideoWall ? (
          /* Layout 2: Full-bleed wide image band for Video Wall above compact details */
          <div className="space-y-6 max-w-[920px] mx-auto">
            <div className="relative w-full aspect-[16/9] rounded-2xl bg-mist overflow-hidden">
              <span className="absolute top-4 left-4 z-10 px-3 py-1 rounded-full bg-paper border border-ink/10 text-xs font-medium text-ink shadow-xs">
                {activeModel}
              </span>
              <img
                src={product.heroImage}
                alt={`${product.title} (${activeModel})`}
                width={imageDims.width}
                height={imageDims.height}
                loading="lazy"
                className="h-full w-full object-cover select-none"
              />
            </div>

            <div className="space-y-4">
              {headerBlock}
              {collapsibleDetails}
            </div>
          </div>
        ) : (
          /* Layout 1 (Alternating Sticky) & Layout 3 (Compact Horizontal for Kiosk/Counter units) */
          <div
            className={`grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 ${
              showDetails ? "items-start" : "items-start lg:items-center"
            }`}
          >
            <div
              className={`lg:col-span-5 ${
                imageOnRight ? "lg:order-2" : "lg:order-1"
              } ${isCompact || !showDetails ? "" : "lg:sticky lg:top-20"}`}
            >
              <div
                className={`relative w-full ${imageDims.aspectClass} ${
                  isLandscape
                    ? "max-w-[540px]"
                    : isCompact
                      ? "max-w-[440px]"
                      : "max-w-[470px]"
                } mx-auto rounded-2xl bg-mist overflow-hidden`}
              >
                <span className="absolute top-4 left-4 z-10 px-3 py-1 rounded-full bg-paper border border-ink/10 text-xs font-medium text-ink shadow-xs">
                  {activeModel}
                </span>

                <motion.div
                  initial={isReduced ? false : { opacity: 0.65 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: isReduced ? 0 : 0.4,
                    ease: CATALOGUE_EASE,
                  }}
                  className="w-full h-full will-change-transform"
                >
                  <img
                    src={product.heroImage}
                    alt={`${product.title} (${activeModel})`}
                    width={imageDims.width}
                    height={imageDims.height}
                    loading="lazy"
                    className="w-full h-full object-cover select-none"
                  />
                </motion.div>
              </div>
            </div>

            <div
              className={`lg:col-span-7 space-y-4 ${
                imageOnRight ? "lg:order-1" : "lg:order-2"
              }`}
            >
              {headerBlock}
              {collapsibleDetails}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
