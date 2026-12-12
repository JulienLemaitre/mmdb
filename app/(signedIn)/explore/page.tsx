"use client";

import React, { useEffect, useState } from "react";
import getTempoIndicationSelectList from "@/utils/getTempoIndicationSelectList";
import getTempoCategorySelectList from "@/utils/getTempoCategorySelectList";
import getChartDataFromMMSources from "@/utils/getChartDataFromMMSources";
import ExploreSearchForm, {
  ExploreUnifiedSearchPayload,
} from "@/features/explore/ExploreSearchForm";
import ExploreResultCanvas, {
  ExploreResultViewMode,
} from "@/features/explore/ExploreResultCanvas";
import {
  ActiveExploreFilterCriteria,
  buildCriteriaFromSearchInput,
} from "@/features/explore/exploreDataUtils";
import {
  hasActiveSpeedFilter,
  matchesMetreFilter,
  matchesSpeedFilter,
} from "@/features/explore/searchUtils";
import {
  ExploreComposerOption,
  ExploreContributorOption,
  ExploreFilterOptionsResponse,
  ExploreMetreOption,
  ExplorePieceCategoryOption,
} from "@/app/api/explore/filterOptions/route";
import {
  TempoCategoryOption,
  TempoIndicationState,
} from "@/types/formTypes";
import { ChartDatum } from "@/types/chartTypes";
import { MMSourceFull, MMSourceSearchResult } from "@/types/dbTypes";
import {
  toastNotificationAction,
  useToastNotification,
} from "@/context/toastNotification";
import { URL_API_EXPLORE_FILTER_OPTIONS } from "@/utils/routes";

function SearchPage() {
  const { notify } = useToastNotification();

  const [composers, setComposers] = useState<ExploreComposerOption[]>([]);
  const [contributors, setContributors] = useState<ExploreContributorOption[]>(
    [],
  );
  const [metres, setMetres] = useState<ExploreMetreOption[]>([]);
  const [pieceCategories, setPieceCategories] = useState<
    ExplorePieceCategoryOption[]
  >([]);
  const [tempoIndications, setTempoIndications] = useState<
    TempoIndicationState[]
  >([]);
  const [tempoCategories, setTempoCategories] = useState<TempoCategoryOption[]>(
    [],
  );
  const [isLoadingRefs, setIsLoadingRefs] = useState(true);

  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [lastSummary, setLastSummary] = useState("");
  const [recommendedView, setRecommendedView] =
    useState<ExploreResultViewMode>("matrix");
  const [recommendedColorByProvider, setRecommendedColorByProvider] =
    useState(false);
  const [activeCriteria, setActiveCriteria] =
    useState<ActiveExploreFilterCriteria>({});
  const [mMSourceResults, setMMSourceResults] = useState<{
    mMSources: MMSourceFull[];
    tempoIndicationList: TempoIndicationState[];
  }>({ mMSources: [], tempoIndicationList: [] });
  const [chartData, setChartData] = useState<ChartDatum[]>([]);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      fetch(URL_API_EXPLORE_FILTER_OPTIONS).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Filter options HTTP ${res.status}`);
        }
        return (await res.json()) as ExploreFilterOptionsResponse;
      }),
      getTempoIndicationSelectList(),
      getTempoCategorySelectList(),
    ])
      .then(([options, indicationList, categoryList]) => {
        if (!isMounted) return;
        setComposers(options.composers ?? []);
        setContributors(options.contributors ?? []);
        setMetres(options.metres ?? []);
        setPieceCategories(options.pieceCategories ?? []);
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
    payload: ExploreUnifiedSearchPayload,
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
      const criteria = buildCriteriaFromSearchInput(
        payload.input,
        payload.effectiveTempoIndicationIds,
      );

      const computedChartData = getChartDataFromMMSources({
        mMSources: result.mMSources,
        tempoIndicationList: result.tempoIndicationList,
        pieceVersionFilterFn: (pv) => {
          if (criteria.composerId && pv.piece.composer.id !== criteria.composerId) {
            return false;
          }
          if (criteria.pieceId && pv.piece.id !== criteria.pieceId) {
            return false;
          }
          if (
            criteria.collectionId &&
            pv.piece.collectionId !== criteria.collectionId
          ) {
            return false;
          }
          if (
            criteria.pieceCategory &&
            pv.category !== criteria.pieceCategory
          ) {
            return false;
          }
          return true;
        },
        sectionFilterFn: (section) => {
          const ids = criteria.effectiveTempoIndicationIds ?? [];
          if (ids.length > 0 && !ids.includes(section.tempoIndicationId)) {
            return false;
          }
          if (
            criteria.metres &&
            criteria.metres.length > 0 &&
            !matchesMetreFilter(section, criteria.metres)
          ) {
            return false;
          }
          return true;
        },
        mmFilterFn: (section, mm) => {
          if (hasActiveSpeedFilter(criteria.speedFilter)) {
            return matchesSpeedFilter(section, mm, criteria.speedFilter);
          }
          return true;
        },
      });

      setMMSourceResults(result);
      setChartData(computedChartData);
      setActiveCriteria(criteria);
      setLastSummary(payload.summaryLabel);
      setRecommendedView(payload.recommendedView);
      setRecommendedColorByProvider(payload.recommendedColorByProvider);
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

  return (
    <div className="w-full p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Search for scores</h1>
      </div>

      {isLoadingRefs ? (
        <div className="card bg-base-100 border border-base-300 p-6 flex items-center justify-center gap-2 text-sm opacity-75">
          <span className="loading loading-spinner loading-sm" />
          <span>
            Loading composers, editors/providers, metres, and tempo
            categories...
          </span>
        </div>
      ) : (
        <ExploreSearchForm
          composers={composers}
          contributors={contributors}
          metres={metres}
          pieceCategories={pieceCategories}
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

      {hasSearched && mMSourceResults.mMSources.length > 0 && (
        <ExploreResultCanvas
          mMSources={mMSourceResults.mMSources}
          tempoIndicationList={mMSourceResults.tempoIndicationList}
          chartData={chartData}
          activeCriteria={activeCriteria}
          defaultView={recommendedView}
          defaultColorByProvider={recommendedColorByProvider}
          summaryTitle={lastSummary}
        />
      )}
    </div>
  );
}

export default SearchPage;
