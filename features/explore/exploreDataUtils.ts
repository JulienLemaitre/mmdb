import { MMSourceFull } from "@/types/dbTypes";
import { TempoIndication } from "@/types/prismaSelections";
import {
  ExploreMetreFilter,
  ExploreNoteType,
  ExploreSpeedFilter,
  SearchFormInput,
} from "@/types/formTypes";
import { PIECE_CATEGORY } from "@/prisma/client/enums";
import getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM from "@/utils/getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM";
import getNoteValueLabel from "@/utils/getNoteValueLabel";
import getPersonName from "@/utils/getPersonName";
import getSourceTypeLabel from "@/utils/getSourceTypeLabel";
import getRoleLabel from "@/utils/getRoleLabel";
import { displaySourceYear } from "@/utils/displaySourceYear";
import {
  hasActiveSpeedFilter,
  matchesMetreFilter,
  matchesSpeedFilter,
} from "@/features/explore/searchUtils";

export type ActiveExploreFilterCriteria = {
  composerId?: string | null;
  pieceId?: string | null;
  collectionId?: string | null;
  pieceCategory?: PIECE_CATEGORY | null;
  effectiveTempoIndicationIds?: string[];
  metres?: ExploreMetreFilter[];
  speedFilter?: ExploreSpeedFilter | null;
};

export type ExploreMMRow = {
  rowId: string;
  mMSourceId: string;
  mMSource: MMSourceFull;
  year: number | null;
  yearDisplay: string;
  sourceTypeLabel: string;
  sourceTitle: string;
  providerKey: string;
  providerLabel: string;
  allContributorsLabel: string;
  composerId: string;
  composerName: string;
  collectionId: string | null;
  collectionTitle: string | null;
  collectionRank: number | null;
  pieceId: string;
  pieceTitle: string;
  pieceCategory: PIECE_CATEGORY;
  movementRank: number;
  movementCount: number;
  sectionId: string;
  sectionRank: number;
  sectionCount: number;
  tempoIndicationId: string;
  tempoText: string;
  metreLabel: string;
  metreNumerator: number;
  metreDenominator: number;
  isCommonTime: boolean;
  isCutTime: boolean;
  mmId: string;
  beatUnit: string;
  beatUnitLabel: string;
  bpm: number;
  mmLabel: string;
  structuralNps: number | null;
  repeatedNps: number | null;
  ornamentalNps: number | null;
  staccatoNps: number | null;
  belCantoNps: number | null;
  maxNps: number | null;
};

export type ComparisonColumn = {
  key: string;
  label: string;
  subLabel?: string;
  earliestYear: number | null;
  sourceIds: string[];
  primarySource: MMSourceFull;
};

export type ComparisonMatrixRow = {
  slotKey: string;
  composerName: string;
  collectionTitle: string | null;
  collectionRank: number | null;
  pieceId: string;
  pieceTitle: string;
  movementRank: number;
  movementCount: number;
  sectionRank: number;
  sectionCount: number;
  tempoText: string;
  metreLabel: string;
  cells: Record<string, ExploreMMRow[]>;
  populatedColumnCount: number;
  minNps: number | null;
  maxNps: number | null;
  spreadNps: number | null;
  spreadPercent: number | null;
  sameBeatUnit: boolean;
  minBpm: number | null;
  maxBpm: number | null;
};

export type ComparisonMatrixResult = {
  columns: ComparisonColumn[];
  rows: ComparisonMatrixRow[];
};

export type ExploreStatsSummary = {
  sourceCount: number;
  undatedSourceCount: number;
  mmCount: number;
  pieceCount: number;
  providerCount: number;
  minNps: number | null;
  medianNps: number | null;
  maxNps: number | null;
};

export function formatSectionMetre(section: {
  metreNumerator: number;
  metreDenominator: number;
  isCommonTime?: boolean;
  isCutTime?: boolean;
}): string {
  if (section.isCommonTime) {
    return `C (${section.metreNumerator}/${section.metreDenominator})`;
  }
  if (section.isCutTime) {
    return `¢ (${section.metreNumerator}/${section.metreDenominator})`;
  }
  return `${section.metreNumerator}/${section.metreDenominator}`;
}

