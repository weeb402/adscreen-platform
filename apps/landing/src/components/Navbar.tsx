"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Menu, X, ArrowRight } from "lucide-react";
import { content } from "@/content/site";
import { APP_NAME, APP_URL, FEATURES } from "@/config";

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false);

  const showAuthLinks = Boolean(APP_URL && FEATURES.signIn);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const navLinks: { label: string; href: string; isCta?: boolean }[] = [
    ...content.nav.links,
    ...(showAuthLinks
      ? [
          { label: content.nav.signIn.label, href: content.nav.signIn.href },
          { label: content.nav.createAccount.label, href: content.nav.createAccount.href, isCta: true },
        ]
      : []),
  ];

  return (
    <>
      <header className="fixed top-3 left-0 right-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <nav
            style={{
              background: "rgba(255, 255, 255, 0.98)",
              boxShadow: "0 6px 24px rgba(0, 0, 0, 0.08)",
            }}
            className="flex items-center justify-between rounded-full px-6 py-3 border border-neutral-100"
            aria-label="Main Navigation"
          >
            {/* Brand Wordmark */}
            <Link
              href="/"
              className="font-headline font-black text-2xl text-red tracking-tight focus:outline-none focus:ring-2 focus:ring-red rounded-lg"
            >
              {APP_NAME}
            </Link>

            {/* Desktop Navigation Links */}
            <div className="hidden md:flex items-center gap-6">
              {content.nav.links.map((link) =>
                link.href.startsWith("/") ? (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-sm font-semibold text-ink hover:text-red transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red rounded px-1"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    key={link.href}
                    href={link.href}
                    className="text-sm font-semibold text-ink hover:text-red transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red rounded px-1"
                  >
                    {link.label}
                  </a>
                )
              )}

              {showAuthLinks && (
                <a
                  href={content.nav.signIn.href}
                  className="text-sm font-semibold text-ink hover:text-red transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red rounded px-1"
                >
                  {content.nav.signIn.label}
                </a>
              )}

              {showAuthLinks && (
                <a
                  href={content.nav.createAccount.href}
                  className="inline-flex items-center justify-center text-sm font-bold px-6 py-2.5 rounded-full border-2 border-red text-red hover:bg-red hover:text-white transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-red"
                >
                  {content.nav.createAccount.label}
                </a>
              )}
            </div>

            {/* Mobile Menu Toggle Button */}
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="md:hidden flex items-center justify-center w-10 h-10 rounded-full text-ink hover:text-red focus:outline-none focus:ring-2 focus:ring-red"
              aria-expanded={isOpen}
              aria-label={isOpen ? "Close main menu" : "Open main menu"}
            >
              {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </nav>
        </div>
      </header>

      {/* FULL-SCREEN BLACK OVERLAY MOBILE MENU (Reference Style) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 bg-black text-white z-50 flex flex-col justify-between p-6 sm:p-10 md:hidden"
          >
            {/* Top Bar inside overlay */}
            <div className="flex items-center justify-between">
              <span className="font-headline font-black text-2xl text-red uppercase tracking-tight">
                {APP_NAME}
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-11 h-11 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white hover:text-red transition"
                aria-label="Close menu"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Staggered Links List */}
            <div className="flex flex-col gap-5 my-auto">
              {navLinks.map((link, idx) => (
                <motion.div
                  key={link.href}
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ delay: 0.08 * idx, duration: 0.4 }}
                >
                  {link.href.startsWith("/") ? (
                    <Link
                      href={link.href}
                      onClick={() => setIsOpen(false)}
                      className={`font-headline font-black uppercase tracking-tight block transition-colors ${
                        link.isCta
                          ? "text-red text-3xl sm:text-4xl mt-4 inline-flex items-center gap-3"
                          : "text-white hover:text-red text-3xl sm:text-4xl"
                      }`}
                    >
                      <span>{link.label}</span>
                      {link.isCta && <ArrowRight className="w-6 h-6" />}
                    </Link>
                  ) : (
                    <a
                      href={link.href}
                      onClick={() => setIsOpen(false)}
                      className={`font-headline font-black uppercase tracking-tight block transition-colors ${
                        link.isCta
                          ? "text-red text-3xl sm:text-4xl mt-4 inline-flex items-center gap-3"
                          : "text-white hover:text-red text-3xl sm:text-4xl"
                      }`}
                    >
                      <span>{link.label}</span>
                      {link.isCta && <ArrowRight className="w-6 h-6" />}
                    </a>
                  )}
                </motion.div>
              ))}
            </div>

            {/* Bottom Actions inside overlay */}
            <div className="pt-6 border-t border-neutral-900 flex items-center justify-between text-xs text-neutral-400">
              <span className="font-semibold text-neutral-500 uppercase tracking-wider">{APP_NAME}</span>
              <span>&copy; {new Date().getFullYear()} {APP_NAME}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
