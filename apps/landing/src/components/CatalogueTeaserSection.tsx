"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { CATALOGUE_PRODUCTS } from "@/data/products";

export function CatalogueTeaserSection() {
  // 3 Featured Products for Homepage Teaser
  const featured = [
    CATALOGUE_PRODUCTS[0], // Digital Signage Hub AI Virtual Try-On Standee
    CATALOGUE_PRODUCTS[1], // Digital Signage Hub Floor Standee
    CATALOGUE_PRODUCTS[2], // Digital Signage Hub Easel Standee
  ];

  return (
    <section id="catalogue-teaser" className="py-20 md:py-28 bg-black text-white relative overflow-hidden">
      <div className="w-full max-w-[94vw] lg:max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-neutral-800">
          <div className="space-y-3 max-w-2xl">
            <h2 className="font-headline font-black uppercase text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-[0.98]">
              Digital Signage Hub Catalogue
            </h2>

            <p className="text-neutral-400 text-xs sm:text-sm md:text-base leading-relaxed">
              Explore AI-powered Virtual Try-On standees, industrial digital totems, and interactive kiosks engineered for retail fashion, hospitality, and commercial venues. By{" "}
              <strong className="text-white">Dewanji Smart Home, Jaipur</strong>.
            </p>
          </div>

          <div className="shrink-0 flex flex-wrap items-center gap-3">
            <Link
              href="/catalogue"
              className="py-3 px-6 rounded-full bg-red hover:bg-red-dark text-white font-bold text-xs sm:text-sm uppercase tracking-wider shadow-lg hover:shadow-xl transition flex items-center gap-2"
            >
              <span>Explore All 10 Models</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <a
              href="/catalogue/Digital_Signage_Hub_Catalogue.pdf"
              download="Digital_Signage_Hub_Catalogue.pdf"
              className="py-3 px-5 rounded-full bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 font-bold text-xs sm:text-sm uppercase tracking-wider transition flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5 text-red" />
              <span>Download PDF</span>
            </a>
          </div>
        </div>

        {/* 3 Featured Product Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {featured.map((product) => (
            <div
              key={product.id}
              className="rounded-3xl bg-neutral-950 border border-neutral-800 hover:border-red/60 transition-all duration-300 p-6 flex flex-col justify-between group shadow-xl hover:-translate-y-1"
            >
              <div className="space-y-4">
                {/* Card Top Badge */}
                <div className="flex items-center justify-end">
                  <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-neutral-800 text-neutral-300">
                    {product.badge || "Commercial Grade"}
                  </span>
                </div>

                {/* Product Image Stage */}
                <div className="relative w-full aspect-[4/5] rounded-2xl bg-gradient-to-b from-neutral-900 via-neutral-900/60 to-black/80 flex items-center justify-center p-4 overflow-hidden border border-neutral-800/80">
                  <Image
                    src={product.heroImage}
                    alt={`${product.title} by Dewanji Smart Home`}
                    fill
                    sizes="(max-width: 768px) 100vw, 360px"
                    className="object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                </div>

                {/* Title & Description */}
                <div>
                  <h3 className="font-headline font-black uppercase text-xl text-white tracking-tight group-hover:text-red transition-colors">
                    {product.title}
                  </h3>
                  <p className="text-xs text-neutral-400 mt-2 line-clamp-2 leading-relaxed">
                    {product.subtitle}
                  </p>
                </div>
              </div>

              {/* Bottom CTA */}
              <div className="pt-6 mt-4 border-t border-neutral-900 flex items-center justify-end">
                <Link
                  href={`/catalogue#${product.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-red group-hover:underline"
                >
                  <span>View Specs</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Banner */}
        <div className="p-6 sm:p-8 rounded-3xl bg-neutral-950 border border-neutral-800 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center md:text-left">
            <h4 className="font-headline font-bold uppercase text-lg text-white">
              Looking for Custom Sizes, Outdoor High-Nit or 4K Totems?
            </h4>
            <p className="text-xs text-neutral-400">
              Dewanji Smart Home provides site surveys, turnkey structural mounting, and local Jaipur engineering support.
            </p>
          </div>

          <Link
            href="/catalogue"
            className="py-3 px-8 rounded-full bg-white text-neutral-900 hover:bg-neutral-100 font-bold text-xs uppercase tracking-wider shrink-0 transition shadow-md"
          >
            Open Digital Catalogue &rarr;
          </Link>
        </div>
      </div>
    </section>
  );
}
