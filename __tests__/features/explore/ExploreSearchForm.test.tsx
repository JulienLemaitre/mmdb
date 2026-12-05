/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ExploreSearchForm from "@/features/explore/ExploreSearchForm";
import {
  PersonState,
  TempoCategoryOption,
  TempoIndicationState,
} from "@/types/formTypes";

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

const mockComposers: PersonState[] = [
  {
    id: "composer-1",
    firstName: "Ludwig van",
    lastName: "Beethoven",
    birthYear: 1770,
    deathYear: 1827,
  },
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

describe("ExploreSearchForm", () => {
  beforeEach(() => {
    mockNotify.mockReset();
  });

  it("submits search criteria, collapses to a single-line summary bar, and preserves form values on Edit search", async () => {
    const onSearch = jest.fn().mockResolvedValue(true);

    const { rerender } = render(
      <ExploreSearchForm
        composers={mockComposers}
        tempoIndications={mockIndications}
        tempoCategories={mockCategories}
        isSearching={false}
        resultCount={null}
        onSearch={onSearch}
      />,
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

    expect(onSearch).toHaveBeenCalledWith({
      input: {
        startYear: 1800,
        endYear: 1850,
        includeUndated: false,
        composer: null,
        tempoCategoryIds: ["cat-slow"],
      },
      effectiveTempoIndicationIds: ["ti-1", "ti-2"],
      summaryLabel:
        "1800–1850 · dated only · Any composer · Categories: Very Slow (2 indications)",
    });

    // Simulate parent updating resultCount after search
    rerender(
      <ExploreSearchForm
        composers={mockComposers}
        tempoIndications={mockIndications}
        tempoCategories={mockCategories}
        isSearching={false}
        resultCount={5}
        onSearch={onSearch}
      />,
    );

    // Collapsed bar should show summary, result count badge, and Edit search button
    expect(
      screen.getByText(
        "1800–1850 · dated only · Any composer · Categories: Very Slow (2 indications)",
      ),
    ).toBeInTheDocument();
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
  });

  it("stays expanded when onSearch returns false", async () => {
    const onSearch = jest.fn().mockResolvedValue(false);

    render(
      <ExploreSearchForm
        composers={mockComposers}
        tempoIndications={mockIndications}
        tempoCategories={mockCategories}
        isSearching={false}
        resultCount={null}
        onSearch={onSearch}
      />,
    );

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
        composers={mockComposers}
        tempoIndications={mockIndications}
        tempoCategories={mockCategories}
        isSearching={false}
        resultCount={null}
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
        composers={mockComposers}
        tempoIndications={mockIndications}
        tempoCategories={mockCategories}
        isSearching={false}
        resultCount={null}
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
});
