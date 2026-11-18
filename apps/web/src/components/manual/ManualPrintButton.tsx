"use client";

import { Printer } from "lucide-react";

export function ManualPrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 print:hidden"
    >
      <Printer className="h-4 w-4" />
      Print / Save Manual as PDF
    </button>
  );
}
