"use client";

import React from "react";
import { Info } from "lucide-react";
import { content } from "@/content/site";

export function HonestLimitsStrip() {
  const { honestLimits } = content;

  return (
    <div className="bg-neutral-50 border-y border-neutral-200 py-8 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-[94vw] mx-auto">
        <div className="flex items-center gap-2 mb-4 text-xs font-bold uppercase tracking-widest text-neutral-500">
          <Info className="w-4 h-4 text-neutral-600" />
          <span>Good to know</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-neutral-600">
          {honestLimits.map((line, idx) => (
            <div key={idx} className="flex items-start gap-3">
              <span className="font-bold text-red select-none">•</span>
              <p className="leading-relaxed">{line}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
