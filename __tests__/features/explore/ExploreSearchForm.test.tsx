/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ExploreSearchForm from "@/features/explore/ExploreSearchForm";
import {
  TempoCategoryOption,
  TempoIndicationState,
} from "@/types/formTypes";
import {
  ExploreComposerOption,
  ExploreContributorOption,
  ExploreMetreOption,
  ExplorePieceCategoryOption,
} from "@/app/api/explore/filterOptions/route";
import { CONTRIBUTION_ROLE, PIECE_CATEGORY } from "@/prisma/client/enums";

const mockNotify = jest.fn();

jest.mock("@/context/toastNotification", () => ({
  toastNotificationAction: {
    ERROR: "ERROR",
    SUCCESS: "SUCCESS",
    INFO: "INFO",
  },
  useToastNotification: () => ({
    notify: mockNotify,
  }),
}));

const mockComposers: ExploreComposerOption[] = [
  {
    id: "composer-1",
    firstName: "Ludwig van",
    lastName: "Beethoven",
    birthYear: 1770,
    deathYear: 1827,
    pieceCount: 49,
  },
];

const mockContributors: ExploreContributorOption[] = [
  {
    id: "person-czerny",
    type: "person",
    label: "Carl Czerny",
    firstName: "Carl",
    lastName: "Czerny",
    roles: [CONTRIBUTION_ROLE.MM_PROVIDER],
    sourceCount: 12,
  },
];

const mockMetres: ExploreMetreOption[] = [
  {
    key: "2/2",
    label: "2/2",
    numerator: 2,
    denominator: 2,
    isCommonTime: false,
    isCutTime: false,
    sectionCount: 10,
  },
  {
    key: "3/4",
    label: "3/4",
    numerator: 3,
    denominator: 4,
    isCommonTime: false,
    isCutTime: false,
    sectionCount: 42,
  },
  {
    key: "6/8",
    label: "6/8",
    numerator: 6,
    denominator: 8,
    isCommonTime: false,
    isCutTime: false,
    sectionCount: 19,
  },
];

const mockPieceCategories: ExplorePieceCategoryOption[] = [
  { category: PIECE_CATEGORY.KEYBOARD, count: 100 },
  { category: PIECE_CATEGORY.ORCHESTRAL, count: 20 },
];

const mockCategories: TempoCategoryOption[] = [
  {
    id: "cat-slow",
    name: "Very Slow",
    rank: 1,
    tempoIndicationCount: 2,
    tempoIndicationIds: ["ti-1", "ti-2"],
  },
  {
    id: "cat-fast",
    name: "Fast",
    rank: 2,
    tempoIndicationCount: 2,
    tempoIndicationIds: ["ti-3", "ti-4"],
  },
];

const mockIndications: TempoIndicationState[] = [
  { id: "ti-1", text: "Adagio" },
  { id: "ti-2", text: "Largo" },
  { id: "ti-3", text: "Allegro" },
  { id: "ti-4", text: "Allegro vivace" },
];

const baseProps = {
  composers: mockComposers,
  contributors: mockContributors,
  metres: mockMetres,
  pieceCategories: mockPieceCategories,
  tempoIndications: mockIndications,
  tempoCategories: mockCategories,
  isSearching: false,
  resultCount: null as number | null,
};