export function getPrimaryProviderInfo(mMSource: MMSourceFull): {
  key: string;
  label: string;
} {
  const contributions = mMSource.contributions ?? [];
  if (contributions.length > 0) {
    const preferred =
      contributions.find((c) => c.role === "MM_PROVIDER") ??
      contributions.find((c) => c.role === "EDITOR") ??
      contributions[0];
    if (preferred?.person) {
      return {
        key: `person:${preferred.person.id}`,
        label: getPersonName(preferred.person),
      };
    }
    if (preferred?.organization) {
      return {
        key: `org:${preferred.organization.id}`,
        label: preferred.organization.name,
      };
    }
  }
  const fallback =
    mMSource.title ||
    `${getSourceTypeLabel(mMSource.type)} (${displaySourceYear(mMSource)})`;
  return {
    key: `source:${mMSource.id}`,
    label: fallback,
  };
}

export function formatAllContributors(mMSource: MMSourceFull): string {
  const contributions = mMSource.contributions ?? [];
  if (contributions.length === 0) return "—";
  return contributions
    .map((c) => {
      const entity = c.person
        ? getPersonName(c.person)
        : (c.organization?.name ?? "Unknown");
      return `${entity} (${getRoleLabel(c.role)})`;
    })
    .join("; ");
}

export function getRowNpsForNoteType(
  row: ExploreMMRow,
  noteType: ExploreNoteType,
): number | null {
  switch (noteType) {
    case "structural":
      return row.structuralNps;
    case "repeated":
      return row.repeatedNps;
    case "ornamental":
      return row.ornamentalNps;
    case "staccato":
      return row.staccatoNps;
    case "belCanto":
      return row.belCantoNps;
    case "any":
    default:
      return row.structuralNps ?? row.maxNps;
  }
}

export function getSpeedBadgeClasses(speed: number | null): string {
  if (speed === null) return "bg-base-200 text-base-content/60";
  if (speed >= 15) return "bg-red-500/20 text-red-700 dark:text-red-300 border-red-500/40";
  if (speed >= 11)
    return "bg-orange-400/20 text-orange-800 dark:text-orange-300 border-orange-400/40";
  if (speed >= 8)
    return "bg-amber-200/50 text-amber-900 dark:text-amber-200 border-amber-400/40";
  return "bg-base-200/70 text-base-content border-base-300";
}

export function getSpeedDotClass(speed: number | null): string {
  if (speed === null) return "bg-base-300";
  if (speed >= 15) return "bg-red-500";
  if (speed >= 11) return "bg-orange-400";
  if (speed >= 8) return "bg-amber-300";
  return "bg-slate-300 dark:bg-slate-600";
}

export function buildCriteriaFromSearchInput(
  input: SearchFormInput,
  effectiveTempoIndicationIds: string[],
): ActiveExploreFilterCriteria {
  return {
    composerId: input.composer?.value ?? null,
    pieceId: input.pieceId ?? null,
    collectionId: input.collectionId ?? null,
    pieceCategory: input.pieceCategory ?? null,
    effectiveTempoIndicationIds,
    metres: input.metres ?? [],
    speedFilter: input.speedFilter ?? null,
  };
}

