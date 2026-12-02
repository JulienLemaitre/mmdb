"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import getAllComposers from "@/utils/getAllComposers";
import getTempoIndicationSelectList from "@/utils/getTempoIndicationSelectList";
import getTempoCategorySelectList from "@/utils/getTempoCategorySelectList";
import getChartDataFromMMSources from "@/utils/getChartDataFromMMSources";
import AllBySourceList from "@/features/explore/AllBySourceList";
import ExploreVariantSegmented from "@/features/explore/playground/ExploreVariantSegmented";
import ExploreVariantWorkbench from "@/features/explore/playground/ExploreVariantWorkbench";
import ExploreVariantCompactBar from "@/features/explore/playground/ExploreVariantCompactBar";
import {
  PlaygroundSearchPayload,
  PlaygroundVariantId,
} from "@/features/explore/playground/types";
import {
  PersonState,
  TempoCategoryOption,
  TempoIndicationState,
} from "@/types/formTypes";
import { ChartDatum, UndatedDisplayMode } from "@/types/chartTypes";
import { MMSourceFull, MMSourceSearchResult } from "@/types/dbTypes";
import {
  toastNotificationAction,
  useToastNotification,
} from "@/context/toastNotification";
import { URL_EXPLORE } from "@/utils/routes";

type VariantConfig = {
  id: PlaygroundVariantId;
  label: string;
  subtitle: string;
  undatedDisplayMode: UndatedDisplayMode;
  showUndatedToggle: boolean;
};

const VARIANTS: VariantConfig[] = [
  {
    id: "segmented",
    label: "Variant 1 — Segmented",
    subtitle:
      "Context bar + exclusive Category / Exact Text switch · Undated band on right",
    undatedDisplayMode: "right-band",
    showUndatedToggle: false,
  },
  {
    id: "workbench",
    label: "Variant 2 — Workbench",
    subtitle:
      "2-column Scope + tabbed Tempo inspector · Undated band on left (near Y axis) + toggle",
    undatedDisplayMode: "left-band",
    showUndatedToggle: true,
  },
  {
    id: "compact",
    label: "Variant 3 — Compact Bar",
    subtitle:
      "Single-line query bar + collapsible drawer · Framed Undated side panel on right",
    undatedDisplayMode: "side-panel",
    showUndatedToggle: false,
  },
];

