"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, MessageCircle, CheckCircle2 } from "lucide-react";
import { DEWANJI_BRAND, ProductItem } from "@/data/products";

interface QuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: ProductItem | null;
  selectedModel?: string;
}

export function QuoteModal({
  isOpen,
  onClose,
  product,
  selectedModel,
}: QuoteModalProps) {
  const [model, setModel] = useState(selectedModel || "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [quantity, setQuantity] = useState("1-3 Units");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (product) {
      setModel(selectedModel || product.models[0] || "");
      setMessage(
        `Hi Dewanji Smart Home, I would like pricing and delivery details for ${product.title} in Jaipur.`
      );
      setSubmitted(false);
    }
  }, [product, selectedModel]);

  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !product) return null;

  const whatsappMessage = encodeURIComponent(
    `Hello Dewanji Smart Home, Jaipur! I am interested in:
*Product:* ${product.title}
*Model:* ${model || "Standard"}
*Quantity:* ${quantity}
*Name:* ${name || "Client"}
*Phone:* ${phone || "Not specified"}
${company ? `*Business:* ${company}\n` : ""}${message ? `*Notes:* ${message}` : ""}
Please share specifications, warranty & availability details.`
  );

  const whatsappUrl = `https://wa.me/${DEWANJI_BRAND.whatsappNumber}?text=${whatsappMessage}`;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    window.open(whatsappUrl, "_blank");
    setSubmitted(true);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="enquiry-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 print:hidden"
    >
      <div
        className="relative w-full max-w-lg bg-paper text-ink rounded-2xl border border-ink/10 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-ink text-white p-6 relative">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
            aria-label="Close enquiry modal"
          >
            <X className="w-4 h-4" />
          </button>

          <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-red mb-1.5">
            Digital Signage Hub &bull; Jaipur
          </span>
          <h3
            id="enquiry-modal-title"
            className="font-body font-normal text-xl sm:text-2xl uppercase tracking-tight"
          >
            Request quote
          </h3>
          <p className="text-[13px] text-neutral-300 mt-1">
            {product.title.replace("Digital Signage Hub ", "")} &bull; {model}
          </p>
        </div>

        {submitted ? (
          <div className="p-8 text-center space-y-4">
            <CheckCircle2 className="w-9 h-9 text-ink mx-auto" />
            <h4 className="font-body font-medium text-lg uppercase text-ink">
              Enquiry ready on WhatsApp
            </h4>
            <p className="text-[14px] text-neutral-600 leading-relaxed max-w-sm mx-auto">
              WhatsApp has opened with your selected model details. Send the message directly in your WhatsApp chat.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2.5 rounded-full bg-ink text-white text-xs font-medium uppercase tracking-[0.12em] hover:bg-red transition-colors inline-flex items-center gap-2"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Re-open WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-full bg-mist text-ink text-xs font-medium uppercase tracking-[0.12em] hover:bg-ink hover:text-white transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 text-[13px]">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 mb-2">
                Select model code
              </label>
              <div className="flex flex-wrap gap-2">
                {product.models.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModel(m)}
                    className={`py-2 px-3.5 rounded-full text-xs font-medium transition-colors ${
                      model === m
                        ? "bg-ink text-white"
                        : "bg-mist text-neutral-700 hover:text-ink"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1 pl-3" htmlFor="enquiry-name">
                  Name *
                </label>
                <input
                  id="enquiry-name"
                  type="text"
                  required
                  placeholder="Full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 text-sm bg-mist rounded-full border border-transparent focus:outline-none focus:border-ink focus:bg-paper"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1 pl-3" htmlFor="enquiry-phone">
                  Phone / WhatsApp *
                </label>
                <input
                  id="enquiry-phone"
                  type="tel"
                  required
                  placeholder="Your phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-4 py-2.5 text-sm bg-mist rounded-full border border-transparent focus:outline-none focus:border-ink focus:bg-paper"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1 pl-3" htmlFor="enquiry-company">
                  Store / Company
                </label>
                <input
                  id="enquiry-company"
                  type="text"
                  placeholder="Showroom or business name"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full px-4 py-2.5 text-sm bg-mist rounded-full border border-transparent focus:outline-none focus:border-ink focus:bg-paper"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1 pl-3" htmlFor="enquiry-qty">
                  Quantity
                </label>
                <select
                  id="enquiry-qty"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-4 py-2.5 text-sm bg-mist rounded-full border border-transparent focus:outline-none focus:border-ink focus:bg-paper cursor-pointer"
                >
                  <option value="1 Unit">1 Unit</option>
                  <option value="2-4 Units">2 - 4 Units</option>
                  <option value="5-10 Units">5 - 10 Units</option>
                  <option value="10+ Units (Multi-branch)">10+ Units</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1 pl-3" htmlFor="enquiry-msg">
                Notes / City
              </label>
              <textarea
                id="enquiry-msg"
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-4 py-3 text-sm bg-mist rounded-2xl border border-transparent focus:outline-none focus:border-ink focus:bg-paper"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-3 px-5 rounded-full bg-ink text-white text-xs font-medium uppercase tracking-[0.12em] flex items-center justify-center gap-2 hover:bg-red transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send on WhatsApp</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
