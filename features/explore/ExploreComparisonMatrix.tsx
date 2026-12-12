"use client";

import React, { useMemo, useState } from "react";
import {
  buildComparisonMatrix,
  ComparisonColumn,
  ExploreMMRow,
  getRowNpsForNoteType,
  getSpeedBadgeClasses,
  getSpeedDotClass,
} from "@/features/explore/exploreDataUtils";
import { ExploreNoteType } from "@/types/formTypes";

type CellDisplayMode = "both" | "mm" | "nps";

type ExploreComparisonMatrixProps = {
  rows: ExploreMMRow[];
  defaultGroupBy?: "provider" | "source";
  defaultSharedOnly?: boolean;
  onInspectRow: (row: ExploreMMRow) => void;
  onInspectColumn?: (column: ComparisonColumn) => void;
};

export default function ExploreComparisonMatrix({
  rows,
  defaultGroupBy = "provider",
  defaultSharedOnly = false,
  onInspectRow,
  onInspectColumn,
}: ExploreComparisonMatrixProps) {
  const [groupBy, setGroupBy] = useState<"provider" | "source">(defaultGroupBy);
  const [cellMode, setCellMode] = useState<CellDisplayMode>("both");
  const [noteType, setNoteType] = useState<ExploreNoteType>("structural");
  const [sharedOnly, setSharedOnly] = useState(defaultSharedOnly);

  const matrix = useMemo(
    () => buildComparisonMatrix(rows, groupBy, noteType),
    [rows, groupBy, noteType],
  );

  const visibleRows = useMemo(
    () =>
      sharedOnly
        ? matrix.rows.filter((r) => r.populatedColumnCount >= 2)
        : matrix.rows,
    [matrix.rows, sharedOnly],
  );

  const sharedRowCount = useMemo(
    () => matrix.rows.filter((r) => r.populatedColumnCount >= 2).length,
    [matrix.rows],
  );

  if (rows.length === 0) {
    return (
      <div className="alert bg-base-100 border border-base-300 text-sm">
        No metronome marks available to compare for this query.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Matrix Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-base-200/50 border border-base-300 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="opacity-70 font-medium">Columns:</span>
            <div className="join">
              <button
                type="button"
                onClick={() => setGroupBy("provider")}
                className={`btn btn-xs join-item ${
                  groupBy === "provider" ? "btn-primary" : "btn-outline"
                }`}
              >
                Editor / Provider
              </button>
              <button
                type="button"
                onClick={() => setGroupBy("source")}
                className={`btn btn-xs join-item ${
                  groupBy === "source" ? "btn-primary" : "btn-outline"
                }`}
              >
                Individual Source
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="opacity-70 font-medium">Display:</span>
            <div className="join">
              <button
                type="button"
                onClick={() => setCellMode("both")}
                className={`btn btn-xs join-item ${
                  cellMode === "both" ? "btn-primary" : "btn-outline"
                }`}
              >
                MM + n/s
              </button>
              <button
                type="button"
                onClick={() => setCellMode("mm")}
                className={`btn btn-xs join-item ${
                  cellMode === "mm" ? "btn-primary" : "btn-outline"
                }`}
              >
                MM only
              </button>
              <button
                type="button"
                onClick={() => setCellMode("nps")}
                className={`btn btn-xs join-item ${
                  cellMode === "nps" ? "btn-primary" : "btn-outline"
                }`}
              >
                n/s only
              </button>
            </div>
          </div>

          {cellMode !== "mm" && (
            <select
              aria-label="Comparison note type"
              value={noteType}
              onChange={(e) => setNoteType(e.target.value as ExploreNoteType)}
              className="select select-xs select-bordered"
            >
              <option value="structural">Structural n/s</option>
              <option value="repeated">Repeated n/s</option>
              <option value="ornamental">Ornamental n/s</option>
              <option value="staccato">Staccato n/s</option>
              <option value="belCanto">Bel Canto n/s</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-3">
          {matrix.columns.length >= 2 && (
            <label className="label cursor-pointer p-0 gap-1.5">
              <input
                type="checkbox"
                checked={sharedOnly}
                onChange={(e) => setSharedOnly(e.target.checked)}
                className="checkbox checkbox-xs checkbox-primary"
              />
              <span className="label-text text-xs">
                Shared sections only ({sharedRowCount})
              </span>
            </label>
          )}
          <span className="opacity-70">
            {visibleRows.length} sections × {matrix.columns.length}{" "}
            {groupBy === "provider" ? "providers" : "sources"}
          </span>
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="alert bg-base-100 border border-base-300 text-sm">
          <span>
            No sections appear in 2 or more{" "}
            {groupBy === "provider" ? "providers" : "sources"} for this query.
            Uncheck &ldquo;Shared sections only&rdquo; to see all{" "}
            {matrix.rows.length} sections.
          </span>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-base-300 bg-base-100">
          <table className="table table-xs w-full">
            <thead>
              <tr className="bg-base-200/80 border-b border-base-300">
                <th className="sticky left-0 z-10 bg-base-200 min-w-[240px]">
                  Work · Section / Tempo Word
                </th>
                {matrix.columns.map((col) => (
                  <th
                    key={col.key}
                    className={`min-w-[130px] text-center align-top ${
                      onInspectColumn ? "cursor-pointer hover:bg-base-300/60" : ""
                    }`}
                    onClick={() => onInspectColumn?.(col)}
                    title={
                      onInspectColumn
                        ? "Click header to inspect source details"
                        : undefined
                    }
                  >
                    <div className="font-bold text-xs text-info leading-tight">
                      {col.label}
                    </div>
                    {col.subLabel && (
                      <div className="text-[10px] font-normal opacity-65 mt-0.5">
                        {col.subLabel}
                      </div>
                    )}
                  </th>
                ))}
                {matrix.columns.length >= 2 && (
                  <th className="min-w-[115px] text-center bg-base-200/90">
                    Spread (Δ)
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((mRow) => (
                <tr
                  key={mRow.slotKey}
                  className="border-b border-base-200 hover:bg-base-200/30"
                >
                  <td className="sticky left-0 z-10 bg-base-100 border-r border-base-200">
                    <div className="text-[11px] font-semibold text-accent leading-tight">
                      {mRow.collectionTitle && (
                        <span className="text-warning font-normal mr-1">
                          {mRow.collectionTitle} ·
                        </span>
                      )}
                      {mRow.pieceTitle}
                      <span className="font-normal opacity-65 ml-1">
                        ({mRow.composerName})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="italic font-medium text-xs">
                        {mRow.tempoText}
                      </span>
                      <span className="badge badge-ghost badge-xs font-mono">
                        {mRow.metreLabel}
                      </span>
                      {(mRow.movementCount > 1 || mRow.sectionCount > 1) && (
                        <span className="text-[10px] opacity-60">
                          {mRow.movementCount > 1
                            ? `Mvt ${mRow.movementRank}`
                            : ""}
                          {mRow.movementCount > 1 && mRow.sectionCount > 1
                            ? " · "
                            : ""}
                          {mRow.sectionCount > 1
                            ? `Sec ${mRow.sectionRank}`
                            : ""}
                        </span>
                      )}
                    </div>
                  </td>

                  {matrix.columns.map((col) => {
                    const entries = mRow.cells[col.key] ?? [];
                    if (entries.length === 0) {
                      return (
                        <td
                          key={col.key}
                          className="text-center opacity-25 select-none"
                        >
                          —
                        </td>
                      );
                    }

                    return (
                      <td key={col.key} className="text-center align-middle p-1.5">
                        <div className="flex flex-col gap-1 items-center">
                          {entries.map((entry) => {
                            const nps = getRowNpsForNoteType(entry, noteType);
                            return (
                              <button
                                key={entry.rowId}
                                type="button"
                                onClick={() => onInspectRow(entry)}
                                title={`Click to open ${entry.providerLabel} (${entry.yearDisplay}) source record`}
                                className={`w-full max-w-[140px] px-2 py-1 rounded border text-center transition-all hover:scale-[1.02] hover:border-primary cursor-pointer ${getSpeedBadgeClasses(
                                  nps,
                                )}`}
                              >
                                {(cellMode === "both" || cellMode === "mm") && (
                                  <div className="font-semibold text-xs leading-tight whitespace-nowrap">
                                    {entry.mmLabel}
                                  </div>
                                )}
                                {(cellMode === "both" || cellMode === "nps") && (
                                  <div className="text-[10px] font-mono inline-flex items-center gap-1 opacity-85">
                                    <span
                                      className={`w-2 h-2 rounded-full ${getSpeedDotClass(
                                        nps,
                                      )}`}
                                    />
                                    <span>
                                      {nps !== null
                                        ? `${nps.toFixed(1)} n/s`
                                        : "—"}
                                    </span>
                                  </div>
                                )}
                                {entries.length > 1 && (
                                  <div className="text-[9px] opacity-60">
                                    {entry.yearDisplay}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}

                  {matrix.columns.length >= 2 && (
                    <td className="text-center align-middle bg-base-200/20">
                      {mRow.populatedColumnCount >= 2 ? (
                        <div className="space-y-0.5">
                          {mRow.spreadNps !== null ? (
                            <div
                              className={`text-xs font-mono font-semibold ${
                                mRow.spreadNps === 0
                                  ? "text-success"
                                  : (mRow.spreadPercent ?? 0) >= 20
                                    ? "text-warning"
                                    : ""
                              }`}
                            >
                              {mRow.spreadNps === 0
                                ? "Identical"
                                : `Δ ${mRow.spreadNps.toFixed(1)} n/s`}
                            </div>
                          ) : null}
                          {mRow.spreadPercent !== null &&
                            mRow.spreadNps !== 0 && (
                              <div className="text-[10px] opacity-70">
                                (+{mRow.spreadPercent}%)
                              </div>
                            )}
                          {mRow.sameBeatUnit &&
                            mRow.minBpm !== null &&
                            mRow.maxBpm !== null &&
                            mRow.minBpm !== mRow.maxBpm && (
                              <div className="text-[10px] opacity-65">
                                {mRow.minBpm}–{mRow.maxBpm} bpm
                              </div>
                            )}
                        </div>
                      ) : (
                        <span className="text-[10px] opacity-35">Single</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
