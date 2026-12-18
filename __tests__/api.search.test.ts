export {};

jest.mock("next/server", () => ({
  NextResponse: {
    json: (obj: unknown, init?: { status?: number }) => ({
      ok: !init || !init.status || init.status < 400,
      status: init?.status ?? 200,
      json: async () => obj,
    }),
  },
}));

const mockHasMinimalRole = jest.fn();
jest.mock("@/utils/server/hasMinimalRole", () => ({
  hasMinimalRole: (...args: unknown[]) => mockHasMinimalRole(...args),
}));

const mockMMSourceFindMany = jest.fn();
const mockTempoIndicationFindMany = jest.fn();
const mockTempoCategoryFindMany = jest.fn();
const mockTempoCategoriesOnTempoIndicationsFindMany = jest.fn();
jest.mock("@/utils/server/db", () => ({
  db: {
    mMSource: {
      findMany: (...args: unknown[]) => mockMMSourceFindMany(...args),
    },
    tempoIndication: {
      findMany: (...args: unknown[]) => mockTempoIndicationFindMany(...args),
    },
    tempoCategory: {
      findMany: (...args: unknown[]) => mockTempoCategoryFindMany(...args),
    },
    tempoCategoriesOnTempoIndications: {
      findMany: (...args: unknown[]) =>
        mockTempoCategoriesOnTempoIndicationsFindMany(...args),
    },
  },
}));

jest.mock("@/utils/debugLogger", () => ({
  prodLog: {
    info: jest.fn(),
  },
}));

const { POST: postSearch } = require("../app/api/search/route");
const {
  GET: getPublicTempoCategories,
} = require("../app/api/getAll/tempoCategories/route");

