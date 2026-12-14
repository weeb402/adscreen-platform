"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X, ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import { DewanjiLogo } from "./DewanjiLogo";
import { CATALOGUE_PRODUCTS } from "@/data/products";
import { useMotionPreference } from "@/context/MotionContext";
import { CATALOGUE_EASE } from "@/lib/motion";

type SectionKey = "about" | "products" | "software" | "contact" | null;

const SECTION_ORDER: Exclude<SectionKey, null>[] = [
  "about",
  "products",
  "software",
  "contact",
];

export function CatalogueNavbar() {
  const { motionMode } = useMotionPreference();
  const isReduced = motionMode === "reduced";

  const [compactHeader, setCompactHeader] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionKey>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [productsDropdownOpen, setProductsDropdownOpen] = useState(false);

  useEffect(() => {
    function handleScroll() {
      const heroEl = document.getElementById("hero");
      const heroPast = heroEl
        ? heroEl.getBoundingClientRect().bottom <= window.innerHeight + 24
        : window.scrollY > 400;
      setCompactHeader(heroPast);

      let current: SectionKey = null;
      for (const id of SECTION_ORDER) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= 160 && rect.bottom > 100) {
          current = id;
        }
      }
      setActiveSection(current);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const navItems: { label: string; href: string; sectionKey: Exclude<SectionKey, null>; hasDropdown?: boolean }[] = [
    { label: "Showroom", href: "#about", sectionKey: "about" },
    { label: "Products", href: "#products", sectionKey: "products", hasDropdown: true },
    { label: "Software", href: "#software", sectionKey: "software" },
    { label: "Contact", href: "#contact", sectionKey: "contact" },
  ];

  return (
    <header
      className={`fixed print:hidden top-0 left-0 right-0 z-40 bg-ink border-b border-white/10 transition-[height] duration-200 ${
        compactHeader ? "h-[60px]" : "h-[72px]"
      }`}
    >
      <div className="w-full max-w-[1440px] h-full mx-auto px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
        <DewanjiLogo light={true} />

        <nav
          aria-label="Catalogue Navigation"
          className="hidden lg:flex items-center gap-7 text-[14px] font-medium uppercase tracking-[0.04em] text-white/80 h-full"
        >
          <Link
            href="/"
            className="hover:text-white transition-colors duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-light rounded px-1 py-0.5"
          >
            Home
          </Link>

          {navItems.map((item) => {
            const isActive = activeSection === item.sectionKey;

            if (item.hasDropdown) {
              return (
                <div
                  key={item.sectionKey}
                  className="relative h-full flex items-center"
                  onMouseEnter={() => setProductsDropdownOpen(true)}
                  onMouseLeave={() => setProductsDropdownOpen(false)}
                >
                  <a
                    href={item.href}
                    className={`relative flex items-center gap-1 h-full transition-colors duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-light px-1 ${
                      isActive ? "text-white" : "hover:text-white"
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-white/60" />
                    {isActive && (
                      <motion.span
                        layoutId="catalogue-nav-underline"
                        transition={{ duration: isReduced ? 0 : 0.25, ease: CATALOGUE_EASE }}
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-red-light"
                      />
                    )}
                  </a>

                  {productsDropdownOpen && (
                    <div className="absolute top-full left-0 w-72 bg-ink border border-white/15 rounded-xl p-2 space-y-0.5 shadow-xl">
                      {CATALOGUE_PRODUCTS.map((p, idx) => (
                        <a
                          key={p.id}
                          href={`#${p.slug}`}
                          onClick={() => setProductsDropdownOpen(false)}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-[13px] text-white/80 hover:bg-white/10 hover:text-white transition-colors duration-200"
                        >
                          <span className="truncate">
                            {p.title.replace("Digital Signage Hub ", "")}
                          </span>
                          <span className="text-xs text-red-light tabular-nums ml-2">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <a
                key={item.sectionKey}
                href={item.href}
                className={`relative h-full flex items-center transition-colors duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-light px-1 ${
                  isActive ? "text-white" : "hover:text-white"
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="catalogue-nav-underline"
                    transition={{ duration: isReduced ? 0 : 0.25, ease: CATALOGUE_EASE }}
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-red-light"
                  />
                )}
              </a>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="lg:hidden p-2 rounded-lg bg-white/10 text-white border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-light ml-auto"
          aria-label="Toggle mobile menu"
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          className={`lg:hidden fixed inset-x-0 bottom-0 bg-ink border-t border-white/10 p-6 flex flex-col justify-between overflow-y-auto z-50 ${
            compactHeader ? "top-[60px]" : "top-[72px]"
          }`}
        >
          <div className="space-y-6">
            <div className="flex flex-col space-y-1 text-base font-medium uppercase tracking-tight text-white">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-white/10 hover:text-red-light transition-colors duration-200"
              >
                Home
              </Link>
              <a
                href="#products"
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-white/10 hover:text-red-light transition-colors duration-200"
              >
                Models ({CATALOGUE_PRODUCTS.length})
              </a>
              <a
                href="#software"
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-white/10 hover:text-red-light transition-colors duration-200"
              >
                Software
              </a>
              <a
                href="#about"
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-white/10 hover:text-red-light transition-colors duration-200"
              >
                Jaipur Showroom
              </a>
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 border-b border-white/10 hover:text-red-light transition-colors duration-200"
              >
                Contact
              </a>
            </div>

            <div className="pt-2 space-y-3">
              <span className="text-[12px] uppercase font-medium tracking-[0.14em] text-white/70 block">
                Jump to model
              </span>
              <div className="grid grid-cols-2 gap-2">
                {CATALOGUE_PRODUCTS.slice(0, 6).map((p) => (
                  <a
                    key={p.id}
                    href={`#${p.slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-[14px] text-white/85 truncate hover:text-white"
                  >
                    {p.title.replace("Digital Signage Hub ", "")}
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10">
            <a
              href="#contact"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full py-3.5 rounded-full bg-red text-white font-medium text-[14px] uppercase tracking-[0.1em] flex items-center justify-center text-center"
            >
              Send Enquiry
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
