/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import MMSourceDetailsCompact from "@/features/explore/MMSourceDetailsCompact";
import { TempoIndication } from "@/types/prismaSelections";

const mockTempoIndicationList: TempoIndication[] = [
  { id: "ti-adagio", text: "Adagio" },
  { id: "ti-allegro", text: "Allegro" },
];

const mockSource = {
  id: "source-1",
  pieceVersions: [
    {
      rank: 1,
      pieceVersion: {
        id: "pv-1",
        category: "CHAMBER_INSTRUMENTAL",
        piece: {
          id: "piece-1",
          title: "Septet in E-flat major, Op.20",
          yearOfComposition: 1799,
          collection: null,
          composer: {
            id: "composer-1",
            firstName: "Ludwig van",
            lastName: "Beethoven",
          },
        },
        movements: [
          {
            id: "mvt-1",
            rank: 1,
            key: "E_FLAT_MAJOR",
            isVariation: false,
            sections: [
              {
                id: "sec-1",
                rank: 1,
                metreNumerator: 3,
                metreDenominator: 4,
                isCommonTime: false,
                isCutTime: false,
                tempoIndicationId: "ti-adagio",
                metronomeMarks: [],
              },
              {
                id: "sec-2",
                rank: 2,
                metreNumerator: 2,
                metreDenominator: 2,
                isCommonTime: false,
                isCutTime: true,
                tempoIndicationId: "ti-allegro",
                metronomeMarks: [],
              },
            ],
          },
        ],
      },
    },
  ],
};

describe("MMSourceDetailsCompact", () => {
  it("renders matching piece, movement, and sections when filtered by tempoIndicationIds using section.tempoIndicationId", () => {
    render(
      <MMSourceDetailsCompact
        mMSource={mockSource}
        tempoIndicationList={mockTempoIndicationList}
        tempoIndicationIds={["ti-adagio"]}
      />,
    );

    expect(
      screen.getByText(/Septet in E-flat major, Op\.20/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Adagio/)).toBeInTheDocument();
    expect(screen.queryByText(/Allegro/)).not.toBeInTheDocument();
  });
});
