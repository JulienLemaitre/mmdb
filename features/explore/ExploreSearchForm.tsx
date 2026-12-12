"use client";

import React, { useMemo, useState } from "react";
import preventEnterKeySubmission from "@/utils/preventEnterKeySubmission";
import {
  toastNotificationAction,
  useToastNotification,
} from "@/context/toastNotification";
import TempoCategorySelector from "@/features/explore/TempoCategorySelector";
import TempoTextSearchPanel from "@/features/explore/TempoTextSearchPanel";
import {
  ContributorFilterWidget,
  MetreChipsWidget,
  RepertoireCascadeFilter,
  SpeedRangeWidget,
} from "@/features/explore/ExploreFilterWidgets";
import { ExploreResultViewMode } from "@/features/explore/ExploreResultCanvas";
import { resolveCategoryIndicationIds } from "@/features/explore/searchUtils";
import {
  ExploreComposerOption,
  ExploreContributorOption,
  ExploreMetreOption,
  ExplorePieceCategoryOption,
} from "@/app/api/explore/filterOptions/route";
import {
  ExploreContributorFilter,
  ExploreMetreFilter,
  ExploreNoteType,
  ExploreSpeedFilter,
  SearchFormInput,
  TempoCategoryOption,
  TempoIndicationState,
} from "@/types/formTypes";
import { CONTRIBUTION_ROLE, PIECE_CATEGORY } from "@/prisma/client/enums";

type RightPanelTab = "categories" | "text" | "timeSignatureSpeed";

export type ExploreFilterDraft = {
  startYear: string;
  endYear: string;
  includeUndated: boolean;
  composerId: string | null;
  composerLabel: string | null;
  collectionId: string | null;
  collectionLabel: string | null;
  pieceId: string | null;
  pieceLabel: string | null;
  pieceCategory: PIECE_CATEGORY | null;
  contributors: ExploreContributorFilter[];
  contributionRoles: CONTRIBUTION_ROLE[];
  tempoMode: "categories" | "text";
  selectedCategoryIds: string[];
  selectedIndications: TempoIndicationState[];
  metres: ExploreMetreFilter[];
  speedNoteType: ExploreNoteType;
  minNps: string;
  maxNps: string;
};

const INITIAL_DRAFT: ExploreFilterDraft = {
  startYear: "",
  endYear: "",
  includeUndated: true,
  composerId: null,
  composerLabel: null,
  collectionId: null,
  collectionLabel: null,
  pieceId: null,
  pieceLabel: null,
  pieceCategory: null,
  contributors: [],
  contributionRoles: [],
  tempoMode: "categories",
  selectedCategoryIds: [],
  selectedIndications: [],
  metres: [],
  speedNoteType: "structural",
  minNps: "",
  maxNps: "",
};

export type ExploreUnifiedSearchPayload = {
  input: SearchFormInput;
  effectiveTempoIndicationIds: string[];
  summaryLabel: string;
  recommendedView: ExploreResultViewMode;
  recommendedColorByProvider: boolean;
};

type RemovableChip = {
  id: string;
  label: string;
  applyRemoval: (draft: ExploreFilterDraft) => ExploreFilterDraft;
};

export type ExploreSearchFormProps = {
  composers: ExploreComposerOption[];
  contributors: ExploreContributorOption[];
  metres: ExploreMetreOption[];
  pieceCategories: ExplorePieceCategoryOption[];
  tempoIndications: TempoIndicationState[];
  tempoCategories: TempoCategoryOption[];
  isSearching: boolean;
  resultCount: number | null;
  onSearch: (payload: ExploreUnifiedSearchPayload) => Promise<boolean>;
};

