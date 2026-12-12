import { noteDurationValue } from "@/utils/notesCalculation";

const NOTE_DURATION_LABELS: Array<{ key: keyof typeof noteDurationValue; label: string }> = [
  { key: "WHOLE", label: "Whole" },
  { key: "HALF", label: "Half" },
  { key: "DOTTED_HALF", label: "Dotted Half" },
  { key: "QUARTER", label: "Quarter" },
  { key: "DOTTED_QUARTER", label: "Dotted Quarter" },
  { key: "EIGHTH", label: "Eighth" },
  { key: "DOTTED_EIGHTH", label: "Dotted Eighth" },
  { key: "SIXTEENTH", label: "Sixteenth" },
  { key: "DOTTED_SIXTEENTH", label: "Dotted Sixteenth" },
  { key: "THIRTYSECOND", label: "Thirty-second" },
  { key: "DOTTED_THIRTYSECOND", label: "Dotted Thirty-second" },
  { key: "SIXTYFOURTH", label: "Sixty-fourth" },
  { key: "DOTTED_SIXTYFOURTH", label: "Dotted Sixty-fourth" },
  { key: "HUNDREDTWENTYEIGHTH", label: "128th" },
  { key: "DOTTED_HUNDREDTWENTYEIGHTH", label: "Dotted 128th" },
  { key: "TRIPLET_EIGHTH", label: "Triplet Eighth" },
  { key: "TRIPLET_SIXTEENTH", label: "Triplet Sixteenth" },
  { key: "QUINTUPLET_SIXTEENTH", label: "Quintuplet Sixteenth" },
  { key: "QUINTUPLET_THIRTYSECOND", label: "Quintuplet Thirty-second" },
  { key: "SEXTUPLET_THIRTYSECOND", label: "Sextuplet Thirty-second" },
  { key: "SEPTUPLET_SIXTEENTH", label: "Septuplet Sixteenth" },
  { key: "SEPTUPLET_HUNDREDTWENTYEIGHTH", label: "Septuplet 128th" },
];

/**
 * Deduces a human-readable note value label (e.g. "Thirty-second", "Eighth", "Triplet Sixteenth")
 * from notesPerBar and the section's time signature. Returns null if no standard duration matches.
 */
export default function getNoteValueLabelFromNotesPerBar({
  notesPerBar,
  metreNumerator,
  metreDenominator,
}: {
  notesPerBar?: number | null;
  metreNumerator?: number | null;
  metreDenominator?: number | null;
}): string | null {
  if (
    typeof notesPerBar !== "number" ||
    notesPerBar <= 0 ||
    typeof metreNumerator !== "number" ||
    metreNumerator <= 0 ||
    typeof metreDenominator !== "number" ||
    metreDenominator <= 0
  ) {
    return null;
  }

  const noteDuration = metreNumerator / metreDenominator / notesPerBar;

  for (const entry of NOTE_DURATION_LABELS) {
    const targetDuration = noteDurationValue[entry.key];
    if (Math.abs(noteDuration - targetDuration) / targetDuration < 1e-3) {
      return entry.label;
    }
  }

  return null;
}
