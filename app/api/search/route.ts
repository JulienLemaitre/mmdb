import { NextRequest, NextResponse } from "next/server";
import { db } from "@/utils/server/db";
import { SearchFormInput } from "@/types/formTypes";
import { hasMinimalRole } from "@/utils/server/hasMinimalRole";
import { userRole } from "@/utils/constants";
import {
  forbiddenResponse,
  unauthorizedResponse,
} from "@/utils/server/apiRouteResponse";
import { prodLog } from "@/utils/debugLogger";
import { MMSourceFull } from "@/types/dbTypes";
import { getTempoIndicationIdListFromPieceVersionList } from "@/features/pieceVersion/utils/getTempoIndicationIdListFromPieceVersionList";
import {
  mMSourceInclude,
  tempoIndicationSelect,
} from "@/types/prismaSelections";

export async function POST(req: NextRequest) {
  try {
    const isAuthorized = await hasMinimalRole(userRole.EDITOR);

    if (!isAuthorized) {
      return forbiddenResponse();
    }
  } catch (_e) {
    return unauthorizedResponse();
  }

  const body = await req.json();
  prodLog.info(`[POST search] body :`, body);
  const {
    startYear,
    endYear,
    includeUndated,
    tempoIndicationIds = [],
    tempoCategoryIds = [],
    composer,
  } = body as SearchFormInput;

  const parsedStartYear =
    typeof startYear === "number" && !Number.isNaN(startYear)
      ? startYear
      : null;
  const parsedEndYear =
    typeof endYear === "number" && !Number.isNaN(endYear) ? endYear : null;
  const hasYearRange = parsedStartYear !== null || parsedEndYear !== null;

  const yearRangeFilter = {
    ...(parsedStartYear !== null ? { gte: parsedStartYear } : {}),
    ...(parsedEndYear !== null ? { lte: parsedEndYear } : {}),
  };

  let yearWhereClause: Record<string, unknown> = {};
  if (hasYearRange) {
    if (includeUndated === true) {
      yearWhereClause = {
        OR: [{ year: yearRangeFilter }, { year: null }],
      };
    } else {
      yearWhereClause = {
        year: yearRangeFilter,
      };
    }
  } else if (includeUndated === false) {
    yearWhereClause = {
      year: { not: null },
    };
  }

  const hasTempoIndicationIds = tempoIndicationIds.length > 0;
  const hasTempoCategoryIds = tempoCategoryIds.length > 0;
  const hasTempoFilter = hasTempoIndicationIds || hasTempoCategoryIds;

  const tempoIndicationWhere =
    hasTempoIndicationIds && hasTempoCategoryIds
      ? {
          OR: [
            { id: { in: tempoIndicationIds } },
            {
              tempoCategories: {
                some: { tempoCategoryId: { in: tempoCategoryIds } },
              },
            },
          ],
        }
      : hasTempoIndicationIds
        ? { id: { in: tempoIndicationIds } }
        : {
            tempoCategories: {
              some: { tempoCategoryId: { in: tempoCategoryIds } },
            },
          };

  const mMSources = await db.mMSource.findMany({
    where: {
      ...yearWhereClause,
      ...((hasTempoFilter || composer) && {
        pieceVersions: {
          some: {
            pieceVersion: {
              ...(composer
                ? { piece: { composer: { id: composer.value } } }
                : {}),
              ...(hasTempoFilter
                ? {
                    movements: {
                      some: {
                        sections: {
                          some: {
                            tempoIndication: tempoIndicationWhere,
                          },
                        },
                      },
                    },
                  }
                : {}),
            },
          },
        },
      }),
    },
    include: mMSourceInclude,
    orderBy: {
      createdAt: "desc",
    },
  });

  const tempoIndicationIdList = getTempoIndicationIdListFromPieceVersionList(
    mMSources.flatMap((mMSource) =>
      mMSource.pieceVersions.map((pvs) => pvs.pieceVersion),
    ),
  );

  const tempoIndicationList = await db.tempoIndication.findMany({
    where: {
      id: { in: tempoIndicationIdList },
    },
    select: tempoIndicationSelect,
  });

  const mMSourcesWithMMsMapped = mMSources.map((mMSource) => ({
    ...mMSource,
    pieceVersions: mMSource.pieceVersions.map((pvs) => ({
      ...pvs,
      pieceVersion: {
        ...pvs.pieceVersion,
        movements: pvs.pieceVersion.movements.map((mv) => ({
          ...mv,
          sections: mv.sections.map((section) => ({
            ...section,
            metronomeMarks: mMSource.metronomeMarks.filter(
              (mm) => mm.sectionId === section.id,
            ),
          })),
        })),
      },
    })),
  })) satisfies MMSourceFull[];

  return NextResponse.json({
    mMSources: mMSourcesWithMMsMapped,
    tempoIndicationList,
  });
}