function inferBestView(draft: ExploreFilterDraft): ExploreResultViewMode {
  if (draft.contributors.length >= 2) return "matrix";
  if (draft.pieceId || draft.collectionId) return "matrix";
  const hasSpeedBound =
    draft.minNps.trim() !== "" || draft.maxNps.trim() !== "";
  if (
    hasSpeedBound &&
    (draft.speedNoteType === "belCanto" || draft.speedNoteType === "repeated")
  ) {
    return "table";
  }
  if (
    draft.selectedCategoryIds.length > 0 ||
    draft.selectedIndications.length > 0 ||
    draft.metres.length > 0 ||
    hasSpeedBound
  ) {
    return "chart";
  }
  return "table";
}

function resolveCategoryIdsByNames(
  tempoCategories: TempoCategoryOption[],
  names: string[],
): string[] {
  const normalizedTargets = new Set(names.map((n) => n.trim().toLowerCase()));
  return tempoCategories
    .filter((cat) => normalizedTargets.has(cat.name.trim().toLowerCase()))
    .map((cat) => cat.id);
}

function buildSearchPayload(
  draft: ExploreFilterDraft,
  tempoCategories: TempoCategoryOption[],
): ExploreUnifiedSearchPayload {
  const startYear =
    draft.startYear.trim() !== "" && !Number.isNaN(Number(draft.startYear))
      ? Number(draft.startYear)
      : null;
  const endYear =
    draft.endYear.trim() !== "" && !Number.isNaN(Number(draft.endYear))
      ? Number(draft.endYear)
      : null;
  const minNps =
    draft.minNps.trim() !== "" && !Number.isNaN(Number(draft.minNps))
      ? Number(draft.minNps)
      : null;
  const maxNps =
    draft.maxNps.trim() !== "" && !Number.isNaN(Number(draft.maxNps))
      ? Number(draft.maxNps)
      : null;

  const speedFilter: ExploreSpeedFilter | null =
    minNps !== null || maxNps !== null
      ? {
          noteType: draft.speedNoteType,
          minNps,
          maxNps,
        }
      : null;

  const input: SearchFormInput = {
    startYear,
    endYear,
    includeUndated: draft.includeUndated,
    composer: draft.composerId
      ? { value: draft.composerId, label: draft.composerLabel ?? "Composer" }
      : null,
    collectionId: draft.collectionId,
    pieceId: draft.pieceId,
    pieceCategory: draft.pieceCategory,
    contributors: draft.contributors.length > 0 ? draft.contributors : undefined,
    contributionRoles:
      draft.contributionRoles.length > 0 ? draft.contributionRoles : undefined,
    metres: draft.metres.length > 0 ? draft.metres : undefined,
    speedFilter,
  };

  let effectiveTempoIndicationIds: string[] = [];
  const summaryParts: string[] = [];

  if (draft.composerLabel) {
    let workPart = draft.composerLabel;
    if (draft.pieceLabel) {
      workPart += ` — ${draft.pieceLabel}`;
    } else if (draft.collectionLabel) {
      workPart += ` — ${draft.collectionLabel}`;
    }
    summaryParts.push(workPart);
  }

  if (draft.pieceCategory) {
    summaryParts.push(draft.pieceCategory.replace(/_/g, " ").toLowerCase());
  }

  if (draft.contributors.length > 0) {
    summaryParts.push(
      draft.contributors.map((c) => c.label ?? c.id).join(" vs. "),
    );
  }

  if (
    draft.tempoMode === "categories" &&
    draft.selectedCategoryIds.length > 0
  ) {
    input.tempoCategoryIds = draft.selectedCategoryIds;
    effectiveTempoIndicationIds = resolveCategoryIndicationIds(
      tempoCategories,
      draft.selectedCategoryIds,
    );
    const names = tempoCategories
      .filter((c) => draft.selectedCategoryIds.includes(c.id))
      .sort((a, b) => a.rank - b.rank)
      .map((c) => c.name);
    summaryParts.push(
      names.length <= 3
        ? `Tempo: ${names.join(", ")}`
        : `${names.length} tempo categories`,
    );
  } else if (
    draft.tempoMode === "text" &&
    draft.selectedIndications.length > 0
  ) {
    effectiveTempoIndicationIds = draft.selectedIndications.map((ti) => ti.id);
    input.tempoIndicationIds = effectiveTempoIndicationIds;
    summaryParts.push(
      draft.selectedIndications.length <= 2
        ? `Tempo: ${draft.selectedIndications.map((t) => t.text).join(", ")}`
        : `${draft.selectedIndications.length} tempo indications`,
    );
  }

  if (draft.metres.length > 0) {
    const mLabels = draft.metres.map((m) =>
      m.isCommonTime
        ? "C"
        : m.isCutTime
          ? "¢"
          : `${m.numerator}/${m.denominator}`,
    );
    summaryParts.push(`Metre: ${mLabels.join(", ")}`);
  }

  if (speedFilter) {
    const rangeStr =
      minNps !== null && maxNps !== null
        ? `${minNps}–${maxNps} n/s`
        : minNps !== null
          ? `≥ ${minNps} n/s`
          : `≤ ${maxNps} n/s`;
    summaryParts.push(`Speed (${speedFilter.noteType}): ${rangeStr}`);
  }

  if (startYear !== null && endYear !== null) {
    summaryParts.push(`${startYear}–${endYear}`);
  } else if (startYear !== null) {
    summaryParts.push(`From ${startYear}`);
  } else if (endYear !== null) {
    summaryParts.push(`Until ${endYear}`);
  }

  if (!draft.includeUndated) {
    summaryParts.push("dated only");
  }

  return {
    input,
    effectiveTempoIndicationIds,
    summaryLabel:
      summaryParts.length > 0 ? summaryParts.join(" · ") : "All sources",
    recommendedView: inferBestView(draft),
    recommendedColorByProvider: draft.contributors.length >= 2,
  };
}

