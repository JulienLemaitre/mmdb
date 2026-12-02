import { z } from "zod";
import {
  PersonState,
  SearchFormInput,
  TempoCategoryOption,
  TempoIndicationState,
} from "@/types/formTypes";
import { zodOption, zodYear } from "@/types/zodTypes";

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

export const playgroundSearchSchema = z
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

export type PlaygroundFormValues = z.input<typeof playgroundSearchSchema>;
export type PlaygroundFormOutput = z.output<typeof playgroundSearchSchema>;

export type PlaygroundVariantId = "segmented" | "workbench" | "compact";

export type PlaygroundSearchPayload = {
  input: SearchFormInput;
  effectiveTempoIndicationIds: string[];
  summaryLabel: string;
};

export type PlaygroundVariantProps = {
  composers: PersonState[];
  tempoIndications: TempoIndicationState[];
  tempoCategories: TempoCategoryOption[];
  isSearching: boolean;
  resultCount: number | null;
  onSearch: (payload: PlaygroundSearchPayload) => Promise<void>;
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