export function extractExploreRows(
  mMSources: MMSourceFull[],
  tempoIndicationList: TempoIndication[],
  criteria: ActiveExploreFilterCriteria = {},
): ExploreMMRow[] {
  const tempoMap = new Map(tempoIndicationList.map((ti) => [ti.id, ti.text]));
  const tempoIds = criteria.effectiveTempoIndicationIds ?? [];
  const hasTempoFilter = tempoIds.length > 0;
  const hasMetreFilter = (criteria.metres?.length ?? 0) > 0;
  const hasSpeed = hasActiveSpeedFilter(criteria.speedFilter);

  const rows: ExploreMMRow[] = [];

  for (const mMSource of mMSources) {
    const providerInfo = getPrimaryProviderInfo(mMSource);
    const allContributorsLabel = formatAllContributors(mMSource);
    const yearDisplay = String(displaySourceYear(mMSource));
    const sourceTypeLabel = getSourceTypeLabel(mMSource.type);

    for (const pvs of mMSource.pieceVersions ?? []) {
      const pv = pvs.pieceVersion;
      if (!pv) continue;
      const piece = pv.piece;
      if (criteria.composerId && piece.composer.id !== criteria.composerId) {
        continue;
      }
      if (criteria.pieceId && piece.id !== criteria.pieceId) {
        continue;
      }
      if (criteria.collectionId && piece.collectionId !== criteria.collectionId) {
        continue;
      }
      if (criteria.pieceCategory && pv.category !== criteria.pieceCategory) {
        continue;
      }

      const composerName = getPersonName(piece.composer);
      const movementCount = pv.movements?.length ?? 0;

      for (const mv of pv.movements ?? []) {
        const sectionCount = mv.sections?.length ?? 0;
        for (const section of mv.sections ?? []) {
          if (hasTempoFilter && !tempoIds.includes(section.tempoIndicationId)) {
            continue;
          }
          if (hasMetreFilter && !matchesMetreFilter(section, criteria.metres)) {
            continue;
          }

          const tempoText = tempoMap.get(section.tempoIndicationId) ?? "—";
          const metreLabel = formatSectionMetre(section);

          for (const mm of section.metronomeMarks ?? []) {
            if (hasSpeed && !matchesSpeedFilter(section, mm, criteria.speedFilter)) {
              continue;
            }

            let npsCollection: Record<string, number | undefined> = {};
            try {
              npsCollection =
                getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM({
                  section,
                  metronomeMark: mm,
                }) as Record<string, number | undefined>;
            } catch (_e) {
              npsCollection = {};
            }

            const structuralNps =
              typeof npsCollection.fastestStructuralNotesPerSecond === "number"
                ? npsCollection.fastestStructuralNotesPerSecond
                : null;
            const repeatedNps =
              typeof npsCollection.fastestRepeatedNotesPerSecond === "number"
                ? npsCollection.fastestRepeatedNotesPerSecond
                : null;
            const ornamentalNps =
              typeof npsCollection.fastestOrnamentalNotesPerSecond === "number"
                ? npsCollection.fastestOrnamentalNotesPerSecond
                : null;
            const staccatoNps =
              typeof npsCollection.fastestStaccatoNotesPerSecond === "number"
                ? npsCollection.fastestStaccatoNotesPerSecond
                : null;
            const belCantoNps =
              typeof npsCollection.fastestBelCantoNotesPerSecond === "number"
                ? npsCollection.fastestBelCantoNotesPerSecond
                : null;

            const allNpsValues = [
              structuralNps,
              repeatedNps,
              ornamentalNps,
              staccatoNps,
              belCantoNps,
            ].filter((v): v is number => v !== null);
            const maxNps =
              allNpsValues.length > 0 ? Math.max(...allNpsValues) : null;

            const beatUnitLabel = getNoteValueLabel(mm.beatUnit);
            const mmLabel = `${beatUnitLabel} = ${mm.bpm}`;

            rows.push({
              rowId: `${mMSource.id}:${section.id}:${mm.id}`,
              mMSourceId: mMSource.id,
              mMSource,
              year: typeof mMSource.year === "number" ? mMSource.year : null,
              yearDisplay,
              sourceTypeLabel,
              sourceTitle:
                mMSource.title ||
                `${providerInfo.label} (${yearDisplay})`,
              providerKey: providerInfo.key,
              providerLabel: providerInfo.label,
              allContributorsLabel,
              composerId: piece.composer.id,
              composerName,
              collectionId: piece.collectionId ?? null,
              collectionTitle: piece.collection?.title ?? null,
              collectionRank: piece.collectionRank ?? null,
              pieceId: piece.id,
              pieceTitle: piece.title,
              pieceCategory: pv.category,
              movementRank: mv.rank,
              movementCount,
              sectionId: section.id,
              sectionRank: section.rank,
              sectionCount,
              tempoIndicationId: section.tempoIndicationId,
              tempoText,
              metreLabel,
              metreNumerator: section.metreNumerator,
              metreDenominator: section.metreDenominator,
              isCommonTime: section.isCommonTime,
              isCutTime: section.isCutTime,
              mmId: mm.id,
              beatUnit: mm.beatUnit,
              beatUnitLabel,
              bpm: mm.bpm,
              mmLabel,
              structuralNps,
              repeatedNps,
              ornamentalNps,
              staccatoNps,
              belCantoNps,
              maxNps,
            });
          }
        }
      }
    }
  }

  return rows;
}

