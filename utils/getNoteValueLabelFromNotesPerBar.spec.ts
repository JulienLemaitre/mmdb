import getNoteValueLabelFromNotesPerBar from "@/utils/getNoteValueLabelFromNotesPerBar";

describe("getNoteValueLabelFromNotesPerBar", () => {
  it("deduces standard note values from metre and notesPerBar", () => {
    expect(
      getNoteValueLabelFromNotesPerBar({
        notesPerBar: 24,
        metreNumerator: 3,
        metreDenominator: 4,
      }),
    ).toBe("Thirty-second");

    expect(
      getNoteValueLabelFromNotesPerBar({
        notesPerBar: 6,
        metreNumerator: 3,
        metreDenominator: 4,
      }),
    ).toBe("Eighth");

    expect(
      getNoteValueLabelFromNotesPerBar({
        notesPerBar: 16,
        metreNumerator: 4,
        metreDenominator: 4,
      }),
    ).toBe("Sixteenth");

    expect(
      getNoteValueLabelFromNotesPerBar({
        notesPerBar: 24,
        metreNumerator: 4,
        metreDenominator: 4,
      }),
    ).toBe("Triplet Sixteenth");
  });

  it("returns null for unrecognized or invalid inputs", () => {
    expect(
      getNoteValueLabelFromNotesPerBar({
        notesPerBar: 17,
        metreNumerator: 4,
        metreDenominator: 4,
      }),
    ).toBeNull();

    expect(
      getNoteValueLabelFromNotesPerBar({
        notesPerBar: 0,
        metreNumerator: 4,
        metreDenominator: 4,
      }),
    ).toBeNull();
  });
});
