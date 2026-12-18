import { verifyJwt } from "@/utils/server/jwt";
import { db } from "@/utils/server/db";
import { NextRequest } from "next/server";

const WRITE_ROLES = ["EDITOR", "REVIEWER", "ADMIN"];

// The role is read from the DB, not from the token: tokens live 30 days and would outlast a demotion or a deletion.
export default async function isReqAuthorized(
  req: NextRequest,
  roles: string[] = WRITE_ROLES,
) {
  // Use of "Bearer token" authentication scheme
  const authHeader = req.headers.get("Authorization");
  const accessToken = authHeader && authHeader.split(" ")[1];
  const userId = accessToken && verifyJwt(accessToken)?.id;
  if (!userId) return null;

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  return user?.role && roles.includes(user.role) ? user : null;
}
