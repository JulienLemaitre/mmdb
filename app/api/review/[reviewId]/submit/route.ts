import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth/options";
import { db } from "@/utils/server/db";
import {
  AUDIT_ENTITY_TYPE,
  OPERATION,
  Prisma,
  REVIEW_STATE,
  REVIEWED_ENTITY_TYPE,
} from "@/prisma/client";
import { FeedFormState } from "@/types/feedFormTypes";
import { assertsIsPersistableFeedFormState } from "@/types/formTypes";
import { getReviewBaseline } from "@/utils/server/getReviewBaseline";
import { extendBaselineByExistence } from "@/utils/server/extendBaselineByExistence";
import { normalizeFeedFormStateForPersistence } from "@/utils/server/normalizeFeedFormStateForPersistence";
import { computeChangedFieldPaths } from "@/features/review/reviewDiff";
import { forkModifiedSharedPieceVersions } from "@/utils/server/forkModifiedSharedPieceVersions";
import { composeAuditEntries } from "@/features/review/utils/auditCompose";
import { computeMMSourceDerivedData } from "@/utils/server/computeMMSourceDerivedData";
import { applySourceFeedFormChanges } from "@/utils/server/applySourceFeedFormChanges";
import { fetchAPI } from "@/utils/fetchAPI";
import { debug, prodLog } from "@/utils/debugLogger";
import { deduplicateNewTempoIndications } from "@/utils/server/deduplicateNewTempoIndications";
import { deduplicateNewPersonsAndOrganizations } from "@/utils/server/deduplicateNewPersonsAndOrganizations";

