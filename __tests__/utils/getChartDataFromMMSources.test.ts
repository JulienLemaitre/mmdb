import getChartDataFromMMSources from "@/utils/getChartDataFromMMSources";
import { MMSourceFull } from "@/types/dbTypes";
import { TempoIndication } from "@/types/prismaSelections";

function makeSource({
  id,
  year,
  tempoIndicationId,
}: {
  id: string;
  year: number | null;
  tempoIndicationId: string;
}): MMSourceFull {
  return {
    id,
    title: `Source ${id}`,
    year,
    isYearEstimated: false,
    type: "EDITION",
    link: "https://example.com",
    permalink: "https://example.com/permalink",
    comment: null,
    references: [],
    contributions: [],
    pieceVersions: [
      {
        rank: 1,
        pieceVersion: {
          id: `pv-${id}`,
          category: "KEYBOARD",
          piece: {
            id: `piece-${id}`,
            title: `Piece ${id}`,
            nickname: null,
            yearOfComposition: 1820,
            collectionId: null,
            collectionRank: null,
            collection: null,
            composer: {
              id: "comp-1",
              firstName: "Ludwig",
              lastName: "van Beethoven",
              birthYear: 1770,
              deathYear: 1827,
            },
          },
          movements: [
            {
              id: `mvt-${id}`,
              rank: 1,
              key: "C_MAJOR",
              sections: [
                {
                  id: `sec-${id}`,
                  rank: 1,
                  metreNumerator: 4,
                  metreDenominator: 4,
                  isCommonTime: true,
                  isCutTime: false,
                  fastestStructuralNotesPerBar: 8,
                  fastestStaccatoNotesPerBar: null,
                  fastestRepeatedNotesPerBar: null,
                  fastestOrnamentalNotesPerBar: null,
                  isFastestStructuralNoteBelCanto: false,
                  tempoIndicationId,
                  comment: null,
                  commentForReview: null,
                  metronomeMarks: [
                    {
                      id: `mm-${id}`,
                      mMSourceId: id,
                      sectionId: `sec-${id}`,
                      beatUnit: "QUARTER",
                      bpm: 120,
                      comment: null,
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  } as unknown as MMSourceFull;
}

describe("getChartDataFromMMSources", () => {
  const tempoIndicationList: TempoIndication[] = [
    { id: "ti-slow", text: "Adagio" },
    { id: "ti-fast", text: "Allegro" },
  ];

  it("keeps both dated and undated sources with explicit isUndated and xVal flags", () => {
    const datedSource = makeSource({
      id: "src-dated",
      year: 1850,
      tempoIndicationId: "ti-slow",
    });
    const undatedSource = makeSource({
      id: "src-undated",
      year: null,
      tempoIndicationId: "ti-fast",
    });

    const result = getChartDataFromMMSources({
      mMSources: [datedSource, undatedSource],
      tempoIndicationList,
    });

    expect(result).toHaveLength(2);

    const datedPoint = result.find((d) => d.meta.mm.mMSourceId === "src-dated");
    expect(datedPoint).toBeDefined();
    expect(datedPoint?.xVal).toBe(1850);
    expect(datedPoint?.isUndated).toBe(false);
    expect(datedPoint?.yVal).toBeGreaterThan(0);

    const undatedPoint = result.find(
      (d) => d.meta.mm.mMSourceId === "src-undated",
    );
    expect(undatedPoint).toBeDefined();
    expect(undatedPoint?.xVal).toBeNull();
    expect(undatedPoint?.isUndated).toBe(true);
    expect(undatedPoint?.yVal).toBeGreaterThan(0);
  });

  it("applies sectionFilterFn across both dated and undated sources", () => {
    const datedSource = makeSource({
      id: "src-dated",
      year: 1850,
      tempoIndicationId: "ti-slow",
    });
    const undatedSource = makeSource({
      id: "src-undated",
      year: null,
      tempoIndicationId: "ti-fast",
    });

    const result = getChartDataFromMMSources({
      mMSources: [datedSource, undatedSource],
      tempoIndicationList,
      sectionFilterFn: (section) => section.tempoIndicationId === "ti-fast",
    });

    expect(result).toHaveLength(1);
    expect(result[0].meta.mm.mMSourceId).toBe("src-undated");
    expect(result[0].isUndated).toBe(true);
  });
});
