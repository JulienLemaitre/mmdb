"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ExploreMMRow,
  getRowNpsForNoteType,
  getSpeedDotClass,
} from "@/features/explore/exploreDataUtils";
import { ExploreNoteType } from "@/types/formTypes";

type SortColumn =
  | "composer"
  | "piece"
  | "tempo"
  | "metre"
  | "bpm"
  | "nps"
  | "year"
  | "provider";

type ExploreFlatTableProps = {
  rows: ExploreMMRow[];
  activeNoteType?: ExploreNoteType;
  onInspectRow: (row: ExploreMMRow) => void;
};

const PAGE_SIZE = 50;

export default function ExploreFlatTable({
  rows,
  activeNoteType = "structural",
  onInspectRow,
}: ExploreFlatTableProps) {
  const [sortCol, setSortCol] = useState<SortColumn>("piece");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [quickFilter, setQuickFilter] = useState("");
  const [noteType, setNoteType] = useState<ExploreNoteType>(activeNoteType);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setNoteType(activeNoteType);
  }, [activeNoteType]);

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir(col === "nps" || col === "bpm" ? "desc" : "asc");
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.composerName.toLowerCase().includes(q) ||
            r.pieceTitle.toLowerCase().includes(q) ||
            (r.collectionTitle?.toLowerCase().includes(q) ?? false) ||
            r.tempoText.toLowerCase().includes(q) ||
            r.metreLabel.toLowerCase().includes(q) ||
            r.providerLabel.toLowerCase().includes(q) ||
            r.yearDisplay.toLowerCase().includes(q),
        )
      : rows;

    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortCol) {
        case "composer":
          return a.composerName.localeCompare(b.composerName) * dir;
        case "piece": {
          const cmp = a.pieceTitle.localeCompare(b.pieceTitle);
          if (cmp !== 0) return cmp * dir;
          if (a.movementRank !== b.movementRank) {
            return (a.movementRank - b.movementRank) * dir;
          }
          return (a.sectionRank - b.sectionRank) * dir;
        }
        case "tempo":
          return a.tempoText.localeCompare(b.tempoText) * dir;
        case "metre":
          return a.metreLabel.localeCompare(b.metreLabel) * dir;
        case "bpm":
          return (a.bpm - b.bpm) * dir;
        case "nps": {
          const aVal = getRowNpsForNoteType(a, noteType) ?? -1;
          const bVal = getRowNpsForNoteType(b, noteType) ?? -1;
          return (aVal - bVal) * dir;
        }
        case "year": {
          const aYr = a.year ?? 9999;
          const bYr = b.year ?? 9999;
          return (aYr - bYr) * dir;
        }
        case "provider":
          return a.providerLabel.localeCompare(b.providerLabel) * dir;
        default:
          return 0;
      }
    });
  }, [rows, quickFilter, sortCol, sortDir, noteType]);

  const visibleRows = filteredAndSorted.slice(0, visibleCount);

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) return <span className="opacity-30 ml-1">↕</span>;
    return <span className="text-primary ml-1">{sortDir === "asc" ? "↑" : "↓"}</span>;
  };

  if (rows.length === 0) {
    return (
      <div className="alert bg-base-100 border border-base-300 text-sm">
        No metronome mark entries match the active filters.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={quickFilter}
            onChange={(e) => {
              setQuickFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Filter rows (piece, tempo, editor, year)..."
            className="input input-xs input-bordered w-64"
          />
          <span className="text-xs opacity-70">
            Showing {visibleRows.length} of {filteredAndSorted.length} metronome
            marks
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="opacity-70">Speed column:</span>
          <select
            aria-label="Speed note type"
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
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-base-300 bg-base-100">
        <table className="table table-xs table-zebra w-full">
          <thead>
            <tr className="bg-base-200/70">
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("composer")}
              >
                Composer {renderSortIcon("composer")}
              </th>
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("piece")}
              >
                Work / Section {renderSortIcon("piece")}
              </th>
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("tempo")}
              >
                Tempo {renderSortIcon("tempo")}
              </th>
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("metre")}
              >
                Metre {renderSortIcon("metre")}
              </th>
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("bpm")}
              >
                Metronome Mark {renderSortIcon("bpm")}
              </th>
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("nps")}
              >
                Notes / sec {renderSortIcon("nps")}
              </th>
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("year")}
              >
                Year {renderSortIcon("year")}
              </th>
              <th
                className="cursor-pointer select-none"
                onClick={() => handleSort("provider")}
              >
                Editor / MM Provider {renderSortIcon("provider")}
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const nps = getRowNpsForNoteType(row, noteType);
              return (
                <tr
                  key={row.rowId}
                  onClick={() => onInspectRow(row)}
                  className="hover cursor-pointer transition-colors"
                  title="Click row to open full source details"
                >
                  <td className="font-medium whitespace-nowrap">
                    {row.composerName}
                  </td>
                  <td>
                    <div className="font-medium text-accent">
                      {row.collectionTitle && (
                        <span className="text-warning font-normal mr-1">
                          {row.collectionTitle} ·
                        </span>
                      )}
                      {row.pieceTitle}
                    </div>
                    <div className="text-[11px] opacity-65">
                      {row.movementCount > 1 ? `Mvt ${row.movementRank}` : "Single mvt"}
                      {row.sectionCount > 1 ? ` · Sec ${row.sectionRank}` : ""}
                    </div>
                  </td>
                  <td className="italic">{row.tempoText}</td>
                  <td className="font-mono text-xs whitespace-nowrap">
                    {row.metreLabel}
                  </td>
                  <td className="font-semibold whitespace-nowrap">
                    {row.mmLabel}
                  </td>
                  <td className="whitespace-nowrap">
                    {nps !== null ? (
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <span
                          className={`inline-block w-2.5 h-2.5 rounded-full ${getSpeedDotClass(
                            nps,
                          )}`}
                        />
                        <span>{nps.toFixed(2)}</span>
                      </span>
                    ) : (
                      <span className="opacity-40">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap">{row.yearDisplay}</td>
                  <td>
                    <div className="font-medium">{row.providerLabel}</div>
                    <div className="text-[10px] opacity-60">
                      {row.sourceTypeLabel}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {filteredAndSorted.length > visibleCount && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="btn btn-outline btn-xs"
          >
            Load more ({filteredAndSorted.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
