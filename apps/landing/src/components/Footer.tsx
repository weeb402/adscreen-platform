"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { APP_NAME, APP_URL } from "@/config";

export function Footer() {
  const footerRef = useRef<HTMLElement>(null);

  const columns = [
    {
      title: "Site menu",
      links: [
        { label: "Features", href: "#features" },
        { label: "How it works", href: "#how-it-works" },
        { label: "Hardware Catalogue", href: "/catalogue" },
        { label: "Download APK", href: "#download" },
        { label: "Sign in", href: `${APP_URL}/login` },
        { label: "Create account", href: `${APP_URL}/signup` },
      ],
    },
    {
      title: "Platform",
      links: [
        { label: "Client Portal", href: `${APP_URL}/client` },
        { label: "Admin Portal", href: `${APP_URL}/admin` },
        { label: "Standee Web Player", href: `${APP_URL}/player` },
      ],
    },
    {
      title: "Contact",
      links: [
        { label: "Request a demo", href: "#lead-form" },
        { label: "Sales & Support", href: "#lead-form" },
        { label: "Setup Guide", href: "#how-it-works" },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Privacy Policy", href: "/privacy" },
        { label: "Terms of Service", href: "/terms" },
        { label: "Security & Sandbox", href: "/terms" },
      ],
    },
  ];

  return (
    <footer
      ref={footerRef}
      className="bg-black text-white pt-20 pb-12 px-4 sm:px-6 lg:px-8 border-t border-neutral-900 overflow-hidden select-none"
    >
      <div className="w-full max-w-[94vw] mx-auto">
        
        {/* Top: 4 Clean Columns + Details */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 md:gap-12 pb-16 border-b border-neutral-800">
          {columns.map((col, idx) => (
            <div key={idx} className="flex flex-col gap-3.5">
              <h4 className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                {col.title}
              </h4>
              <ul className="space-y-2.5 text-sm text-neutral-300">
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.href.startsWith("/") ? (
                      <Link
                        href={link.href}
                        className="hover:text-red transition-colors"
                      >
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        className="hover:text-red transition-colors"
                      >
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Middle: Notice */}
        <div className="py-8 border-b border-neutral-900 text-xs text-neutral-400">
          <p>
            Commercial Digital Advertising &amp; Dedicated Standee Display Management.
          </p>
        </div>

        {/* Bottom: SINGLE HUGE BRAND WORDMARK (No duplicates!) */}
        <div className="pt-12 md:pt-16 pb-4">
          <Link
            href="/"
            className="font-headline font-black text-white uppercase text-[clamp(2.75rem,8.5vw,9.5rem)] leading-none tracking-tight block hover:text-red transition-colors select-none"
          >
            {APP_NAME}
          </Link>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-400">
            <span>&copy; {new Date().getFullYear()} {APP_NAME}. All rights reserved.</span>
            <div className="flex gap-4">
              <Link href="/privacy" className="hover:text-white transition-colors">
                Privacy Policy
              </Link>
              <span>•</span>
              <Link href="/terms" className="hover:text-white transition-colors">
                Terms of Service
              </Link>
            </div>
          </div>
        </div>

      </div>
    </footer>
  );
}
