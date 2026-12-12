import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  buildComparisonMatrix,
  buildExploreCsvContent,
  computeExploreStats,
  extractExploreRows,
} from "@/features/explore/exploreDataUtils";
import ExploreResultCanvas from "@/features/explore/ExploreResultCanvas";
import { compareMetres } from "@/features/explore/searchUtils";
import { MMSourceFull } from "@/types/dbTypes";
import { TempoIndicationState } from "@/types/formTypes";
import { CONTRIBUTION_ROLE, PIECE_CATEGORY } from "@/prisma/client/enums";

jest.mock("@/features/explore/ChartWithNoteTypeFilter", () => ({
  __esModule: true,
  default: ({ onPointClick }: { onPointClick?: (d: any) => void }) => (
    <div data-testid="mock-scatter-chart">
      <button
        type="button"
        onClick={() =>
          onPointClick?.({
            noteType: "structural",
            yVal: 8,
            meta: {
              piece: { title: "Quartet K. 298" },
              section: { id: "sec-1", tempoIndication: { text: "Allegro" } },
              mm: { mMSourceId: "src-czerny" },
            },
          })
        }
      >
        Click chart point
      </button>
    </div>
  ),
}));

const tempoIndications: TempoIndicationState[] = [
  { id: "ti-allegro", text: "Allegro" },
];

