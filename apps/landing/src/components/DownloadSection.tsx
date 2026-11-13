"use client";

import React, { useState } from "react";
import { Download, Check, Copy, Smartphone, Monitor, Shield } from "lucide-react";
import { content } from "@/content/site";
import { APP_URL, ANDROID_APK_URL } from "@/config";

export function DownloadSection() {
  const { download } = content;
  const [copiedApkSha, setCopiedApkSha] = useState(false);
  const [copiedWinSha, setCopiedWinSha] = useState(false);

  // Demo form state
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    businessType: "Retail",
    message: "",
    consent: false,
    hp: "", // Honeypot field
  });
  const [formStatus, setFormStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const winSha = "610855c0f3abdf8abc26a76e20821ed8c8f49ded04c1b00cf60f7cdd9477d175";
  const apkSha = "f0278c622c9ac2468c905caca697e9e35f1e2f4a82cd2874387509eaffd66ada";

  const copyWinChecksum = () => {
    navigator.clipboard.writeText(winSha);
    setCopiedWinSha(true);
    setTimeout(() => setCopiedWinSha(false), 2500);
  };

  const copyApkChecksum = () => {
    navigator.clipboard.writeText(apkSha);
    setCopiedApkSha(true);
    setTimeout(() => setCopiedApkSha(false), 2500);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.hp) return;

    if (!formData.consent) {
      setErrorMessage("Please accept the contact consent to proceed.");
      setFormStatus("error");
      return;
    }

    setFormStatus("submitting");
    setErrorMessage("");

    try {
      // The landing site is statically exported, so lead capture is handled by
      // the web app's API (with CORS) rather than a local route handler.
      const res = await fetch(`${APP_URL}/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          phone: formData.phone || undefined,
          business_type: formData.businessType,
          message: formData.message || undefined,
          consent: formData.consent,
          source: "landing_download_section",
          hp: formData.hp || undefined,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to submit demo request.");
      }

      setFormStatus("success");
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Error submitting request. Please try again.";
      setErrorMessage(msg);
      setFormStatus("error");
    }
  };

  return (
    <section
      id="download"
      className="py-24 md:py-36 bg-red text-white overflow-hidden"
    >
      <div className="w-full max-w-[94vw] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,620px)] gap-12 items-start">
          
          {/* Left Column: Heading + Intro Paragraph */}
          <div>
            <h2
              id="get-started-heading"
              className="font-headline font-black uppercase text-[clamp(3rem,8vw,8.5rem)] leading-[0.88] tracking-tight"
              style={{ overflowWrap: "normal", hyphens: "none" }}
            >
              <span className="block">GET</span>
              <span className="block">STARTED</span>
            </h2>

            <p className="mt-8 text-white/95 text-lg md:text-2xl font-normal leading-relaxed max-w-lg">
              Install the player on Windows PCs or Android standees, lock the screen with your PIN, and manage continuous looping ads from your portal.
            </p>

            {/* Quick Portal Switcher Pills */}
            <div className="mt-10 flex flex-wrap gap-4">
              <a
                href={`${APP_URL}/client`}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white text-red font-bold text-sm shadow-lg hover:bg-neutral-100 transition"
              >
                <span>Client Portal</span>
                <span className="text-xs bg-red/10 px-2 py-0.5 rounded-full">Ads &amp; Standees</span>
              </a>

              <a
                href={`${APP_URL}/admin`}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-black/60 border border-white/20 text-white font-bold text-sm backdrop-blur hover:bg-black/80 transition"
              >
                <Shield className="w-4 h-4 text-white" />
                <span>Admin Portal</span>
              </a>
            </div>
          </div>

          {/* Right Column: Download Card (Get in Windows + Get APK) + Demo Form */}
          <div className="flex flex-col gap-8 w-full max-w-[620px]">
            
            {/* The Unified Download Card */}
            <div
              id="download-unified-card"
              className="bg-white text-ink rounded-3xl p-6 sm:p-8 md:p-10 shadow-2xl space-y-8"
            >
              
              {/* OPTION 1: GET IT IN WINDOWS */}
              <div className="border-b border-neutral-100 pb-8">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5 text-red">
                    <Monitor className="w-6 h-6" />
                    <h3 className="font-headline font-bold text-xl uppercase tracking-wide">
                      Windows PC &amp; Standee
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-neutral-100 text-neutral-700 px-2.5 py-1 rounded-full">
                    Win 10 / 11
                  </span>
                </div>

                <p className="text-xs text-neutral-600 mb-4">
                  Run full-screen kiosk playback on any Windows laptop, desktop PC, or vertical commercial standee display.
                </p>

                {/* Specs */}
                <div className="grid grid-cols-3 gap-2 py-3 px-4 bg-neutral-50 rounded-xl text-xs mb-4 border border-neutral-100">
                  <div>
                    <span className="text-neutral-500 text-[11px] block">Version</span>
                    <span className="font-bold text-neutral-900">1.0.0</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 text-[11px] block">Format</span>
                    <span className="font-bold text-neutral-900">Kiosk Package</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 text-[11px] block">Checksum</span>
                    <button
                      type="button"
                      onClick={copyWinChecksum}
                      className="font-bold text-red hover:underline inline-flex items-center gap-1"
                    >
                      {copiedWinSha ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedWinSha ? "Copied" : "SHA-256"}</span>
                    </button>
                  </div>
                </div>

                {/* Direct Download Button: Get it in Windows */}
                <a
                  href="/downloads/AdScreen-Windows-Player.zip"
                  download="AdScreen-Windows-Player.zip"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full font-bold text-sm bg-ink text-white hover:bg-neutral-800 transition shadow-md focus:outline-none focus:ring-4 focus:ring-neutral-400"
                >
                  <Download className="w-4 h-4 text-red" />
                  <span>Get it in Windows</span>
                </a>
              </div>

              {/* OPTION 2: GET APK (ANDROID) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5 text-red">
                    <Smartphone className="w-6 h-6" />
                    <h3 className="font-headline font-bold text-xl uppercase tracking-wide">
                      Android Standee (APK)
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-red/10 text-red px-2.5 py-1 rounded-full">
                    Android 7.0+
                  </span>
                </div>

                <p className="text-xs text-neutral-600 mb-4">
                  Native Android appliance application for digital standees, Android tablets, and smart TV boxes with Lock Task mode.
                </p>

                {/* Specs */}
                <div className="grid grid-cols-3 gap-2 py-3 px-4 bg-neutral-50 rounded-xl text-xs mb-4 border border-neutral-100">
                  <div>
                    <span className="text-neutral-500 text-[11px] block">Version</span>
                    <span className="font-bold text-neutral-900">0.1.0</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 text-[11px] block">File size</span>
                    <span className="font-bold text-neutral-900">14.5 MB</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 text-[11px] block">Checksum</span>
                    <button
                      type="button"
                      onClick={copyApkChecksum}
                      className="font-bold text-red hover:underline inline-flex items-center gap-1"
                    >
                      {copiedApkSha ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedApkSha ? "Copied" : "SHA-256"}</span>
                    </button>
                  </div>
                </div>

                {/* Direct Download Button: Get APK */}
                <a
                  href={ANDROID_APK_URL}
                  download="AdScreen-Player-latest.apk"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full font-bold text-sm bg-red text-white hover:bg-red-dark transition shadow-md focus:outline-none focus:ring-4 focus:ring-red/30"
                >
                  <Download className="w-4 h-4" />
                  <span>Get APK</span>
                </a>
              </div>

              {/* HOW PAIRING WORKS */}
              <div className="pt-6 border-t border-neutral-100">
                <h4 className="font-bold text-xs uppercase tracking-wider text-neutral-600 mb-2">
                  How standee pairing works
                </h4>
                <ol className="space-y-1.5 text-xs text-neutral-700 list-decimal list-inside leading-relaxed">
                  <li>Generate a 6-character Standee Pairing Code from your Client Portal.</li>
                  <li>Run the player on Windows or Android and enter the code to link the screen.</li>
                  <li>Upload your photos or videos and click &quot;Start Ads&quot; to begin instant kiosk looping.</li>
                </ol>
              </div>

            </div>

            {/* Request a Demo Form Block */}
            <div
              id="lead-form"
              className="bg-white text-ink rounded-3xl p-6 sm:p-8 md:p-10 shadow-2xl"
            >
              <h3 className="font-headline font-bold text-2xl uppercase tracking-wide text-ink mb-6">
                {download.formHeading}
              </h3>

              {formStatus === "success" ? (
                <div className="p-6 bg-green-50 border border-green-200 rounded-2xl text-green-900 text-center">
                  <div className="w-12 h-12 bg-green-100 text-green-700 rounded-full flex items-center justify-center mx-auto mb-3">
                    <Check className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-lg mb-1">Thanks, we will contact you.</h4>
                  <p className="text-sm text-green-800">
                    Your request has been received. Our team will get in touch with you shortly.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleFormSubmit} className="space-y-4">
                  {errorMessage && (
                    <div className="p-3 bg-red/10 border border-red/20 rounded-xl text-red text-xs font-semibold">
                      {errorMessage}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="form-name"
                      className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-2"
                    >
                      Name *
                    </label>
                    <input
                      id="form-name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Your name or business name"
                      className="w-full px-4 py-3 rounded-full border border-neutral-300 text-ink text-sm focus:outline-none focus:ring-2 focus:ring-red focus:border-red transition"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form-email"
                      className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-2"
                    >
                      Email address *
                    </label>
                    <input
                      id="form-email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="name@business.com"
                      className="w-full px-4 py-3 rounded-full border border-neutral-300 text-ink text-sm focus:outline-none focus:ring-2 focus:ring-red focus:border-red transition"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form-phone"
                      className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-2"
                    >
                      Phone number (optional)
                    </label>
                    <input
                      id="form-phone"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="Enter phone number"
                      className="w-full px-4 py-3 rounded-full border border-neutral-300 text-ink text-sm focus:outline-none focus:ring-2 focus:ring-red focus:border-red transition"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form-business"
                      className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-2"
                    >
                      Business type
                    </label>
                    <select
                      id="form-business"
                      value={formData.businessType}
                      onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
                      className="w-full px-4 py-3 rounded-full border border-neutral-300 text-ink text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red focus:border-red transition"
                    >
                      {download.businessTypes.map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="form-message"
                      className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-2"
                    >
                      Message (optional)
                    </label>
                    <textarea
                      id="form-message"
                      rows={3}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="Tell us how many standees or screens you plan to install..."
                      className="w-full px-4 py-3 rounded-2xl border border-neutral-300 text-ink text-sm focus:outline-none focus:ring-2 focus:ring-red focus:border-red transition resize-none"
                    />
                  </div>

                  {/* Honeypot field for anti-spam */}
                  <div className="hidden" aria-hidden="true">
                    <input
                      type="text"
                      name="hp_field"
                      tabIndex={-1}
                      autoComplete="off"
                      value={formData.hp}
                      onChange={(e) => setFormData({ ...formData, hp: e.target.value })}
                    />
                  </div>

                  <div className="pt-2">
                    <label className="flex items-start gap-2.5 text-xs text-neutral-600 cursor-pointer">
                      <input
                        type="checkbox"
                        required
                        checked={formData.consent}
                        onChange={(e) => setFormData({ ...formData, consent: e.target.checked })}
                        className="mt-0.5 rounded border-neutral-300 text-red focus:ring-red"
                      />
                      <span>
                        I agree to receive a demo follow-up regarding commercial standee screen management.
                      </span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={formStatus === "submitting"}
                    className="w-full py-3.5 px-6 rounded-full font-bold text-sm bg-red text-white hover:bg-red-dark transition shadow-md disabled:opacity-60 disabled:cursor-not-allowed text-center"
                  >
                    {formStatus === "submitting" ? "Submitting..." : "Send Request"}
                  </button>
                </form>
              )}
            </div>

          </div>

        </div>
      </div>
    </section>
  );
}
