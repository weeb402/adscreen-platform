"use client";

import React, { useState } from "react";
import { CATALOGUE_PRODUCTS, ProductItem } from "@/data/products";
import { CatalogueNavbar } from "@/components/catalogue/CatalogueNavbar";
import { CatalogueHero } from "@/components/catalogue/CatalogueHero";
import { FloatingActionBar } from "@/components/catalogue/FloatingActionBar";
import { CoreStandardStrip } from "@/components/catalogue/CoreStandardStrip";
import { CategoryTiles } from "@/components/catalogue/CategoryTiles";
import { ModelSection } from "@/components/catalogue/ModelSection";
import { ScreenWipeSection } from "@/components/catalogue/ScreenWipeSection";
import { SoftwareSection } from "@/components/catalogue/SoftwareSection";
import { ContactSection } from "@/components/catalogue/ContactSection";
import { CatalogueFooter } from "@/components/catalogue/CatalogueFooter";
import { QuoteModal } from "@/components/catalogue/QuoteModal";

export function CatalogueView() {
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [modalProduct, setModalProduct] = useState<ProductItem | null>(null);
  const [modalModel, setModalModel] = useState<string | undefined>(undefined);

  const seenCategories = new Set<string>();

  function handleOpenQuote(product?: ProductItem, model?: string) {
    const targetProduct = product || CATALOGUE_PRODUCTS[0];
    setModalProduct(targetProduct);
    setModalModel(model || targetProduct.models[0]);
    setQuoteModalOpen(true);
  }

  return (
    <div id="top" className="min-h-screen bg-paper font-body text-ink flex flex-col selection:bg-red selection:text-white">
      <CatalogueNavbar />

      <main className="flex-1">
        <CatalogueHero />

        <CoreStandardStrip />

        <CategoryTiles />

        <ScreenWipeSection />

        <section id="products" aria-label="Digital Signage Models" className="bg-paper">
          {CATALOGUE_PRODUCTS.map((product, globalIndex) => {
            const isFirstInCategory = !seenCategories.has(product.category);
            seenCategories.add(product.category);

            return (
              <ModelSection
                key={product.id}
                product={product}
                index={globalIndex}
                totalCount={CATALOGUE_PRODUCTS.length}
                isFirstInCategory={isFirstInCategory}
                onOpenQuote={(prod, model) => handleOpenQuote(prod, model)}
              />
            );
          })}
        </section>

        <SoftwareSection />

        <ContactSection />
      </main>

      <CatalogueFooter />

      <FloatingActionBar
        onEnquire={() => handleOpenQuote(CATALOGUE_PRODUCTS[0])}
        hidden={quoteModalOpen}
      />

      <QuoteModal
        isOpen={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        product={modalProduct}
        selectedModel={modalModel}
      />
    </div>
  );
}
