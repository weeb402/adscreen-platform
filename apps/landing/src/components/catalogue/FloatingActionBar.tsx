"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useMotionPreference } from "@/context/MotionContext";
import { CATALOGUE_EASE } from "@/lib/motion";
import { MagneticButton } from "./MagneticButton";

interface FloatingActionBarProps {
  onEnquire: () => void;
  hidden?: boolean;
}

export function FloatingActionBar({ onEnquire, hidden = false }: FloatingActionBarProps) {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function evaluateVisibility() {
      const heroEl = document.getElementById("hero");
      const contactEl = document.getElementById("contact");
      const footerEl = document.querySelector("footer");
      const vh = window.innerHeight;

      // Stay hidden on initial load so hero + horizon index strip stay unobstructed
      const heroReleased = heroEl
        ? heroEl.getBoundingClientRect().bottom <= vh * 0.65 && window.scrollY > 220
        : window.scrollY > 360;

      const contactVisible = contactEl
        ? contactEl.getBoundingClientRect().top < vh - 40 &&
          contactEl.getBoundingClientRect().bottom > 0
        : false;

      const footerVisible = footerEl
        ? footerEl.getBoundingClientRect().top < vh
        : false;

      setVisible(heroReleased && !contactVisible && !footerVisible);
    }

    evaluateVisibility();
    window.addEventListener("scroll", evaluateVisibility, { passive: true });
    window.addEventListener("resize", evaluateVisibility, { passive: true });
    return () => {
      window.removeEventListener("scroll", evaluateVisibility);
      window.removeEventListener("resize", evaluateVisibility);
    };
  }, []);

  const showBar = !hidden && visible;

  return (
    <div className="fixed inset-x-0 bottom-0 sm:bottom-5 z-40 flex justify-center sm:px-4 pointer-events-none print:hidden">
      <AnimatePresence>
        {showBar && (
          <motion.aside
            aria-label="Quick Catalogue Actions"
            initial={isReduced ? false : { y: 64 }}
            animate={{ y: 0 }}
            exit={isReduced ? undefined : { y: 80 }}
            transition={{ duration: isReduced ? 0 : 0.35, ease: CATALOGUE_EASE }}
            className="pointer-events-auto w-full sm:w-auto will-change-transform"
          >
            <div className="flex items-center justify-center w-full sm:w-auto bg-ink text-white border-t sm:border border-white/15 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:p-1.5 sm:rounded-full shadow-[0_12px_30px_rgba(0,0,0,0.28)]">
              <MagneticButton strength={10}>
                <button
                  type="button"
                  onClick={onEnquire}
                  className="px-7 py-2.5 rounded-full bg-red text-white text-xs font-medium uppercase tracking-[0.12em] hover:bg-[#b50002] transition-colors duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Enquire
                </button>
              </MagneticButton>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
