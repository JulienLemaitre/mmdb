"use client";
import ResponsiveScatterPlot from "@/features/explore/ResponsiveScatterPlot";
import React, { useMemo, useState } from "react";
import { ChartDatum, UndatedDisplayMode } from "@/types/chartTypes";

type ChartWithNoteTypeFilterProps = {
  chartData: ChartDatum[];
  undatedDisplayMode?: UndatedDisplayMode;
  showUndatedToggle?: boolean;
};

export default function ChartWithNoteTypeFilter({
  chartData,
  undatedDisplayMode = "right-band",
  showUndatedToggle = false,
}: ChartWithNoteTypeFilterProps) {
  const [notesToShow, setNotesToShow] = useState({
    structural: true,
    repeated: true,
    ornamental: true,
    staccato: true,
  });
  const [showUndated, setShowUndated] = useState(true);

  const undatedSourceCount = useMemo(() => {
    const ids = new Set<string>();
    chartData.forEach((d) => {
      if (d.isUndated) {
        ids.add(d.meta?.mm?.mMSourceId ?? d.meta?.mm?.id ?? "undated");
      }
    });
    return ids.size;
  }, [chartData]);

  const effectiveUndatedMode: UndatedDisplayMode =
    showUndatedToggle && !showUndated ? "none" : undatedDisplayMode;

  const filteredData = useMemo(
    () => chartData.filter((d) => notesToShow[d.noteType]),
    [chartData, notesToShow],
  );

  return (
    <>
      <div className="w-full h-[800px] max-h-screen text-slate-900 dark:text-white">
        <ResponsiveScatterPlot
          data={filteredData}
          undatedDisplayMode={effectiveUndatedMode}
        />
      </div>
      <div className="flex flex-wrap justify-center w-full border-2 border-gray-300 dark:border-gray-900 dark:text-gray-300 px-4 py-2 mt-0 mb-4 gap-3 items-center">
        <div>{`Note types filter :`}</div>
        {["Structural", "Repeated", "Ornamental", "Staccato"].map(
          (noteType) => (
            <div className="form-control" key={noteType}>
              <label className="label cursor-pointer p-0">
                <span className="label-text mr-2">{noteType}</span>
                <input
                  type="checkbox"
                  checked={
                    notesToShow[
                      noteType.toLowerCase() as keyof typeof notesToShow
                    ]
                  }
                  className="checkbox checkbox-xs"
                  onChange={(e) => {
                    setNotesToShow((cur) => ({
                      ...cur,
                      [noteType.toLowerCase()]: e.target.checked,
                    }));
                  }}
                />
              </label>
            </div>
          ),
        )}
        {showUndatedToggle && undatedSourceCount > 0 && (
          <div className="form-control pl-3 ml-1 border-l border-gray-300 dark:border-gray-700">
            <label className="label cursor-pointer p-0">
              <span className="label-text mr-2">
                {`Show undated (${undatedSourceCount})`}
              </span>
              <input
                type="checkbox"
                checked={showUndated}
                className="checkbox checkbox-xs checkbox-primary"
                onChange={(e) => setShowUndated(e.target.checked)}
              />
            </label>
          </div>
        )}
      </div>
    </>
  );
}