export function buildComparisonMatrix(
  rows: ExploreMMRow[],
  groupBy: "provider" | "source" = "provider",
  noteType: ExploreNoteType = "structural",
): ComparisonMatrixResult {
  const columnMap = new Map<string, ComparisonColumn>();
  const rowMap = new Map<string, ComparisonMatrixRow>();

  for (const row of rows) {
    const colKey =
      groupBy === "provider" ? row.providerKey : `source:${row.mMSourceId}`;
    const existingCol = columnMap.get(colKey);
    if (!existingCol) {
      columnMap.set(colKey, {
        key: colKey,
        label: row.providerLabel,
        subLabel:
          groupBy === "source"
            ? `${row.yearDisplay} · ${row.sourceTypeLabel}`
            : row.yearDisplay,
        earliestYear: row.year,
        sourceIds: [row.mMSourceId],
        primarySource: row.mMSource,
      });
    } else {
      if (!existingCol.sourceIds.includes(row.mMSourceId)) {
        existingCol.sourceIds.push(row.mMSourceId);
      }
      if (
        row.year !== null &&
        (existingCol.earliestYear === null ||
          row.year < existingCol.earliestYear)
      ) {
        existingCol.earliestYear = row.year;
      }
      if (groupBy === "provider" && existingCol.sourceIds.length > 1) {
        existingCol.subLabel = `${existingCol.sourceIds.length} sources`;
      }
    }

    // Align identical musical positions across different PieceVersions of the same Piece
    const slotKey = `${row.pieceId}::m${row.movementRank}::s${row.sectionRank}::${row.tempoText.toLowerCase()}::${row.metreLabel}`;
    let matrixRow = rowMap.get(slotKey);
    if (!matrixRow) {
      matrixRow = {
        slotKey,
        composerName: row.composerName,
        collectionTitle: row.collectionTitle,
        collectionRank: row.collectionRank,
        pieceId: row.pieceId,
        pieceTitle: row.pieceTitle,
        movementRank: row.movementRank,
        movementCount: row.movementCount,
        sectionRank: row.sectionRank,
        sectionCount: row.sectionCount,
        tempoText: row.tempoText,
        metreLabel: row.metreLabel,
        cells: {},
        populatedColumnCount: 0,
        minNps: null,
        maxNps: null,
        spreadNps: null,
        spreadPercent: null,
        sameBeatUnit: true,
        minBpm: null,
        maxBpm: null,
      };
      rowMap.set(slotKey, matrixRow);
    }

    if (!matrixRow.cells[colKey]) {
      matrixRow.cells[colKey] = [];
    }
    matrixRow.cells[colKey].push(row);
  }

  const columns = Array.from(columnMap.values()).sort((a, b) => {
    if (a.earliestYear !== null && b.earliestYear !== null) {
      if (a.earliestYear !== b.earliestYear) {
        return a.earliestYear - b.earliestYear;
      }
    } else if (a.earliestYear !== null) {
      return -1;
    } else if (b.earliestYear !== null) {
      return 1;
    }
    return a.label.localeCompare(b.label);
  });

  const matrixRows = Array.from(rowMap.values())
    .map((mRow) => {
      const colKeys = Object.keys(mRow.cells);
      mRow.populatedColumnCount = colKeys.length;

      const npsValues: number[] = [];
      const bpms: number[] = [];
      const beatUnits = new Set<string>();

      for (const colKey of colKeys) {
        for (const entry of mRow.cells[colKey]) {
          const nps = getRowNpsForNoteType(entry, noteType);
          if (nps !== null) npsValues.push(nps);
          bpms.push(entry.bpm);
          beatUnits.add(entry.beatUnit);
        }
      }

      if (npsValues.length > 0) {
        mRow.minNps = Math.min(...npsValues);
        mRow.maxNps = Math.max(...npsValues);
        if (npsValues.length >= 2) {
          mRow.spreadNps = mRow.maxNps - mRow.minNps;
          mRow.spreadPercent =
            mRow.minNps > 0
              ? Math.round(((mRow.maxNps - mRow.minNps) / mRow.minNps) * 100)
              : null;
        }
      }

      mRow.sameBeatUnit = beatUnits.size === 1;
      if (mRow.sameBeatUnit && bpms.length >= 2) {
        mRow.minBpm = Math.min(...bpms);
        mRow.maxBpm = Math.max(...bpms);
      }

      return mRow;
    })
    .sort((a, b) => {
      const compCmp = a.composerName.localeCompare(b.composerName);
      if (compCmp !== 0) return compCmp;
      if (a.collectionTitle && b.collectionTitle) {
        const colCmp = a.collectionTitle.localeCompare(b.collectionTitle);
        if (colCmp !== 0) return colCmp;
        if (
          a.collectionRank !== null &&
          b.collectionRank !== null &&
          a.collectionRank !== b.collectionRank
        ) {
          return a.collectionRank - b.collectionRank;
        }
      }
      const pieceCmp = a.pieceTitle.localeCompare(b.pieceTitle);
      if (pieceCmp !== 0) return pieceCmp;
      if (a.movementRank !== b.movementRank) {
        return a.movementRank - b.movementRank;
      }
      return a.sectionRank - b.sectionRank;
    });

  return { columns, rows: matrixRows };
}