export default function ExploreSearchForm({
  composers,
  contributors,
  metres,
  pieceCategories,
  tempoIndications,
  tempoCategories,
  isSearching,
  resultCount,
  onSearch,
}: ExploreSearchFormProps) {
  const { notify } = useToastNotification();
  const [rightTab, setRightTab] = useState<RightPanelTab>("categories");
  const [draft, setDraft] = useState<ExploreFilterDraft>(INITIAL_DRAFT);
  const [submittedDraft, setSubmittedDraft] =
    useState<ExploreFilterDraft | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const updateDraft = (patch: Partial<ExploreFilterDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const timeSignatureSpeedBadgeCount =
    draft.metres.length + (draft.minNps.trim() || draft.maxNps.trim() ? 1 : 0);

  const livePreview = useMemo(
    () => buildSearchPayload(draft, tempoCategories),
    [draft, tempoCategories],
  );

  const validateDraft = (target: ExploreFilterDraft): string | null => {
    const s = target.startYear.trim();
    const e = target.endYear.trim();
    if (s !== "" && e !== "" && Number(s) > Number(e)) {
      return "Start year must be less than or equal to end year.";
    }
    const min = target.minNps.trim();
    const max = target.maxNps.trim();
    if (min !== "" && max !== "" && Number(min) > Number(max)) {
      return "Minimum notes per second must be less than or equal to maximum.";
    }
    return null;
  };

  const executeSearch = async (targetDraft: ExploreFilterDraft) => {
    const validationError = validateDraft(targetDraft);
    if (validationError) {
      notify(toastNotificationAction.ERROR, validationError);
      return;
    }

    const payload = buildSearchPayload(targetDraft, tempoCategories);
    const succeeded = await onSearch(payload);
    if (succeeded) {
      setSubmittedDraft(targetDraft);
      setIsCollapsed(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeSearch(draft);
  };

  const handleResetAll = () => {
    setDraft(INITIAL_DRAFT);
  };

  const applyResearchPreset = (
    patch: Partial<ExploreFilterDraft>,
    tab: RightPanelTab = "timeSignatureSpeed",
  ) => {
    setDraft({
      ...INITIAL_DRAFT,
      ...patch,
    });
    setRightTab(tab);
  };

  const slowCategoryIds = useMemo(
    () => resolveCategoryIdsByNames(tempoCategories, ["Adagio", "Andante"]),
    [tempoCategories],
  );
  const allegroCategoryIds = useMemo(
    () => resolveCategoryIdsByNames(tempoCategories, ["Allegro"]),
    [tempoCategories],
  );
  const prestoCategoryIds = useMemo(
    () => resolveCategoryIdsByNames(tempoCategories, ["Presto"]),
    [tempoCategories],
  );

  const handleSwitchToExactMode = (indications: TempoIndicationState[]) => {
    updateDraft({ selectedIndications: indications, tempoMode: "text" });
    setRightTab("text");
  };

  // Inline removable filter chips for the collapsed bar
  const activeChips: RemovableChip[] = useMemo(() => {
    const source = submittedDraft ?? draft;
    const chips: RemovableChip[] = [];

    if (source.composerId) {
      chips.push({
        id: "composer",
        label: `Composer: ${source.composerLabel}`,
        applyRemoval: (d) => ({
          ...d,
          composerId: null,
          composerLabel: null,
          collectionId: null,
          collectionLabel: null,
          pieceId: null,
          pieceLabel: null,
        }),
      });
    }
    if (source.collectionId) {
      chips.push({
        id: "collection",
        label: `Collection: ${source.collectionLabel}`,
        applyRemoval: (d) => ({
          ...d,
          collectionId: null,
          collectionLabel: null,
          pieceId: null,
          pieceLabel: null,
        }),
      });
    }
    if (source.pieceId) {
      chips.push({
        id: "piece",
        label: `Work: ${source.pieceLabel}`,
        applyRemoval: (d) => ({ ...d, pieceId: null, pieceLabel: null }),
      });
    }
    if (source.pieceCategory) {
      chips.push({
        id: "category",
        label: `Category: ${source.pieceCategory.replace(/_/g, " ").toLowerCase()}`,
        applyRemoval: (d) => ({ ...d, pieceCategory: null }),
      });
    }
    source.contributors.forEach((c) => {
      chips.push({
        id: `contrib-${c.type}-${c.id}`,
        label: `Editor/Provider: ${c.label ?? c.id}`,
        applyRemoval: (d) => ({
          ...d,
          contributors: d.contributors.filter(
            (x) => !(x.id === c.id && x.type === c.type),
          ),
        }),
      });
    });
    if (
      source.tempoMode === "categories" &&
      source.selectedCategoryIds.length > 0
    ) {
      chips.push({
        id: "tempo-cats",
        label: `${source.selectedCategoryIds.length} tempo categor${
          source.selectedCategoryIds.length > 1 ? "ies" : "y"
        }`,
        applyRemoval: (d) => ({ ...d, selectedCategoryIds: [] }),
      });
    }
    if (source.tempoMode === "text" && source.selectedIndications.length > 0) {
      chips.push({
        id: "tempo-exact",
        label: `${source.selectedIndications.length} tempo term${
          source.selectedIndications.length > 1 ? "s" : ""
        }`,
        applyRemoval: (d) => ({ ...d, selectedIndications: [] }),
      });
    }
    if (source.metres.length > 0) {
      chips.push({
        id: "metres",
        label: `Metre: ${source.metres
          .map((m) =>
            m.isCommonTime
              ? "C"
              : m.isCutTime
                ? "¢"
                : `${m.numerator}/${m.denominator}`,
          )
          .join(", ")}`,
        applyRemoval: (d) => ({ ...d, metres: [] }),
      });
    }
    if (source.minNps.trim() || source.maxNps.trim()) {
      chips.push({
        id: "speed",
        label: `Speed (${source.speedNoteType}): ${source.minNps || "0"}–${
          source.maxNps || "∞"
        } n/s`,
        applyRemoval: (d) => ({ ...d, minNps: "", maxNps: "" }),
      });
    }
    if (source.startYear.trim() || source.endYear.trim()) {
      chips.push({
        id: "years",
        label: `Years: ${source.startYear || "…"}–${source.endYear || "…"}`,
        applyRemoval: (d) => ({ ...d, startYear: "", endYear: "" }),
      });
    }
    return chips;
  }, [submittedDraft, draft]);

  const handleRemoveChip = async (chip: RemovableChip) => {
    const base = submittedDraft ?? draft;
    const next = chip.applyRemoval(base);
    setDraft(next);
    await executeSearch(next);
  };

  if (isCollapsed && submittedDraft) {
    return (
      <div
        onClick={() => setIsCollapsed(false)}
        title="Click to edit search filters"
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-base-100 border border-base-300 shadow-sm cursor-pointer transition-colors hover:bg-base-200/70 hover:border-primary/50"
      >
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          {activeChips.length > 0 ? (
            activeChips.map((chip) => (
              <span
                key={chip.id}
                className="badge badge-primary badge-outline gap-1 py-2.5 text-xs"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${chip.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveChip(chip);
                  }}
                  className="font-bold hover:text-error cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))
          ) : (
            <span className="font-medium text-xs opacity-80">
              All sources (no active filters)
            </span>
          )}
          {resultCount !== null && (
            <span className="badge badge-sm badge-neutral ml-1">
              {resultCount === 1 ? "1 source" : `${resultCount} sources`}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsCollapsed(false);
          }}
          className="btn btn-outline btn-xs"
        >
          Edit search
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={preventEnterKeySubmission}
      className="space-y-3"
    >
      {/* Quick Focus Strip */}
      <div className="space-y-2 text-xs px-3 py-2 rounded-lg bg-base-200/50 border border-base-300">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold opacity-70">Quick focus:</span>
          <button
            type="button"
            onClick={() => setRightTab("categories")}
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-base-300"
          >
            Tempo Categories Spectrum
          </button>
          <button
            type="button"
            onClick={() => {
              setRightTab("timeSignatureSpeed");
              updateDraft({
                minNps: "12",
                maxNps: "",
                speedNoteType: "structural",
              });
            }}
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-base-300"
          >
            Fast passages (≥ 12 n/s)
          </button>
          <button
            type="button"
            onClick={() => {
              setRightTab("timeSignatureSpeed");
              updateDraft({
                minNps: "",
                maxNps: "3",
                speedNoteType: "structural",
              });
            }}
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-base-300"
          >
            Slow passages (≤ 3 n/s)
          </button>
          <button
            type="button"
            onClick={() => {
              setRightTab("text");
              updateDraft({
                tempoMode: "text",
                startYear: "1825",
                endYear: "1875",
                includeUndated: false,
              });
            }}
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-base-300"
          >
            1825–1875 exact tempo window
          </button>
        </div>

        {/* Book Research Presets (Chapter 4 — executable / filterable slices) */}
        <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-base-300/70">
          <span className="font-semibold opacity-70">Book presets (Ch. 4):</span>
          <button
            type="button"
            title="Q1: Keyboard works with repeated notes > 7.5 attacks/s (note: speed filter applies ≥ 7.5)"
            onClick={() =>
              applyResearchPreset({
                pieceCategory: PIECE_CATEGORY.KEYBOARD,
                speedNoteType: "repeated",
                minNps: "7.5",
                maxNps: "",
              })
            }
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-primary/40 text-primary"
          >
            Q1: Repeated notes (&gt; 7.5 n/s)
          </button>
          <button
            type="button"
            disabled={slowCategoryIds.length === 0}
            title="Q2 (structural slice): Keyboard slow movements below Allegretto (Adagio & Andante) with structural speed ≥ 10 n/s"
            onClick={() =>
              applyResearchPreset({
                pieceCategory: PIECE_CATEGORY.KEYBOARD,
                tempoMode: "categories",
                selectedCategoryIds: slowCategoryIds,
                speedNoteType: "structural",
                minNps: "10",
                maxNps: "",
              })
            }
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-primary/40 text-primary"
          >
            Q2: Slow structural (≥ 10 n/s)
          </button>
          <button
            type="button"
            disabled={slowCategoryIds.length === 0}
            title="Q2 (bel canto slice): Keyboard slow movements below Allegretto (Adagio & Andante) with bel canto ornamentation ≥ 10 n/s"
            onClick={() =>
              applyResearchPreset({
                pieceCategory: PIECE_CATEGORY.KEYBOARD,
                tempoMode: "categories",
                selectedCategoryIds: slowCategoryIds,
                speedNoteType: "belCanto",
                minNps: "10",
                maxNps: "",
              })
            }
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-primary/40 text-primary"
          >
            Q2: Slow bel canto (≥ 10 n/s)
          </button>
          <button
            type="button"
            disabled={allegroCategoryIds.length === 0}
            title="Q3a (Allegro slice): Keyboard Allegro movements with fastest structural speed ≥ 10 n/s"
            onClick={() =>
              applyResearchPreset({
                pieceCategory: PIECE_CATEGORY.KEYBOARD,
                tempoMode: "categories",
                selectedCategoryIds: allegroCategoryIds,
                speedNoteType: "structural",
                minNps: "10",
                maxNps: "",
              })
            }
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-primary/40 text-primary"
          >
            Q3a: Fast Allegro (≥ 10 n/s)
          </button>
          <button
            type="button"
            disabled={prestoCategoryIds.length === 0}
            title="Q3b (Presto slice): Keyboard Presto/Prestissimo movements with fastest structural speed ≥ 10 n/s"
            onClick={() =>
              applyResearchPreset({
                pieceCategory: PIECE_CATEGORY.KEYBOARD,
                tempoMode: "categories",
                selectedCategoryIds: prestoCategoryIds,
                speedNoteType: "structural",
                minNps: "10",
                maxNps: "",
              })
            }
            className="btn btn-ghost btn-xs h-6 min-h-0 border border-primary/40 text-primary"
          >
            Q3b: Fast Presto (≥ 10 n/s)
          </button>
        </div>
      </div>

      {/* 2-Column Unified Progressive Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column (1/3) — Repertoire & Source Scope */}
        <div className="lg:col-span-4 card bg-base-100 border border-base-300 shadow-sm">
          <div className="card-body p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide opacity-75">
                Repertoire &amp; Source Scope
              </h2>
              {(draft.startYear || draft.endYear) && (
                <button
                  type="button"
                  onClick={() => updateDraft({ startYear: "", endYear: "" })}
                  className="btn btn-ghost btn-xs text-primary"
                >
                  Clear dates
                </button>
              )}
            </div>

            <RepertoireCascadeFilter
              composers={composers}
              composerId={draft.composerId}
              collectionId={draft.collectionId}
              pieceId={draft.pieceId}
              pieceCategory={draft.pieceCategory}
              pieceCategories={pieceCategories}
              showPieceCategory={true}
              onChange={updateDraft}
            />

            <div className="pt-2 border-t border-base-200">
              <ContributorFilterWidget
                contributors={contributors}
                selectedContributors={draft.contributors}
                selectedRoles={draft.contributionRoles}
                label="Editor / MM provider (multi-select to compare)"
                onChange={updateDraft}
              />
            </div>

            <div className="space-y-1.5 pt-2 border-t border-base-200">
              <div className="text-xs font-medium opacity-80">
                Publication period
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label="Start year"
                  placeholder="From (e.g. 1825)"
                  value={draft.startYear}
                  onChange={(e) => updateDraft({ startYear: e.target.value })}
                  className="input input-sm input-bordered w-full"
                />
                <input
                  type="number"
                  aria-label="End year"
                  placeholder="To (e.g. 1875)"
                  value={draft.endYear}
                  onChange={(e) => updateDraft({ endYear: e.target.value })}
                  className="input input-sm input-bordered w-full"
                />
              </div>
              <label className="label cursor-pointer justify-start gap-2 py-0.5">
                <input
                  type="checkbox"
                  checked={draft.includeUndated}
                  onChange={(e) =>
                    updateDraft({ includeUndated: e.target.checked })
                  }
                  className="checkbox checkbox-sm checkbox-primary"
                />
                <span className="label-text text-xs">
                  Include undated sources
                </span>
              </label>
            </div>

            {/* Active query summary */}
            <div className="rounded-lg bg-base-200/70 border border-base-300 p-3 text-xs space-y-1">
              <div className="font-semibold opacity-75">Active query</div>
              <div className="leading-relaxed">{livePreview.summaryLabel}</div>
            </div>

            <div className="flex items-center gap-2 pt-1 mt-auto">
              <button
                type="submit"
                disabled={isSearching}
                className="btn btn-primary btn-sm flex-1"
              >
                {isSearching && (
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
              {submittedDraft && (
                <button
                  type="button"
                  onClick={() => setIsCollapsed(true)}
                  className="btn btn-ghost btn-sm"
                >
                  Collapse
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column (2/3) — Musical & Structural Filters (3 Tabs) */}
        <div className="lg:col-span-8 card bg-base-100 border border-base-300 shadow-sm">
          <div className="card-body p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 pb-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide opacity-75">
                Musical &amp; Structural Filters
              </h2>
              <div role="tablist" className="tabs tabs-boxed tabs-sm">
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === "categories"}
                  onClick={() => {
                    setRightTab("categories");
                    updateDraft({ tempoMode: "categories" });
                  }}
                  className={`tab gap-1.5 ${
                    rightTab === "categories" ? "tab-active" : ""
                  }`}
                >
                  <span>Tempo Categories</span>
                  {draft.selectedCategoryIds.length > 0 && (
                    <span className="badge badge-xs badge-primary">
                      {draft.selectedCategoryIds.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === "text"}
                  onClick={() => {
                    setRightTab("text");
                    updateDraft({ tempoMode: "text" });
                  }}
                  className={`tab gap-1.5 ${
                    rightTab === "text" ? "tab-active" : ""
                  }`}
                >
                  <span>Exact Indications</span>
                  {draft.selectedIndications.length > 0 && (
                    <span className="badge badge-xs badge-primary">
                      {draft.selectedIndications.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === "timeSignatureSpeed"}
                  onClick={() => setRightTab("timeSignatureSpeed")}
                  className={`tab gap-1.5 ${
                    rightTab === "timeSignatureSpeed" ? "tab-active" : ""
                  }`}
                >
                  <span>Time signature &amp; speed</span>
                  {timeSignatureSpeedBadgeCount > 0 && (
                    <span className="badge badge-xs badge-secondary">
                      {timeSignatureSpeedBadgeCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {rightTab === "categories" && (
              <TempoCategorySelector
                categories={tempoCategories}
                selectedCategoryIds={draft.selectedCategoryIds}
                onChange={(ids) =>
                  updateDraft({
                    selectedCategoryIds: ids,
                    tempoMode: "categories",
                  })
                }
                layout="spectrum"
                tempoIndications={tempoIndications}
                showInspector={true}
                onSwitchToExactMode={handleSwitchToExactMode}
              />
            )}

            {rightTab === "text" && (
              <TempoTextSearchPanel
                tempoIndications={tempoIndications}
                selectedIndications={draft.selectedIndications}
                onChange={(indications) =>
                  updateDraft({
                    selectedIndications: indications,
                    tempoMode: "text",
                  })
                }
                layout="workbench"
              />
            )}

            {rightTab === "timeSignatureSpeed" && (
              <div className="space-y-5">
                <MetreChipsWidget
                  metres={metres}
                  selectedMetres={draft.metres}
                  onChange={(next) => updateDraft({ metres: next })}
                />

                <div className="pt-3 border-t border-base-200">
                  <SpeedRangeWidget
                    noteType={draft.speedNoteType}
                    minNps={draft.minNps}
                    maxNps={draft.maxNps}
                    onChange={updateDraft}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
