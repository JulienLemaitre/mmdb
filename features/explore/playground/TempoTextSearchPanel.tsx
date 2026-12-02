"use client";

import React, { useMemo, useState } from "react";
import { TempoIndicationState } from "@/types/formTypes";

type TempoTextSearchPanelProps = {
  tempoIndications: TempoIndicationState[];
  selectedIndications: TempoIndicationState[];
  onChange: (selected: TempoIndicationState[]) => void;
  layout?: "standard" | "workbench" | "inline";
};

const MIN_SEARCH_LENGTH = 2;

export default function TempoTextSearchPanel({
  tempoIndications,
  selectedIndications,
  onChange,
  layout = "standard",
}: TempoTextSearchPanelProps) {
  const [searchTerm, setSearchTerm] = useState("");

  const trimmedTerm = searchTerm.trim();
  const isSearchActive = trimmedTerm.length >= MIN_SEARCH_LENGTH;

  const filteredIndications = useMemo(() => {
    if (!isSearchActive) return [];
    const lower = trimmedTerm.toLowerCase();
    return tempoIndications.filter((indication) =>
      indication.text.toLowerCase().includes(lower),
    );
  }, [isSearchActive, trimmedTerm, tempoIndications]);

  const selectedIdSet = useMemo(
    () => new Set(selectedIndications.map((item) => item.id)),
    [selectedIndications],
  );

  const toggleIndication = (indication: TempoIndicationState) => {
    if (selectedIdSet.has(indication.id)) {
      onChange(selectedIndications.filter((ti) => ti.id !== indication.id));
    } else {
      onChange([...selectedIndications, indication]);
    }
  };

  const handleAddAllMatching = () => {
    if (filteredIndications.length === 0) return;
    const merged = [...selectedIndications];
    filteredIndications.forEach((indication) => {
      if (!selectedIdSet.has(indication.id)) {
        merged.push(indication);
      }
    });
    onChange(merged);
  };

  const selectedChipsBlock = (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium opacity-75">
          {`Selected (${selectedIndications.length})`}
        </span>
        {selectedIndications.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="btn btn-ghost btn-xs text-error"
          >
            Clear all
          </button>
        )}
      </div>
      {selectedIndications.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selectedIndications.map((ti) => (
            <span
              key={ti.id}
              className="badge badge-primary gap-1 py-2.5 text-xs"
            >
              <span>{ti.text}</span>
              <button
                type="button"
                aria-label={`Remove ${ti.text}`}
                onClick={() =>
                  onChange(selectedIndications.filter((x) => x.id !== ti.id))
                }
                className="hover:opacity-75 font-bold cursor-pointer ml-0.5"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div className="text-xs opacity-60">
          No tempo indication selected (all tempos included).
        </div>
      )}
    </div>
  );

  const searchInputRow = (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        placeholder="Type at least 2 characters (e.g. allegro, adagio)..."
        className="input input-sm input-bordered flex-1 min-w-[220px]"
      />
      {isSearchActive && (
        <>
          <span className="text-xs opacity-75 whitespace-nowrap">
            {`${filteredIndications.length} matching`}
          </span>
          <button
            type="button"
            disabled={filteredIndications.length === 0}
            onClick={handleAddAllMatching}
            className="btn btn-accent btn-xs"
          >
            Add all matching
          </button>
        </>
      )}
    </div>
  );

  const suggestionsBlock = isSearchActive ? (
    filteredIndications.length > 0 ? (
      <div
        className={
          layout === "workbench"
            ? "max-h-52 overflow-y-auto border border-base-300 rounded-lg p-2 bg-base-100"
            : "max-h-44 overflow-y-auto"
        }
      >
        <ul className="flex flex-wrap gap-1.5">
          {filteredIndications.map((indication) => {
            const isSelected = selectedIdSet.has(indication.id);
            return (
              <li key={indication.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggleIndication(indication)}
                  className={`btn btn-xs font-normal text-xs ${
                    isSelected ? "btn-primary" : "btn-outline border-base-300"
                  }`}
                >
                  {indication.text}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ) : (
      <div className="text-xs opacity-70 py-1">
        No matching tempo indications for &ldquo;{trimmedTerm}&rdquo;.
      </div>
    )
  ) : (
    <div className="text-xs opacity-60">
      Enter at least 2 characters to search tempo indications.
    </div>
  );

  if (layout === "workbench") {
    return (
      <div className="space-y-3">
        <div className="p-2.5 rounded-lg bg-base-200/50 border border-base-300">
          {selectedChipsBlock}
        </div>
        {searchInputRow}
        {suggestionsBlock}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {searchInputRow}
      {suggestionsBlock}
      <div className="pt-2 border-t border-base-300">{selectedChipsBlock}</div>
    </div>
  );
}
