import React from "react";
import Link from "next/link";
import { APP_NAME } from "@/config";

export const metadata = {
  title: `Terms of Service — ${APP_NAME}`,
  description: `Terms of service and software licensing conditions for ${APP_NAME}.`,
};

export default function TermsPage() {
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
          Terms of Service
        </h1>
        <p className="text-sm text-neutral-500 mb-10">Last updated: November 2026</p>

        <div className="space-y-8 text-neutral-700 leading-relaxed text-base">
          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              1. Platform Usage &amp; Android App
            </h2>
            <p>
              {APP_NAME} provides digital signage management software and an Android native player application designed to display verified media content and web pages on commercial screens and standalone kiosks. You agree to use the software solely for lawful digital advertising, informational display, and kiosk management purposes.
            </p>
          </section>

          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              2. Kiosk Mode &amp; Device Administration
            </h2>
            <p>
              Hardware lock features (including Android LockTask mode and dedicated kiosk locks) require explicit device owner provisioning or administrator PIN configuration. {APP_NAME} does not bypass operating system security models, and operators are solely responsible for physical device custody and maintaining administrative recovery keys.
            </p>
          </section>

          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              3. Content &amp; Intellectual Property
            </h2>
            <p>
              You retain all ownership rights to any media, videos, imagery, and external web content uploaded or scheduled through {APP_NAME}. You represent and warrant that you hold all necessary licenses and copyrights for broadcast content displayed on public screens.
            </p>
          </section>

          <section>
            <h2 className="font-headline font-bold text-xl uppercase text-ink mb-3">
              4. Disclaimer of Warranties
            </h2>
            <p>
              The platform and downloadable player software are provided on an &quot;as is&quot; and &quot;as available&quot; basis without warranties of uninterrupted uptime. Offline caching ensures continuous playback during transient network interruptions for pre-cached media files.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
