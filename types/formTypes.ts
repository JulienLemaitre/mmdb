import type {
  CONTRIBUTION_ROLE,
  KEY,
  NOTE_VALUE,
  PIECE_CATEGORY,
  REFERENCE_TYPE,
  SOURCE_TYPE,
} from "@/prisma/client/enums";
import type { Prisma } from "@/prisma/client";
import { FC } from "react";
import { WithRequiredId } from "@/types/typescriptUtils";
import { FeedFormState, PersistableFeedFormState } from "@/types/feedFormTypes";
import { CollectionPieceVersionsFormState } from "@/types/collectionPieceVersionFormTypes";
import { SinglePieceVersionFormState } from "@/types/singlePieceVersionFormTypes";

// Related Types

export type SourceOnPieceVersionsFormType = "single" | "collection" | "none";

// Sub-Types

export type ReferenceTypeAndReference = Pick<
  Prisma.ReferenceCreateInput,
  "type" | "reference"
>;

// More generic types

export type InputMethod =
  "none" | "text" | "decimal" | "numeric" | "tel" | "search" | "email" | "url";

export type KeyBase =
  | "fastestStructuralNotes"
  | "fastestStaccatoNotes"
  | "fastestOrnamentalNotes"
  | "fastestRepeatedNotes";

// Data in STATE

export type StateEntity = {
  rank: number;
  name: string;
  displayName: string;
  segment: string;
  path: string;
};
export type FeedFormStep = {
  rank: number;
  id: string;
  actionTypes: string[];
  title: string;
  isComplete: (state: FeedFormState) => boolean;
  Component?: FC;
};
export type SinglePieceVersionFormStep = {
  id: string;
  title: string;
  rank: number;
  isComplete: (state: SinglePieceVersionFormState) => boolean;
  Component?: FC<any>; // TODO precise type
  actionTypes: string[];
};
export type CollectionPieceVersionsFormStep = {
  id: string;
  title: string;
  rank: number;
  isComplete: (state: CollectionPieceVersionsFormState) => boolean;
  Component?: FC<any>; // TODO precise type
};
export type IsNewProp = {
  isNew?: boolean;
};
export type IsNewTrue = {
  isNew: true;
};
export type GoNextProp = {
  next?: boolean;
};
export type PersonState = {
  id: string;
  firstName: string;
  lastName: string;
  birthYear: number;
  deathYear: number | null;
} & IsNewProp;
export type OrganizationState = {
  id: string;
  name: string;
} & IsNewProp;
export type ContributionState =
  | ({
      id?: string;
      role: CONTRIBUTION_ROLE;
      personId: string;
    } & IsNewProp)
  | ({
      id?: string;
      role: CONTRIBUTION_ROLE;
      organizationId: string;
    } & IsNewProp);

export type MMSourceContributionsState = ContributionState[];

export type ContributionStateWithoutId =
  | {
      personId: string;
      role: CONTRIBUTION_ROLE;
    }
  | {
      organizationId: string;
      role: CONTRIBUTION_ROLE;
    };

export type CollectionState = WithRequiredId<
  Pick<Prisma.CollectionUncheckedCreateInput, "id" | "composerId" | "title">
> &
  IsNewProp & { pieceCount: number };

export type PieceState = WithRequiredId<
  Pick<
    Prisma.PieceUncheckedCreateInput,
    | "id"
    | "nickname"
    | "yearOfComposition"
    | "title"
    | "composerId"
    | "collectionId"
    | "collectionRank"
  >
> &
  IsNewProp;
export type PieceStateWithCollectionRank = PieceState & {
  collectionRank: number;
};

export type SectionState = WithRequiredId<
  Pick<
    Prisma.SectionUncheckedCreateInput,
    | "id"
    | "rank"
    | "metreNumerator"
    | "metreDenominator"
    | "isCommonTime"
    | "isCutTime"
    | "comment"
    | "commentForReview"
    | "fastestStructuralNotesPerBar"
    | "fastestBelCantoNotesPerBar"
    | "fastestStaccatoNotesPerBar"
    | "fastestRepeatedNotesPerBar"
    | "fastestOrnamentalNotesPerBar"
    | "tempoIndicationId"
  >
>;
export type SectionStateExtendedForMMForm = SectionState & {
  movement: Omit<MovementState, "sections">;
  mMSourceOnPieceVersion: { rank: number; pieceVersionId: string };
  pieceId: string;
  tempoIndication: TempoIndicationState | undefined;
};

export type MovementState = WithRequiredId<
  Pick<
    Prisma.MovementUncheckedCreateInput,
    "id" | "rank" | "key" | "isVariation"
  >
> & {
  sections: SectionState[];
};

export type TempoIndicationState = {
  id: string;
  text: string;
} & IsNewProp;

