import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { APP_NAME } from "@/lib/constants";

const archivo = localFont({
  src: "../fonts/Archivo-latin.woff2",
  weight: "800 900",
  variable: "--font-archivo",
  display: "swap",
});

const dmSans = localFont({
  src: "../fonts/DMSans-latin.woff2",
  weight: "400 700",
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} Console — Screen & Standee Management`,
  description: "Centralized Screen & Standee Digital Advertising Management",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${archivo.variable} ${dmSans.variable}`}>
      <body className="antialiased min-h-screen bg-white text-neutral-900 font-sans">
        {children}
      </body>
    </html>
  );
}
