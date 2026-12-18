const mockFindUnique = jest.fn();
jest.mock("@/utils/server/db", () => ({
  db: { user: { findUnique: (...args: any[]) => mockFindUnique(...args) } },
}));

const mockVerifyJwt = jest.fn();
jest.mock("@/utils/server/jwt", () => ({
  verifyJwt: (...args: any[]) => mockVerifyJwt(...args),
}));

import isReqAuthorized from "@/utils/server/isReqAuthorized";

const req = (authorization?: string) =>
  ({ headers: { get: () => authorization ?? null } }) as any;

describe("isReqAuthorized", () => {
  beforeEach(() => jest.clearAllMocks());

  it("rejects a request without a valid token, without querying the DB", async () => {
    mockVerifyJwt.mockReturnValue(null);
    expect(await isReqAuthorized(req())).toBeNull();
    expect(await isReqAuthorized(req("Bearer bad"))).toBeNull();
    expect(mockFindUnique).not.toHaveBeenCalled();
  });

  it("rejects a valid token whose user no longer exists", async () => {
    mockVerifyJwt.mockReturnValue({ id: "u1", role: "ADMIN" });
    mockFindUnique.mockResolvedValue(null);
    expect(await isReqAuthorized(req("Bearer ok"))).toBeNull();
  });

  it("uses the DB role, not the token role", async () => {
    mockVerifyJwt.mockReturnValue({ id: "u1", role: "ADMIN" });
    mockFindUnique.mockResolvedValue({ id: "u1", role: "USER" });
    expect(await isReqAuthorized(req("Bearer ok"))).toBeNull();
    expect(await isReqAuthorized(req("Bearer ok"), ["USER"])).toEqual({
      id: "u1",
      role: "USER",
    });
  });

  it("accepts an EDITOR by default", async () => {
    mockVerifyJwt.mockReturnValue({ id: "u1" });
    mockFindUnique.mockResolvedValue({ id: "u1", role: "EDITOR" });
    expect(await isReqAuthorized(req("Bearer ok"))).toEqual({
      id: "u1",
      role: "EDITOR",
    });
  });
});
