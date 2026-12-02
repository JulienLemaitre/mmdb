import { NextResponse } from "next/server";
import { db } from "@/utils/server/db";
import type { TempoCategoryOption } from "@/types/formTypes";

export async function GET() {
  const categories = await db.tempoCategory.findMany({
    orderBy: {
      rank: "asc",
    },
    select: {
      id: true,
      name: true,
      rank: true,
      tempoIndications: {
        select: {
          tempoIndicationId: true,
        },
      },
    },
  });

  const payload: TempoCategoryOption[] = categories.map((category) => ({
    id: category.id,
    name: category.name,
    rank: category.rank,
    tempoIndicationCount: category.tempoIndications.length,
    tempoIndicationIds: category.tempoIndications.map(
      (link) => link.tempoIndicationId,
    ),
  }));

  return NextResponse.json(payload);
}
