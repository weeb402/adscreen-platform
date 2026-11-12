"use client";

import React, { useEffect, useRef } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";
import { useMotionPreference } from "@/context/MotionContext";

export function CustomCursor() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { motionMode } = useMotionPreference();
  const visibleRef = useRef(false);

  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);

  // Smooth spring dot without mix-blend-difference GPU readback lag
  const springConfig = { damping: 28, stiffness: 420 };
  const cursorX = useSpring(mouseX, springConfig);
  const cursorY = useSpring(mouseY, springConfig);

  useEffect(() => {
    if (motionMode === "reduced") return;

    const isFinePointer = window.matchMedia("(pointer: fine)").matches;
    if (!isFinePointer) return;

    const handleMouseMove = (e: MouseEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      if (!visibleRef.current && containerRef.current) {
        visibleRef.current = true;
        containerRef.current.style.opacity = "1";
      }
    };

    const handleMouseLeave = () => {
      visibleRef.current = false;
      if (containerRef.current) {
        containerRef.current.style.opacity = "0";
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [motionMode, mouseX, mouseY]);

  if (motionMode === "reduced") return null;

  return (
    <motion.div
      ref={containerRef}
      style={{
        x: cursorX,
        y: cursorY,
        translateX: "-50%",
        translateY: "-50%",
        opacity: 0,
      }}
      className="fixed top-0 left-0 pointer-events-none z-[9999] w-3.5 h-3.5 rounded-full bg-red/85 ring-2 ring-white/80 shadow-sm will-change-transform hidden md:block transition-opacity duration-150"
      aria-hidden="true"
    />
  );
}
