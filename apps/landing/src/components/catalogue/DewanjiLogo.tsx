import React from "react";
import Link from "next/link";

interface DewanjiLogoProps {
  className?: string;
  light?: boolean;
}

export function DewanjiLogo({ className = "", light = true }: DewanjiLogoProps) {
  return (
    <Link
      href="/catalogue"
      className={`inline-flex items-center gap-2.5 group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red rounded py-1 px-1 shrink-0 ${className}`}
      aria-label="Digital Signage Hub - Commercial Digital Signage"
    >
      <span className="w-2 h-5 bg-red transition-transform duration-200 group-hover:scale-y-110 shrink-0" />

      <span
        className={`font-body font-bold text-sm sm:text-base lg:text-lg tracking-tight leading-none uppercase whitespace-nowrap ${
          light ? "text-white" : "text-ink"
        }`}
      >
        Digital Signage Hub
      </span>
    </Link>
  );
}
