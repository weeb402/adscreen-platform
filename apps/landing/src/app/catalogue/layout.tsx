import type { Metadata } from "next";
import React from "react";
import { DEWANJI_BRAND, CATALOGUE_PRODUCTS } from "@/data/products";

export const metadata: Metadata = {
  title: "Digital Signage in Jaipur | Dewanji Smart Home",
  description:
    "Explore Digital Signage Hub AI Virtual Try-On standees, commercial floor displays, easel standees, video walls, and touch kiosks in Jaipur by Dewanji Smart Home.",
  keywords: [
    "Digital Signage Hub",
    "AI Virtual Try-On Standee",
    "AI Fashion Kiosk Jaipur",
    "Digital Standee Jaipur",
    "Commercial Display Rajasthan",
    "Easel Standee",
    "Floor Standee Jaipur",
    "Video Wall Jaipur",
    "Interactive Kiosk Jaipur",
    "Dewanji Smart Home",
  ],
  alternates: {
    canonical: "/catalogue",
  },
  openGraph: {
    title: "Digital Signage in Jaipur | Dewanji Smart Home",
    description:
      "Commercial digital standees, 4K video walls, and touch kiosks in Jaipur. Industrial 24x7 hardware with local warranty and on-site installation.",
    url: "/catalogue",
    siteName: "Dewanji Smart Home",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "/catalogue/dsh-easel-standee.webp",
        width: 1200,
        height: 630,
        alt: "Dewanji Smart Home Digital Signage Hub Catalogue Jaipur",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Digital Signage in Jaipur | Dewanji Smart Home",
    description:
      "Commercial digital standees, 4K video walls, and kiosks in Jaipur by Dewanji Smart Home.",
    images: ["/catalogue/dsh-easel-standee.webp"],
  },
};

export default function CatalogueLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const localBusinessSchema = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: DEWANJI_BRAND.name,
    description: DEWANJI_BRAND.tagline,
    url: "https://dewanjismarthome.com/catalogue",
  };

  const productListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: CATALOGUE_PRODUCTS.map((p, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      item: {
        "@type": "Product",
        name: p.title,
        description: p.description,
        image: `https://dewanjismarthome.com${p.heroImage}`,
        brand: {
          "@type": "Brand",
          name: "Digital Signage Hub",
        },
        offers: {
          "@type": "Offer",
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
          seller: {
            "@type": "Organization",
            name: DEWANJI_BRAND.name,
          },
        },
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productListSchema) }}
      />
      {children}
    </>
  );
}