describe("ExploreSearchForm", () => {
  beforeEach(() => {
    mockNotify.mockReset();
  });

  it("submits search criteria, collapses to removable filter chips bar, and preserves values on Edit search", async () => {
    const onSearch = jest.fn().mockResolvedValue(true);

    const { rerender } = render(
      <ExploreSearchForm {...baseProps} onSearch={onSearch} />,
    );

    const startInput = screen.getByLabelText("Start year") as HTMLInputElement;
    const endInput = screen.getByLabelText("End year") as HTMLInputElement;
    const includeUndatedCheckbox = screen.getByLabelText(
      "Include undated sources",
    ) as HTMLInputElement;

    fireEvent.change(startInput, { target: { value: "1800" } });
    fireEvent.change(endInput, { target: { value: "1850" } });
    fireEvent.click(includeUndatedCheckbox); // toggle to false
    fireEvent.click(screen.getByRole("button", { name: /Very Slow/i }));

    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(1);
    });

    expect(onSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          startYear: 1800,
          endYear: 1850,
          includeUndated: false,
          composer: null,
          tempoCategoryIds: ["cat-slow"],
        }),
        effectiveTempoIndicationIds: ["ti-1", "ti-2"],
      }),
    );

    rerender(
      <ExploreSearchForm {...baseProps} resultCount={5} onSearch={onSearch} />,
    );

    // Collapsed bar shows removable chips, source count badge, and Edit search button
    expect(screen.getByText("1 tempo category")).toBeInTheDocument();
    expect(screen.getByText("Years: 1800–1850")).toBeInTheDocument();
    expect(screen.getByText("5 sources")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Edit search/i }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Start year")).not.toBeInTheDocument();

    // Expand back via Edit search and confirm values + Collapse button
    fireEvent.click(screen.getByRole("button", { name: /Edit search/i }));

    expect((screen.getByLabelText("Start year") as HTMLInputElement).value).toBe(
      "1800",
    );
    expect((screen.getByLabelText("End year") as HTMLInputElement).value).toBe(
      "1850",
    );
    expect(
      (screen.getByLabelText("Include undated sources") as HTMLInputElement)
        .checked,
    ).toBe(false);
    expect(
      screen.getByRole("button", { name: /Very Slow/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: /^Collapse$/i }),
    ).toBeInTheDocument();

    // Re-collapse without re-submitting
    fireEvent.click(screen.getByRole("button", { name: /^Collapse$/i }));
    expect(
      screen.getByRole("button", { name: /Edit search/i }),
    ).toBeInTheDocument();

    // Clicking the chip's remove (×) button re-runs search without expanding the bar
    fireEvent.click(
      screen.getByRole("button", { name: /Remove Years: 1800–1850/i }),
    );
    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByLabelText("Start year")).not.toBeInTheDocument();

    // Clicking anywhere else on the collapsed bar expands the form
    fireEvent.click(screen.getByText("5 sources"));
    expect(screen.getByLabelText("Start year")).toBeInTheDocument();
  });

  it("renders Time signature & speed tab, Quick focus bar, and Repertoire category inside left panel", async () => {
    const onSearch = jest.fn().mockResolvedValue(true);

    render(<ExploreSearchForm {...baseProps} onSearch={onSearch} />);

    // Repertoire category is immediately visible in Repertoire & Source Scope (without switching tabs)
    expect(screen.getByRole("button", { name: /Keyboard/i })).toBeInTheDocument();

    // Quick focus button switches to "Time signature & speed" tab and sets >= 12 n/s
    fireEvent.click(
      screen.getByRole("button", { name: /Fast passages \(≥ 12 n\/s\)/i }),
    );
    expect(
      screen.getByRole("tab", { name: /Time signature & speed/i }),
    ).toHaveAttribute("aria-selected", "true");

    // Select 6/8 metre and Keyboard repertoire category
    fireEvent.click(screen.getByRole("button", { name: /6\/8/i }));
    fireEvent.click(screen.getByRole("button", { name: /Keyboard/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(1);
    });

    expect(onSearch.mock.calls[0][0].input).toMatchObject({
      pieceCategory: PIECE_CATEGORY.KEYBOARD,
      metres: [
        { numerator: 6, denominator: 8, isCommonTime: false, isCutTime: false },
      ],
      speedFilter: { noteType: "structural", minNps: 12, maxNps: null },
    });
  });

  it("stays expanded when onSearch returns false", async () => {
    const onSearch = jest.fn().mockResolvedValue(false);

    render(<ExploreSearchForm {...baseProps} onSearch={onSearch} />);

    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(1);
    });

    expect(
      screen.queryByRole("button", { name: /Edit search/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Start year")).toBeInTheDocument();
  });

  it("switches from category inspector to Exact Indications tab with covered indications", () => {
    render(
      <ExploreSearchForm
        {...baseProps}
        onSearch={jest.fn().mockResolvedValue(true)}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Very Slow/i }));
    fireEvent.click(
      screen.getByRole("button", {
        name: /Switch to exact mode with these indications/i,
      }),
    );

    expect(
      screen.getByRole("tab", { name: /Exact Indications/i }),
    ).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Selected (2)")).toBeInTheDocument();
    expect(screen.getByText("Adagio")).toBeInTheDocument();
    expect(screen.getByText("Largo")).toBeInTheDocument();
  });

  it("resets all fields when clicking Reset all", () => {
    render(
      <ExploreSearchForm
        {...baseProps}
        onSearch={jest.fn().mockResolvedValue(true)}
      />,
    );

    fireEvent.change(screen.getByLabelText("Start year"), {
      target: { value: "1810" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Very Slow/i }));
    fireEvent.click(screen.getByRole("button", { name: /Reset all/i }));

    expect((screen.getByLabelText("Start year") as HTMLInputElement).value).toBe(
      "",
    );
    expect(
      screen.getByRole("button", { name: /Very Slow/i }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("applies Book Research Quick Focus presets (Q1, Q2, Q3) cleanly and resets conflicting filters", async () => {
    const onSearch = jest.fn().mockResolvedValue(true);
    const researchCategories: TempoCategoryOption[] = [
      {
        id: "cat-adagio",
        name: "Adagio",
        rank: 1,
        tempoIndicationCount: 2,
        tempoIndicationIds: ["ti-1", "ti-2"],
      },
      {
        id: "cat-andante",
        name: "Andante",
        rank: 2,
        tempoIndicationCount: 1,
        tempoIndicationIds: ["ti-andante"],
      },
      {
        id: "cat-allegro",
        name: "Allegro",
        rank: 4,
        tempoIndicationCount: 2,
        tempoIndicationIds: ["ti-3", "ti-4"],
      },
      {
        id: "cat-presto",
        name: "Presto",
        rank: 5,
        tempoIndicationCount: 1,
        tempoIndicationIds: ["ti-presto"],
      },
    ];

    render(
      <ExploreSearchForm
        {...baseProps}
        tempoCategories={researchCategories}
        onSearch={onSearch}
      />,
    );

    // Set a year filter first to ensure presets reset prior filters cleanly
    fireEvent.change(screen.getByLabelText("Start year"), {
      target: { value: "1800" },
    });

    // Q1: Repeated notes > 7.5 n/s (Keyboard)
    fireEvent.click(
      screen.getByRole("button", { name: /Q1: Repeated notes/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(1);
    });
    expect(onSearch.mock.calls[0][0]).toMatchObject({
      recommendedView: "table",
      input: {
        startYear: null,
        pieceCategory: PIECE_CATEGORY.KEYBOARD,
        speedFilter: { noteType: "repeated", minNps: 7.5, maxNps: null },
      },
    });

    // Expand form again and test Q2b: Slow bel canto
    fireEvent.click(
      await screen.findByRole("button", { name: /Edit search/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Q2: Slow bel canto/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(2);
    });
    expect(onSearch.mock.calls[1][0]).toMatchObject({
      recommendedView: "table",
      effectiveTempoIndicationIds: ["ti-1", "ti-2", "ti-andante"],
      input: {
        pieceCategory: PIECE_CATEGORY.KEYBOARD,
        tempoCategoryIds: ["cat-adagio", "cat-andante"],
        speedFilter: { noteType: "belCanto", minNps: 10, maxNps: null },
      },
    });

    // Expand form and test Q3b: Fast Presto
    fireEvent.click(
      await screen.findByRole("button", { name: /Edit search/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Q3b: Fast Presto/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(3);
    });
    expect(onSearch.mock.calls[2][0]).toMatchObject({
      effectiveTempoIndicationIds: ["ti-presto"],
      input: {
        pieceCategory: PIECE_CATEGORY.KEYBOARD,
        tempoCategoryIds: ["cat-presto"],
        speedFilter: { noteType: "structural", minNps: 10, maxNps: null },
      },
    });

    // Expand form and test Q2: Slow structural + Q3a: Fast Allegro
    fireEvent.click(
      await screen.findByRole("button", { name: /Edit search/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Q2: Slow structural/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(4);
    });
    expect(onSearch.mock.calls[3][0]).toMatchObject({
      input: {
        pieceCategory: PIECE_CATEGORY.KEYBOARD,
        tempoCategoryIds: ["cat-adagio", "cat-andante"],
        speedFilter: { noteType: "structural", minNps: 10, maxNps: null },
      },
    });

    fireEvent.click(
      await screen.findByRole("button", { name: /Edit search/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Q3a: Fast Allegro/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Search$/i }));

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(5);
    });
    expect(onSearch.mock.calls[4][0]).toMatchObject({
      effectiveTempoIndicationIds: ["ti-3", "ti-4"],
      input: {
        pieceCategory: PIECE_CATEGORY.KEYBOARD,
        tempoCategoryIds: ["cat-allegro"],
        speedFilter: { noteType: "structural", minNps: 10, maxNps: null },
      },
    });
  });
});
