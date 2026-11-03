import type { Metadata } from "next";
import "./globals.css";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: "AdScreen • Digital Advertising & Standee Network",
  description: "Commercial Digital Advertising & Dedicated Standee Kiosk Management SaaS",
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
    <html lang="en">
      <body className="antialiased min-h-screen bg-ivory-100 text-stone-900">
        {children}
      </body>
    </html>
  );
}
