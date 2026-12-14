import type { Metadata } from "next";
import { Archivo, DM_Sans } from "next/font/google";
import "./globals.css";
import { APP_NAME } from "@/config";
import { MotionProvider } from "@/context/MotionContext";
import { SmoothScroll } from "@/components/SmoothScroll";
import { CustomCursor } from "@/components/CustomCursor";

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["900"],
  variable: "--font-archivo",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — Turn Any Screen Into An Ad Screen`,
  description:
    "Play videos, images and web pages full-screen, and manage every screen from one central dashboard. Android-first commercial digital signage & kiosk player.",
  metadataBase: new URL("https://adscreenplatform.pages.dev"),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${APP_NAME} — Turn Any Screen Into An Ad Screen`,
    description:
      "Play videos, images and web pages full-screen, and manage every screen from one central dashboard.",
    url: "https://adscreenplatform.pages.dev",
    siteName: APP_NAME,
    images: [
      {
        url: "/og-image.jpg",
        width: 1920,
        height: 1080,
        alt: `${APP_NAME} Digital Standee Display`,
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${APP_NAME} — Turn Any Screen Into An Ad Screen`,
    description:
      "Play videos, images and web pages full-screen, and manage every screen from one central dashboard.",
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: APP_NAME,
    operatingSystem: "Android",
    applicationCategory: "BusinessApplication",
    description:
      "Play videos, images and web pages full-screen, and manage every screen from one central dashboard.",
    softwareVersion: "1.0.0",
  };

  return (
    <html lang="en" className={`${archivo.variable} ${dmSans.variable}`}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="bg-white text-ink font-body antialiased selection:bg-red selection:text-white">
        <MotionProvider>
          <SmoothScroll>
            <CustomCursor />
            {children}
          </SmoothScroll>
        </MotionProvider>
      </body>
    </html>
  );
}
