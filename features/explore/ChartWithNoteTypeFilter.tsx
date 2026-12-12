"use client";
import ResponsiveScatterPlot from "@/features/explore/ResponsiveScatterPlot";
import React, { useMemo, useState } from "react";
import { ChartDatum, UndatedDisplayMode } from "@/types/chartTypes";

type NoteTypeKey = ChartDatum["noteType"];

type NoteTypeConfig = {
  key: NoteTypeKey;
  label: string;
  color: string;
};

const NOTE_TYPE_CONFIGS: NoteTypeConfig[] = [
  { key: "structural", label: "Structural", color: "#00569c" },
  { key: "repeated", label: "Repeated", color: "#eb39ff" },
  { key: "ornamental", label: "Ornamental", color: "#fdb925" },
  { key: "staccato", label: "Staccato", color: "#07a800" },
];

const SHAPE_OUTLINE_COLOR = "#cbd5e1";

function NoteTypeShapeCheckbox({
  noteType,
  color,
  checked,
}: {
  noteType: NoteTypeKey;
  color: string;
  checked: boolean;
}) {
  const checkmarkPath =
    noteType === "ornamental"
      ? "M8.5 14.5 L11.1 17.2 L15.6 12"
      : noteType === "repeated"
        ? "M8.2 12.3 L10.9 15 L16 9.5"
        : "M7.5 12.5 L10.7 15.7 L16.5 8.8";

  return (
    <svg
      viewBox="0 0 24 24"
      className="w-6 h-6 shrink-0 transition-transform duration-150 group-hover:scale-105"
      aria-hidden="true"
    >
      {noteType === "structural" && (
        <circle
          cx="12"
          cy="12"
          r="9.5"
          fill="transparent"
          stroke={SHAPE_OUTLINE_COLOR}
          strokeWidth="1.75"
        />
      )}
      {noteType === "repeated" && (
        <polygon
          points="12,1.5 21.5,12 12,22.5 2.5,12"
          fill="transparent"
          stroke={SHAPE_OUTLINE_COLOR}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      )}
      {noteType === "ornamental" && (
        <polygon
          points="12,2 22.5,20.5 1.5,20.5"
          fill="transparent"
          stroke={SHAPE_OUTLINE_COLOR}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      )}
      {noteType === "staccato" && (
        <rect
          x="2.5"
          y="2.5"
          width="19"
          height="19"
          rx="2"
          fill="transparent"
          stroke={SHAPE_OUTLINE_COLOR}
          strokeWidth="1.75"
        />
      )}
      {checked && (
        <path
          d={checkmarkPath}
          fill="none"
          stroke={color}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

type ChartWithNoteTypeFilterProps = {
  chartData: ChartDatum[];
  undatedDisplayMode?: UndatedDisplayMode;
  showUndatedToggle?: boolean;
  onPointClick?: (datum: ChartDatum) => void;
  allowProviderColorToggle?: boolean;
  defaultColorByProvider?: boolean;
  heightClassName?: string;
};

export default function ChartWithNoteTypeFilter({
  chartData,
  undatedDisplayMode = "right-band",
  showUndatedToggle = false,
  onPointClick,
  allowProviderColorToggle = false,
  defaultColorByProvider = false,
  heightClassName = "h-[800px] max-h-screen",
}: ChartWithNoteTypeFilterProps) {
  const [notesToShow, setNotesToShow] = useState<Record<NoteTypeKey, boolean>>({
    structural: true,
    repeated: true,
    ornamental: true,
    staccato: true,
  });
  const [showUndated, setShowUndated] = useState(true);
  const [colorByProvider, setColorByProvider] = useState(
    defaultColorByProvider,
  );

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
      <div
        className={`w-full ${heightClassName} text-slate-900 dark:text-white`}
      >
        <ResponsiveScatterPlot
          data={filteredData}
          undatedDisplayMode={effectiveUndatedMode}
          onPointClick={onPointClick}
          colorByProvider={allowProviderColorToggle ? colorByProvider : false}
        />
      </div>
      <div className="flex flex-wrap justify-center w-full border-2 border-gray-300 dark:border-gray-900 dark:text-gray-300 px-4 py-2 mt-0 mb-4 gap-4 items-center">
        <div>{`Note types filter :`}</div>
        {NOTE_TYPE_CONFIGS.map(({ key, label, color }) => {
          const checked = notesToShow[key];
          return (
            <div className="form-control" key={key}>
              <label className="label group cursor-pointer p-0.5 gap-2 flex items-center select-none">
                <input
                  type="checkbox"
                  checked={checked}
                  className="sr-only peer"
                  onChange={(e) => {
                    setNotesToShow((cur) => ({
                      ...cur,
                      [key]: e.target.checked,
                    }));
                  }}
                />
                <span className="inline-flex items-center justify-center rounded peer-focus-visible:ring-2 peer-focus-visible:ring-primary/60">
                  <NoteTypeShapeCheckbox
                    noteType={key}
                    color={color}
                    checked={checked}
                  />
                </span>
                <span className="label-text">{label}</span>
              </label>
            </div>
          );
        })}
        {allowProviderColorToggle && (
          <div className="form-control pl-3 ml-1 border-l border-gray-300 dark:border-gray-700">
            <label className="label cursor-pointer p-0 gap-2">
              <input
                type="checkbox"
                checked={colorByProvider}
                className="toggle toggle-xs toggle-primary"
                onChange={(e) => setColorByProvider(e.target.checked)}
              />
              <span className="label-text text-xs font-medium">
                Color by Editor / Provider
              </span>
            </label>
          </div>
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
