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

export default function ExploreVariantSegmented({
  composers,
  tempoIndications,
  tempoCategories,
  isSearching,
  onSearch,
}: PlaygroundVariantProps) {
  const { notify } = useToastNotification();
  const [tempoMode, setTempoMode] = useState<"categories" | "text">(
    "categories",
  );
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedIndications, setSelectedIndications] = useState<
    TempoIndicationState[]
  >([]);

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

    await onSearch({
      input,
      effectiveTempoIndicationIds,
      summaryLabel: formatSearchSummary({
        startYear,
        endYear,
        includeUndated: data.includeUndated,
        composerLabel: data.composer?.label ?? null,
        tempoSummary,
      }),
    });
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

  return (
    <form
      onSubmit={handleSubmit(onSubmit, onError)}
      onKeyDown={preventEnterKeySubmission}
      className="card bg-base-100 border border-base-300 shadow-sm"
    >
      <div className="card-body p-5 space-y-4">
        {/* Top Context Row */}
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="form-control w-28">
              <label className="label py-1">
                <span className="label-text text-xs font-medium">
                  Year from
                </span>
              </label>
              <input
                type="number"
                placeholder="e.g. 1850"
                className={`input input-sm input-bordered w-full ${
                  errors.startYear ? "input-error" : ""
                }`}
                {...register("startYear")}
              />
            </div>
            <span className="pb-2 text-sm opacity-60">–</span>
            <div className="form-control w-28">
              <label className="label py-1">
                <span className="label-text text-xs font-medium">Year to</span>
              </label>
              <input
                type="number"
                placeholder="e.g. 1920"
                className={`input input-sm input-bordered w-full ${
                  errors.endYear ? "input-error" : ""
                }`}
                {...register("endYear")}
              />
            </div>
            <label className="label cursor-pointer gap-2 pb-1.5 ml-1">
              <input
                type="checkbox"
                className="checkbox checkbox-sm checkbox-primary"
                {...register("includeUndated")}
              />
              <span className="label-text text-sm whitespace-nowrap">
                Include undated sources
              </span>
            </label>
          </div>

          <div className="flex-1 min-w-[240px]">
            <ControlledSelect
              name="composer"
              id="composer-segmented"
              label="Composer"
              control={control}
              options={composerOptions}
              formatOptionLabel={formatPersonOption}
              filterOption={filterPersonOption}
              fieldError={errors.composer as any}
            />
          </div>

          <div className="pb-0.5 ml-auto">
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary btn-sm px-6"
            >
              {loading && <span className="loading loading-spinner loading-xs" />}
              Search
            </button>
          </div>
        </div>

        {(errors.startYear || errors.endYear) && (
          <div className="text-xs text-error">
            {errors.startYear?.message || errors.endYear?.message}
          </div>
        )}

        {/* Full-width Tempo Panel with Exclusive Segmented Switch */}
        <div className="rounded-lg border border-base-300 bg-base-200/30 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Tempo filter</span>
              <span className="text-xs opacity-65">
                (active mode only is applied)
              </span>
            </div>
            <div className="join">
              <button
                type="button"
                onClick={() => setTempoMode("categories")}
                className={`btn btn-xs join-item gap-1.5 ${
                  tempoMode === "categories" ? "btn-primary" : "btn-outline"
                }`}
              >
                <span>By Tempo Category</span>
                {tempoMode !== "categories" && selectedCategoryIds.length > 0 && (
                  <span
                    className="badge badge-xs badge-warning"
                    title="Selection kept in memory (not applied while Text mode is active)"
                  >
                    {selectedCategoryIds.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTempoMode("text")}
                className={`btn btn-xs join-item gap-1.5 ${
                  tempoMode === "text" ? "btn-primary" : "btn-outline"
                }`}
              >
                <span>By Exact Tempo Text</span>
                {tempoMode !== "text" && selectedIndications.length > 0 && (
                  <span
                    className="badge badge-xs badge-warning"
                    title="Selection kept in memory (not applied while Category mode is active)"
                  >
                    {selectedIndications.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {tempoMode === "categories" ? (
            <TempoCategorySelector
              categories={tempoCategories}
              selectedCategoryIds={selectedCategoryIds}
              onChange={setSelectedCategoryIds}
              layout="pills"
            />
          ) : (
            <TempoTextSearchPanel
              tempoIndications={tempoIndications}
              selectedIndications={selectedIndications}
              onChange={setSelectedIndications}
              layout="standard"
            />
          )}
        </div>
      </div>
    </form>
  );
}
