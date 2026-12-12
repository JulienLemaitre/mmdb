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
import {
  hasActiveSpeedFilter,
  matchesMetreFilter,
  matchesSpeedFilter,
} from "@/features/explore/searchUtils";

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
    pieceId,
    collectionId,
    pieceCategory,
    contributors = [],
    contributionRoles = [],
    metres = [],
    speedFilter = null,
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
  const hasMetreFilter = Array.isArray(metres) && metres.length > 0;
  const hasContributorFilter =
    Array.isArray(contributors) && contributors.length > 0;
  const hasContributionRoleFilter =
    Array.isArray(contributionRoles) && contributionRoles.length > 0;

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

  const sectionWhere: Record<string, unknown> = {};
  if (hasTempoFilter) {
    sectionWhere.tempoIndication = tempoIndicationWhere;
  }
  if (hasMetreFilter) {
    sectionWhere.OR = metres.map((m) => ({
      metreNumerator: m.numerator,
      metreDenominator: m.denominator,
      ...(typeof m.isCommonTime === "boolean"
        ? { isCommonTime: m.isCommonTime }
        : {}),
      ...(typeof m.isCutTime === "boolean" ? { isCutTime: m.isCutTime } : {}),
    }));
  }

  const pieceWhere: Record<string, unknown> = {};
  if (composer) {
    pieceWhere.composer = { id: composer.value };
  }
  if (pieceId) {
    pieceWhere.id = pieceId;
  }
  if (collectionId) {
    pieceWhere.collectionId = collectionId;
  }

  const pieceVersionWhere: Record<string, unknown> = {};
  if (Object.keys(pieceWhere).length > 0) {
    pieceVersionWhere.piece = pieceWhere;
  }
  if (pieceCategory) {
    pieceVersionWhere.category = pieceCategory;
  }
  if (Object.keys(sectionWhere).length > 0) {
    pieceVersionWhere.movements = {
      some: {
        sections: {
          some: sectionWhere,
        },
      },
    };
  }

  const hasPieceVersionFilter = Object.keys(pieceVersionWhere).length > 0;

  let contributionsWhereClause: Record<string, unknown> = {};
  if (hasContributorFilter || hasContributionRoleFilter) {
    const personIds = contributors
      .filter((c) => c.type === "person")
      .map((c) => c.id);
    const organizationIds = contributors
      .filter((c) => c.type === "organization")
      .map((c) => c.id);

    const entityOrClauses: Record<string, unknown>[] = [];
    if (personIds.length > 0) {
      entityOrClauses.push({ personId: { in: personIds } });
    }
    if (organizationIds.length > 0) {
      entityOrClauses.push({ organizationId: { in: organizationIds } });
    }

    const contributionSome: Record<string, unknown> = {};
    if (entityOrClauses.length === 1) {
      Object.assign(contributionSome, entityOrClauses[0]);
    } else if (entityOrClauses.length > 1) {
      contributionSome.OR = entityOrClauses;
    }
    if (hasContributionRoleFilter) {
      contributionSome.role = { in: contributionRoles };
    }

    contributionsWhereClause = {
      contributions: {
        some: contributionSome,
      },
    };
  }

  const mMSources = await db.mMSource.findMany({
    where: {
      ...yearWhereClause,
      ...contributionsWhereClause,
      ...(hasPieceVersionFilter && {
        pieceVersions: {
          some: {
            pieceVersion: pieceVersionWhere,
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

  // Resolve effective tempo indication IDs if tempoCategoryIds were passed, for speedFilter post-filtering
  let effectiveTempoIdsForSpeedCheck: Set<string> | null = null;
  if (hasActiveSpeedFilter(speedFilter) && hasTempoFilter) {
    const matchingIds = new Set<string>(tempoIndicationIds);
    if (hasTempoCategoryIds) {
      const catIndications = await db.tempoCategoriesOnTempoIndications.findMany(
        {
          where: { tempoCategoryId: { in: tempoCategoryIds } },
          select: { tempoIndicationId: true },
        },
      );
      catIndications.forEach((row) => matchingIds.add(row.tempoIndicationId));
    }
    effectiveTempoIdsForSpeedCheck = matchingIds;
  }

  let mMSourcesWithMMsMapped = mMSources.map((mMSource) => ({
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

  if (hasActiveSpeedFilter(speedFilter)) {
    mMSourcesWithMMsMapped = mMSourcesWithMMsMapped.filter((mMSource) =>
      mMSource.pieceVersions.some((pvs) => {
        const pv = pvs.pieceVersion;
        if (composer && pv.piece.composer.id !== composer.value) return false;
        if (pieceId && pv.piece.id !== pieceId) return false;
        if (collectionId && pv.piece.collectionId !== collectionId) return false;
        if (pieceCategory && pv.category !== pieceCategory) return false;
        return pv.movements.some((mv) =>
          mv.sections.some((section) => {
            if (
              effectiveTempoIdsForSpeedCheck &&
              !effectiveTempoIdsForSpeedCheck.has(section.tempoIndicationId)
            ) {
              return false;
            }
            if (hasMetreFilter && !matchesMetreFilter(section, metres)) {
              return false;
            }
            return section.metronomeMarks.some((mm) =>
              matchesSpeedFilter(section, mm, speedFilter),
            );
          }),
        );
      }),
    );
  }

  return NextResponse.json({
    mMSources: mMSourcesWithMMsMapped,
    tempoIndicationList,
  });
}
