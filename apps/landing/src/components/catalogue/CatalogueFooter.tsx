import React from "react";
import Link from "next/link";
import { ArrowUp, Download } from "lucide-react";
import { DewanjiLogo } from "./DewanjiLogo";
import { DEWANJI_BRAND, CATALOGUE_PRODUCTS } from "@/data/products";

export function CatalogueFooter() {
  return (
    <footer className="bg-ink text-white border-t border-white/10 pt-10 pb-20 sm:pb-10">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
        <div className="grid grid-cols-2 lg:grid-cols-12 gap-7 lg:gap-10">
          {/* Brand Column */}
          <div className="col-span-2 lg:col-span-5 space-y-3">
            <DewanjiLogo light={true} />
            <p className="text-white/75 text-[14px] leading-relaxed max-w-sm">
              {DEWANJI_BRAND.brandNotice}
            </p>
          </div>

          {/* Models Column */}
          <div className="lg:col-span-4 space-y-3">
            <h4 className="text-[12px] font-medium uppercase tracking-[0.16em] text-red-light">
              Hardware Range
            </h4>
            <ul className="space-y-2.5 text-[14px] text-white/75">
              {CATALOGUE_PRODUCTS.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <a
                    href={`#${p.slug}`}
                    className="hover:text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-light rounded"
                  >
                    {p.title.replace("Digital Signage Hub ", "")}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="#products"
                  className="text-white font-medium hover:text-red-light transition-colors duration-200 inline-block mt-1"
                >
                  All 10 models &rarr;
                </a>
              </li>
            </ul>
          </div>

          {/* Pages & Downloads Column */}
          <div className="lg:col-span-3 space-y-3">
            <h4 className="text-[12px] font-medium uppercase tracking-[0.16em] text-red-light">
              Catalogue &amp; CMS
            </h4>
            <ul className="space-y-2.5 text-[14px] text-white/75">
              <li>
                <a href="#software" className="hover:text-white transition-colors duration-200">
                  Pendrive Software
                </a>
              </li>
              <li>
                <a href="#software" className="hover:text-white transition-colors duration-200">
                  Cloud Fleet CMS
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-white transition-colors duration-200">
                  Showroom
                </a>
              </li>
              <li className="print:hidden">
                <a
                  href="/catalogue/Digital_Signage_Hub_Catalogue.pdf"
                  download="Digital_Signage_Hub_Catalogue.pdf"
                  className="hover:text-white transition-colors duration-200 inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-red-light" />
                  <span>Download PDF</span>
                </a>
              </li>
              <li>
                <Link href="/" className="hover:text-white transition-colors duration-200">
                  Home
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Row */}
        <div className="pt-8 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-[14px] text-white/75">
          <p>
            &copy; {new Date().getFullYear()} {DEWANJI_BRAND.brandName}.
          </p>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms of Service
            </Link>
            <a
              href="#top"
              className="hover:text-white transition-colors inline-flex items-center gap-1"
            >
              <span>Top</span>
              <ArrowUp className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
