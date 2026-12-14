"use client";

import React, { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { DEWANJI_BRAND, CATALOGUE_PRODUCTS } from "@/data/products";

export function ContactSection() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(CATALOGUE_PRODUCTS[0].title);
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const encoded = encodeURIComponent(
      `Hello Dewanji Smart Home, Jaipur!
*Enquiry Form Submission:*
*Name:* ${name}
*Phone:* ${phone}
*Interested In:* ${selectedProduct}
*Message:* ${message || "Please provide catalogue and pricing."}`
    );
    window.open(`https://wa.me/${DEWANJI_BRAND.whatsappNumber}?text=${encoded}`, "_blank");
    setSubmitted(true);
  }

  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className="bg-paper text-ink py-7 lg:py-[44px] border-t border-ink/10 scroll-mt-16"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
          <div className="lg:col-span-5">
            <span className="inline-block text-[12px] font-medium uppercase tracking-[0.18em] text-red mb-2.5">
              Enquiry
            </span>
            <h2
              id="contact-heading"
              className="font-body font-medium uppercase tracking-[-0.025em] text-2xl sm:text-4xl lg:text-[2.75rem] leading-[1.06] text-ink"
            >
              Digital Signage Hub, Jaipur
            </h2>
            <p className="mt-3 text-[16px] md:text-[17px] text-ink/80 leading-[1.6] max-w-md">
              Send your screen requirements, quantity, or site details below for pricing and delivery timelines across Jaipur and Rajasthan.
            </p>
          </div>

          <div className="lg:col-span-7 print:hidden">
            {submitted ? (
              <div className="rounded-2xl bg-mist p-8 sm:p-10 space-y-4">
                <CheckCircle2 className="w-8 h-8 text-ink" />
                <h3 className="font-body font-medium uppercase text-xl text-ink tracking-tight">
                  Enquiry opened in WhatsApp
                </h3>
                <p className="text-[15px] text-ink/75 max-w-md">
                  Your selected model and contact details have been filled into WhatsApp.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="px-6 py-3 rounded-full bg-ink text-white text-xs font-medium uppercase tracking-[0.12em] hover:bg-red transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                >
                  Send another enquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-[13px] md:text-[12px] font-medium uppercase tracking-[0.14em] text-ink/65 mb-2 pl-4"
                    >
                      Your name *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      placeholder="Full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-5 py-3.5 rounded-full bg-mist border border-transparent text-sm text-ink placeholder:text-ink/50 focus:outline-none focus:border-ink focus:bg-paper transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-phone"
                      className="block text-[13px] md:text-[12px] font-medium uppercase tracking-[0.14em] text-ink/65 mb-2 pl-4"
                    >
                      Phone / WhatsApp *
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      required
                      placeholder="Your phone number"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-5 py-3.5 rounded-full bg-mist border border-transparent text-sm text-ink placeholder:text-ink/50 focus:outline-none focus:border-ink focus:bg-paper transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-product"
                    className="block text-[13px] md:text-[12px] font-medium uppercase tracking-[0.14em] text-ink/65 mb-2 pl-4"
                  >
                    Model or software *
                  </label>
                  <select
                    id="contact-product"
                    value={selectedProduct}
                    onChange={(e) => setSelectedProduct(e.target.value)}
                    className="w-full px-5 py-3.5 rounded-full bg-mist border border-transparent text-sm text-ink focus:outline-none focus:border-ink focus:bg-paper transition-colors cursor-pointer"
                  >
                    {CATALOGUE_PRODUCTS.map((prod) => (
                      <option key={prod.id} value={prod.title}>
                        {prod.title}
                      </option>
                    ))}
                    <option value="Pendrive Based Software">
                      Pendrive Based Software
                    </option>
                    <option value="Cloud Based Software">
                      Cloud Based Software
                    </option>
                    <option value="Complete Turnkey Project">
                      Full Showroom Setup
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="contact-msg"
                    className="block text-[13px] md:text-[12px] font-medium uppercase tracking-[0.14em] text-ink/65 mb-2 pl-4"
                  >
                    Requirements
                  </label>
                  <textarea
                    id="contact-msg"
                    rows={3}
                    placeholder="Store type, screen size, or quantity"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full px-5 py-4 rounded-3xl bg-mist border border-transparent text-sm text-ink placeholder:text-ink/50 focus:outline-none focus:border-ink focus:bg-paper transition-colors resize-y"
                  />
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button
                    type="submit"
                    className="px-8 py-3.5 rounded-full bg-ink text-white text-xs font-medium uppercase tracking-[0.14em] hover:bg-red transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                  >
                    Send enquiry
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
