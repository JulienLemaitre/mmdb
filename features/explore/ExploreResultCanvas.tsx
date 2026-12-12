"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MMSourceFull } from "@/types/dbTypes";
import { TempoIndication } from "@/types/prismaSelections";
import { ChartDatum } from "@/types/chartTypes";
import ChartWithNoteTypeFilter from "@/features/explore/ChartWithNoteTypeFilter";
import MMSourceSummary from "@/features/explore/MMSourceSummary";
import ExploreFlatTable from "@/features/explore/ExploreFlatTable";
import ExploreComparisonMatrix from "@/features/explore/ExploreComparisonMatrix";
import SourceDetailInspector, {
  InspectedSourceContext,
} from "@/features/explore/SourceDetailInspector";
import {
  ActiveExploreFilterCriteria,
  ComparisonColumn,
  downloadExploreCsv,
  ExploreMMRow,
  extractExploreRows,
} from "@/features/explore/exploreDataUtils";

export type ExploreResultViewMode = "matrix" | "chart" | "table" | "sources";

type ExploreResultCanvasProps = {
  mMSources: MMSourceFull[];
  tempoIndicationList: TempoIndication[];
  chartData: ChartDatum[];
  activeCriteria: ActiveExploreFilterCriteria;
  defaultView: ExploreResultViewMode;
  defaultColorByProvider?: boolean;
  defaultSharedOnlyInMatrix?: boolean;
  summaryTitle?: string;
};

export default function ExploreResultCanvas({
  mMSources,
  tempoIndicationList,
  chartData,
  activeCriteria,
  defaultView,
  defaultColorByProvider = false,
  defaultSharedOnlyInMatrix = false,
  summaryTitle,
}: ExploreResultCanvasProps) {
  const [viewMode, setViewMode] = useState<ExploreResultViewMode>(defaultView);
  const [sortBySpeed, setSortBySpeed] = useState(true);
  const [inspected, setInspected] = useState<InspectedSourceContext | null>(
    null,
  );

  // Sync view mode whenever a new search recommends a best-fit view
  useEffect(() => {
    setViewMode(defaultView);
  }, [defaultView, mMSources]);

  const rows = useMemo(
    () => extractExploreRows(mMSources, tempoIndicationList, activeCriteria),
    [mMSources, tempoIndicationList, activeCriteria],
  );

  const handleInspectRow = useCallback((row: ExploreMMRow) => {
    setInspected({
      mMSource: row.mMSource,
      sectionId: row.sectionId,
      highlightLabel: `${row.pieceTitle} · ${row.tempoText} (${row.metreLabel}) — ${row.mmLabel}${
        row.structuralNps !== null
          ? ` (${row.structuralNps.toFixed(2)} n/s)`
          : ""
      }`,
    });
  }, []);

  const handleInspectChartPoint = useCallback(
    (datum: ChartDatum) => {
      const sourceId = datum?.meta?.mm?.mMSourceId;
      const found =
        mMSources.find((s) => s.id === sourceId) ??
        (datum?.meta?.mm?.mMSource as unknown as MMSourceFull | undefined);
      if (!found) return;
      setInspected({
        mMSource: found,
        sectionId: datum.meta?.section?.id,
        highlightLabel: `${datum.meta?.piece?.title ?? "Work"} · ${
          datum.meta?.section?.tempoIndication?.text ?? ""
        } — ${datum.yVal.toFixed(2)} n/s (${datum.noteType})`,
      });
    },
    [mMSources],
  );

  const handleInspectColumn = useCallback((col: ComparisonColumn) => {
    setInspected({
      mMSource: col.primarySource,
      highlightLabel: `Provider / Source: ${col.label}${
        col.subLabel ? ` (${col.subLabel})` : ""
      }`,
    });
  }, []);

  const effectiveTempoIds = activeCriteria.effectiveTempoIndicationIds ?? [];

  const viewTabs: Array<{ id: ExploreResultViewMode; label: string }> = [
    { id: "matrix", label: "Comparison Matrix" },
    { id: "chart", label: "Chronological Chart" },
    { id: "table", label: "MM Table" },
    { id: "sources", label: `Sources (${mMSources.length})` },
  ];

  return (
    <div className="space-y-4">
      {/* Result Toolbar: View Switcher + CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-base-300">
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" className="tabs tabs-boxed tabs-sm">
            {viewTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={viewMode === tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`tab ${viewMode === tab.id ? "tab-active font-medium" : ""}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {summaryTitle && (
            <span className="text-xs opacity-70 hidden xl:inline">
              {summaryTitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs opacity-65">
            {rows.length} MM{rows.length > 1 ? "s" : ""} · {mMSources.length}{" "}
            source{mMSources.length > 1 ? "s" : ""}
          </span>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => downloadExploreCsv(rows)}
            className="btn btn-outline btn-xs gap-1"
            title="Download filtered metronome marks as CSV"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Active Result View */}
      {viewMode === "chart" && (
        <div className="space-y-1">
          <div className="text-xs opacity-70">
            Click any point on the timeline to inspect its full source record.
          </div>
          <ChartWithNoteTypeFilter
            chartData={chartData}
            undatedDisplayMode="right-band"
            showUndatedToggle={false}
            onPointClick={handleInspectChartPoint}
            allowProviderColorToggle={true}
            defaultColorByProvider={defaultColorByProvider}
          />
        </div>
      )}

      {viewMode === "matrix" && (
        <ExploreComparisonMatrix
          rows={rows}
          defaultSharedOnly={defaultSharedOnlyInMatrix}
          onInspectRow={handleInspectRow}
          onInspectColumn={handleInspectColumn}
        />
      )}

      {viewMode === "table" && (
        <ExploreFlatTable
          rows={rows}
          activeNoteType={activeCriteria.speedFilter?.noteType ?? "structural"}
          onInspectRow={handleInspectRow}
        />
      )}

      {viewMode === "sources" && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Order segments by:</span>
            <div className="join">
              <button
                type="button"
                className={`btn btn-xs join-item ${
                  sortBySpeed ? "btn-primary" : "btn-outline"
                }`}
                onClick={() => setSortBySpeed(true)}
              >
                Speed (Distribution)
              </button>
              <button
                type="button"
                className={`btn btn-xs join-item ${
                  sortBySpeed ? "btn-outline" : "btn-primary"
                }`}
                onClick={() => setSortBySpeed(false)}
              >
                Source Order
              </button>
            </div>
          </div>
          {mMSources.map((mMSource) => (
            <MMSourceSummary
              key={`summary-${mMSource.id}`}
              mMSource={mMSource}
              tempoIndicationList={tempoIndicationList}
              sortBySpeed={sortBySpeed}
              tempoIndicationIds={effectiveTempoIds}
            />
          ))}
        </div>
      )}

      {/* Centered Modal Source Detail Inspector */}
      <SourceDetailInspector
        inspected={inspected}
        tempoIndicationList={tempoIndicationList}
        tempoIndicationIds={effectiveTempoIds}
        presentation="modal"
        onClose={() => setInspected(null)}
      />
    </div>
  );
}
