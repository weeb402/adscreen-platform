import React from "react";
import Link from "next/link";
import { APP_NAME } from "@/config";

export const metadata = {
  title: `Privacy Policy — ${APP_NAME}`,
  description: `Privacy policy and data processing details for ${APP_NAME}.`,
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-white text-ink py-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center text-sm font-semibold text-red hover:underline mb-8"
        >
          ← Return to {APP_NAME} Home
        </Link>

        <h1 className="font-headline font-black uppercase text-4xl sm:text-5xl text-ink tracking-tight mb-4">
          Privacy Policy
        </h1>
        <p className="text-sm text-neutral-500 mb-10">Last updated: November 2026</p>

        <div className="space-y-8 text-neutral-700 leading-relaxed text-base">
          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              1. Information We Collect
            </h2>
            <p>
              When you submit a demo request or contact form on {APP_NAME}, we collect the contact details you voluntarily provide:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Full Name</li>
              <li>Work Email Address</li>
              <li>Phone Number (optional)</li>
              <li>Business Type (e.g., Retail, Café, Clinic, Salon)</li>
              <li>Message content (optional)</li>
            </ul>
            <p className="mt-3">
              We do not track visitors or build behavioral profiles across third-party websites. When you download the standalone APK, we do not require user account creation or collect device identifiers prior to installation.
            </p>
          </section>

          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              2. How We Use Your Information
            </h2>
            <p>
              The information collected through our contact form is used solely to:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Respond directly to your demo request or platform inquiry.</li>
              <li>Coordinate product demonstrations or technical onboarding for your digital screens.</li>
              <li>Send critical administrative updates regarding platform features or security advisories.</li>
            </ul>
            <p className="mt-3">
              We never sell, rent, or trade your contact information to third-party advertisers or brokers.
            </p>
          </section>

          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              3. Data Retention &amp; Security
            </h2>
            <p>
              Inquiries and lead requests are stored in a secure cloud database protected by Row Level Security (RLS) and strict access controls. Data is retained only for the duration necessary to satisfy customer inquiries and active commercial engagements, after which it is permanently purged.
            </p>
          </section>

          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              4. Your Rights
            </h2>
            <p>
              Depending on your location, you may have the right to request access to the personal data we hold about you, request corrections, or request deletion of your records. To exercise any of these rights, please submit a request via{" "}
              <Link href="/#lead-form" className="text-red font-semibold hover:underline">
                our demo &amp; inquiry form
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
