"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { SOFTWARE_OFFERINGS } from "@/data/products";
import { useMotionPreference } from "@/context/MotionContext";
import { CATALOGUE_EASE } from "@/lib/motion";

export function SoftwareSection() {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";
  const [activeTab, setActiveTab] = useState<"pendrive-software" | "cloud-software">(
    "pendrive-software"
  );

  const currentOffering =
    SOFTWARE_OFFERINGS.find((s) => s.id === activeTab) || SOFTWARE_OFFERINGS[0];

  return (
    <section
      id="software"
      aria-labelledby="software-heading"
      className="bg-paper text-ink py-7 lg:py-[44px] border-t border-ink/10 scroll-mt-16"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Header + 44px Segmented Control */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-ink/10">
          <div className="max-w-2xl">
            <span className="inline-block text-[12px] font-medium uppercase tracking-[0.18em] text-red mb-2.5">
              Playback Software
            </span>
            <h2
              id="software-heading"
              className="font-body font-medium uppercase tracking-[-0.025em] text-2xl sm:text-4xl lg:text-[2.75rem] leading-[1.06] text-ink"
            >
              Offline USB or cloud fleet control
            </h2>
            <p className="mt-3 text-[16px] md:text-[17px] text-ink/80 leading-[1.6] max-w-xl">
              Pick simple USB pen drive scheduling for a single showroom, or internet fleet management for multi-branch displays.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Digital signage software editions"
            className="inline-flex h-11 items-center gap-1 rounded-full bg-mist p-1 self-start lg:self-auto"
          >
            {SOFTWARE_OFFERINGS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    setActiveTab(item.id as "pendrive-software" | "cloud-software")
                  }
                  className={`h-9 px-4 sm:px-5 rounded-full text-[14px] font-medium transition-colors duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                    active
                      ? "bg-ink text-white"
                      : "text-ink/75 hover:text-ink"
                  }`}
                >
                  {item.id === "pendrive-software"
                    ? "Pendrive Software"
                    : "Cloud CMS Software"}
                </button>
              );
            })}
          </div>
        </div>

        {/* Fixed min-height wrapper prevents vertical height jump during 300ms tab crossfade */}
        <div className="pt-6 lg:min-h-[300px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentOffering.id}
              initial={isReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={isReduced ? undefined : { opacity: 0 }}
              transition={{ duration: isReduced ? 0 : 0.3, ease: CATALOGUE_EASE }}
              className="space-y-7"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-3">
                  <span className="text-[13px] md:text-[12px] font-medium uppercase tracking-[0.16em] text-ink/65 block">
                    {currentOffering.badge}
                  </span>
                  <h3 className="font-body font-medium text-xl sm:text-2xl text-ink leading-snug">
                    {currentOffering.tagline}
                  </h3>
                  <p className="text-[16px] text-ink/80 leading-[1.6]">
                    {currentOffering.description}
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 border-t border-ink/10">
                  {currentOffering.features.map((feat) => (
                    <div
                      key={feat.title}
                      className="py-3.5 sm:pr-6 border-b border-ink/10"
                    >
                      <h4 className="text-[15px] font-medium text-ink">
                        {feat.title}
                      </h4>
                      <p className="mt-1 text-[14px] text-ink/75 leading-snug">
                        {feat.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
