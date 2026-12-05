"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import getAllComposers from "@/utils/getAllComposers";
import getTempoIndicationSelectList from "@/utils/getTempoIndicationSelectList";
import getTempoCategorySelectList from "@/utils/getTempoCategorySelectList";
import getChartDataFromMMSources from "@/utils/getChartDataFromMMSources";
import AllBySourceList from "@/features/explore/AllBySourceList";
import ExploreSearchForm from "@/features/explore/ExploreSearchForm";
import { ExploreSearchPayload } from "@/features/explore/searchUtils";
import {
  PersonState,
  TempoCategoryOption,
  TempoIndicationState,
} from "@/types/formTypes";
import { ChartDatum } from "@/types/chartTypes";
import { MMSourceFull, MMSourceSearchResult } from "@/types/dbTypes";
import {
  toastNotificationAction,
  useToastNotification,
} from "@/context/toastNotification";

// TODO: What do we want in addition to what is already there:
//  1. Show all mms that result in speeds of more / less than X notes per second with a selection of note type (structural, repeated etc.) e.g. show me all Sources that have MMs that result in more than 15 nps (structural)
//  2. Selection by source contribution and role (e.g. give me all MMs for which Czerny has been the MM provider)
//  3. Select for piece / collection give me all MMs for Beethoven's Sonata Op. 10 No. 1
//  4. Select for Category of piece e.g. show me all MMs for vocal pieces
//  5. Key Signature, metre

function SearchPage() {
  const { notify } = useToastNotification();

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
        console.error("[SearchPage] Failed to load reference data:", err);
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

  const handleSearch = async (
    payload: ExploreSearchPayload,
  ): Promise<boolean> => {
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
        return false;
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
      setHasSearched(true);
      return true;
    } catch (error) {
      console.error("[SearchPage] Search error:", error);
      notify(
        toastNotificationAction.ERROR,
        "An unexpected error occurred while searching.",
      );
      return false;
    } finally {
      setIsSearching(false);
    }
  };

  const undatedSourceCount = mMSourceResults.mMSources.filter(
    (s) => typeof s.year !== "number",
  ).length;

  return (
    <div className="w-full p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Search for scores</h1>
        <Link href="/explore/allBySource/30" className="link link-primary">
          See latest data in the database
        </Link>
      </div>

      {isLoadingRefs ? (
        <div className="card bg-base-100 border border-base-300 p-6 flex items-center justify-center gap-2 text-sm opacity-75">
          <span className="loading loading-spinner loading-sm" />
          <span>Loading composers, tempo categories and indications...</span>
        </div>
      ) : (
        <ExploreSearchForm
          composers={composers}
          tempoIndications={tempoIndications}
          tempoCategories={tempoCategories}
          isSearching={isSearching}
          resultCount={hasSearched ? mMSourceResults.mMSources.length : null}
          onSearch={handleSearch}
        />
      )}

      {hasSearched && mMSourceResults.mMSources.length === 0 && (
        <div className="alert bg-base-100 border border-base-300">
          <div className="font-medium">No sources match this query.</div>
        </div>
      )}

      {mMSourceResults.mMSources.length > 0 && (
        <div className="-mx-4 sm:-mx-6">
          <AllBySourceList
            mMSources={mMSourceResults.mMSources}
            tempoIndicationList={mMSourceResults.tempoIndicationList}
            chartData={chartData}
            tempoIndicationIds={effectiveTempoIndicationIds}
            undatedDisplayMode="right-band"
            showUndatedToggle={false}
            message={`Found ${mMSourceResults.mMSources.length} source${
              mMSourceResults.mMSources.length > 1 ? "s" : ""
            }${
              undatedSourceCount > 0
                ? ` (${undatedSourceCount} undated)`
                : ""
            }`}
          />
        </div>
      )}
    </div>
  );
}

export default SearchPage;