// POST /api/review/[reviewId]/submit
// Body: { feedFormState: FeedFormState, overallComment?: string | null }
export async function POST(
  req: Request,
  { params }: { params: Promise<{ reviewId: string }> },
) {
  // 1. Session & role checks
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json(
      { error: "[review submit] Unauthorized" },
      { status: 401 },
    );
  }

  const userId = session.user.id;
  const role = session.user.role;
  if (!role || !["REVIEWER", "ADMIN"].includes(role)) {
    return NextResponse.json(
      { error: "[review submit] Forbidden: reviewer or admin role required" },
      { status: 403 },
    );
  }

  const { reviewId } = await params;

  // 2. Parse JSON body & extract payload
  let body: any;
  try {
    body = await req.json();
  } catch {
    debug.error("[review submit] Invalid JSON body");
    return NextResponse.json(
      { error: "[review submit] Invalid JSON body" },
      { status: 400 },
    );
  }

  const submittedState = (body?.feedFormState || body?.state) as FeedFormState;
  const overallComment =
    body?.overallComment !== undefined ? body.overallComment : null;

  if (!submittedState) {
    return NextResponse.json(
      { error: "[review submit] Missing feedFormState in request body" },
      { status: 400 },
    );
  }

  // 3. Verify review ownership & IN_REVIEW state
  const review = await db.review.findUnique({
    where: { id: reviewId },
    select: { id: true, state: true, creatorId: true, mMSourceId: true },
  });

  if (!review) {
    return NextResponse.json(
      { error: "[review submit] Review not found" },
      { status: 404 },
    );
  }

  if (review.creatorId !== userId) {
    return NextResponse.json(
      {
        error:
          "[review submit] Forbidden: You are not the owner of this review",
      },
      { status: 403 },
    );
  }

  if (review.state !== REVIEW_STATE.IN_REVIEW) {
    return NextResponse.json(
      {
        error: `[review submit] Review is not IN_REVIEW (current: ${review.state})`,
      },
      { status: 400 },
    );
  }

  // 4. Mandatory fields check (similar to app/api/feedForm/route.ts)
  const mandatoryFields = [
    "mMSourceDescription",
    "mMSourceContributions",
    "mMSourceOnPieceVersions",
    "metronomeMarks",
  ] as const;

  const missingMandatoryFields = mandatoryFields.filter(
    (field) =>
      !submittedState[field] ||
      (Array.isArray(submittedState[field]) &&
        (submittedState[field] as any).length === 0),
  );

  if (missingMandatoryFields.length > 0) {
    return NextResponse.json(
      {
        error: `[review submit] Missing mandatory fields: ${missingMandatoryFields.join(", ")}`,
      },
      { status: 400 },
    );
  }

  // 5. Structure validation (assertsIsPersistableFeedFormState)
  try {
    assertsIsPersistableFeedFormState(submittedState);
  } catch (err: any) {
    return NextResponse.json(
      { error: `[review submit] Invalid feedFormState: ${err.message}` },
      { status: 400 },
    );
  }

  // 6. Resolve new tempo indications that already exist in the database
  let stateForPersistence: FeedFormState;
  try {
    stateForPersistence = await deduplicateNewTempoIndications(submittedState);
  } catch (err: any) {
    debug.error(
      `[review submit] Tempo indication resolution error: ${err.message}`,
    );
    return NextResponse.json(
      {
        error: `[review submit] Tempo indication resolution error: ${err.message}`,
      },
      { status: 500 },
    );
  }

  // Resolve new people and organizations that already exist in the database.
  try {
    stateForPersistence =
      await deduplicateNewPersonsAndOrganizations(stateForPersistence);
  } catch (err: any) {
    debug.error(
      `[review submit] Person and organization resolution error: ${err.message}`,
    );
    return NextResponse.json(
      {
        error: `[review submit] Person and organization resolution error: ${err.message}`,
      },
      { status: 500 },
    );
  }

  // 7. Baseline loading & extension by existence
  let baseline: FeedFormState;
  let globallyReviewed: any;
  try {
    const reviewBaseline = await getReviewBaseline(reviewId, {
      requireOwner: true,
    });
    baseline = reviewBaseline.baseline;
    globallyReviewed = reviewBaseline.globallyReviewed;
    baseline = await extendBaselineByExistence(baseline, stateForPersistence);
  } catch (err: any) {
    debug.error(
      `[review submit] Failed to load review baseline: ${err.message}`,
    );
    return NextResponse.json(
      {
        error: err.message || "[review submit] Failed to load review baseline",
      },
      { status: 500 },
    );
  }

  // 8. Normalization of submitted state for persistence
  let normalizedState: FeedFormState;
  try {
    normalizedState = normalizeFeedFormStateForPersistence(stateForPersistence);
  } catch (err: any) {
    debug.error(`[review submit] Normalization error: ${err.message}`);
    return NextResponse.json(
      { error: `[review submit] Normalization error: ${err.message}` },
      { status: 400 },
    );
  }

  // 9. Pre-transaction diff, audit and log email
  const preDiff = computeChangedFieldPaths(baseline, normalizedState);
  const preAudit = composeAuditEntries(reviewId, baseline, normalizedState);

  const preLogSummary = {
    reviewId,
    submittedState,
    normalizedState,
    baseline,
    globallyReviewed,
    overallComment,
    changedFieldPaths: preDiff,
    auditEntries: preAudit,
    changedCount: preDiff.length,
    entitiesTouched: Object.fromEntries(
      Array.from(new Set(preDiff.map((d) => d.entityType))).map((et) => [
        et,
        new Set(
          preDiff
            .filter((d) => d.entityType === et)
            .map((d) => d.entityId ?? "__source__"),
        ).size,
      ]),
    ),
  };

  await fetchAPI(
    "/sendEmail",
    {
      serverSide: true,
      body: {
        type: "Review submit",
        ...preLogSummary,
      },
    },
    session.user.accessToken,
  )
    .then((result) => {
      if (result.error) {
        console.error(
          `[api/review/${reviewId}/submit] data sendEmail ERROR :`,
          result.error,
        );
      } else {
        console.log(
          `[api/review/${reviewId}/submit] data sendEmail result :`,
          result,
        );
      }
    })
    .catch((err) =>
      console.error(
        `[api/review/${reviewId}/submit] data sendEmail ERROR :`,
        err?.status,
        err?.message,
      ),
    );

  // 10. Execute transaction
  const txDebug: any = {};
  try {
    let finalAuditEntries: any[] = [];
    let finalChangedFieldPaths: any[] = [];
    let finalForkResult: any = null;

    await db.$transaction(
      async (tx) => {
        // --- Step A: Fork modified shared PieceVersions ---
        finalForkResult = await forkModifiedSharedPieceVersions(tx, {
          mMSourceId: review.mMSourceId,
          baseline,
          state: normalizedState,
        });

        const finalState = finalForkResult.state;
        const protectedEntityIds = finalForkResult.protectedEntityIds;

        // --- Step B: Recalculate diff, audit & derived data on remapped state ---
        finalChangedFieldPaths = computeChangedFieldPaths(baseline, finalState);
        finalAuditEntries = composeAuditEntries(
          reviewId,
          baseline,
          finalState,
          protectedEntityIds,
        );
        const derived = computeMMSourceDerivedData(finalState);

        // --- Step C: Persist deletions, referentials, musical tree and source children ---
        const srcDesc = finalState.mMSourceDescription;
        await applySourceFeedFormChanges(tx, {
          mMSourceId: review.mMSourceId,
          userId,
          baseline,
          finalState,
          protectedEntityIds,
          changedFieldPaths: finalChangedFieldPaths,
          mMSourceData: {
            title: srcDesc?.title ?? null,
            type: srcDesc?.type ?? null,
            link: srcDesc?.link ?? "",
            permalink: derived.permalink || "",
            year: srcDesc?.year ?? null,
            isYearEstimated: srcDesc?.isYearEstimated ?? false,
            comment: srcDesc?.comment ?? null,
            sectionCount: derived.sectionCount,
          },
          txDebug,
        });

        // ==========================================
        // Phase 4 — Traceability and Closure
        // ==========================================

        // AuditLog entries
        if (finalAuditEntries.length > 0) {
          txDebug.auditLogs = await tx.auditLog.createMany({
            data: finalAuditEntries.map((entry) => ({
              reviewId: entry.reviewId,
              entityType: entry.entityType as AUDIT_ENTITY_TYPE,
              entityId: entry.entityId,
              operation: entry.operation as OPERATION,
              before: (entry.before as any) ?? Prisma.DbNull,
              after: (entry.after as any) ?? Prisma.DbNull,
              authorId: userId,
            })),
          });
        }

        // ReviewedEntity entries
        const reviewedEntityPayloads = new Map<
          string,
          { type: REVIEWED_ENTITY_TYPE; id: string }
        >();

        const addReviewedEntity = (
          type: REVIEWED_ENTITY_TYPE,
          id: string | undefined | null,
          alreadyReviewedIds: string[] | undefined | null,
        ) => {
          if (!id) return;
          const key = `${type}:${id}`;
          if (reviewedEntityPayloads.has(key)) return;
          if (alreadyReviewedIds?.includes(id)) return;
          reviewedEntityPayloads.set(key, { type, id });
        };

        finalState.persons?.forEach((p) =>
          addReviewedEntity(
            REVIEWED_ENTITY_TYPE.PERSON,
            p.id,
            globallyReviewed?.personIds,
          ),
        );
        finalState.organizations?.forEach((o) =>
          addReviewedEntity(
            REVIEWED_ENTITY_TYPE.ORGANIZATION,
            o.id,
            globallyReviewed?.organizationIds,
          ),
        );
        finalState.collections?.forEach((c) =>
          addReviewedEntity(
            REVIEWED_ENTITY_TYPE.COLLECTION,
            c.id,
            globallyReviewed?.collectionIds,
          ),
        );
        finalState.pieces?.forEach((p) =>
          addReviewedEntity(
            REVIEWED_ENTITY_TYPE.PIECE,
            p.id,
            globallyReviewed?.pieceIds,
          ),
        );
        finalState.pieceVersions?.forEach((pv) =>
          addReviewedEntity(
            REVIEWED_ENTITY_TYPE.PIECE_VERSION,
            pv.id,
            globallyReviewed?.pieceVersionIds,
          ),
        );

        for (const item of reviewedEntityPayloads.values()) {
          if (!txDebug.upsertedReviewedEntities)
            txDebug.upsertedReviewedEntities = [];
          txDebug.upsertedReviewedEntities.push(
            await tx.reviewedEntity.upsert({
              where: {
                entityType_entityId: {
                  entityType: item.type,
                  entityId: item.id,
                },
              },
              update: {
                reviewedAt: new Date(),
                reviewedById: userId,
                reviewId: reviewId,
              },
              create: {
                entityType: item.type,
                entityId: item.id,
                reviewedById: userId,
                reviewId: reviewId,
              },
            }),
          );
        }

        // Finalize Review & MMSource states
        const now = new Date();
        txDebug.finalReviewUpdate = await tx.review.update({
          where: { id: reviewId },
          data: {
            state: REVIEW_STATE.APPROVED,
            endedAt: now,
            overallComment: overallComment || null,
          },
        });

        txDebug.finalMMSourceUpdate = await tx.mMSource.update({
          where: { id: review.mMSourceId },
          data: {
            reviewState: REVIEW_STATE.APPROVED,
          },
        });
      },
      { timeout: 30000 },
    );

    // Fetch updated MM Source and Audit Logs from DB for post-transaction log email
    const auditLogsFromDb = await db.auditLog
      .findMany({
        where: { reviewId },
      })
      .catch((err) => {
        debug.error(`[review submit] Failed to load audit logs:`, err);
        return null;
      });

    const mMSourceFromDb = await db.mMSource
      .findUnique({
        where: { id: review.mMSourceId },
        include: {
          references: true,
          contributions: {
            include: {
              person: true,
              organization: true,
            },
          },
          pieceVersions: { include: { pieceVersion: true } },
          metronomeMarks: true,
        },
      })
      .then((source) =>
        source ? { ...source, auditLogs: auditLogsFromDb } : null,
      )
      .catch((err) => {
        debug.error(`[review submit] Failed to load persisted source:`, err);
        return null;
      });

    await fetchAPI(
      "/sendEmail",
      {
        serverSide: true,
        body: {
          type: "Review SUCCESS",
          reviewId,
          txDebug,
          mMSourceFromDb,
          auditLogs: auditLogsFromDb,
        },
      },
      session.user.accessToken,
    )
      .then((result) => {
        if (result.error) {
          console.error(
            `[api/review/${reviewId}/submit] tx sendEmail ERROR :`,
            result.error,
          );
        } else {
          console.log(
            `[api/review/${reviewId}/submit] tx sendEmail result :`,
            result,
          );
        }
      })
      .catch((err) =>
        console.error(
          `[api/review/${reviewId}/submit] tx sendEmail ERROR :`,
          err?.status,
          err?.message,
        ),
      );

    const summary = {
      reviewId,
      overallComment: overallComment || null,
      changedCount: finalChangedFieldPaths.length,
      auditEntriesCount: finalAuditEntries.length,
      forkedCount: finalForkResult?.createdPieceVersionIds?.length ?? 0,
      entitiesTouched: Object.fromEntries(
        Array.from(
          new Set(finalChangedFieldPaths.map((d) => d.entityType)),
        ).map((et) => [
          et,
          new Set(
            finalChangedFieldPaths
              .filter((d) => d.entityType === et)
              .map((d) => d.entityId ?? "__source__"),
          ).size,
        ]),
      ),
    };

    prodLog.info(
      `[review submit] Review ${reviewId} successfully approved and submitted`,
    );

    return NextResponse.json({
      ok: true,
      summary,
      txDebug,
    });
  } catch (err: any) {
    debug.error("[review submit] Transaction error:", err);

    await fetchAPI(
      "/sendEmail",
      {
        serverSide: true,
        body: {
          type: "Review ERROR",
          reviewId,
          error: {
            status: err?.status,
            message: err?.message,
            stack: err?.stack,
          },
          txDebug,
        },
      },
      session.user.accessToken,
    )
      .then((result) => {
        if (result.error) {
          console.error(
            `[api/review/${reviewId}/submit] error sendEmail ERROR :`,
            result.error,
          );
        } else {
          console.log(
            `[api/review/${reviewId}/submit] error sendEmail result :`,
            result,
          );
        }
      })
      .catch((emailErr) =>
        console.error(
          `[api/review/${reviewId}/submit] error sendEmail ERROR :`,
          emailErr?.status,
          emailErr?.message,
        ),
      );

    if (
      err?.code === "P2002" ||
      /unique|constraint|duplicate/i.test(err?.message ?? "")
    ) {
      return NextResponse.json(
        {
          error: `[review submit] Conflict: A unique constraint violation occurred (${err.message})`,
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        error: `[review submit] Transaction failed: ${err.message}`,
        txDebug,
      },
      { status: 500 },
    );
  }
}
