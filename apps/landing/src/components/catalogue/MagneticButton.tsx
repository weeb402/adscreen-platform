"use client";

import React, { useEffect, useRef, useState } from "react";
import { useMotionPreference } from "@/context/MotionContext";
import { CATALOGUE_EASE_CSS } from "@/lib/motion";

interface MagneticButtonProps {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}

export function MagneticButton({
  children,
  className = "",
  strength = 10,
}: MagneticButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { motionMode } = useMotionPreference();
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [canMagnet, setCanMagnet] = useState(false);

  useEffect(() => {
    if (motionMode === "reduced") {
      setCanMagnet(false);
      return;
    }
    const fine = window.matchMedia("(pointer: fine)").matches;
    setCanMagnet(fine);
  }, [motionMode]);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!canMagnet || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const clampedStrength = Math.min(12, Math.max(4, strength));
    setOffset({
      x: Math.round(relX * clampedStrength * 10) / 10,
      y: Math.round(relY * clampedStrength * 10) / 10,
    });
  }

  function handleMouseLeave() {
    if (!canMagnet) return;
    setOffset({ x: 0, y: 0 });
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        transition: `transform 200ms ${CATALOGUE_EASE_CSS}`,
      }}
      className={`inline-flex ${className}`}
    >
      {children}
    </div>
  );
}
