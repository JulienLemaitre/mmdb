"use client";

import React, { useEffect, useMemo, useState } from "react";
import Select from "@/ui/form/reactSelect/Select";
import { reactSelectStyles } from "@/ui/form/reactSelect/reactSelectStyles";
import {
  ExploreComposerOption,
  ExploreContributorOption,
  ExploreMetreOption,
  ExplorePieceCategoryOption,
} from "@/app/api/explore/filterOptions/route";
import {
  CollectionState,
  ExploreContributorFilter,
  ExploreMetreFilter,
  ExploreNoteType,
  PieceState,
} from "@/types/formTypes";
import { CONTRIBUTION_ROLE, PIECE_CATEGORY } from "@/prisma/client/enums";
import {
  URL_API_GETALL_COMPOSER_COLLECTION,
  URL_API_GETALL_COMPOSER_PIECES,
} from "@/utils/routes";
import formatToPhraseCase from "@/utils/formatToPhraseCase";
import getRoleLabel from "@/utils/getRoleLabel";
import { normalizeForSearch } from "@/utils/normalizeForSearch";

const exploreSelectStyles = {
  ...reactSelectStyles,
  menu: (baseStyles: any) => ({
    ...baseStyles,
    zIndex: 30,
  }),
};

function matchesSearchableText(
  candidates: Array<string | undefined | null>,
  inputValue: string,
): boolean {
  const normalizedInput = normalizeForSearch(inputValue);
  if (!normalizedInput) return true;
  return candidates.some((text) => {
    if (!text) return false;
    const norm = normalizeForSearch(text);
    return (
      norm.startsWith(normalizedInput) ||
      norm.includes(normalizedInput)
    );
  });
}

// ---------------------------------------------------------------------------
// 1. Cascading Repertoire Filter (Composer -> Collection & Piece + Category)
//    Uses React-Select for instant live filtering as you type
// ---------------------------------------------------------------------------

type ComposerSelectOption = {
  value: string;
  label: string;
  composer: ExploreComposerOption;
};

type CollectionSelectOption = {
  value: string;
  label: string;
  collection: CollectionState;
};

type PieceSelectOption = {
  value: string;
  label: string;
  piece: PieceState;
};

type RepertoireCascadeFilterProps = {
  composers: ExploreComposerOption[];
  composerId: string | null;
  collectionId: string | null;
  pieceId: string | null;
  pieceCategory?: PIECE_CATEGORY | null;
  pieceCategories?: ExplorePieceCategoryOption[];
  showPieceCategory?: boolean;
  onChange: (patch: {
    composerId?: string | null;
    composerLabel?: string | null;
    collectionId?: string | null;
    collectionLabel?: string | null;
    pieceId?: string | null;
    pieceLabel?: string | null;
    pieceCategory?: PIECE_CATEGORY | null;
  }) => void;
};

