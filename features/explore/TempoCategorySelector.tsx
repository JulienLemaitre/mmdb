"use client";

import React, { useMemo, useState } from "react";
import { TempoCategoryOption, TempoIndicationState } from "@/types/formTypes";

type TempoCategorySelectorProps = {
  categories: TempoCategoryOption[];
  selectedCategoryIds: string[];
  onChange: (selectedIds: string[]) => void;
  layout?: "pills" | "spectrum" | "compact-ribbon";
  tempoIndications?: TempoIndicationState[];
  showInspector?: boolean;
  onSwitchToExactMode?: (indications: TempoIndicationState[]) => void;
};

export default function TempoCategorySelector({
  categories,
  selectedCategoryIds,
  onChange,
  layout = "pills",
  tempoIndications = [],
  showInspector = false,
  onSwitchToExactMode,
}: TempoCategorySelectorProps) {
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const orderedCategories = useMemo(
    () => [...categories].sort((a, b) => a.rank - b.rank),
    [categories],
  );

  const coveredIndications = useMemo(() => {
    if (selectedCategoryIds.length === 0) return [];
    const idSet = new Set<string>();
    orderedCategories.forEach((cat) => {
      if (selectedCategoryIds.includes(cat.id)) {
        cat.tempoIndicationIds.forEach((id) => idSet.add(id));
      }
    });
    return tempoIndications
      .filter((ti) => idSet.has(ti.id))
      .sort((a, b) => a.text.localeCompare(b.text));
  }, [orderedCategories, selectedCategoryIds, tempoIndications]);

  const coveredIndicationCount = useMemo(() => {
    const idSet = new Set<string>();
    orderedCategories.forEach((cat) => {
      if (selectedCategoryIds.includes(cat.id)) {
        cat.tempoIndicationIds.forEach((id) => idSet.add(id));
      }
    });
    return idSet.size;
  }, [orderedCategories, selectedCategoryIds]);

  const toggleCategory = (categoryId: string) => {
    if (selectedCategoryIds.includes(categoryId)) {
      onChange(selectedCategoryIds.filter((id) => id !== categoryId));
    } else {
      onChange([...selectedCategoryIds, categoryId]);
    }
  };

  if (orderedCategories.length === 0) {
    return (
      <div className="text-sm opacity-70 py-2">
        No tempo categories available.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {layout === "spectrum" ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {orderedCategories.map((category) => {
            const isSelected = selectedCategoryIds.includes(category.id);
            const isEmpty = category.tempoIndicationCount === 0;
            return (
              <button
                key={category.id}
                type="button"
                disabled={isEmpty}
                title={
                  isEmpty
                    ? "No linked tempo indications"
                    : `${category.name} (${category.tempoIndicationCount} indications)`
                }
                aria-pressed={isSelected}
                onClick={() => toggleCategory(category.id)}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors ${
                  isSelected
                    ? "bg-primary text-primary-content border-primary font-medium"
                    : "bg-base-100 border-base-300 hover:border-primary/60"
                } ${isEmpty ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <span className="text-sm truncate">{category.name}</span>
                <span
                  className={`badge badge-xs ml-2 ${
                    isSelected ? "badge-neutral" : "badge-ghost"
                  }`}
                >
                  {category.tempoIndicationCount}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div
          className={`flex flex-wrap items-center ${
            layout === "compact-ribbon" ? "gap-1.5" : "gap-2"
          }`}
        >
          {orderedCategories.map((category) => {
            const isSelected = selectedCategoryIds.includes(category.id);
            const isEmpty = category.tempoIndicationCount === 0;
            return (
              <button
                key={category.id}
                type="button"
                disabled={isEmpty}
                title={
                  isEmpty
                    ? "No linked tempo indications"
                    : `${category.name} (${category.tempoIndicationCount} indications)`
                }
                aria-pressed={isSelected}
                onClick={() => toggleCategory(category.id)}
                className={`btn ${
                  layout === "compact-ribbon" ? "btn-xs" : "btn-sm"
                } rounded-full gap-1.5 ${
                  isSelected ? "btn-primary" : "btn-outline border-base-300"
                }`}
              >
                <span>{category.name}</span>
                <span
                  className={`badge badge-xs ${
                    isSelected ? "badge-neutral" : "badge-ghost"
                  }`}
                >
                  {category.tempoIndicationCount}
                </span>
              </button>
            );
          })}
          {selectedCategoryIds.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="btn btn-ghost btn-xs text-error"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {layout === "spectrum" && selectedCategoryIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="opacity-75">
            {`${selectedCategoryIds.length} categor${selectedCategoryIds.length > 1 ? "ies" : "y"} selected (${coveredIndicationCount} tempo indications)`}
          </span>
          <button
            type="button"
            onClick={() => onChange([])}
            className="btn btn-ghost btn-xs text-error"
          >
            Clear selection
          </button>
        </div>
      )}

      {showInspector && selectedCategoryIds.length > 0 && (
        <div className="border border-base-300 rounded-lg bg-base-200/40 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setInspectorOpen((prev) => !prev)}
              className="btn btn-ghost btn-xs px-1 font-medium"
            >
              {inspectorOpen ? "▾" : "▸"}{" "}
              {`View included tempo indications (${coveredIndicationCount})`}
            </button>
            {onSwitchToExactMode && coveredIndications.length > 0 && (
              <button
                type="button"
                onClick={() => onSwitchToExactMode(coveredIndications)}
                className="btn btn-outline btn-xs"
              >
                Switch to exact mode with these indications
              </button>
            )}
          </div>
          {inspectorOpen && (
            <div className="mt-2 pt-2 border-t border-base-300 max-h-40 overflow-y-auto flex flex-wrap gap-1">
              {coveredIndications.length > 0 ? (
                coveredIndications.map((ti) => (
                  <span
                    key={ti.id}
                    className="badge badge-sm badge-ghost text-xs"
                  >
                    {ti.text}
                  </span>
                ))
              ) : (
                <span className="text-xs opacity-70">
                  Loading tempo indication details...
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