export function computeExploreStats(
  rows: ExploreMMRow[],
  mMSources: MMSourceFull[],
): ExploreStatsSummary {
  const undatedSourceCount = mMSources.filter(
    (s) => typeof s.year !== "number",
  ).length;
  const pieceIds = new Set(rows.map((r) => r.pieceId));
  const providerKeys = new Set(rows.map((r) => r.providerKey));
  const structuralSpeeds = rows
    .map((r) => r.structuralNps ?? r.maxNps)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  let minNps: number | null = null;
  let maxNps: number | null = null;
  let medianNps: number | null = null;

  if (structuralSpeeds.length > 0) {
    minNps = structuralSpeeds[0];
    maxNps = structuralSpeeds[structuralSpeeds.length - 1];
    const mid = Math.floor(structuralSpeeds.length / 2);
    medianNps =
      structuralSpeeds.length % 2 === 0
        ? (structuralSpeeds[mid - 1] + structuralSpeeds[mid]) / 2
        : structuralSpeeds[mid];
  }

  return {
    sourceCount: mMSources.length,
    undatedSourceCount,
    mmCount: rows.length,
    pieceCount: pieceIds.size,
    providerCount: providerKeys.size,
    minNps,
    medianNps,
    maxNps,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildExploreCsvContent(rows: ExploreMMRow[]): string {
  const headers = [
    "Composer",
    "Collection",
    "Piece",
    "Piece Category",
    "Movement",
    "Section",
    "Tempo Indication",
    "Time Signature",
    "Beat Unit",
    "BPM",
    "Structural n/s",
    "Repeated n/s",
    "Ornamental n/s",
    "Staccato n/s",
    "BelCanto n/s",
    "Source Year",
    "Source Type",
    "Primary Editor / Provider",
    "All Contributors",
    "Source Title",
    "Source Link",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    const fmtNps = (v: number | null) =>
      v === null ? "" : (Math.round(v * 100) / 100).toString();
    lines.push(
      [
        row.composerName,
        row.collectionTitle ?? "",
        row.pieceTitle,
        row.pieceCategory,
        row.movementRank,
        row.sectionRank,
        row.tempoText,
        row.metreLabel,
        row.beatUnitLabel,
        row.bpm,
        fmtNps(row.structuralNps),
        fmtNps(row.repeatedNps),
        fmtNps(row.ornamentalNps),
        fmtNps(row.staccatoNps),
        fmtNps(row.belCantoNps),
        row.yearDisplay,
        row.sourceTypeLabel,
        row.providerLabel,
        row.allContributorsLabel,
        row.mMSource.title ?? "",
        row.mMSource.link ?? "",
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return lines.join("\r\n");
}

export function downloadExploreCsv(
  rows: ExploreMMRow[],
  filename = "mmdb-explore-export.csv",
): void {
  const csv = buildExploreCsvContent(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