export default function ExplorePlaygroundPage() {
  const { notify } = useToastNotification();
  const [activeVariantId, setActiveVariantId] =
    useState<PlaygroundVariantId>("segmented");

  const [composers, setComposers] = useState<PersonState[]>([]);
  const [tempoIndications, setTempoIndications] = useState<
    TempoIndicationState[]
  >([]);
  const [tempoCategories, setTempoCategories] = useState<TempoCategoryOption[]>(
    [],
  );
  const [isLoadingRefs, setIsLoadingRefs] = useState(true);

  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [lastSummary, setLastSummary] = useState<string>("");
  const [effectiveTempoIndicationIds, setEffectiveTempoIndicationIds] =
    useState<string[]>([]);
  const [mMSourceResults, setMMSourceResults] = useState<{
    mMSources: MMSourceFull[];
    tempoIndicationList: TempoIndicationState[];
  }>({ mMSources: [], tempoIndicationList: [] });
  const [chartData, setChartData] = useState<ChartDatum[]>([]);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      getAllComposers().then((data) => data?.composers ?? []),
      getTempoIndicationSelectList(),
      getTempoCategorySelectList(),
    ])
      .then(([composerList, indicationList, categoryList]) => {
        if (!isMounted) return;
        setComposers(composerList);
        setTempoIndications(indicationList);
        setTempoCategories(categoryList);
      })
      .catch((err) => {
        console.error("[ExplorePlaygroundPage] Failed to load reference data:", err);
        if (isMounted) {
          notify(
            toastNotificationAction.ERROR,
            "Failed to load search filter options.",
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingRefs(false);
      });

    return () => {
      isMounted = false;
    };
  }, [notify]);

  const handleSearch = async (payload: PlaygroundSearchPayload) => {
    setIsSearching(true);
    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload.input),
      });

      if (!response.ok) {
        const message =
          response.status === 403
            ? "You do not have permission to run searches (EDITOR role required)."
            : `Search failed (HTTP ${response.status}).`;
        notify(toastNotificationAction.ERROR, message);
        return;
      }

      const result: MMSourceSearchResult = await response.json();
      const ids = payload.effectiveTempoIndicationIds;

      const computedChartData = getChartDataFromMMSources({
        mMSources: result.mMSources,
        tempoIndicationList: result.tempoIndicationList,
        ...(ids.length > 0
          ? {
              sectionFilterFn: (section) =>
                ids.includes(section.tempoIndicationId),
            }
          : {}),
      });

      setMMSourceResults(result);
      setChartData(computedChartData);
      setEffectiveTempoIndicationIds(ids);
      setLastSummary(payload.summaryLabel);
      setHasSearched(true);
    } catch (error) {
      console.error("[ExplorePlaygroundPage] Search error:", error);
      notify(
        toastNotificationAction.ERROR,
        "An unexpected error occurred while searching.",
      );
    } finally {
      setIsSearching(false);
    }
  };

  const activeVariant =
    VARIANTS.find((v) => v.id === activeVariantId) ?? VARIANTS[0];

  const undatedSourceCount = mMSourceResults.mMSources.filter(
    (s) => typeof s.year !== "number",
  ).length;

  const variantProps = {
    composers,
    tempoIndications,
    tempoCategories,
    isSearching,
    resultCount: hasSearched ? mMSourceResults.mMSources.length : null,
    onSearch: handleSearch,
  };

  return (
    <div className="p-4 sm:p-6 space-y-5">
      {/* Header & Playground Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">Explore UX Playground</h1>
            <span className="badge badge-info badge-sm">Temporary</span>
          </div>
          <p className="text-sm opacity-75 mt-0.5">
            Compare the 3 search form &amp; undated chart UX variants at full
            width against live data.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={URL_EXPLORE} className="btn btn-ghost btn-sm">
            Current /explore
          </Link>
          <Link
            href="/explore/allBySource/30"
            className="btn btn-outline btn-sm"
          >
            View latest entries (30 days)
          </Link>
        </div>
      </div>

      {/* Full-width Variant Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Explore UX variants"
        className="grid grid-cols-1 md:grid-cols-3 gap-2"
      >
        {VARIANTS.map((variant) => {
          const isActive = variant.id === activeVariantId;
          return (
            <button
              key={variant.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveVariantId(variant.id)}
              className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                isActive
                  ? "bg-primary/10 border-primary shadow-xs"
                  : "bg-base-100 border-base-300 hover:border-primary/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-semibold text-sm ${
                    isActive ? "text-primary" : ""
                  }`}
                >
                  {variant.label}
                </span>
                {isActive && (
                  <span className="badge badge-primary badge-xs">Active</span>
                )}
              </div>
              <div className="text-xs opacity-70 mt-1">{variant.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Active Variant Search Form */}
      {isLoadingRefs ? (
        <div className="card bg-base-100 border border-base-300 p-6 flex items-center justify-center gap-2 text-sm opacity-75">
          <span className="loading loading-spinner loading-sm" />
          <span>Loading composers, tempo categories and indications...</span>
        </div>
      ) : (
        <div>
          {activeVariantId === "segmented" && (
            <ExploreVariantSegmented {...variantProps} />
          )}
          {activeVariantId === "workbench" && (
            <ExploreVariantWorkbench {...variantProps} />
          )}
          {activeVariantId === "compact" && (
            <ExploreVariantCompactBar {...variantProps} />
          )}
        </div>
      )}

      {/* Results Area (shared across tab switches for direct chart comparison) */}
      {hasSearched && mMSourceResults.mMSources.length === 0 && (
        <div className="alert bg-base-100 border border-base-300">
          <div>
            <div className="font-medium">No sources match this query.</div>
            {lastSummary && (
              <div className="text-xs opacity-75 mt-0.5">{lastSummary}</div>
            )}
          </div>
        </div>
      )}

      {mMSourceResults.mMSources.length > 0 && (
        <div className="-mx-4 sm:-mx-6">
          <AllBySourceList
            mMSources={mMSourceResults.mMSources}
            tempoIndicationList={mMSourceResults.tempoIndicationList}
            chartData={chartData}
            tempoIndicationIds={effectiveTempoIndicationIds}
            undatedDisplayMode={activeVariant.undatedDisplayMode}
            showUndatedToggle={activeVariant.showUndatedToggle}
            message={`Found ${mMSourceResults.mMSources.length} source${
              mMSourceResults.mMSources.length > 1 ? "s" : ""
            }${
              undatedSourceCount > 0
                ? ` (${undatedSourceCount} undated)`
                : ""
            } — ${lastSummary}`}
          />
        </div>
      )}
    </div>
  );
}
