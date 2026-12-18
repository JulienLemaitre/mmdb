import { db } from "@/utils/server/db";
import isReqAuthorized from "@/utils/server/isReqAuthorized";
import { NextRequest } from "next/server";

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const caller = await isReqAuthorized(req, [
    "USER",
    "EDITOR",
    "REVIEWER",
    "ADMIN",
  ]);
  if (!caller) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
  }
  if (caller.id !== params.id && caller.role !== "ADMIN") {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
    });
  }

  const userInfos = await db.user.findFirst({
    where: { id: params.id },
    omit: { passwordHash: true },
  });
  return new Response(JSON.stringify(userInfos));
}
