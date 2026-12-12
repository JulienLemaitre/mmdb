import getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM from "@/utils/getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM";
import { ChartDatum } from "@/types/chartTypes";
import { TempoIndication } from "@/types/prismaSelections";
import { MMSourceFull } from "@/types/dbTypes";

type GetChartDataFromMMSourcesProps = {
  mMSources: MMSourceFull[];
  tempoIndicationList: TempoIndication[];
  sectionFilterFn?: (section: any) => boolean;
  pieceVersionFilterFn?: (pieceVersion: any) => boolean;
  mmFilterFn?: (section: any, mm: any) => boolean;
};

export default function getChartDataFromMMSources({
  mMSources = [],
  tempoIndicationList = [],
  sectionFilterFn,
  pieceVersionFilterFn,
  mmFilterFn,
}: GetChartDataFromMMSourcesProps): ChartDatum[] {
  if (!mMSources || !Array.isArray(mMSources)) {
    console.error("[getChartDataFromMMSources] Invalid mMSources input");
    return [];
  }

  const chartData: ChartDatum[] = [];

  mMSources.forEach((mMSource) => {
    const { year } = mMSource;
    const isUndated = typeof year !== "number";
    mMSource.pieceVersions.forEach((pvs) => {
      if (pieceVersionFilterFn && !pieceVersionFilterFn(pvs.pieceVersion)) {
        return;
      }
      const piece = pvs.pieceVersion.piece;
      const composer = piece.composer;
      const composerName = composer.firstName + " " + composer.lastName;
      const hasMultipleMovements = pvs.pieceVersion.movements.length > 1;

      pvs.pieceVersion.movements.forEach((mvt) => {
        const hasMultipleSections = mvt.sections.length > 1;

        mvt.sections.forEach((section) => {
          if (sectionFilterFn && !sectionFilterFn(section)) return;
          const tempoIndication = tempoIndicationList.find(
            (ti) => ti.id === section.tempoIndicationId,
          );

          section?.metronomeMarks?.forEach((MM) => {
            if (mmFilterFn && !mmFilterFn(section, MM)) return;
            const notesPerSecond =
              getNotesPerSecondCollectionFromNotesPerBarCollectionAndMM({
                metronomeMark: MM,
                section,
              });
            for (const notesPerSecondElement in notesPerSecond) {
              const noteType = notesPerSecondElement
                .replace(/fastest/g, "")
                .replace(/NotesPerSecond/g, "")
                .toLowerCase();
              const notesPerBarKey = notesPerSecondElement.replace(
                "PerSecond",
                "PerBar",
              );
              const notesPerBarValue =
                typeof (section as Record<string, unknown>)[notesPerBarKey] ===
                "number"
                  ? ((section as Record<string, unknown>)[
                      notesPerBarKey
                    ] as number)
                  : undefined;
              const mmData: any = {
                xVal: isUndated ? null : year,
                isUndated,
              };
              mmData.yVal = notesPerSecond[notesPerSecondElement];

              mmData.meta = {
                noteType,
                notesPerBar: notesPerBarValue,
                composer: composerName,
                piece: {
                  id: piece.id,
                  collectionId: piece.collectionId,
                  title: piece.title,
                  yearOfComposition: piece.yearOfComposition,
                },
                movement: {
                  ...(hasMultipleMovements ? { rank: mvt.rank } : {}),
                },
                section: {
                  id: section.id,
                  ...(hasMultipleSections ? { rank: section.rank } : {}),
                  metreNumerator: section.metreNumerator,
                  metreDenominator: section.metreDenominator,
                  isCommonTime: section.isCommonTime,
                  isCutTime: section.isCutTime,
                  comment: section.comment,
                  commentForReview: section.commentForReview,
                  tempoIndication,
                },
                mm: { ...MM, mMSource },
              };
              chartData.push({
                noteType,
                ...mmData,
              });
            }
          });
        });
      });
    });
  });

  return chartData;
}