export type PieceVersionState = Pick<
  Prisma.PieceVersionUncheckedCreateInput,
  "category" | "pieceId"
> & {
  id: string;
  movements: MovementState[];
} & IsNewProp;

export type ReferenceState = Pick<
  Prisma.ReferenceUncheckedCreateInput,
  "type" | "reference"
> & {
  id?: string; // present when used in a review context
};
export type MMSourceDescriptionState = Pick<
  Prisma.MMSourceUncheckedCreateInput,
  "title" | "type" | "link" | "year" | "comment"
> & {
  id?: string;
  isYearEstimated: boolean;
  references: ReferenceState[];
  pieceVersions?: Pick<PieceVersionState, "id">[];
  permalink?: string; // present when used in a review context
} & IsNewProp &
  GoNextProp;

export type MMSourceOnPieceVersionsState = Pick<
  Prisma.MMSourcesOnPieceVersionsUncheckedCreateInput,
  "rank" | "pieceVersionId"
> &
  IsNewProp;

export type MetronomeMarkState =
  | (Pick<
      Prisma.MetronomeMarkUncheckedCreateInput,
      "sectionId" | "bpm" | "comment" | "beatUnit"
    > & {
      id?: string;
      pieceVersionId: string;
      noMM: false;
    })
  | (Pick<Prisma.MetronomeMarkUncheckedCreateInput, "sectionId"> & {
      id?: string;
      pieceVersionId: string;
      noMM: true;
    });

// Form INPUTS

export type OptionInput = {
  value: string;
  label: string;
};
export type OptionPersonInput = OptionInput & { person: PersonState };
export type OptionOrganizationInput = OptionInput & {
  organization: OrganizationState;
};
export type OptionInputTyped<T> = {
  value: T;
  label: string;
};

export type PersonInput = Pick<
  Prisma.PersonUncheckedCreateInput,
  "firstName" | "lastName" | "birthYear" | "deathYear"
> & {
  id?: string;
};
export type CollectionInput = Pick<
  Prisma.CollectionUncheckedCreateInput,
  "composerId" | "title"
> & {
  pieceCount?: number;
  id?: string;
};
export type CollectionTitleInput = Pick<
  Prisma.CollectionUncheckedCreateInput,
  "title"
> & {
  id?: string;
};
export type PieceInput = Pick<
  Prisma.PieceUncheckedCreateInput,
  "nickname" | "title" | "yearOfComposition"
> & {
  id?: string;
  composerId?: string;
};
export type SectionInput = Omit<
  Prisma.SectionCreateWithoutMovementInput,
  "tempoIndication" | "metronomeMarks" | "rank"
> & {
  tempoIndication: OptionInput;
};
export type MovementInput = {
  id?: string;
  key: OptionInputTyped<KEY>;
  isVariation?: boolean;
  sections: SectionInput[];
};
export type PieceVersionInput = {
  id?: string;
  category: OptionInputTyped<PIECE_CATEGORY>;
  movements: MovementInput[];
};
export type ReferenceInput = {
  id?: string;
  type: OptionInputTyped<REFERENCE_TYPE>;
  reference: string;
};

export type SourceDescriptionInput = Pick<
  Prisma.MMSourceUncheckedCreateInput,
  "link"
> & {
  id?: string;
  comment?: string;
  title?: string;
  year: number | null;
  isYearEstimated: boolean;
  /** Form-only flag: when true, year is null and isYearEstimated must be false. */
  noDate?: boolean;
  references: ReferenceInput[];
  type: OptionInputTyped<SOURCE_TYPE>;
};

export type ContributionInput = {
  role: OptionInputTyped<CONTRIBUTION_ROLE>;
} & (
  | {
      person: PersonInput;
    }
  | {
      organization: Pick<
        Prisma.OrganizationUncheckedCreateInput,
        "id" | "name"
      >;
    }
);

export type MetronomeMarkInput =
  | (Pick<
      Prisma.MetronomeMarkUncheckedCreateInput,
      "sectionId" | "bpm" | "comment"
    > & {
      id?: string;
      beatUnit: OptionInputTyped<NOTE_VALUE>;
      noMM: false;
    })
  | (Pick<Prisma.MetronomeMarkUncheckedCreateInput, "sectionId" | "comment"> & {
      id?: string;
      noMM: true;
    });

export type TempoCategoryOption = {
  id: string;
  name: string;
  rank: number;
  tempoIndicationCount: number;
  tempoIndicationIds: string[];
};

export type ExploreNoteType =
  | "any"
  | "structural"
  | "repeated"
  | "ornamental"
  | "staccato"
  | "belCanto";

export type ExploreMetreFilter = {
  numerator: number;
  denominator: number;
  isCommonTime?: boolean;
  isCutTime?: boolean;
};

