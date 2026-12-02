/**
 * @jest-environment jsdom
 */
import React, { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import TempoCategorySelector from "@/features/explore/playground/TempoCategorySelector";
import TempoTextSearchPanel from "@/features/explore/playground/TempoTextSearchPanel";
import { TempoCategoryOption, TempoIndicationState } from "@/types/formTypes";

const mockCategories: TempoCategoryOption[] = [
  {
    id: "cat-fast",
    name: "Fast",
    rank: 3,
    tempoIndicationCount: 2,
    tempoIndicationIds: ["ti-3", "ti-4"],
  },
  {
    id: "cat-slow",
    name: "Very Slow",
    rank: 1,
    tempoIndicationCount: 2,
    tempoIndicationIds: ["ti-1", "ti-2"],
  },
  {
    id: "cat-empty",
    name: "Unused",
    rank: 2,
    tempoIndicationCount: 0,
    tempoIndicationIds: [],
  },
];

const mockIndications: TempoIndicationState[] = [
  { id: "ti-1", text: "Adagio" },
  { id: "ti-2", text: "Largo" },
  { id: "ti-3", text: "Allegro" },
  { id: "ti-4", text: "Allegro vivace" },
  { id: "ti-5", text: "Vivace" },
];

describe("TempoCategorySelector", () => {
  it("renders categories ordered by rank, disables empty categories, and toggles selection", () => {
    function Harness() {
      const [selected, setSelected] = useState<string[]>([]);
      return (
        <TempoCategorySelector
          categories={mockCategories}
          selectedCategoryIds={selected}
          onChange={setSelected}
          layout="pills"
        />
      );
    }

    render(<Harness />);

    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveTextContent("Very Slow");
    expect(buttons[1]).toHaveTextContent("Unused");
    expect(buttons[2]).toHaveTextContent("Fast");

    expect(buttons[1]).toBeDisabled();

    fireEvent.click(buttons[0]);
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(buttons[2]);
    expect(buttons[2]).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByText("Clear"));
    expect(buttons[0]).toHaveAttribute("aria-pressed", "false");
    expect(buttons[2]).toHaveAttribute("aria-pressed", "false");
  });

  it("shows included indications in inspector and allows switching to exact mode", () => {
    const onSwitchToExactMode = jest.fn();

    render(
      <TempoCategorySelector
        categories={mockCategories}
        selectedCategoryIds={["cat-slow"]}
        onChange={jest.fn()}
        layout="spectrum"
        tempoIndications={mockIndications}
        showInspector={true}
        onSwitchToExactMode={onSwitchToExactMode}
      />,
    );

    const toggleBtn = screen.getByText(/View included tempo indications \(2\)/i);
    fireEvent.click(toggleBtn);
    expect(screen.getByText("Adagio")).toBeInTheDocument();
    expect(screen.getByText("Largo")).toBeInTheDocument();

    fireEvent.click(
      screen.getByText(/Switch to exact mode with these indications/i),
    );
    expect(onSwitchToExactMode).toHaveBeenCalledWith([
      { id: "ti-1", text: "Adagio" },
      { id: "ti-2", text: "Largo" },
    ]);
  });
});

describe("TempoTextSearchPanel", () => {
  it("triggers search at 2 characters and cumulatively adds matching results without overwriting", () => {
    function Harness() {
      const [selected, setSelected] = useState<TempoIndicationState[]>([]);
      return (
        <TempoTextSearchPanel
          tempoIndications={mockIndications}
          selectedIndications={selected}
          onChange={setSelected}
        />
      );
    }

    render(<Harness />);
    const input = screen.getByPlaceholderText(/Type at least 2 characters/i);

    // 1 character is not enough
    fireEvent.change(input, { target: { value: "a" } });
    expect(screen.queryByText("Add all matching")).not.toBeInTheDocument();

    // 2 characters triggers search: "al" matches Allegro & Allegro vivace
    fireEvent.change(input, { target: { value: "al" } });
    expect(screen.getByText("2 matching")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Add all matching"));
    expect(screen.getByText("Selected (2)")).toBeInTheDocument();

    // Second search: "vi" matches Allegro vivace & Vivace; cumulative add should result in 3 unique items
    fireEvent.change(input, { target: { value: "vi" } });
    expect(screen.getByText("2 matching")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Add all matching"));
    expect(screen.getByText("Selected (3)")).toBeInTheDocument();

    // Remove one chip
    fireEvent.click(screen.getByLabelText("Remove Vivace"));
    expect(screen.getByText("Selected (2)")).toBeInTheDocument();

    // Clear all
    fireEvent.click(screen.getByText("Clear all"));
    expect(screen.getByText("Selected (0)")).toBeInTheDocument();
  });
});
