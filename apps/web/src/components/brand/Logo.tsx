import React from "react";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

interface LogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: "sm" | "md" | "lg";
  dark?: boolean;
  href?: string;
}

export function Logo({
  className = "",
  size = "md",
  dark = false,
  href = "http://localhost:3001",
}: LogoProps) {
  const textSizeMap = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
  };

  const content = (
    <div className={`flex items-center font-black tracking-tight whitespace-nowrap ${className}`}>
      <span
        className={`font-black uppercase tracking-tight font-sans whitespace-nowrap ${textSizeMap[size]} ${
          dark ? "text-white" : "text-[#D60002]"
        }`}
      >
        {APP_NAME}
      </span>
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        className="focus:outline-none focus:ring-2 focus:ring-red-600 rounded-lg inline-block transition-opacity hover:opacity-90"
      >
        {content}
      </a>
    );
  }

  return content;
}

export function LogoIcon({ size = "md", className = "" }: { size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span className={`w-3 h-3 rounded-full bg-[#D60002] inline-block shrink-0 ${className}`} />
  );
}
