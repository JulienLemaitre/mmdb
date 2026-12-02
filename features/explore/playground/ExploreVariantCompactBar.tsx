"use client";

import React, { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import ControlledSelect from "@/ui/form/ControlledSelect";
import preventEnterKeySubmission from "@/utils/preventEnterKeySubmission";
import {
  toastNotificationAction,
  useToastNotification,
} from "@/context/toastNotification";
import { formatPersonOption, getPersonOption } from "@/features/composer/utils";
import { filterPersonOption } from "@/utils/selectFilterOption";
import TempoCategorySelector from "@/features/explore/playground/TempoCategorySelector";
import TempoTextSearchPanel from "@/features/explore/playground/TempoTextSearchPanel";
import {
  formatSearchSummary,
  PlaygroundFormOutput,
  PlaygroundFormValues,
  playgroundSearchSchema,
  PlaygroundVariantProps,
  resolveCategoryIndicationIds,
} from "@/features/explore/playground/types";
import { SearchFormInput, TempoIndicationState } from "@/types/formTypes";

export default function ExploreVariantCompactBar({
  composers,
  tempoIndications,
  tempoCategories,
  isSearching,
  resultCount,
  onSearch,
}: PlaygroundVariantProps) {
  const { notify } = useToastNotification();
  const [tempoMode, setTempoMode] = useState<"any" | "categories" | "text">(
    "any",
  );
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedIndications, setSelectedIndications] = useState<
    TempoIndicationState[]
  >([]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [lastSubmittedSummary, setLastSubmittedSummary] = useState<
    string | null
  >(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<PlaygroundFormValues, unknown, PlaygroundFormOutput>({
    resolver: zodResolver(playgroundSearchSchema),
    defaultValues: {
      startYear: "",
      endYear: "",
      includeUndated: true,
      composer: null,
    },
  });

  const composerOptions = useMemo(
    () => composers.map((c) => getPersonOption(c)),
    [composers],
  );

  const onSubmit = async (data: PlaygroundFormOutput) => {
    const startYear =
      typeof data.startYear === "number" && !Number.isNaN(data.startYear)
        ? data.startYear
        : null;
    const endYear =
      typeof data.endYear === "number" && !Number.isNaN(data.endYear)
        ? data.endYear
        : null;

    const input: SearchFormInput = {
      startYear,
      endYear,
      includeUndated: data.includeUndated,
      composer: data.composer ?? null,
    };

    let effectiveTempoIndicationIds: string[] = [];
    let tempoSummary = "Any tempo";

    if (tempoMode === "categories" && selectedCategoryIds.length > 0) {
      input.tempoCategoryIds = selectedCategoryIds;
      effectiveTempoIndicationIds = resolveCategoryIndicationIds(
        tempoCategories,
        selectedCategoryIds,
      );
      const names = tempoCategories
        .filter((c) => selectedCategoryIds.includes(c.id))
        .map((c) => c.name);
      tempoSummary = `Categories: ${names.join(", ")}`;
    } else if (tempoMode === "text" && selectedIndications.length > 0) {
      effectiveTempoIndicationIds = selectedIndications.map((ti) => ti.id);
      input.tempoIndicationIds = effectiveTempoIndicationIds;
      tempoSummary = `${selectedIndications.length} exact tempo indication${selectedIndications.length > 1 ? "s" : ""}`;
    }

    const summaryLabel = formatSearchSummary({
      startYear,
      endYear,
      includeUndated: data.includeUndated,
      composerLabel: data.composer?.label ?? null,
      tempoSummary,
    });

    await onSearch({
      input,
      effectiveTempoIndicationIds,
      summaryLabel,
    });

    setLastSubmittedSummary(summaryLabel);
    setIsCollapsed(true);
  };

  const onError = (formErrors: Record<string, { message?: string }>) => {
    const errorMessages = Object.entries(formErrors)
      .map(([key, err]) => `${key}: ${err?.message ?? "Invalid value"}`)
      .join(" | ");
    notify(
      toastNotificationAction.ERROR,
      errorMessages || "Please check your search filters.",
    );
  };

  const loading = isSubmitting || isSearching;

  if (isCollapsed && lastSubmittedSummary) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-base-100 border border-base-300 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{lastSubmittedSummary}</span>
          {resultCount !== null && (
            <span className="badge badge-sm badge-neutral">
              {`${resultCount} source${resultCount > 1 ? "s" : ""}`}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          className="btn btn-outline btn-xs"
        >
          Edit search
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit, onError)}
      onKeyDown={preventEnterKeySubmission}
      className="card bg-base-100 border border-base-300 shadow-sm"
    >
      <div className="card-body p-4 space-y-3">
        {/* Single-line Compact Query Bar */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              placeholder="From"
              aria-label="Start year"
              className={`input input-sm input-bordered w-24 ${
                errors.startYear ? "input-error" : ""
              }`}
              {...register("startYear")}
            />
            <span className="opacity-60">–</span>
            <input
              type="number"
              placeholder="To"
              aria-label="End year"
              className={`input input-sm input-bordered w-24 ${
                errors.endYear ? "input-error" : ""
              }`}
              {...register("endYear")}
            />
          </div>

          <label className="label cursor-pointer gap-1.5 py-1">
            <input
              type="checkbox"
              className="toggle toggle-xs toggle-primary"
              {...register("includeUndated")}
            />
            <span className="label-text text-xs font-medium whitespace-nowrap">
              Undated
            </span>
          </label>

          <div className="flex-1 min-w-[210px]">
            <ControlledSelect
              name="composer"
              id="composer-compact"
              label="Composer"
              control={control}
              options={composerOptions}
              formatOptionLabel={formatPersonOption}
              filterOption={filterPersonOption}
              fieldError={errors.composer as any}
            />
          </div>

          <div className="join">
            <button
              type="button"
              onClick={() => setTempoMode("any")}
              className={`btn btn-xs join-item ${
                tempoMode === "any" ? "btn-primary" : "btn-outline"
              }`}
            >
              Any tempo
            </button>
            <button
              type="button"
              onClick={() => setTempoMode("categories")}
              className={`btn btn-xs join-item gap-1 ${
                tempoMode === "categories" ? "btn-primary" : "btn-outline"
              }`}
            >
              <span>Categories</span>
              {selectedCategoryIds.length > 0 && (
                <span className="badge badge-xs badge-neutral">
                  {selectedCategoryIds.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTempoMode("text")}
              className={`btn btn-xs join-item gap-1 ${
                tempoMode === "text" ? "btn-primary" : "btn-outline"
              }`}
            >
              <span>Exact text</span>
              {selectedIndications.length > 0 && (
                <span className="badge badge-xs badge-neutral">
                  {selectedIndications.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary btn-sm px-5"
            >
              {loading && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Search
            </button>
            {lastSubmittedSummary && (
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                className="btn btn-ghost btn-sm"
              >
                Collapse
              </button>
            )}
          </div>
        </div>

        {(errors.startYear || errors.endYear) && (
          <div className="text-xs text-error">
            {errors.startYear?.message || errors.endYear?.message}
          </div>
        )}

        {/* Contextual Tempo Drawer */}
        {tempoMode === "categories" && (
          <div className="pt-2 border-t border-base-300">
            <TempoCategorySelector
              categories={tempoCategories}
              selectedCategoryIds={selectedCategoryIds}
              onChange={setSelectedCategoryIds}
              layout="compact-ribbon"
            />
          </div>
        )}

        {tempoMode === "text" && (
          <div className="pt-2 border-t border-base-300">
            <TempoTextSearchPanel
              tempoIndications={tempoIndications}
              selectedIndications={selectedIndications}
              onChange={setSelectedIndications}
              layout="inline"
            />
          </div>
        )}
      </div>
    </form>
  );
}
