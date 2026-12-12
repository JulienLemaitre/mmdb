export type UndatedDisplayMode =
  | "none"
  | "right-band"
  | "left-band"
  | "side-panel";

export type ChartDatum = {
  noteType: "structural" | "repeated" | "ornamental" | "staccato";
  xVal: number | null;
  isUndated: boolean;
  yVal: number;
  meta: {
    noteType: "structural" | "repeated" | "ornamental" | "staccato";
    notesPerBar?: number;
    composer: string;
    piece: {
      id: string;
      collectionId: string;
      title: string;
      yearOfComposition: string;
    };
    movement: {
      rank?: number;
    };
    section: {
      id?: string;
      rank?: number;
      metreNumerator: number;
      metreDenominator: number;
      isCommonTime: boolean;
      isCutTime: boolean;
      comment: string;
      tempoIndication: {
        id: string;
        text: string;
      };
    };
    mm: {
      id: string;
      mMSource: {
        id: string;
        title: string;
        type: string;
        link: string;
        year: string;
        isYearEstimated: boolean;
        references: string;
        contributions: string;
        creator: string;
        creatorId: string;
        comment: string;
        createdAt: string;
        updatedAt: string;
      };
      mMSourceId: string;
      beatUnit: string;
      bpm: number;
      notesPerSecond: number;
      notesPerBar: number;
      createdAt: string;
      updatedAt: string;
      sectionId: string;
      comment: string;
    };
  };
};