export type ExploreContributorFilter = {
  id: string;
  type: "person" | "organization";
  label?: string;
};

export type ExploreSpeedFilter = {
  noteType: ExploreNoteType;
  minNps?: number | null;
  maxNps?: number | null;
};

export type SearchFormInput = {
  startYear?: number | null;
  endYear?: number | null;
  includeUndated?: boolean;
  tempoIndicationIds?: string[];
  tempoCategoryIds?: string[];
  composer?: OptionInput | null;
  pieceId?: string | null;
  collectionId?: string | null;
  pieceCategory?: PIECE_CATEGORY | null;
  contributors?: ExploreContributorFilter[];
  contributionRoles?: CONTRIBUTION_ROLE[];
  metres?: ExploreMetreFilter[];
  speedFilter?: ExploreSpeedFilter | null;
};

export type SearchFormState = {
  startYear: string;
  endYear: string;
  includeUndated?: boolean;
  tempoIndicationIds?: string[];
  tempoCategoryIds?: string[];
  composer?: OptionInput | null;
};

export function assertsIsPersistableFeedFormState(
  valueToTest: any,
): asserts valueToTest is PersistableFeedFormState {
  if (!(
    valueToTest &&
    typeof valueToTest === "object" &&
    "formInfo" in valueToTest &&
    typeof valueToTest["formInfo"] === "object" &&
    "mMSourceDescription" in valueToTest &&
    typeof valueToTest["mMSourceDescription"] === "object" &&
    "mMSourceContributions" in valueToTest &&
    Array.isArray(valueToTest.mMSourceContributions) &&
    valueToTest.mMSourceContributions.length > 0 &&
    "mMSourceOnPieceVersions" in valueToTest &&
    Array.isArray(valueToTest.mMSourceOnPieceVersions) &&
    valueToTest.mMSourceOnPieceVersions.length > 0 &&
    "metronomeMarks" in valueToTest &&
    Array.isArray(valueToTest.metronomeMarks) &&
    valueToTest.metronomeMarks.length > 0 &&
    "organizations" in valueToTest &&
    Array.isArray(valueToTest.organizations) &&
    "persons" in valueToTest &&
    Array.isArray(valueToTest.persons) &&
    "pieces" in valueToTest &&
    Array.isArray(valueToTest.pieces) &&
    "pieceVersions" in valueToTest &&
    Array.isArray(valueToTest.pieceVersions) &&
    "tempoIndications" in valueToTest &&
    Array.isArray(valueToTest.tempoIndications)
  )) {
    throw new Error(
      `Value does not appear to be a PersistableFeedFormState: ${JSON.stringify(valueToTest)}`,
    );
  }
}

type MetronomeMarkStateWithValue = MetronomeMarkState & { noMM: false };
export function assertsIsMetronomeMarkWithValue(
  valueToTest: any,
): asserts valueToTest is MetronomeMarkStateWithValue {
  if (!(
    valueToTest &&
    typeof valueToTest === "object" &&
    "sectionId" in valueToTest &&
    typeof valueToTest["sectionId"] === "string" &&
    "bpm" in valueToTest &&
    typeof valueToTest["bpm"] === "number" &&
    "beatUnit" in valueToTest &&
    typeof valueToTest["beatUnit"] === "string" &&
    "noMM" in valueToTest &&
    valueToTest["noMM"] === false
  )) {
    throw new Error(
      `Value does not appear to be a MetronomeMarkState with noMM === false: ${JSON.stringify(valueToTest)}`,
    );
  }
}

type PersistableContribution = Pick<
  Prisma.ContributionUncheckedCreateInput,
  "role"
> & {
  id?: string;
} & (
    | { personId: string; organizationId: null }
    | { personId: null; organizationId: string }
  );
export function assertsContributionHasPersonOrOrganization(
  valueToTest: any,
): asserts valueToTest is PersistableContribution {
  if (!(
    (valueToTest &&
      typeof valueToTest === "object" &&
      "role" in valueToTest &&
      typeof valueToTest["role"] === "string" &&
      "personId" in valueToTest &&
      typeof valueToTest["personId"] === "string" &&
      (("organizationId" in valueToTest &&
        valueToTest["organizationId"] == null) ||
        !("organizationId" in valueToTest))) ||
    (valueToTest &&
      typeof valueToTest === "object" &&
      "role" in valueToTest &&
      typeof valueToTest["role"] === "string" &&
      (("personId" in valueToTest && valueToTest["personId"] == null) ||
        !("personId" in valueToTest)) &&
      "organizationId" in valueToTest &&
      typeof valueToTest["organizationId"] === "string")
  )) {
    throw new Error(
      `Value does not appear to be a PersistableContribution: ${JSON.stringify(valueToTest)}`,
    );
  }
}

export type PiecePieceVersion = { pieceId: string; pieceVersionId: string };
