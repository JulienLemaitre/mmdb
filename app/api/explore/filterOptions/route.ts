import { NextResponse } from "next/server";
import { db } from "@/utils/server/db";
import { CONTRIBUTION_ROLE, PIECE_CATEGORY } from "@/prisma/client/enums";
import { hasMinimalRole } from "@/utils/server/hasMinimalRole";
import { userRole } from "@/utils/constants";
import {
  forbiddenResponse,
  unauthorizedResponse,
} from "@/utils/server/apiRouteResponse";
import { compareMetres } from "@/features/explore/searchUtils";

export type ExploreComposerOption = {
  id: string;
  firstName: string;
  lastName: string;
  birthYear: number;
  deathYear: number | null;
  pieceCount: number;
};

export type ExploreContributorOption = {
  id: string;
  type: "person" | "organization";
  label: string;
  firstName?: string;
  lastName?: string;
  roles: CONTRIBUTION_ROLE[];
  sourceCount: number;
};

export type ExploreMetreOption = {
  key: string;
  label: string;
  numerator: number;
  denominator: number;
  isCommonTime: boolean;
  isCutTime: boolean;
  sectionCount: number;
};

export type ExplorePieceCategoryOption = {
  category: PIECE_CATEGORY;
  count: number;
};

export type ExploreFilterOptionsResponse = {
  composers: ExploreComposerOption[];
  contributors: ExploreContributorOption[];
  metres: ExploreMetreOption[];
  pieceCategories: ExplorePieceCategoryOption[];
};

export function buildMetreKey(metre: {
  numerator: number;
  denominator: number;
  isCommonTime?: boolean;
  isCutTime?: boolean;
}): string {
  if (metre.isCommonTime) return "C";
  if (metre.isCutTime) return "CUT";
  return `${metre.numerator}/${metre.denominator}`;
}

export function buildMetreLabel(metre: {
  numerator: number;
  denominator: number;
  isCommonTime?: boolean;
  isCutTime?: boolean;
}): string {
  if (metre.isCommonTime) return `C (${metre.numerator}/${metre.denominator})`;
  if (metre.isCutTime) return `¢ (${metre.numerator}/${metre.denominator})`;
  return `${metre.numerator}/${metre.denominator}`;
}

const cleanLabel = (str: string) => str.replace(/\s+/g, " ").trim();

export async function GET() {
  try {
    const isAuthorized = await hasMinimalRole(userRole.USER);
    if (!isAuthorized) {
      return forbiddenResponse();
    }
  } catch (_e) {
    return unauthorizedResponse();
  }

  const [composersRaw, contributionsRaw, metresRaw, categoriesRaw] =
    await Promise.all([
      db.person.findMany({
        where: {
          compositions: {
            some: {},
          },
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          birthYear: true,
          deathYear: true,
          _count: {
            select: {
              compositions: true,
            },
          },
        },
      }),
      db.contribution.findMany({
        select: {
          mMSourceId: true,
          role: true,
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              birthYear: true,
              deathYear: true,
            },
          },
          organization: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
      db.section.groupBy({
        by: [
          "metreNumerator",
          "metreDenominator",
          "isCommonTime",
          "isCutTime",
        ],
        _count: {
          _all: true,
        },
      }),
      db.pieceVersion.groupBy({
        by: ["category"],
        _count: {
          _all: true,
        },
      }),
    ]);

  const composers: ExploreComposerOption[] = composersRaw
    .map((p) => ({
      id: p.id,
      firstName: cleanLabel(p.firstName),
      lastName: cleanLabel(p.lastName).replace(/,\s*$/, ""),
      birthYear: p.birthYear,
      deathYear: p.deathYear,
      pieceCount: p._count.compositions,
    }))
    .sort((a, b) => {
      const lastCmp = a.lastName.localeCompare(b.lastName, undefined, {
        sensitivity: "base",
      });
      if (lastCmp !== 0) return lastCmp;
      return a.firstName.localeCompare(b.firstName, undefined, {
        sensitivity: "base",
      });
    });

  // Aggregate contributors (person or organization) with distinct roles and source count
  const contributorMap = new Map<
    string,
    {
      id: string;
      type: "person" | "organization";
      label: string;
      firstName?: string;
      lastName?: string;
      sortLast: string;
      sortFirst: string;
      roles: Set<CONTRIBUTION_ROLE>;
      sourceIds: Set<string>;
    }
  >();

  for (const contrib of contributionsRaw) {
    if (contrib.person) {
      const key = `person:${contrib.person.id}`;
      const existing = contributorMap.get(key);
      if (existing) {
        existing.roles.add(contrib.role);
        existing.sourceIds.add(contrib.mMSourceId);
      } else {
        const firstName = cleanLabel(contrib.person.firstName);
        const lastName = cleanLabel(contrib.person.lastName).replace(/,\s*$/, "");
        contributorMap.set(key, {
          id: contrib.person.id,
          type: "person",
          label: cleanLabel(`${firstName} ${lastName}`),
          firstName,
          lastName,
          sortLast: lastName,
          sortFirst: firstName,
          roles: new Set([contrib.role]),
          sourceIds: new Set([contrib.mMSourceId]),
        });
      }
    } else if (contrib.organization) {
      const key = `organization:${contrib.organization.id}`;
      const existing = contributorMap.get(key);
      if (existing) {
        existing.roles.add(contrib.role);
        existing.sourceIds.add(contrib.mMSourceId);
      } else {
        const name = cleanLabel(contrib.organization.name);
        contributorMap.set(key, {
          id: contrib.organization.id,
          type: "organization",
          label: name,
          sortLast: name,
          sortFirst: "",
          roles: new Set([contrib.role]),
          sourceIds: new Set([contrib.mMSourceId]),
        });
      }
    }
  }

  const contributors: ExploreContributorOption[] = Array.from(
    contributorMap.values(),
  )
    .sort((a, b) => {
      const lastCmp = a.sortLast.localeCompare(b.sortLast, undefined, {
        sensitivity: "base",
      });
      if (lastCmp !== 0) return lastCmp;
      return a.sortFirst.localeCompare(b.sortFirst, undefined, {
        sensitivity: "base",
      });
    })
    .map((entry) => ({
      id: entry.id,
      type: entry.type,
      label: entry.label,
      ...(entry.type === "person"
        ? { firstName: entry.firstName, lastName: entry.lastName }
        : {}),
      roles: Array.from(entry.roles),
      sourceCount: entry.sourceIds.size,
    }));

  const metres: ExploreMetreOption[] = metresRaw
    .map((m) => ({
      key: buildMetreKey({
        numerator: m.metreNumerator,
        denominator: m.metreDenominator,
        isCommonTime: m.isCommonTime,
        isCutTime: m.isCutTime,
      }),
      label: buildMetreLabel({
        numerator: m.metreNumerator,
        denominator: m.metreDenominator,
        isCommonTime: m.isCommonTime,
        isCutTime: m.isCutTime,
      }),
      numerator: m.metreNumerator,
      denominator: m.metreDenominator,
      isCommonTime: m.isCommonTime,
      isCutTime: m.isCutTime,
      sectionCount: m._count._all,
    }))
    .sort(compareMetres);

  const pieceCategories: ExplorePieceCategoryOption[] = categoriesRaw
    .map((c) => ({
      category: c.category,
      count: c._count._all,
    }))
    .sort((a, b) => b.count - a.count);

  const response: ExploreFilterOptionsResponse = {
    composers,
    contributors,
    metres,
    pieceCategories,
  };

  return NextResponse.json(response);
}
