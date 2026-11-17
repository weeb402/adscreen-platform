"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

type CopyShaButtonProps = {
  sha256: string;
  className?: string;
  label?: string;
};

export function CopyShaButton({
  sha256,
  className,
  label = "Copy SHA-256",
}: CopyShaButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(sha256);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard can be blocked on insecure origins; the hash stays visible.
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "SHA-256 copied" : "Copy SHA-256 checksum"}
      className={
        className ??
        "inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 transition hover:border-white/30 hover:bg-white/10"
      }
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-400" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {copied ? "Copied" : label}
    </button>
  );
}