function makeSampleSource({
  id,
  year,
  providerId,
  providerFirst,
  providerLast,
  bpm,
  sectionId,
}: {
  id: string;
  year: number | null;
  providerId: string;
  providerFirst: string;
  providerLast: string;
  bpm: number;
  sectionId: string;
}): MMSourceFull {
  return {
    id,
    title: `${providerLast} Edition`,
    type: "EDITION",
    link: "https://imslp.org/wiki/Special:ReverseLookup/123",
    permalink: "123",
    year,
    isYearEstimated: false,
    creatorId: null,
    creator: null,
    comment: null,
    sectionCount: 1,
    reviewState: "APPROVED",
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-01"),
    references: [],
    contributions: [
      {
        id: `contrib-${id}`,
        mMSourceId: id,
        personId: providerId,
        organizationId: null,
        role: CONTRIBUTION_ROLE.MM_PROVIDER,
        createdAt: new Date("2025-01-01"),
        updatedAt: new Date("2025-01-01"),
        person: {
          id: providerId,
          firstName: providerFirst,
          lastName: providerLast,
          birthYear: 1791,
          deathYear: 1857,
          creatorId: null,
          createdAt: new Date("2025-01-01"),
          updatedAt: new Date("2025-01-01"),
        },
        organization: null,
      },
    ],
    metronomeMarks: [
      {
        id: `mm-${id}`,
        mMSourceId: id,
        sectionId,
        beatUnit: "QUARTER",
        bpm,
        notesPerSecond: null,
        notesPerBar: null,
        comment: null,
        createdAt: new Date("2025-01-01"),
        updatedAt: new Date("2025-01-01"),
      },
    ],
    pieceVersions: [
      {
        id: `pvs-${id}`,
        mMSourceId: id,
        pieceVersionId: `pv-${id}`,
        rank: 1,
        pieceVersion: {
          id: `pv-${id}`,
          pieceId: "piece-k298",
          category: PIECE_CATEGORY.CHAMBER_INSTRUMENTAL,
          creatorId: null,
          createdAt: new Date("2025-01-01"),
          updatedAt: new Date("2025-01-01"),
          piece: {
            id: "piece-k298",
            title: "Quartet K. 298",
            nickname: null,
            collectionId: null,
            collectionRank: null,
            collection: null,
            composerId: "comp-mozart",
            yearOfComposition: 1786,
            creatorId: null,
            createdAt: new Date("2025-01-01"),
            updatedAt: new Date("2025-01-01"),
            composer: {
              id: "comp-mozart",
              firstName: "Wolfgang Amadeus",
              lastName: "Mozart",
              birthYear: 1756,
              deathYear: 1791,
              creatorId: null,
              createdAt: new Date("2025-01-01"),
              updatedAt: new Date("2025-01-01"),
            },
          },
          movements: [
            {
              id: `mv-${id}`,
              pieceVersionId: `pv-${id}`,
              rank: 1,
              key: "A_MAJOR",
              isVariation: false,
              createdAt: new Date("2025-01-01"),
              updatedAt: new Date("2025-01-01"),
              sections: [
                {
                  id: sectionId,
                  movementId: `mv-${id}`,
                  rank: 1,
                  metreNumerator: 4,
                  metreDenominator: 4,
                  isCommonTime: false,
                  isCutTime: false,
                  fastestStructuralNotesPerBar: 16,
                  fastestBelCantoNotesPerBar: null,
                  fastestStaccatoNotesPerBar: null,
                  fastestRepeatedNotesPerBar: null,
                  fastestOrnamentalNotesPerBar: null,
                  tempoIndicationId: "ti-allegro",
                  comment: null,
                  commentForReview: null,
                  createdAt: new Date("2025-01-01"),
                  updatedAt: new Date("2025-01-01"),
                  metronomeMarks: [
                    {
                      id: `mm-${id}`,
                      mMSourceId: id,
                      sectionId,
                      beatUnit: "QUARTER",
                      bpm,
                      notesPerSecond: null,
                      notesPerBar: null,
                      comment: null,
                      createdAt: new Date("2025-01-01"),
                      updatedAt: new Date("2025-01-01"),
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

const sampleSources = [
  makeSampleSource({
    id: "src-czerny",
    year: 1839,
    providerId: "p-czerny",
    providerFirst: "Carl",
    providerLast: "Czerny",
    bpm: 120,
    sectionId: "sec-1",
  }),
  makeSampleSource({
    id: "src-moscheles",
    year: 1848,
    providerId: "p-moscheles",
    providerFirst: "Ignaz",
    providerLast: "Moscheles",
    bpm: 150,
    sectionId: "sec-2",
  }),
];

describe("compareMetres", () => {
  it("orders time signatures by denominator ascending, then numerator ascending", () => {
    const input = [
      { numerator: 6, denominator: 8 },
      { numerator: 4, denominator: 4, isCommonTime: true },
      { numerator: 3, denominator: 4 },
      { numerator: 2, denominator: 2 },
      { numerator: 4, denominator: 4 },
      { numerator: 3, denominator: 2 },
      { numerator: 2, denominator: 4 },
      { numerator: 3, denominator: 8 },
    ];

    const sorted = [...input].sort(compareMetres);
    expect(
      sorted.map((m) =>
        m.isCommonTime ? `C (${m.numerator}/${m.denominator})` : `${m.numerator}/${m.denominator}`,
      ),
    ).toEqual(["2/2", "3/2", "2/4", "3/4", "4/4", "C (4/4)", "3/8", "6/8"]);
  });
});

describe("exploreDataUtils", () => {
  it("extracts rows, builds a side-by-side comparison matrix across providers, computes stats and CSV", () => {
    const rows = extractExploreRows(sampleSources, tempoIndications);
    expect(rows).toHaveLength(2);
    expect(rows[0].structuralNps).toBeCloseTo(8, 2);
    expect(rows[1].structuralNps).toBeCloseTo(10, 2);

    const matrix = buildComparisonMatrix(rows, "provider", "structural");
    expect(matrix.columns).toHaveLength(2);
    expect(matrix.columns[0].label).toBe("Carl Czerny");
    expect(matrix.columns[1].label).toBe("Ignaz Moscheles");
    expect(matrix.rows).toHaveLength(1);
    expect(matrix.rows[0].populatedColumnCount).toBe(2);
    expect(matrix.rows[0].spreadNps).toBeCloseTo(2, 2);
    expect(matrix.rows[0].spreadPercent).toBe(25);

    const stats = computeExploreStats(rows, sampleSources);
    expect(stats.sourceCount).toBe(2);
    expect(stats.mmCount).toBe(2);
    expect(stats.medianNps).toBeCloseTo(9, 2);

    const csv = buildExploreCsvContent(rows);
    expect(csv).toContain("Composer,Collection,Piece");
    expect(csv).toContain("Wolfgang Amadeus Mozart");
    expect(csv).toContain("Carl Czerny");
  });
});

describe("ExploreResultCanvas", () => {
  it("does not render Split View tab and opens centered modal inspector on chart point click", () => {
    render(
      <ExploreResultCanvas
        mMSources={sampleSources}
        tempoIndicationList={tempoIndications}
        chartData={[]}
        activeCriteria={{}}
        defaultView="chart"
      />,
    );

    expect(
      screen.queryByRole("tab", { name: /Split/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Click chart point/i }));
    expect(
      screen.getByRole("dialog", { name: /Source detail inspector/i }),
    ).toBeInTheDocument();
  });
});
