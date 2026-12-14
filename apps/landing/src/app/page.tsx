"use client";

import React from "react";
import { Navbar } from "@/components/Navbar";
import { HeroSection } from "@/components/HeroSection";
import { ScrollStackSection } from "@/components/ScrollStackSection";
import { FullBleedSection } from "@/components/FullBleedSection";
import { FactsSection } from "@/components/FactsSection";
import { CatalogueTeaserSection } from "@/components/CatalogueTeaserSection";
import { MarqueeSection } from "@/components/MarqueeSection";
import { HonestLimitsStrip } from "@/components/HonestLimitsStrip";
import { DownloadSection } from "@/components/DownloadSection";
import { Footer } from "@/components/Footer";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-ink flex flex-col selection:bg-red selection:text-white">
      {/* Skip to main content accessible link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 z-50 px-4 py-2 bg-red text-white font-bold rounded-lg shadow-lg"
      >
        Skip to main content
      </a>

      {/* Persistent Navigation */}
      <Navbar />

      {/* Main Content Sections */}
      <main id="main-content" className="flex-1">
        {/* 1. Hero Section (Huge Headline, Subhead, Pill CTAs, Overlapping Video) */}
        <HeroSection />

        {/* 2. Scroll Video Stack (3 cards with tilt/perspective & feature captions) */}
        <ScrollStackSection />

        {/* 3. Full-Bleed Video Section (Red headline box bottom-left, white paragraph card top-right) */}
        <FullBleedSection />

        {/* 4. Facts Band (Centred red title/subtitle, 3 giant red numerals) */}
        <FactsSection />

        {/* 5. Commercial Hardware Catalogue Teaser (Dewanji Smart Home Jaipur) */}
        <CatalogueTeaserSection />

        {/* 6. Marquee + Scattered Words */}
        <MarqueeSection />

        {/* 6. Honest Limits Strip (Transparent hardware/network facts) */}
        <HonestLimitsStrip />

        {/* 7. Red Section: APK Download Card + Request a Demo Form */}
        <DownloadSection />
      </main>

      {/* 8. Black Footer with 4 Columns & Brand Wordmark */}
      <Footer />
    </div>
  );
}
