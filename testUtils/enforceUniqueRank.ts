// Structural jest.Mock subset: this file is outside the test globs where ESLint knows `jest`
type MockFn = {
  getMockImplementation(): ((...args: any[]) => any) | undefined;
  mockImplementation(fn: (...args: any[]) => any): unknown;
};

type MockRankedDelegate = {
  create: MockFn;
  update: MockFn;
};

/**
 * Makes an in-memory Prisma delegate mock enforce the unique (scope, rank) constraint
 * of a ranked model, like PostgreSQL does.
 *
 * `getRows` must return the current rows of the model (read on each call, since mocks
 * may reassign the store array).
 */
export function enforceUniqueRank(
  delegate: MockRankedDelegate,
  getRows: () => any[],
  scopeField: "pieceVersionId" | "movementId",
) {
  const assertRankIsFree = (id: string, scopeValue: string, rank: number) => {
    const conflict = getRows().find(
      (r) => r.id !== id && r[scopeField] === scopeValue && r.rank === rank,
    );
    if (conflict) {
      throw new Error(
        `Unique constraint failed on the fields: (${scopeField}, rank). Conflict on rank: ${rank}`,
      );
    }
  };
  const defaultCreate = delegate.create.getMockImplementation()!;
  const defaultUpdate = delegate.update.getMockImplementation()!;
  delegate.create.mockImplementation(async (args: any) => {
    assertRankIsFree(args.data.id, args.data[scopeField], args.data.rank);
    return defaultCreate(args);
  });
  delegate.update.mockImplementation(async (args: any) => {
    if (typeof args.data.rank === "number") {
      const row = getRows().find((r) => r.id === args.where.id);
      assertRankIsFree(args.where.id, row?.[scopeField], args.data.rank);
    }
    return defaultUpdate(args);
  });
}
