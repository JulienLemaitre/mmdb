"use client";

import React, { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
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

export default function ExploreVariantWorkbench({
  composers,
  tempoIndications,
  tempoCategories,
  isSearching,
  onSearch,
}: PlaygroundVariantProps) {
  const { notify } = useToastNotification();
  const [tempoTab, setTempoTab] = useState<"categories" | "text">("categories");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedIndications, setSelectedIndications] = useState<
    TempoIndicationState[]
  >([]);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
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

  const watchedStartYear = useWatch({ control, name: "startYear" });
  const watchedEndYear = useWatch({ control, name: "endYear" });
  const watchedIncludeUndated = useWatch({ control, name: "includeUndated" });
  const watchedComposer = useWatch({ control, name: "composer" });

  const composerOptions = useMemo(
    () => composers.map((c) => getPersonOption(c)),
    [composers],
  );

  const liveSummary = useMemo(() => {
    const startNum =
      watchedStartYear && !Number.isNaN(Number(watchedStartYear))
        ? Number(watchedStartYear)
        : null;
    const endNum =
      watchedEndYear && !Number.isNaN(Number(watchedEndYear))
        ? Number(watchedEndYear)
        : null;

    let tempoSummary = "Any tempo";
    if (tempoTab === "categories" && selectedCategoryIds.length > 0) {
      const coveredCount = resolveCategoryIndicationIds(
        tempoCategories,
        selectedCategoryIds,
      ).length;
      tempoSummary = `${selectedCategoryIds.length} tempo categor${selectedCategoryIds.length > 1 ? "ies" : "y"} (${coveredCount} indications)`;
    } else if (tempoTab === "text" && selectedIndications.length > 0) {
      tempoSummary = `${selectedIndications.length} exact tempo indication${selectedIndications.length > 1 ? "s" : ""}`;
    }

    return formatSearchSummary({
      startYear: startNum,
      endYear: endNum,
      includeUndated: Boolean(watchedIncludeUndated),
      composerLabel: watchedComposer?.label ?? null,
      tempoSummary,
    });
  }, [
    watchedStartYear,
    watchedEndYear,
    watchedIncludeUndated,
    watchedComposer,
    tempoTab,
    selectedCategoryIds,
    selectedIndications,
    tempoCategories,
  ]);

  const handleClearDates = () => {
    setValue("startYear", "");
    setValue("endYear", "");
  };

  const handleResetAll = () => {
    reset({
      startYear: "",
      endYear: "",
      includeUndated: true,
      composer: null,
    });
    setSelectedCategoryIds([]);
    setSelectedIndications([]);
  };

  const handleSwitchToExactMode = (indications: TempoIndicationState[]) => {
    setSelectedIndications(indications);
    setTempoTab("text");
  };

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
    if (tempoTab === "categories" && selectedCategoryIds.length > 0) {
      input.tempoCategoryIds = selectedCategoryIds;
      effectiveTempoIndicationIds = resolveCategoryIndicationIds(
        tempoCategories,
        selectedCategoryIds,
      );
    } else if (tempoTab === "text" && selectedIndications.length > 0) {
      effectiveTempoIndicationIds = selectedIndications.map((ti) => ti.id);
      input.tempoIndicationIds = effectiveTempoIndicationIds;
    }

    await onSearch({
      input,
      effectiveTempoIndicationIds,
      summaryLabel: liveSummary,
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
      className="grid grid-cols-1 lg:grid-cols-12 gap-4"
    >
      {/* Left Column (1/3) — Scope Panel */}
      <div className="lg:col-span-4 card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide opacity-75">
              Scope
            </h2>
            {(watchedStartYear || watchedEndYear) && (
              <button
                type="button"
                onClick={handleClearDates}
                className="btn btn-ghost btn-xs text-primary"
              >
                Clear dates
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium opacity-80">
              Publication period
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="From (e.g. 1850)"
                className={`input input-sm input-bordered w-full ${
                  errors.startYear ? "input-error" : ""
                }`}
                {...register("startYear")}
              />
              <input
                type="number"
                placeholder="To (e.g. 1920)"
                className={`input input-sm input-bordered w-full ${
                  errors.endYear ? "input-error" : ""
                }`}
                {...register("endYear")}
              />
            </div>
            {(errors.startYear || errors.endYear) && (
              <div className="text-xs text-error">
                {errors.startYear?.message || errors.endYear?.message}
              </div>
            )}
            <label className="label cursor-pointer justify-start gap-2 py-1">
              <input
                type="checkbox"
                className="checkbox checkbox-sm checkbox-primary"
                {...register("includeUndated")}
              />
              <span className="label-text text-sm">
                Include undated sources
              </span>
            </label>
          </div>

          <div>
            <ControlledSelect
              name="composer"
              id="composer-workbench"
              label="Composer"
              control={control}
              options={composerOptions}
              formatOptionLabel={formatPersonOption}
              filterOption={filterPersonOption}
              fieldError={errors.composer as any}
            />
          </div>

          {/* Active query summary */}
          <div className="rounded-lg bg-base-200/70 border border-base-300 p-3 text-xs space-y-1">
            <div className="font-semibold opacity-75">Active query</div>
            <div className="leading-relaxed">{liveSummary}</div>
          </div>

          <div className="flex items-center gap-2 pt-1 mt-auto">
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary btn-sm flex-1"
            >
              {loading && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Search
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="btn btn-outline btn-sm"
            >
              Reset all
            </button>
          </div>
        </div>
      </div>

      {/* Right Column (2/3) — Tabbed Tempo Filter */}
      <div className="lg:col-span-8 card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 pb-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide opacity-75">
              Tempo Filter
            </h2>
            <div role="tablist" className="tabs tabs-boxed tabs-sm">
              <button
                type="button"
                role="tab"
                aria-selected={tempoTab === "categories"}
                onClick={() => setTempoTab("categories")}
                className={`tab gap-1.5 ${
                  tempoTab === "categories" ? "tab-active" : ""
                }`}
              >
                <span>Categories</span>
                {selectedCategoryIds.length > 0 && (
                  <span className="badge badge-xs badge-primary">
                    {selectedCategoryIds.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tempoTab === "text"}
                onClick={() => setTempoTab("text")}
                className={`tab gap-1.5 ${
                  tempoTab === "text" ? "tab-active" : ""
                }`}
              >
                <span>Exact Indications</span>
                {selectedIndications.length > 0 && (
                  <span className="badge badge-xs badge-primary">
                    {selectedIndications.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {tempoTab === "categories" ? (
            <TempoCategorySelector
              categories={tempoCategories}
              selectedCategoryIds={selectedCategoryIds}
              onChange={setSelectedCategoryIds}
              layout="spectrum"
              tempoIndications={tempoIndications}
              showInspector={true}
              onSwitchToExactMode={handleSwitchToExactMode}
            />
          ) : (
            <TempoTextSearchPanel
              tempoIndications={tempoIndications}
              selectedIndications={selectedIndications}
              onChange={setSelectedIndications}
              layout="workbench"
            />
          )}
        </div>
      </div>
    </form>
  );
}
