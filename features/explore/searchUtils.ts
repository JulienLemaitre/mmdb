import { z } from "zod";
import {
  ExploreMetreFilter,
  ExploreNoteType,
  ExploreSpeedFilter,
  SearchFormInput,
  TempoCategoryOption,
} from "@/types/formTypes";
import { zodOption, zodYear } from "@/types/zodTypes";
import getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM from "@/utils/getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM";

const optionalYearField = z
  .union([z.literal(""), zodYear])
  .optional()
  .nullable()
  .transform((val) => {
    if (val === "" || val === null || val === undefined || Number.isNaN(val)) {
      return null;
    }
    return val;
  });

export const exploreSearchSchema = z
  .object({
    startYear: optionalYearField,
    endYear: optionalYearField,
    includeUndated: z.boolean().default(true),
    composer: zodOption.optional().nullable(),
  })
  .refine(
    (data) => {
      if (
        typeof data.startYear === "number" &&
        !Number.isNaN(data.startYear) &&
        typeof data.endYear === "number" &&
        !Number.isNaN(data.endYear)
      ) {
        return data.startYear <= data.endYear;
      }
      return true;
    },
    {
      message: "Start year must be less than or equal to end year",
      path: ["endYear"],
    },
  );

export type ExploreSearchFormValues = z.input<typeof exploreSearchSchema>;
export type ExploreSearchFormOutput = z.output<typeof exploreSearchSchema>;

export type ExploreSearchPayload = {
  input: SearchFormInput;
  effectiveTempoIndicationIds: string[];
  summaryLabel: string;
};

export function resolveCategoryIndicationIds(
  categories: TempoCategoryOption[],
  selectedCategoryIds: string[],
): string[] {
  const idSet = new Set<string>();
  categories.forEach((category) => {
    if (selectedCategoryIds.includes(category.id)) {
      category.tempoIndicationIds.forEach((id) => idSet.add(id));
    }
  });
  return Array.from(idSet);
}

export function formatSearchSummary({
  startYear,
  endYear,
  includeUndated,
  composerLabel,
  tempoSummary,
}: {
  startYear?: number | null;
  endYear?: number | null;
  includeUndated: boolean;
  composerLabel?: string | null;
  tempoSummary: string;
}): string {
  const parts: string[] = [];

  if (typeof startYear === "number" && typeof endYear === "number") {
    parts.push(`${startYear}–${endYear}`);
  } else if (typeof startYear === "number") {
    parts.push(`From ${startYear}`);
  } else if (typeof endYear === "number") {
    parts.push(`Until ${endYear}`);
  } else {
    parts.push("Any year");
  }

  if (includeUndated) {
    parts.push("+ undated");
  } else {
    parts.push("dated only");
  }

  parts.push(composerLabel || "Any composer");
  parts.push(tempoSummary);

  return parts.join(" · ");
}

export function matchesMetreFilter(
  section: {
    metreNumerator: number;
    metreDenominator: number;
    isCommonTime?: boolean;
    isCutTime?: boolean;
  },
  metres?: ExploreMetreFilter[],
): boolean {
  if (!metres || metres.length === 0) return true;
  return metres.some((m) => {
    if (
      section.metreNumerator !== m.numerator ||
      section.metreDenominator !== m.denominator
    ) {
      return false;
    }
    if (typeof m.isCommonTime === "boolean" && section.isCommonTime !== m.isCommonTime) {
      return false;
    }
    if (typeof m.isCutTime === "boolean" && section.isCutTime !== m.isCutTime) {
      return false;
    }
    return true;
  });
}

const NOTE_TYPE_TO_NPS_KEY: Record<
  Exclude<ExploreNoteType, "any">,
  string
> = {
  structural: "fastestStructuralNotesPerSecond",
  repeated: "fastestRepeatedNotesPerSecond",
  ornamental: "fastestOrnamentalNotesPerSecond",
  staccato: "fastestStaccatoNotesPerSecond",
  belCanto: "fastestBelCantoNotesPerSecond",
};

export function hasActiveSpeedFilter(
  speedFilter?: ExploreSpeedFilter | null,
): boolean {
  if (!speedFilter) return false;
  const hasMin =
    typeof speedFilter.minNps === "number" && !Number.isNaN(speedFilter.minNps);
  const hasMax =
    typeof speedFilter.maxNps === "number" && !Number.isNaN(speedFilter.maxNps);
  return hasMin || hasMax;
}

export function matchesSpeedFilter(
  section: {
    fastestStructuralNotesPerBar: number;
    fastestBelCantoNotesPerBar: number | null;
    fastestRepeatedNotesPerBar: number | null;
    fastestOrnamentalNotesPerBar: number | null;
    fastestStaccatoNotesPerBar: number | null;
    metreNumerator: number;
    metreDenominator: number;
  },
  metronomeMark: { beatUnit: any; bpm: number },
  speedFilter?: ExploreSpeedFilter | null,
): boolean {
  if (!hasActiveSpeedFilter(speedFilter) || !speedFilter) return true;

  const minNps =
    typeof speedFilter.minNps === "number" && !Number.isNaN(speedFilter.minNps)
      ? speedFilter.minNps
      : null;
  const maxNps =
    typeof speedFilter.maxNps === "number" && !Number.isNaN(speedFilter.maxNps)
      ? speedFilter.maxNps
      : null;

  let npsCollection: Record<string, number | undefined>;
  try {
    npsCollection = getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM({
      section,
      metronomeMark,
    }) as Record<string, number | undefined>;
  } catch (_e) {
    return false;
  }

  const checkValue = (val: number | undefined): boolean => {
    if (typeof val !== "number" || Number.isNaN(val)) return false;
    if (minNps !== null && val < minNps) return false;
    if (maxNps !== null && val > maxNps) return false;
    return true;
  };

  if (speedFilter.noteType === "any") {
    return Object.values(npsCollection).some((val) => checkValue(val));
  }

  const key = NOTE_TYPE_TO_NPS_KEY[speedFilter.noteType];
  return checkValue(npsCollection[key]);
}

export function compareMetres(
  a: {
    numerator: number;
    denominator: number;
    isCommonTime?: boolean;
    isCutTime?: boolean;
  },
  b: {
    numerator: number;
    denominator: number;
    isCommonTime?: boolean;
    isCutTime?: boolean;
  },
): number {
  if (a.denominator !== b.denominator) {
    return a.denominator - b.denominator;
  }
  if (a.numerator !== b.numerator) {
    return a.numerator - b.numerator;
  }
  const aAlias = a.isCommonTime ? 1 : a.isCutTime ? 2 : 0;
  const bAlias = b.isCommonTime ? 1 : b.isCutTime ? 2 : 0;
  return aAlias - bAlias;
}
