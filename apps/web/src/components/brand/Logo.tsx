import React from "react";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

interface LogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: "sm" | "md" | "lg";
  dark?: boolean; // For dark backgrounds like the Deep Teal sidebar
  href?: string;
}

export function LogoIcon({ size = "md", className = "" }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const sizeMap = {
    sm: "w-7 h-7",
    md: "w-9 h-9",
    lg: "w-11 h-11",
  };

  return (
    <div
      className={`relative rounded-xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105 ${sizeMap[size]} ${className}`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <defs>
          {/* Gradients */}
          <linearGradient id="standeeBody" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0F4C4A" />
            <stop offset="100%" stopColor="#072625" />
          </linearGradient>
          <linearGradient id="coralGlow" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF7A5C" />
            <stop offset="100%" stopColor="#FF451A" />
          </linearGradient>
          <linearGradient id="screenDisplay" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#135E5B" />
            <stop offset="100%" stopColor="#0B3B39" />
          </linearGradient>
          <filter id="glowFilter" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Outer Standee Kiosk Frame */}
        <rect
          x="7"
          y="4"
          width="34"
          height="37"
          rx="6"
          fill="url(#standeeBody)"
          stroke="#166E6A"
          strokeWidth="1.5"
        />

        {/* Inner Active Display Area */}
        <rect
          x="11"
          y="8"
          width="26"
          height="25"
          rx="3.5"
          fill="url(#screenDisplay)"
        />

        {/* Dynamic Coral Signal Bars / Ad Beam */}
        <path
          d="M16 25L23 15L27 21L32 14"
          stroke="url(#coralGlow)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Beacon Pulse Orb */}
        <circle
          cx="32"
          cy="14"
          r="2.5"
          fill="#FF5A36"
          filter="url(#glowFilter)"
        />

        {/* Standee Base Plate */}
        <rect
          x="13"
          y="42"
          width="22"
          height="3"
          rx="1.5"
          fill="#0B3B39"
          stroke="#166E6A"
          strokeWidth="1"
        />
        <rect
          x="22"
          y="39"
          width="4"
          height="3"
          fill="#0B3B39"
        />
      </svg>
    </div>
  );
}

export function Logo({
  className = "",
  iconOnly = false,
  size = "md",
  dark = false,
  href = "/",
}: LogoProps) {
  const content = (
    <div className={`inline-flex items-center gap-2.5 group select-none ${className}`}>
      <LogoIcon size={size} />
      {!iconOnly && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center tracking-tight font-extrabold text-base sm:text-lg">
            <span className={dark ? "text-white" : "text-teal-950"}>Ad</span>
            <span className="text-coral-500">Screen</span>
          </div>
          <span className={`text-[9px] font-semibold tracking-wider uppercase mt-0.5 ${dark ? "text-teal-300/70" : "text-stone-400"}`}>
            Digital Signage
          </span>
        </div>
      )}
    </div>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }

  return content;
}
