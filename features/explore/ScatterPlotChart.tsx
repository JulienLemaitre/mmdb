import React, {
  MutableRefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import useD3 from "@/hooks/useD3";
import * as d3 from "d3";
import Tooltip from "@/ui/Tooltip";
import { ChartDatum, UndatedDisplayMode } from "@/types/chartTypes";

export type { UndatedDisplayMode };

type ScatterPlotChartProps = {
  data: any[];
  width: number;
  height: number;
  xAxisLegend?: string;
  yAxisLegend?: string;
  showLegend?: boolean;
  undatedDisplayMode?: UndatedDisplayMode;
  onPointClick?: (datum: ChartDatum) => void;
  colorByProvider?: boolean;
};

function getPointProviderLabel(d: any): string {
  const contributions = d?.meta?.mm?.mMSource?.contributions;
  if (Array.isArray(contributions) && contributions.length > 0) {
    const preferred =
      contributions.find((c: any) => c.role === "MM_PROVIDER") ??
      contributions.find((c: any) => c.role === "EDITOR") ??
      contributions[0];
    if (preferred?.person) {
      return `${preferred.person.firstName} ${preferred.person.lastName}`;
    }
    if (preferred?.organization?.name) {
      return preferred.organization.name;
    }
  }
  return d?.meta?.mm?.mMSource?.title || "Unspecified source";
}

const collideRadius = 3.5;
const symbolSize = 40;
const tooltipWidth = 320;
const nodeTransitionDuration = 300;
const axisColor = "#979797";
const speedColors = [
  { threshold: 15, color: "#ef4444", label: "Very Fast (>= 15 n/s)" }, // Red 500
  { threshold: 11, color: "#fb923c", label: "Fast (>= 11 n/s)" }, // Orange 400
  { threshold: 8, color: "#fde68a", label: "Moderate (>= 8 n/s)" }, // Amber 200
  { threshold: 0, color: "#ffffff", label: "Slow (< 8 n/s)" }, // White
];

function ScatterPlotChart({
  data,
  width: propWidth,
  height: propHeight,
  xAxisLegend = "Date of publication",
  yAxisLegend = "Nb of notes per second",
  showLegend = true,
  undatedDisplayMode = "right-band",
  onPointClick,
  colorByProvider = false,
}: ScatterPlotChartProps) {
  const [tooltipData, setTooltipData] = useState(null);
  const [tooltipOpacity, setTooltipOpacity] = useState(0);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const onPointClickRef = useRef(onPointClick);
  useEffect(() => {
    onPointClickRef.current = onPointClick;
  }, [onPointClick]);
  const hasClickHandler = Boolean(onPointClick);

  const visibleData = useMemo(
    () =>
      undatedDisplayMode === "none"
        ? data.filter((d) => !d.isUndated && typeof d.xVal === "number")
        : data,
    [data, undatedDisplayMode],
  );

  const { minDate, maxDate, maxNotesPerSecond, datedCount, undatedCount, undatedSourceCount } =
    useMemo(() => {
      let min: number | null = null;
      let max: number | null = null;
      let maxNps = 0;
      let dated = 0;
      let undated = 0;
      const undatedSourceIds = new Set<string>();

      visibleData.forEach((dataNode) => {
        const isUndated =
          Boolean(dataNode.isUndated) || typeof dataNode.xVal !== "number";
        if (isUndated) {
          undated += 1;
          undatedSourceIds.add(
            dataNode.meta?.mm?.mMSourceId ?? dataNode.meta?.mm?.id ?? "undated",
          );
        } else {
          dated += 1;
          const year = dataNode.xVal as number;
          min = min === null ? year : Math.min(min, year);
          max = max === null ? year : Math.max(max, year);
        }
        if (typeof dataNode.yVal === "number" && dataNode.yVal > maxNps) {
          maxNps = dataNode.yVal;
        }
      });

      return {
        minDate: min,
        maxDate: max,
        maxNotesPerSecond: maxNps > 0 ? maxNps : 16,
        datedCount: dated,
        undatedCount: undated,
        undatedSourceCount: undatedSourceIds.size || undated,
      };
    }, [visibleData]);

  // Specify the chart’s dimensions.
  const margin = { top: 20, right: 20, bottom: 25, left: 50 };
  const width = propWidth - margin.left - margin.right;
  const height = propHeight - margin.top - margin.bottom;

  const ref = useD3(
    (svg) => {
      const plotLeft = margin.left;
      const plotRight = Math.max(margin.left + 10, propWidth - margin.right);
      const plotWidth = Math.max(10, plotRight - plotLeft);
      const plotTop = margin.top;
      const plotBottom = height - margin.bottom;

      const showUndatedBand =
        undatedDisplayMode !== "none" && undatedCount > 0;
      const hasDatedData =
        datedCount > 0 && minDate !== null && maxDate !== null;
      const bandGap = 18;

      let datedRange: [number, number] | null = [plotLeft, plotRight];
      let undatedRange: [number, number] | null = null;

      if (showUndatedBand && hasDatedData) {
        const undatedBandWidth = Math.min(
          150,
          Math.max(96, plotWidth * 0.14),
        );
        if (undatedDisplayMode === "left-band") {
          undatedRange = [plotLeft, plotLeft + undatedBandWidth];
          datedRange = [plotLeft + undatedBandWidth + bandGap, plotRight];
        } else {
          datedRange = [plotLeft, plotRight - undatedBandWidth - bandGap];
          undatedRange = [plotRight - undatedBandWidth, plotRight];
        }
      } else if (showUndatedBand && !hasDatedData) {
        const undatedBandWidth = Math.min(
          260,
          Math.max(120, plotWidth * 0.35),
        );
        const startX = plotLeft + (plotWidth - undatedBandWidth) / 2;
        undatedRange = [startX, startX + undatedBandWidth];
        datedRange = null;
      }

      // Declare the x (horizontal position) scale when dated points exist.
      const xScale =
        hasDatedData && datedRange
          ? d3
              .scaleTime()
              .domain([
                new Date(minDate - 2, 0, 1),
                new Date(maxDate + 2, 11, 31),
              ])
              .range(datedRange)
          : null;

      // Declare the y (vertical position) scale.
      const yScale = d3
        .scaleLinear()
        .domain([0, maxNotesPerSecond])
        .range([plotBottom, plotTop]);

      // Select or create the x-axis
      let xAxis = svg.select(".x-axis");
      if (xAxis.empty()) {
        xAxis = svg.append("g").attr("class", "x-axis");
      }

      if (xScale) {
        xAxis
          .style("display", null)
          .attr("transform", `translate(0,${plotBottom})`)
          .call(d3.axisBottom(xScale));
      } else {
        xAxis.selectAll("*").remove();
        xAxis.style("display", "none");
      }

      // Select or create the y-axis
      let yAxis = svg.select(".y-axis");
      if (yAxis.empty()) {
        yAxis = svg.append("g").attr("class", "y-axis");
      }

      // Update the y-axis
      yAxis
        .attr("transform", `translate(${margin.left},0)`)
        .call(d3.axisLeft(yScale));

      // Create background speed zones
      let backgroundZones = svg.select(".background-zones");
      if (backgroundZones.empty()) {
        backgroundZones = svg
          .insert("g", ":first-child")
          .attr("class", "background-zones");
      }

      const backgroundData = [
        { yStart: 0, yEnd: 8, color: speedColors[3].color },
        { yStart: 8, yEnd: 11, color: speedColors[2].color },
        { yStart: 11, yEnd: 15, color: speedColors[1].color },
        {
          yStart: 15,
          yEnd: Math.max(maxNotesPerSecond, 16),
          color: speedColors[0].color,
        },
      ];

      backgroundZones
        .selectAll("rect")
        .data(backgroundData)
        .join("rect")
        .attr("x", plotLeft)
        .attr("width", plotWidth)
        .attr("y", (d) => {
          const yEnd = Math.min(d.yEnd, yScale.domain()[1]);
          return yScale(yEnd);
        })
        .attr("height", (d) => {
          const yStart = Math.max(d.yStart, yScale.domain()[0]);
          const yEnd = Math.min(d.yEnd, yScale.domain()[1]);
          const y1 = yScale(yStart);
          const y2 = yScale(yEnd);
          return Math.max(0, y1 - y2);
        })
        .attr("fill", (d) => d.color)
        .attr("opacity", 0.15);

      // Get the actual ticks from the y-axis
      const yAxisTicks = yAxis
        .selectAll(".tick")
        .nodes()
        .map((node) => d3.select(node).datum());

      // Create horizontal grid lines
      let gridLines = svg.select(".grid-lines");
      if (gridLines.empty()) {
        gridLines = svg.append("g").attr("class", "grid-lines");
      }

      gridLines
        .selectAll(".grid-line")
        .data(yAxisTicks)
        .join(
          (enter) =>
            enter
              .append("line")
              .attr("class", "grid-line")
              .attr("x1", plotLeft)
              .attr("x2", plotRight)
              .attr("stroke", axisColor)
              .attr("stroke-dasharray", "4")
              .attr("y1", (d) => yScale(d))
              .attr("y2", (d) => yScale(d)),
          (update) =>
            update
              .attr("y1", (d) => yScale(d))
              .attr("y2", (d) => yScale(d))
              .attr("x1", plotLeft)
              .attr("x2", plotRight),
          (exit) => exit.remove(),
        );

      // Render dedicated Undated zone when undated sources are present
      let undatedZone = svg.select(".undated-zone");
      if (undatedZone.empty()) {
        undatedZone = svg.append("g").attr("class", "undated-zone");
      }
      undatedZone.selectAll("*").remove();

      if (showUndatedBand && undatedRange) {
        const [uStart, uEnd] = undatedRange;
        const uWidth = uEnd - uStart;
        const uCenter = (uStart + uEnd) / 2;
        const uHeight = Math.max(0, plotBottom - plotTop);

        if (undatedDisplayMode === "side-panel") {
          undatedZone
            .append("rect")
            .attr("class", "undated-panel-bg")
            .attr("x", uStart)
            .attr("y", plotTop)
            .attr("width", uWidth)
            .attr("height", uHeight)
            .attr("rx", 6)
            .attr("ry", 6)
            .attr("fill", "rgba(148, 163, 184, 0.12)")
            .attr("stroke", axisColor)
            .attr("stroke-width", 1.25);

          undatedZone
            .append("rect")
            .attr("x", uStart)
            .attr("y", plotTop)
            .attr("width", uWidth)
            .attr("height", 24)
            .attr("rx", 6)
            .attr("ry", 6)
            .attr("fill", "rgba(148, 163, 184, 0.22)");

          undatedZone
            .append("text")
            .attr("x", uCenter)
            .attr("y", plotTop + 13)
            .attr("text-anchor", "middle")
            .attr("dominant-baseline", "central")
            .attr("font-family", "sans-serif")
            .attr("font-size", "11px")
            .attr("font-weight", "600")
            .attr("fill", "currentColor")
            .text(`Undated sources (${undatedSourceCount})`);

          undatedZone
            .append("text")
            .attr("x", uCenter)
            .attr("y", plotBottom + 16)
            .attr("text-anchor", "middle")
            .attr("dominant-baseline", "central")
            .attr("font-family", "sans-serif")
            .attr("font-size", "11px")
            .attr("fill", "currentColor")
            .attr("opacity", 0.75)
            .text("No pub. year");
        } else {
          undatedZone
            .append("rect")
            .attr("class", "undated-band-bg")
            .attr("x", uStart)
            .attr("y", plotTop)
            .attr("width", uWidth)
            .attr("height", uHeight)
            .attr("fill", "rgba(148, 163, 184, 0.14)");

          // Bottom baseline under the undated band
          undatedZone
            .append("line")
            .attr("x1", uStart)
            .attr("x2", uEnd)
            .attr("y1", plotBottom)
            .attr("y2", plotBottom)
            .attr("stroke", "currentColor")
            .attr("stroke-width", 1);

          // Dashed separator between chronological axis and undated band
          if (hasDatedData && datedRange) {
            const separatorX =
              undatedDisplayMode === "left-band"
                ? uEnd + bandGap / 2
                : uStart - bandGap / 2;

            undatedZone
              .append("line")
              .attr("class", "undated-separator")
              .attr("x1", separatorX)
              .attr("x2", separatorX)
              .attr("y1", plotTop)
              .attr("y2", plotBottom)
              .attr("stroke", axisColor)
              .attr("stroke-width", 1.25)
              .attr("stroke-dasharray", "5,4");

            if (undatedDisplayMode === "left-band") {
              // Axis break symbol "//" on X axis between Undated band and chronological scale
              undatedZone
                .append("text")
                .attr("x", separatorX)
                .attr("y", plotBottom + 1)
                .attr("text-anchor", "middle")
                .attr("dominant-baseline", "central")
                .attr("font-family", "sans-serif")
                .attr("font-size", "13px")
                .attr("font-weight", "700")
                .attr("fill", "currentColor")
                .text("//");
            }
          }

          // Top subtle badge & bottom axis label
          undatedZone
            .append("text")
            .attr("x", uCenter)
            .attr("y", plotTop + 12)
            .attr("text-anchor", "middle")
            .attr("dominant-baseline", "central")
            .attr("font-family", "sans-serif")
            .attr("font-size", "11px")
            .attr("font-weight", "600")
            .attr("fill", "currentColor")
            .attr("opacity", 0.8)
            .text(`Undated (${undatedSourceCount})`);

          undatedZone
            .append("text")
            .attr("x", uCenter)
            .attr("y", plotBottom + 16)
            .attr("text-anchor", "middle")
            .attr("dominant-baseline", "central")
            .attr("font-family", "sans-serif")
            .attr("font-size", "11px")
            .attr("fill", "currentColor")
            .text(`Undated (${undatedSourceCount})`);
        }
      }

      // Add X axis label
      let xAxisLabel = svg.select(".x-axis-label");
      if (xAxisLabel.empty()) {
        xAxisLabel = svg.append("text").attr("class", "x-axis-label");
      }
      const xLabelCenter = datedRange
        ? (datedRange[0] + datedRange[1]) / 2
        : plotLeft + plotWidth / 2;
      xAxisLabel
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("font-family", "sans-serif")
        .attr("font-size", "12px")
        .attr("fill", "currentColor")
        .attr("outline-width", "0px")
        .attr("outline-color", "transparent")
        .attr("x", xLabelCenter)
        .attr("y", height + margin.bottom - 10)
        .text(hasDatedData ? xAxisLegend : "Sources without publication year");

      // Add Y axis label
      let yAxisLabel = svg.select(".y-axis-label");
      if (yAxisLabel.empty()) {
        yAxisLabel = svg.append("text").attr("class", "y-axis-label");
      }
      yAxisLabel
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("font-family", "sans-serif")
        .attr("font-size", "12px")
        .attr("fill", "currentColor")
        .attr("outline-width", "0px")
        .attr("outline-color", "transparent")
        .attr("transform", "rotate(-90)")
        .attr("y", margin.left / 4)
        .attr("x", -height / 2)
        .text(yAxisLegend);

      // Color scale: by noteType (default) or by primary provider/editor
      const noteTypeColor = d3
        .scaleOrdinal<string>()
        .domain(["structural", "repeated", "ornamental", "staccato"])
        .range(["#00569c", "#eb39ff", "#fdb925", "#07a800"]);

      const providerNames = colorByProvider
        ? Array.from(new Set(visibleData.map((d) => getPointProviderLabel(d))))
        : [];
      const providerColor = d3
        .scaleOrdinal<string>()
        .domain(providerNames)
        .range(d3.schemeTableau10);

      const getNodeColor = (d: any) =>
        colorByProvider
          ? providerColor(getPointProviderLabel(d))
          : noteTypeColor(d.noteType);

      // Add legend
      if (showLegend) {
        const legendEntries = colorByProvider
          ? providerNames.slice(0, 10).map((name) => ({
              label: name.length > 20 ? `${name.slice(0, 19)}…` : name,
              noteType: "structural",
              color: providerColor(name),
            }))
          : [
              { label: "structural", noteType: "structural", color: "#00569c" },
              { label: "repeated", noteType: "repeated", color: "#eb39ff" },
              { label: "ornamental", noteType: "ornamental", color: "#fdb925" },
              { label: "staccato", noteType: "staccato", color: "#07a800" },
            ];

        let legend = svg.select(".node-type-legend");
        if (legend.empty()) {
          legend = svg.append("g").attr("class", "node-type-legend");
        }
        // Add a background rectangle for the legend
        let legendBackground = legend.select(".legend-background");
        if (legendBackground.empty()) {
          legendBackground = legend
            .append("rect")
            .attr("class", "legend-background");
        }
        const legendWidth = colorByProvider ? 165 : 100;
        legendBackground
          .attr("width", legendWidth)
          .attr("height", legendEntries.length * 18 + 10)
          .attr("fill", "rgba(125, 125, 125, 0.1)")
          .attr("rx", 5)
          .attr("ry", 5);

        const legendItems = legend
          .selectAll(".legend-item")
          .data(legendEntries)
          .join("g")
          .attr("class", "legend-item")
          .attr("transform", (d, i) => `translate(0, ${i * 18 + 3})`);

        legendItems
          .selectAll("path")
          .data((d) => [d])
          .join("path")
          .attr("d", (d) => getShape(d.noteType))
          .attr("fill", (d) => d.color)
          .attr("transform", "translate(10, 10)");

        legendItems
          .selectAll("text")
          .data((d) => [d])
          .join("text")
          .attr("x", 25)
          .attr("y", 15)
          .attr("font-family", "sans-serif")
          .attr("font-size", "12px")
          .attr("fill", "currentColor")
          .attr("outline-width", "0px")
          .attr("outline-color", "transparent")
          .text((d) => d.label);

        const legendX =
          showUndatedBand &&
          undatedDisplayMode !== "left-band" &&
          datedRange
            ? Math.max(plotLeft + 8, datedRange[1] - (legendWidth + 4))
            : propWidth - legendWidth;
        legend.attr("transform", `translate(${legendX}, ${margin.top})`);
      }

      const undatedCenterX = undatedRange
        ? (undatedRange[0] + undatedRange[1]) / 2
        : plotLeft + plotWidth / 2;
      const undatedMinX = undatedRange
        ? undatedRange[0] + collideRadius * 2.5
        : plotLeft;
      const undatedMaxX = undatedRange
        ? undatedRange[1] - collideRadius * 2.5
        : plotRight;

      const isNodeUndated = (d: any) =>
        Boolean(d.isUndated) || typeof d.xVal !== "number";

      const getTargetX = (d: any) => {
        if (!isNodeUndated(d) && xScale) {
          return xScale(new Date(d.xVal, 0, 1));
        }
        return undatedCenterX;
      };

      // Initialize node positions
      visibleData.forEach((d) => {
        d.x = getTargetX(d);
        d.y = yScale(d.yVal);
      });

      const node = svg
        .select(".plot-area")
        .selectAll("path")
        .data(visibleData, (d) => `${d.meta.noteType}${d.meta.mm.id}`)
        .join(
          (enter) =>
            enter
              .append("path")
              .attr("d", (d) => getShape(d.noteType))
              .style("fill", (d) => getNodeColor(d))
              .style("cursor", hasClickHandler ? "pointer" : "default")
              .attr("class", "node")
              .attr("data-mmid", (d) => d.meta.mm.id)
              .attr("role", hasClickHandler ? "button" : null)
              .attr("tabindex", hasClickHandler ? "0" : null)
              .attr("aria-label", (d) =>
                hasClickHandler
                  ? `${d.meta?.piece?.title ?? "Source"} (${d.meta?.section?.tempoIndication?.text ?? ""}) — ${Number(d.yVal).toFixed(1)} n/s`
                  : null,
              )
              .call((enter) =>
                enter
                  .transition()
                  .duration(nodeTransitionDuration)
                  .attr("opacity", 1),
              )
              .on("click", function (_event, d) {
                if (onPointClickRef.current) {
                  setTooltipOpacity(0);
                  onPointClickRef.current(d);
                }
              })
              .on("keydown", function (event, d) {
                if (
                  onPointClickRef.current &&
                  (event.key === "Enter" || event.key === " ")
                ) {
                  event.preventDefault();
                  setTooltipOpacity(0);
                  onPointClickRef.current(d);
                }
              })
              .on("mouseover", function (event, d) {
                //@ts-ignore
                d3.select(this)
                  .transition()
                  .duration(200)
                  .style("fill", "red")
                  .style("stroke", "black")
                  .style("stroke-width", 4);

                // Highlight connected points
                svg
                  .selectAll(".node")
                  .filter(
                    (p) =>
                      // Exclude the hovered node
                      `${p.meta.noteType}${p.meta.mm.id}` !==
                        `${d.meta.noteType}${d.meta.mm.id}` &&
                      // Same MMSource
                      p.meta.mm.mMSourceId === d.meta.mm.mMSourceId &&
                      // Same Piece
                      (p.meta.piece.id === d.meta.piece.id ||
                        // OR same collection if exists
                        (p.meta.piece.collectionId &&
                          d.meta.piece.collectionId &&
                          p.meta.piece.collectionId ===
                            d.meta.piece.collectionId)),
                  )
                  .transition()
                  .duration(200)
                  .style("fill", "red");
                setTooltipData(d);
                setTooltipOpacity(1);
                setTooltipPosition({ x: event.clientX, y: event.clientY });
              })
              .on("mouseout", function (event, d) {
                //@ts-ignore
                d3.select(this)
                  .transition()
                  .duration(200)
                  .attr("opacity", 1)
                  //@ts-ignore
                  .style("fill", (d) => getNodeColor(d))
                  .style("stroke", "none");

                // Remove highlight from connected points
                svg
                  .selectAll(".node")
                  .filter(
                    (p) =>
                      // Exclude the overed node
                      `${p.meta.noteType}${p.meta.mm.id}` !==
                        `${d.meta.noteType}${d.meta.mm.id}` &&
                      // Same MMSource
                      p.meta.mm.mMSourceId === d.meta.mm.mMSourceId &&
                      // Same Piece
                      (p.meta.piece.id === d.meta.piece.id ||
                        // OR same collection if exists
                        (p.meta.piece.collectionId &&
                          d.meta.piece.collectionId &&
                          p.meta.piece.collectionId ===
                            d.meta.piece.collectionId)),
                  )
                  .transition()
                  .duration(200)
                  .attr("opacity", 1)
                  .style("fill", (d) => getNodeColor(d))
                  .style("stroke", "none");

                setTooltipOpacity(0);
              }),
          (update) =>
            update
              .attr("d", (d) => getShape(d.noteType))
              .attr(
                "transform",
                (d) => `translate(${getTargetX(d)},${yScale(d.yVal)})`,
              )
              .style("fill", (d) => getNodeColor(d))
              .style("cursor", hasClickHandler ? "pointer" : "default")
              .on("click", function (_event, d) {
                if (onPointClickRef.current) {
                  setTooltipOpacity(0);
                  onPointClickRef.current(d);
                }
              }),
          (exit) =>
            exit.call((exit) =>
              exit
                .transition()
                .duration(nodeTransitionDuration)
                .attr("opacity", 0)
                .remove(),
            ),
        );

      function boundedForce() {
        return function (alpha: number) {
          for (let i = 0, n = visibleData.length, currentNode; i < n; ++i) {
            currentNode = visibleData[i];
            if (isNodeUndated(currentNode)) {
              currentNode.x =
                currentNode.x + (undatedCenterX - currentNode.x) * alpha * 0.35;
              currentNode.x = Math.max(
                undatedMinX,
                Math.min(undatedMaxX, currentNode.x),
              );
            } else {
              currentNode.x =
                currentNode.x + (getTargetX(currentNode) - currentNode.x) * alpha;
            }
            currentNode.y =
              currentNode.y + (yScale(currentNode.yVal) - currentNode.y) * alpha;
          }
        };
      }

      const simulation = d3
        .forceSimulation(visibleData)
        .force(
          "x",
          d3
            .forceX()
            //@ts-ignore
            .x((d) => getTargetX(d)),
        )
        .force(
          "y",
          d3
            .forceY()
            //@ts-ignore
            .y((d) => yScale(d.yVal as number)),
        )
        .force("collision", d3.forceCollide().radius(collideRadius))
        .force("bounded", boundedForce())
        .alpha(0.1) // Reduce the overall force
        .alphaDecay(0.02) // Make the simulation run for less time
        .on("tick", function () {
          svg
            .selectAll(".node")
            .attr("transform", (d) => `translate(${d.x},${d.y})`);
        });

      // Return a cleanup function
      return () => {
        simulation.stop();
      };
    },
    [
      visibleData,
      propWidth,
      propHeight,
      undatedDisplayMode,
      hasClickHandler,
      colorByProvider,
    ],
  ) as unknown as MutableRefObject<SVGSVGElement>;

  return (
    <>
      <svg
        ref={ref}
        style={{
          height: propHeight,
          width: "100%",
          marginRight: "0px",
          marginLeft: "0px",
        }}
      >
        <g className="background-zones" />
        <g className="grid-lines" />
        <g className="undated-zone" />
        <g className="plot-area" />
        <g className="x-axis" />
        <g className="y-axis" />
      </svg>
      <Tooltip
        node={{ data: tooltipData }}
        width={`${tooltipWidth}px`}
        left={
          tooltipPosition.x < (width + margin.left) / 2
            ? `${tooltipPosition.x + 30}px`
            : `${tooltipPosition.x - tooltipWidth - 30}px`
        }
        top={
          tooltipPosition.y < (height + margin.top) / 2
            ? `${Math.max(10, tooltipPosition.y - 20)}px`
            : undefined
        }
        bottom={
          tooltipPosition.y < (height + margin.top) / 2
            ? undefined
            : `${Math.max(10, propHeight - tooltipPosition.y + 50)}px`
        }
        opacity={tooltipOpacity}
        clickable={Boolean(onPointClick)}
      />
    </>
  );
}

function getShape(noteType: string) {
  switch (noteType) {
    case "structural":
      return d3.symbol().type(d3.symbolCircle).size(symbolSize)();
    case "repeated":
      return d3.symbol().type(d3.symbolDiamond).size(symbolSize)();
    case "ornamental":
      return d3.symbol().type(d3.symbolTriangle).size(symbolSize)();
    case "staccato":
      return d3.symbol().type(d3.symbolSquare).size(symbolSize)();
    default:
      return d3.symbol().type(d3.symbolCircle).size(symbolSize)();
  }
}

export default ScatterPlotChart;
