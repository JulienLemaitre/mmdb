import ResponsiveWrapper from "@/features/explore/ResponsiveWrapper";
import ScatterPlotChart from "@/features/explore/ScatterPlotChart";
import { ChartDatum, UndatedDisplayMode } from "@/types/chartTypes";

type ScatterPlotDatum = {
  data: any[];
  undatedDisplayMode?: UndatedDisplayMode;
  onPointClick?: (datum: ChartDatum) => void;
  colorByProvider?: boolean;
};

function ResponsiveScatterPlot(props: ScatterPlotDatum) {
  return (
    <ResponsiveWrapper>
      {({ width, height }) => (
        <ScatterPlotChart width={width} height={height} {...props} />
      )}
    </ResponsiveWrapper>
  );
}

export default ResponsiveScatterPlot;
