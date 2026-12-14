"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { DEWANJI_BRAND } from "@/data/products";

const HORIZON_INDEX = [
  {
    tag: "Totems & VTO",
    label: "Floor & Try-On",
    detail: "AI VTO, Easel & Floor Totems",
    href: "#group-standees",
  },
  {
    tag: "POS & Kiosks",
    label: "Counter & Kiosks",
    detail: "Tabletop POS & Thermal Kiosks",
    href: "#group-kiosks",
  },
  {
    tag: "Modular Walls",
    label: "Video Walls",
    detail: "1.7mm Narrow-Bezel Arrays",
    href: "#group-video-walls",
  },
  {
    tag: "Management",
    label: "CMS Software",
    detail: "USB Offline & Cloud Control",
    href: "#software",
  },
];

export function CoreStandardStrip() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="relative z-30 bg-paper text-ink pb-[56px] md:pb-[76px]"
    >
      {/* Floating architectural hardware index straddling the dark-hero to white horizon */}
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="-mt-10 sm:-mt-12 mb-12 md:mb-16 rounded-2xl border border-ink/10 shadow-[0_18px_48px_rgba(11,11,11,0.08)] overflow-hidden bg-ink/10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px">
            {HORIZON_INDEX.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="group relative flex flex-col justify-between p-4 sm:p-6 bg-paper hover:bg-mist transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-red">
                    {item.tag}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-ink/40 transition-transform duration-200 group-hover:text-red group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
                <div className="mt-3">
                  <div className="text-[14px] sm:text-[15px] font-medium uppercase tracking-[-0.01em] text-ink">
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-[13px] text-ink/65 leading-snug">
                    {item.detail}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-red origin-left scale-x-0 transition-transform duration-200 group-hover:scale-x-100"
                />
              </a>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-5">
            <span className="inline-block text-[12px] font-medium uppercase tracking-[0.18em] text-red mb-3">
              Showroom &amp; Supply
            </span>
            <h2
              id="about-heading"
              className="font-body font-medium uppercase tracking-[-0.025em] text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.06] text-ink"
            >
              Dewanji Smart Home, Jaipur
            </h2>
          </div>

          <div className="lg:col-span-6 lg:col-start-7 space-y-4 text-[15px] md:text-[17px] text-ink/80 leading-[1.6]">
            <p>{DEWANJI_BRAND.aboutStory1}</p>
            <p>{DEWANJI_BRAND.aboutStory2}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
