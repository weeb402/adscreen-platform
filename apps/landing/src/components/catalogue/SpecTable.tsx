"use client";

import React, { useState } from "react";
import { ProductSpec } from "@/data/products";

interface SpecTableProps {
  models: string[];
  specs: ProductSpec[];
  selectedIndex?: number;
  onChangeSelectedIndex?: (idx: number) => void;
  onSelectModel?: (model: string) => void;
  className?: string;
}

function getSizeChip(code: string): string {
  const m = code.match(/(\d+(?:\.\d+)?)$/);
  return m ? `${m[1]}"` : code;
}

export function SpecTable({
  models,
  specs,
  selectedIndex,
  onChangeSelectedIndex,
  onSelectModel,
  className = "",
}: SpecTableProps) {
  const [localIndex, setLocalIndex] = useState(0);
  const activeIdx = selectedIndex !== undefined ? selectedIndex : localIndex;
  const activeModel = models[activeIdx] || models[0];

  function handleSelectIdx(idx: number) {
    setLocalIndex(idx);
    onChangeSelectedIndex?.(idx);
  }

  return (
    <div className={`w-full ${className}`}>
      {/* Mobile: 44px segmented size switch above a single clean stacked spec list */}
      <div className="sm:hidden space-y-3">
        <div
          role="tablist"
          aria-label="Mobile size switch"
          className="inline-flex h-11 items-center rounded-full bg-mist p-1"
        >
          {models.map((code, idx) => (
            <button
              key={code}
              type="button"
              role="tab"
              aria-selected={activeIdx === idx}
              onClick={() => handleSelectIdx(idx)}
              className={`h-9 px-4 rounded-full text-[14px] font-medium transition-colors ${
                activeIdx === idx ? "bg-ink text-white" : "text-ink/75"
              }`}
            >
              {getSizeChip(code)}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-ink/15 bg-paper overflow-hidden">
          <div className="px-4 py-3 bg-mist flex items-center justify-between gap-2 border-b border-ink/10">
            <span className="text-[14px] font-medium text-ink">{activeModel}</span>
            {onSelectModel && (
              <button
                type="button"
                onClick={() => onSelectModel(activeModel)}
                className="text-[14px] font-medium text-red hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red rounded px-1"
              >
                Request quote
              </button>
            )}
          </div>
          <dl className="divide-y divide-ink/10">
            {specs.map((row) => (
              <div
                key={row.label}
                className="px-4 py-3 flex flex-col gap-0.5 text-[14px]"
              >
                <dt className="text-[14px] uppercase tracking-[0.06em] text-ink/65">
                  {row.label}
                </dt>
                <dd className="text-[15px] text-ink font-medium">
                  {row.values[activeModel] || "-"}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Tablet & desktop: crisp hairline multi-size comparison table */}
      <div className="hidden sm:block overflow-x-auto rounded-xl border border-ink/15 bg-paper">
        <table className="w-full text-left border-collapse text-[14px]">
          <thead>
            <tr className="bg-mist border-b border-ink/15">
              <th className="py-3 px-4 font-medium uppercase tracking-[0.12em] text-[13px] text-ink/65 w-1/3">
                Specification
              </th>
              {models.map((model) => (
                <th
                  key={model}
                  className="py-3 px-4 font-medium text-ink text-[14px] border-l border-ink/10"
                >
                  {model}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {specs.map((row) => (
              <tr key={row.label} className="bg-paper hover:bg-mist/50 transition-colors">
                <td className="py-2.5 px-4 text-[13px] uppercase tracking-[0.06em] text-ink/65">
                  {row.label}
                </td>
                {models.map((model) => (
                  <td
                    key={model}
                    className="py-2.5 px-4 text-[15px] text-ink/90 border-l border-ink/10"
                  >
                    {row.values[model] || "-"}
                  </td>
                ))}
              </tr>
            ))}

            {onSelectModel && (
              <tr className="bg-mist/50 border-t border-ink/10">
                <td className="py-3 px-4 text-[13px] uppercase tracking-[0.12em] text-ink/65">
                  Quote
                </td>
                {models.map((model) => (
                  <td key={model} className="py-3 px-4 border-l border-ink/10">
                    <button
                      type="button"
                      onClick={() => onSelectModel(model)}
                      className="text-[14px] font-medium text-red hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red rounded px-1 -ml-1"
                    >
                      Enquire {model}
                    </button>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