describe("POST /api/search", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasMinimalRole.mockResolvedValue(true);
    mockMMSourceFindMany.mockResolvedValue([]);
    mockTempoIndicationFindMany.mockResolvedValue([]);
  });

  it("returns 403 when user lacks minimal role and 401 on auth error", async () => {
    mockHasMinimalRole.mockResolvedValueOnce(false);
    const res403 = await postSearch({ json: async () => ({}) });
    expect(res403.status).toBe(403);

    mockHasMinimalRole.mockRejectedValueOnce(new Error("no session"));
    const res401 = await postSearch({ json: async () => ({}) });
    expect(res401.status).toBe(401);
  });

  it("keeps backward compatibility for year range only (excludes undated)", async () => {
    const res = await postSearch({
      json: async () => ({ startYear: 1850, endYear: 1920 }),
    });
    expect(res.status).toBe(200);
    expect(mockMMSourceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          year: { gte: 1850, lte: 1920 },
        },
      }),
    );
  });

  it("includes undated sources alongside a year range when includeUndated is true", async () => {
    await postSearch({
      json: async () => ({
        startYear: 1850,
        endYear: 1920,
        includeUndated: true,
      }),
    });

    expect(mockMMSourceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ year: { gte: 1850, lte: 1920 } }, { year: null }],
        },
      }),
    );
  });

  it("supports open-ended searches with no years (with and without undated)", async () => {
    await postSearch({
      json: async () => ({ includeUndated: true }),
    });
    expect(mockMMSourceFindMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {},
      }),
    );

    await postSearch({
      json: async () => ({ includeUndated: false }),
    });
    expect(mockMMSourceFindMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          year: { not: null },
        },
      }),
    );
  });

  it("supports single-bound year filter with undated sources", async () => {
    await postSearch({
      json: async () => ({ startYear: 1800, includeUndated: true }),
    });
    expect(mockMMSourceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ year: { gte: 1800 } }, { year: null }],
        },
      }),
    );
  });

  it("filters by tempoCategoryIds across all linked tempo indications", async () => {
    await postSearch({
      json: async () => ({
        startYear: 1850,
        endYear: 1920,
        tempoCategoryIds: ["cat-1", "cat-2"],
      }),
    });

    expect(mockMMSourceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          year: { gte: 1850, lte: 1920 },
          pieceVersions: {
            some: {
              pieceVersion: {
                movements: {
                  some: {
                    sections: {
                      some: {
                        tempoIndication: {
                          tempoCategories: {
                            some: {
                              tempoCategoryId: { in: ["cat-1", "cat-2"] },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    );
  });

  it("filters by exact tempoIndicationIds and composer", async () => {
    await postSearch({
      json: async () => ({
        tempoIndicationIds: ["ti-1"],
        composer: { value: "comp-1", label: "Beethoven" },
      }),
    });

    expect(mockMMSourceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          pieceVersions: {
            some: {
              pieceVersion: {
                piece: { composer: { id: "comp-1" } },
                movements: {
                  some: {
                    sections: {
                      some: {
                        tempoIndication: {
                          id: { in: ["ti-1"] },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    );
  });

  it("filters by pieceId, collectionId, pieceCategory, metres, and contributors with roles", async () => {
    await postSearch({
      json: async () => ({
        composer: { value: "comp-1", label: "Mozart" },
        pieceId: "piece-k298",
        pieceCategory: "CHAMBER_INSTRUMENTAL",
        metres: [{ numerator: 6, denominator: 8 }],
        contributors: [
          { id: "p-czerny", type: "person" },
          { id: "org-peters", type: "organization" },
        ],
        contributionRoles: ["MM_PROVIDER", "EDITOR"],
      }),
    });

    expect(mockMMSourceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          contributions: {
            some: {
              OR: [
                { personId: { in: ["p-czerny"] } },
                { organizationId: { in: ["org-peters"] } },
              ],
              role: { in: ["MM_PROVIDER", "EDITOR"] },
            },
          },
          pieceVersions: {
            some: {
              pieceVersion: {
                piece: {
                  composer: { id: "comp-1" },
                  id: "piece-k298",
                },
                category: "CHAMBER_INSTRUMENTAL",
                movements: {
                  some: {
                    sections: {
                      some: {
                        OR: [{ metreNumerator: 6, metreDenominator: 8 }],
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    );
  });

  it("post-filters sources by computed notes-per-second speedFilter", async () => {
    // Section: 4/4, 16 structural notes/bar.
    // Source fast: QUARTER = 120 -> 2 beats/s -> 0.5 bars/s -> 8 n/s
    // Source faster: QUARTER = 210 -> 3.5 beats/s -> 0.875 bars/s -> 14 n/s
    const makeSource = (id: string, bpm: number) => ({
      id,
      year: 1840,
      metronomeMarks: [{ id: `mm-${id}`, sectionId: `sec-${id}`, beatUnit: "QUARTER", bpm }],
      pieceVersions: [
        {
          pieceVersion: {
            id: `pv-${id}`,
            category: "KEYBOARD",
            piece: {
              id: "piece-1",
              collectionId: null,
              composer: { id: "comp-1" },
            },
            movements: [
              {
                id: `mv-${id}`,
                rank: 1,
                sections: [
                  {
                    id: `sec-${id}`,
                    rank: 1,
                    tempoIndicationId: "ti-1",
                    metreNumerator: 4,
                    metreDenominator: 4,
                    isCommonTime: false,
                    isCutTime: false,
                    fastestStructuralNotesPerBar: 16,
                    fastestBelCantoNotesPerBar: null,
                    fastestRepeatedNotesPerBar: null,
                    fastestStaccatoNotesPerBar: null,
                    fastestOrnamentalNotesPerBar: null,
                  },
                ],
              },
            ],
          },
        },
      ],
    });

    mockMMSourceFindMany.mockResolvedValueOnce([
      makeSource("src-8nps", 120),
      makeSource("src-14nps", 210),
    ]);

    const res = await postSearch({
      json: async () => ({
        speedFilter: { noteType: "structural", minNps: 12 },
      }),
    });

    const data = await res.json();
    expect(data.mMSources).toHaveLength(1);
    expect(data.mMSources[0].id).toBe("src-14nps");
  });

  it("never exposes the creator's email or passwordHash", async () => {
    const fullUserRow = {
      id: "user-1",
      name: "Alice",
      email: "alice@example.com",
      passwordHash: "$2b$10$hash",
      role: "EDITOR",
    };
    // Simulates Prisma applying the `creator` selection of the query.
    mockMMSourceFindMany.mockImplementationOnce(async ({ include }) => {
      const select = include.creator?.select;
      const creator = select
        ? Object.fromEntries(
            Object.keys(select).map((key) => [key, fullUserRow[key]]),
          )
        : fullUserRow;
      return [{ id: "src-1", creator, pieceVersions: [], metronomeMarks: [] }];
    });

    const res = await postSearch({ json: async () => ({}) });
    const data = await res.json();

    expect(data.mMSources[0].creator).toEqual({ id: "user-1", name: "Alice" });
    const payload = JSON.stringify(data);
    expect(payload).not.toContain('"passwordHash"');
    expect(payload).not.toContain('"email"');
  });
});

describe("GET /api/getAll/tempoCategories", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns tempo categories ordered by rank with indication counts and ids", async () => {
    mockTempoCategoryFindMany.mockResolvedValueOnce([
      {
        id: "cat-1",
        name: "Very Slow",
        rank: 1,
        tempoIndications: [
          { tempoIndicationId: "ti-1" },
          { tempoIndicationId: "ti-2" },
        ],
      },
      {
        id: "cat-2",
        name: "Fast",
        rank: 5,
        tempoIndications: [],
      },
    ]);

    const res = await getPublicTempoCategories();
    expect(res.status).toBe(200);
    expect(mockTempoCategoryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { rank: "asc" },
      }),
    );
    expect(await res.json()).toEqual([
      {
        id: "cat-1",
        name: "Very Slow",
        rank: 1,
        tempoIndicationCount: 2,
        tempoIndicationIds: ["ti-1", "ti-2"],
      },
      {
        id: "cat-2",
        name: "Fast",
        rank: 5,
        tempoIndicationCount: 0,
        tempoIndicationIds: [],
      },
    ]);
  });
});
