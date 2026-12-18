import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth/options";
import { db } from "@/utils/server/db";
import { REVIEW_STATE } from "@/prisma/client";
import { FeedFormState } from "@/types/feedFormTypes";
import { assertsIsPersistableFeedFormState } from "@/types/formTypes";
import { getSourceFeedFormBaseline } from "@/utils/server/getSourceFeedFormBaseline";
import { extendBaselineByExistence } from "@/utils/server/extendBaselineByExistence";
import { normalizeFeedFormStateForPersistence } from "@/utils/server/normalizeFeedFormStateForPersistence";
import { computeChangedFieldPaths } from "@/features/review/reviewDiff";
import { forkModifiedSharedPieceVersions } from "@/utils/server/forkModifiedSharedPieceVersions";
import { computeMMSourceDerivedData } from "@/utils/server/computeMMSourceDerivedData";
import { applySourceFeedFormChanges } from "@/utils/server/applySourceFeedFormChanges";
import { fetchAPI } from "@/utils/fetchAPI";
import { debug } from "@/utils/debugLogger";
import { deduplicateNewTempoIndications } from "@/utils/server/deduplicateNewTempoIndications";
import { deduplicateNewPersonsAndOrganizations } from "@/utils/server/deduplicateNewPersonsAndOrganizations";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ sourceId: string }> },
) {
  // 1. Session verification
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json(
      { error: "[selfEdit submit] Unauthorized" },
      { status: 401 },
    );
  }

  const userId = session.user.id;
  const { sourceId } = await params;

  if (!sourceId) {
    return NextResponse.json(
      { error: "[selfEdit submit] Missing sourceId in route parameters" },
      { status: 400 },
    );
  }

  // 2. Parse JSON body
  let body: any;
  try {
    body = await req.json();
  } catch {
    debug.error("[selfEdit submit] Invalid JSON body");
    return NextResponse.json(
      { error: "[selfEdit submit] Invalid JSON body" },
      { status: 400 },
    );
  }

  const submittedState = (body?.feedFormState || body?.state) as FeedFormState;
  if (!submittedState) {
    return NextResponse.json(
      { error: "[selfEdit submit] Missing feedFormState in request body" },
      { status: 400 },
    );
  }

  // 3. Mandatory fields check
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
        error: `[selfEdit submit] Missing mandatory fields: ${missingMandatoryFields.join(", ")}`,
      },
      { status: 400 },
    );
  }

  // 4. Structure validation
  try {
    assertsIsPersistableFeedFormState(submittedState);
  } catch (err: any) {
    return NextResponse.json(
      { error: `[selfEdit submit] Invalid feedFormState: ${err.message}` },
      { status: 400 },
    );
  }

  // 5. Pre-check source existence, ownership and status
  const existingSource = await db.mMSource.findUnique({
    where: { id: sourceId },
    select: { id: true, creatorId: true, reviewState: true },
  });

  if (!existingSource) {
    return NextResponse.json(
      { error: "[selfEdit submit] MM Source not found" },
      { status: 404 },
    );
  }

  if (existingSource.creatorId !== userId) {
    return NextResponse.json(
      {
        error:
          "[selfEdit submit] Forbidden: You are not the creator of this MM Source",
      },
      { status: 403 },
    );
  }

  if (
    existingSource.reviewState !== REVIEW_STATE.PENDING &&
    existingSource.reviewState !== REVIEW_STATE.IN_SELF_EDIT &&
    existingSource.reviewState !== REVIEW_STATE.ABORTED
  ) {
    return NextResponse.json(
      {
        error:
          "A review has started on this MM Source. Modifications are blocked.",
      },
      { status: 409 },
    );
  }

  const initialActiveReview = await db.review.findFirst({
    where: { mMSourceId: sourceId, state: REVIEW_STATE.IN_REVIEW },
    select: { id: true },
  });

  if (initialActiveReview) {
    return NextResponse.json(
      {
        error:
          "A review has started on this MM Source. Modifications are blocked.",
      },
      { status: 409 },
    );
  }

  // 6. Resolve new tempo indications that already exist in the database
  let stateForPersistence: FeedFormState;
  try {
    stateForPersistence = await deduplicateNewTempoIndications(submittedState);
  } catch (err: any) {
    debug.error(
      `[selfEdit submit] Tempo indication resolution error: ${err.message}`,
    );
    return NextResponse.json(
      {
        error: `[selfEdit submit] Tempo indication resolution error: ${err.message}`,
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
      `[selfEdit submit] Person and organization resolution error: ${err.message}`,
    );
    return NextResponse.json(
      {
        error: `[selfEdit submit] Person and organization resolution error: ${err.message}`,
      },
      { status: 500 },
    );
  }

  // 7. Baseline loading and state normalization
  let baseline: FeedFormState;
  try {
    const baselineData = await getSourceFeedFormBaseline(sourceId);
    if (!baselineData) {
      return NextResponse.json(
        { error: "[selfEdit submit] Failed to load source baseline" },
        { status: 404 },
      );
    }
    baseline = await extendBaselineByExistence(
      baselineData.baseline,
      stateForPersistence,
    );
  } catch (err: any) {
    debug.error(`[selfEdit submit] Failed to load baseline: ${err.message}`);
    return NextResponse.json(
      { error: err.message || "[selfEdit submit] Failed to load baseline" },
      { status: 500 },
    );
  }

  let normalizedState: FeedFormState;
  try {
    normalizedState = normalizeFeedFormStateForPersistence(stateForPersistence);
  } catch (err: any) {
    debug.error(`[selfEdit submit] Normalization error: ${err.message}`);
    return NextResponse.json(
      { error: `[selfEdit submit] Normalization error: ${err.message}` },
      { status: 400 },
    );
  }

  const preChangedFieldPaths = computeChangedFieldPaths(
    baseline,
    normalizedState,
  );
  await fetchAPI(
    "/sendEmail",
    {
      serverSide: true,
      body: {
        type: "Self-source edit submit",
        sourceId,
        authorId: userId,
        authorEmail: session.user.email,
        submittedState,
        normalizedState,
        baseline,
        changedFieldPaths: preChangedFieldPaths,
        changedCount: preChangedFieldPaths.length,
      },
    },
    session.user.accessToken,
  )
    .then((result) => {
      if (result.error) {
        console.error(
          `[api/source/${sourceId}/edit] pre-submit sendEmail ERROR :`,
          result.error,
        );
      } else {
        console.log(
          `[api/source/${sourceId}/edit] pre-submit sendEmail result :`,
          result,
        );
      }
    })
    .catch((err) =>
      console.error(
        `[api/source/${sourceId}/edit] pre-submit sendEmail ERROR :`,
        err?.status,
        err?.message,
      ),
    );

  // 8. Execute atomic database transaction with concurrency guard
  const txDebug: Record<string, unknown> = {};
  let finalChangedFieldPaths: ReturnType<typeof computeChangedFieldPaths> = [];
  try {
    await db.$transaction(async (tx) => {
      // --- Concurrency guard: verify atomically that source is still PENDING and no active review exists ---
      const sourceInTx = await tx.mMSource.findUnique({
        where: { id: sourceId },
        select: { creatorId: true, reviewState: true },
      });

      if (!sourceInTx || sourceInTx.creatorId !== userId) {
        throw new Error("FORBIDDEN");
      }

      if (
        sourceInTx.reviewState !== REVIEW_STATE.PENDING &&
        sourceInTx.reviewState !== REVIEW_STATE.IN_SELF_EDIT &&
        sourceInTx.reviewState !== REVIEW_STATE.ABORTED
      ) {
        throw new Error("CONFLICT_REVIEW_STARTED");
      }

      const activeReviewInTx = await tx.review.findFirst({
        where: { mMSourceId: sourceId, state: REVIEW_STATE.IN_REVIEW },
        select: { id: true },
      });

      if (activeReviewInTx) {
        throw new Error("CONFLICT_REVIEW_STARTED");
      }

      // --- Step A: Fork modified shared PieceVersions ---
      const forkResult = await forkModifiedSharedPieceVersions(tx, {
        mMSourceId: sourceId,
        baseline,
        state: normalizedState,
      });
      txDebug.forkedPairs = forkResult.forkedPairs;
      txDebug.protectedEntityIds = Array.from(forkResult.protectedEntityIds);

      const finalState = forkResult.state;
      const protectedEntityIds = forkResult.protectedEntityIds;

      // --- Step B: Calculate diff & derived data on final state ---
      finalChangedFieldPaths = computeChangedFieldPaths(baseline, finalState);
      const derived = computeMMSourceDerivedData(finalState);
      txDebug.changedFieldPaths = finalChangedFieldPaths;
      txDebug.derived = derived;

      // --- Step C: Persist deletions, referentials, musical tree and source children ---
      const srcDesc = finalState.mMSourceDescription;
      await applySourceFeedFormChanges(tx, {
        mMSourceId: sourceId,
        userId,
        baseline,
        finalState,
        protectedEntityIds,
        changedFieldPaths: finalChangedFieldPaths,
        mMSourceData: {
          title: srcDesc?.title ?? null,
          ...(srcDesc?.type ? { type: srcDesc.type } : {}),
          link: srcDesc?.link ?? "",
          permalink: derived.permalink || "",
          year: srcDesc?.year ?? null,
          isYearEstimated: srcDesc?.isYearEstimated ?? false,
          comment: srcDesc?.comment ?? null,
          sectionCount: derived.sectionCount,
          reviewState: REVIEW_STATE.PENDING,
        },
        txDebug,
      });
    });

    const mMSourceFromDb = await db.mMSource
      .findUnique({
        where: { id: sourceId },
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
      .catch((err) => {
        debug.error(`[selfEdit submit] Failed to load persisted source:`, err);
        return null;
      });

    await fetchAPI(
      "/sendEmail",
      {
        serverSide: true,
        body: {
          type: "Self-source edit SUCCESS",
          sourceId,
          authorId: userId,
          changedFieldPaths: finalChangedFieldPaths,
          changedCount: finalChangedFieldPaths.length,
          txDebug,
          mMSourceFromDb,
        },
      },
      session.user.accessToken,
    )
      .then((result) => {
        if (result.error) {
          console.error(
            `[api/source/${sourceId}/edit] transaction sendEmail ERROR :`,
            result.error,
          );
        } else {
          console.log(
            `[api/source/${sourceId}/edit] transaction sendEmail result :`,
            result,
          );
        }
      })
      .catch((err) =>
        console.error(
          `[api/source/${sourceId}/edit] transaction sendEmail ERROR :`,
          err?.status,
          err?.message,
        ),
      );

    return NextResponse.json({ success: true, mMSourceId: sourceId });
  } catch (err: any) {
    debug.error(`[selfEdit submit] Transaction failed:`, err);
    await fetchAPI(
      "/sendEmail",
      {
        serverSide: true,
        body: {
          type: "Self-source edit ERROR",
          sourceId,
          authorId: userId,
          changedFieldPaths: finalChangedFieldPaths,
          changedCount: finalChangedFieldPaths.length,
          error: {
            status: err?.status,
            code: err?.code,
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
            `[api/source/${sourceId}/edit] error sendEmail ERROR :`,
            result.error,
          );
        } else {
          console.log(
            `[api/source/${sourceId}/edit] error sendEmail result :`,
            result,
          );
        }
      })
      .catch((emailErr) =>
        console.error(
          `[api/source/${sourceId}/edit] error sendEmail ERROR :`,
          emailErr?.status,
          emailErr?.message,
        ),
      );

    if (err?.message === "CONFLICT_REVIEW_STARTED") {
      return NextResponse.json(
        {
          error:
            "A review has started on this MM Source. Modifications are blocked.",
        },
        { status: 409 },
      );
    }
    if (err?.message === "FORBIDDEN") {
      return NextResponse.json(
        {
          error:
            "[selfEdit submit] Forbidden: You are not the creator of this MM Source",
        },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { error: err?.message || "[selfEdit submit] Transaction failed" },
      { status: 500 },
    );
  }
}