export function RepertoireCascadeFilter({
  composers,
  composerId,
  collectionId,
  pieceId,
  pieceCategory = null,
  pieceCategories = [],
  showPieceCategory = true,
  onChange,
}: RepertoireCascadeFilterProps) {
  const [collections, setCollections] = useState<CollectionState[]>([]);
  const [pieces, setPieces] = useState<PieceState[]>([]);
  const [isLoadingWorks, setIsLoadingWorks] = useState(false);

  useEffect(() => {
    if (!composerId) {
      setCollections([]);
      setPieces([]);
      return;
    }
    let active = true;
    setIsLoadingWorks(true);
    Promise.all([
      fetch(`${URL_API_GETALL_COMPOSER_COLLECTION}?composerId=${composerId}`)
        .then((r) => (r.ok ? r.json() : { collections: [] }))
        .then((d) => (d?.collections ?? []) as CollectionState[]),
      fetch(`${URL_API_GETALL_COMPOSER_PIECES}?composerId=${composerId}`)
        .then((r) => (r.ok ? r.json() : { pieces: [] }))
        .then((d) => (d?.pieces ?? []) as PieceState[]),
    ])
      .then(([colList, pieceList]) => {
        if (!active) return;
        setCollections(
          [...colList].sort((a, b) => a.title.localeCompare(b.title)),
        );
        setPieces(
          [...pieceList].sort((a, b) => a.title.localeCompare(b.title)),
        );
      })
      .catch((err) => {
        console.error("[RepertoireCascadeFilter] Failed loading works:", err);
      })
      .finally(() => {
        if (active) setIsLoadingWorks(false);
      });

    return () => {
      active = false;
    };
  }, [composerId]);

  const composerOptions: ComposerSelectOption[] = useMemo(
    () =>
      composers.map((c) => ({
        value: c.id,
        label: `${c.firstName} ${c.lastName}`,
        composer: c,
      })),
    [composers],
  );

  const selectedComposerOption = useMemo(
    () => composerOptions.find((opt) => opt.value === composerId) ?? null,
    [composerOptions, composerId],
  );

  const collectionOptions: CollectionSelectOption[] = useMemo(
    () =>
      collections.map((col) => ({
        value: col.id,
        label: col.title,
        collection: col,
      })),
    [collections],
  );

  const selectedCollectionOption = useMemo(
    () => collectionOptions.find((opt) => opt.value === collectionId) ?? null,
    [collectionOptions, collectionId],
  );

  const filteredPieces = useMemo(() => {
    if (!collectionId) return pieces;
    return pieces.filter((p) => p.collectionId === collectionId);
  }, [pieces, collectionId]);

  const pieceOptions: PieceSelectOption[] = useMemo(
    () =>
      filteredPieces.map((p) => ({
        value: p.id,
        label: p.nickname ? `${p.title} (${p.nickname})` : p.title,
        piece: p,
      })),
    [filteredPieces],
  );

  const selectedPieceOption = useMemo(
    () => pieceOptions.find((opt) => opt.value === pieceId) ?? null,
    [pieceOptions, pieceId],
  );

  return (
    <div className="space-y-3">
      {/* Composer searchable select */}
      <div className="space-y-1">
        <label
          htmlFor="explore-composer-select"
          className="text-xs font-medium opacity-80 block"
        >
          Composer
        </label>
        <Select
          inputId="explore-composer-select"
          instanceId="explore-composer-select"
          className="react-select-container"
          classNamePrefix="react-select"
          styles={exploreSelectStyles}
          isClearable
          placeholder={`Search composer · ${composers.length} available`}
          options={composerOptions}
          value={selectedComposerOption}
          onChange={(opt: ComposerSelectOption | null) => {
            onChange({
              composerId: opt?.value ?? null,
              composerLabel: opt?.label ?? null,
              collectionId: null,
              collectionLabel: null,
              pieceId: null,
              pieceLabel: null,
            });
          }}
          filterOption={(option: any, inputValue: string) =>
            matchesSearchableText(
              [
                option.data?.composer?.firstName,
                option.data?.composer?.lastName,
                option.label,
              ],
              inputValue,
            )
          }
          formatOptionLabel={(opt: ComposerSelectOption) => {
            const c = opt.composer;
            const dates = c.deathYear
              ? `(${c.birthYear}–${c.deathYear})`
              : `(${c.birthYear})`;
            return (
              <div className="truncate">
                <span>{c.firstName} </span>
                <strong>{c.lastName}</strong>{" "}
                <span className="opacity-70 text-xs">{dates}</span>
                <span className="opacity-65 text-xs">
                  {` · ${c.pieceCount} work${c.pieceCount > 1 ? "s" : ""}`}
                </span>
              </div>
            );
          }}
        />
      </div>

      {/* Cascaded Collection & Piece */}
      {composerId && (
        <div
          className={`space-y-2.5 pl-2.5 border-l-2 border-primary/30 ${
            isLoadingWorks ? "opacity-60" : ""
          }`}
        >
          {collections.length > 0 && (
            <div className="space-y-1">
              <label
                htmlFor="explore-collection-select"
                className="text-xs font-medium opacity-80 block"
              >
                Collection{" "}
                <span className="opacity-55 font-normal">(optional)</span>
              </label>
              <Select
                inputId="explore-collection-select"
                instanceId="explore-collection-select"
                className="react-select-container"
                classNamePrefix="react-select"
                styles={exploreSelectStyles}
                isClearable
                isDisabled={isLoadingWorks}
                placeholder={`All collections · ${collections.length} available`}
                options={collectionOptions}
                value={selectedCollectionOption}
                onChange={(opt: CollectionSelectOption | null) => {
                  onChange({
                    collectionId: opt?.value ?? null,
                    collectionLabel: opt?.label ?? null,
                    pieceId: null,
                    pieceLabel: null,
                  });
                }}
                filterOption={(option: any, inputValue: string) =>
                  matchesSearchableText([option.label], inputValue)
                }
                formatOptionLabel={(opt: CollectionSelectOption) => (
                  <div className="truncate">
                    <span>{opt.collection.title}</span>
                    <span className="opacity-65 text-xs">
                      {` · ${opt.collection.pieceCount} piece${
                        opt.collection.pieceCount > 1 ? "s" : ""
                      }`}
                    </span>
                  </div>
                )}
              />
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="explore-piece-select"
              className="text-xs font-medium opacity-80 block"
            >
              Work / Piece
            </label>
            <Select
              inputId="explore-piece-select"
              instanceId="explore-piece-select"
              className="react-select-container"
              classNamePrefix="react-select"
              styles={exploreSelectStyles}
              isClearable
              isDisabled={isLoadingWorks}
              placeholder={
                isLoadingWorks
                  ? "Loading works..."
                  : collectionId
                    ? `All pieces in collection · ${filteredPieces.length}`
                    : `All works · ${filteredPieces.length} available`
              }
              options={pieceOptions}
              value={selectedPieceOption}
              onChange={(opt: PieceSelectOption | null) => {
                onChange({
                  pieceId: opt?.value ?? null,
                  pieceLabel: opt?.label ?? null,
                });
              }}
              filterOption={(option: any, inputValue: string) =>
                matchesSearchableText(
                  [option.data?.piece?.title, option.data?.piece?.nickname],
                  inputValue,
                )
              }
              formatOptionLabel={(opt: PieceSelectOption) => (
                <div className="truncate">
                  <span>{opt.piece.title}</span>
                  {opt.piece.nickname && (
                    <span className="opacity-70 text-xs">
                      {` (${opt.piece.nickname})`}
                    </span>
                  )}
                </div>
              )}
            />
          </div>
        </div>
      )}

      {/* Repertoire Category inside Repertoire & Source Scope */}
      {showPieceCategory && pieceCategories.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium opacity-80">
              Repertoire category
            </span>
            {pieceCategory && (
              <button
                type="button"
                onClick={() => onChange({ pieceCategory: null })}
                className="btn btn-ghost btn-xs h-auto min-h-0 py-0 text-error"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pieceCategories.map((cat) => {
              const active = pieceCategory === cat.category;
              return (
                <button
                  key={cat.category}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange({
                      pieceCategory: active ? null : cat.category,
                    })
                  }
                  className={`btn btn-xs rounded-full ${
                    active ? "btn-primary" : "btn-outline border-base-300"
                  }`}
                >
                  {formatToPhraseCase(cat.category)}
                  <span
                    className={`badge badge-xs ml-1 ${
                      active ? "badge-neutral" : "badge-ghost"
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Editor / MM Provider Filter Widget (Searchable React-Select)
// ---------------------------------------------------------------------------

const PRIMARY_ROLES: CONTRIBUTION_ROLE[] = [
  CONTRIBUTION_ROLE.MM_PROVIDER,
  CONTRIBUTION_ROLE.EDITOR,
  CONTRIBUTION_ROLE.PUBLISHER,
  CONTRIBUTION_ROLE.ARRANGER,
];

type ContributorSelectOption = {
  value: string;
  label: string;
  contributor: ExploreContributorOption;
};

type ContributorFilterWidgetProps = {
  contributors: ExploreContributorOption[];
  selectedContributors: ExploreContributorFilter[];
  selectedRoles: CONTRIBUTION_ROLE[];
  label?: string;
  onChange: (patch: {
    contributors?: ExploreContributorFilter[];
    contributionRoles?: CONTRIBUTION_ROLE[];
  }) => void;
};

export function ContributorFilterWidget({
  contributors,
  selectedContributors,
  selectedRoles,
  label = "Editor / MM provider",
  onChange,
}: ContributorFilterWidgetProps) {
  const selectedKeys = useMemo(
    () => new Set(selectedContributors.map((c) => `${c.type}:${c.id}`)),
    [selectedContributors],
  );

  const availableOptions: ContributorSelectOption[] = useMemo(() => {
    const base =
      selectedRoles.length > 0
        ? contributors.filter((c) =>
            c.roles.some((r) => selectedRoles.includes(r)),
          )
        : contributors;
    return base
      .filter((c) => !selectedKeys.has(`${c.type}:${c.id}`))
      .map((c) => ({
        value: `${c.type}:${c.id}`,
        label: c.label,
        contributor: c,
      }));
  }, [contributors, selectedRoles, selectedKeys]);

  const toggleRole = (role: CONTRIBUTION_ROLE) => {
    const next = selectedRoles.includes(role)
      ? selectedRoles.filter((r) => r !== role)
      : [...selectedRoles, role];
    onChange({ contributionRoles: next });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor="explore-contributor-select"
          className="text-xs font-medium opacity-80"
        >
          {label}
        </label>
        {(selectedContributors.length > 0 || selectedRoles.length > 0) && (
          <button
            type="button"
            onClick={() =>
              onChange({ contributors: [], contributionRoles: [] })
            }
            className="btn btn-ghost btn-xs h-auto min-h-0 py-0 text-error"
          >
            Clear
          </button>
        )}
      </div>

      {selectedContributors.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedContributors.map((c) => (
            <span
              key={`${c.type}:${c.id}`}
              className="badge badge-info badge-sm gap-1 py-2"
            >
              <span>{c.label ?? c.id}</span>
              <button
                type="button"
                aria-label={`Remove ${c.label ?? c.id}`}
                onClick={() =>
                  onChange({
                    contributors: selectedContributors.filter(
                      (x) => !(x.id === c.id && x.type === c.type),
                    ),
                  })
                }
                className="font-bold cursor-pointer hover:opacity-70"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <Select
        inputId="explore-contributor-select"
        instanceId="explore-contributor-select"
        className="react-select-container"
        classNamePrefix="react-select"
        styles={exploreSelectStyles}
        placeholder={
          selectedContributors.length > 0
            ? "Add another editor / provider to compare..."
            : `Search editor / provider · ${availableOptions.length} available`
        }
        options={availableOptions}
        value={null}
        onChange={(opt: ContributorSelectOption | null) => {
          if (!opt) return;
          const c = opt.contributor;
          onChange({
            contributors: [
              ...selectedContributors,
              { id: c.id, type: c.type, label: c.label },
            ],
          });
        }}
        filterOption={(option: any, inputValue: string) =>
          matchesSearchableText(
            [
              option.data?.contributor?.firstName,
              option.data?.contributor?.lastName,
              option.label,
            ],
            inputValue,
          )
        }
        formatOptionLabel={(opt: ContributorSelectOption) => {
          const c = opt.contributor;
          return (
            <div className="truncate">
              {c.type === "person" && c.lastName ? (
                <>
                  <span>{c.firstName} </span>
                  <strong>{c.lastName}</strong>
                </>
              ) : (
                <strong>{c.label}</strong>
              )}
              <span className="opacity-65 text-xs">
                {` · ${c.sourceCount} source${c.sourceCount > 1 ? "s" : ""}`}
              </span>
            </div>
          );
        }}
      />

      <div className="flex flex-wrap gap-1">
        {PRIMARY_ROLES.map((role) => {
          const active = selectedRoles.includes(role);
          return (
            <button
              key={role}
              type="button"
              aria-pressed={active}
              onClick={() => toggleRole(role)}
              className={`btn btn-xs text-[11px] h-6 min-h-0 px-2 rounded-full ${
                active ? "btn-primary" : "btn-ghost border border-base-300"
              }`}
            >
              {role === CONTRIBUTION_ROLE.MM_PROVIDER
                ? "MM Provider"
                : getRoleLabel(role)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Time Signature (Metre) Chips Widget (ordered by denominator, then numerator)
// ---------------------------------------------------------------------------

type MetreChipsWidgetProps = {
  metres: ExploreMetreOption[];
  selectedMetres: ExploreMetreFilter[];
  onChange: (next: ExploreMetreFilter[]) => void;
};

export function MetreChipsWidget({
  metres,
  selectedMetres,
  onChange,
}: MetreChipsWidgetProps) {
  const isSelected = (opt: ExploreMetreOption) =>
    selectedMetres.some(
      (m) =>
        m.numerator === opt.numerator &&
        m.denominator === opt.denominator &&
        Boolean(m.isCommonTime) === opt.isCommonTime &&
        Boolean(m.isCutTime) === opt.isCutTime,
    );

  const toggleMetre = (opt: ExploreMetreOption) => {
    if (isSelected(opt)) {
      onChange(
        selectedMetres.filter(
          (m) =>
            !(
              m.numerator === opt.numerator &&
              m.denominator === opt.denominator &&
              Boolean(m.isCommonTime) === opt.isCommonTime &&
              Boolean(m.isCutTime) === opt.isCutTime
            ),
        ),
      );
    } else {
      onChange([
        ...selectedMetres,
        {
          numerator: opt.numerator,
          denominator: opt.denominator,
          isCommonTime: opt.isCommonTime,
          isCutTime: opt.isCutTime,
        },
      ]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium opacity-80">
          Time signature (Metre)
        </span>
        {selectedMetres.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="btn btn-ghost btn-xs h-auto min-h-0 py-0 text-error"
          >
            Clear ({selectedMetres.length})
          </button>
        )}
      </div>

      {metres.length === 0 ? (
        <div className="text-xs opacity-60">No metres loaded.</div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {metres.map((opt) => {
            const active = isSelected(opt);
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleMetre(opt)}
                className={`btn btn-xs font-mono gap-1 ${
                  active ? "btn-primary" : "btn-outline border-base-300"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`badge badge-xs ${
                    active ? "badge-neutral" : "badge-ghost"
                  }`}
                >
                  {opt.sectionCount}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Speed Threshold (Notes per second + Note type) Widget
// ---------------------------------------------------------------------------

type SpeedRangeWidgetProps = {
  noteType: ExploreNoteType;
  minNps: string;
  maxNps: string;
  onChange: (patch: {
    speedNoteType?: ExploreNoteType;
    minNps?: string;
    maxNps?: string;
  }) => void;
};

const SPEED_PRESETS = [
  { label: "Slow (≤ 3 n/s)", min: "", max: "3" },
  { label: "Moderate (8–11 n/s)", min: "8", max: "11" },
  { label: "Fast (≥ 12 n/s)", min: "12", max: "" },
  { label: "Very fast (≥ 15 n/s)", min: "15", max: "" },
];

export function SpeedRangeWidget({
  noteType,
  minNps,
  maxNps,
  onChange,
}: SpeedRangeWidgetProps) {
  const hasRange = minNps.trim() !== "" || maxNps.trim() !== "";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium opacity-80">
          Fastest note speed (notes / second)
        </span>
        {hasRange && (
          <button
            type="button"
            onClick={() => onChange({ minNps: "", maxNps: "" })}
            className="btn btn-ghost btn-xs h-auto min-h-0 py-0 text-error"
          >
            Clear speed
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select
          aria-label="Speed filter note type"
          value={noteType}
          onChange={(e) =>
            onChange({ speedNoteType: e.target.value as ExploreNoteType })
          }
          className="select select-sm select-bordered w-full"
        >
          <option value="structural">Structural notes</option>
          <option value="repeated">Repeated notes</option>
          <option value="ornamental">Ornamental notes</option>
          <option value="staccato">Staccato notes</option>
          <option value="belCanto">Bel Canto notes</option>
          <option value="any">Any note type</option>
        </select>

        <input
          type="number"
          step="0.5"
          min="0"
          aria-label="Minimum notes per second"
          placeholder="Min n/s (e.g. 12)"
          value={minNps}
          onChange={(e) => onChange({ minNps: e.target.value })}
          className="input input-sm input-bordered w-full"
        />

        <input
          type="number"
          step="0.5"
          min="0"
          aria-label="Maximum notes per second"
          placeholder="Max n/s (e.g. 3)"
          value={maxNps}
          onChange={(e) => onChange({ maxNps: e.target.value })}
          className="input input-sm input-bordered w-full"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] opacity-60">Presets:</span>
        {SPEED_PRESETS.map((preset) => {
          const isMatch = minNps === preset.min && maxNps === preset.max;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onChange(
                  isMatch
                    ? { minNps: "", maxNps: "" }
                    : { minNps: preset.min, maxNps: preset.max },
                )
              }
              className={`btn btn-xs h-6 min-h-0 px-2 rounded-full ${
                isMatch ? "btn-secondary" : "btn-ghost border border-base-300"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
