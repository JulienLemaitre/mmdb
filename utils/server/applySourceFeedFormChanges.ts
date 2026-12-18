import { Prisma } from "@/prisma/client";
import { FeedFormState } from "@/types/feedFormTypes";
import { computeChangedFieldPaths } from "@/features/review/reviewDiff";
import {
  applyRankUpdatesInTwoPhases,
  createTemporaryRankAllocator,
} from "@/utils/server/applyRankUpdatesInTwoPhases";

export type ApplySourceFeedFormChangesParams = {
  mMSourceId: string;
  /** Creator of the newly created entities */
  userId: string;
  baseline: FeedFormState;
  /** State to persist, after forking of modified shared piece versions */
  finalState: FeedFormState;
  /** Entities of forked piece versions, never deleted */
  protectedEntityIds: Set<string>;
  changedFieldPaths: ReturnType<typeof computeChangedFieldPaths>;
  /** MMSource row update, specific to each submission route */
  mMSourceData: Prisma.MMSourceUpdateInput;
  /** Collects write results for the log emails */
  txDebug: Record<string, unknown>;
};

/**
 * Persists the diff between a source baseline and its submitted state, inside a transaction.
 * Shared by the review submission and self-source edit routes.
 *
 * Phase 1 deletes entities absent from the state, phase 2 creates/updates referentials and
 * the musical tree (with 2-phase rank updates), phase 3 updates the source and its direct children.
 */
export async function applySourceFeedFormChanges(
  tx: Prisma.TransactionClient,
  {
    mMSourceId,
    userId,
    baseline,
    finalState,
    protectedEntityIds,
    changedFieldPaths,
    mMSourceData,
    txDebug,
  }: ApplySourceFeedFormChangesParams,
): Promise<void> {
  // Map changed entity IDs by ReviewEntityType
  const changedEntitiesByType = new Map<string, Set<string>>();
  for (const change of changedFieldPaths) {
    const set =
      changedEntitiesByType.get(change.entityType) ?? new Set<string>();
    if (change.entityId) {
      set.add(change.entityId);
    } else {
      set.add("__source__");
    }
    changedEntitiesByType.set(change.entityType, set);
  }

  // Precompute baseline IDs for fast existence checks (3-way decision: create / update / none)
  const baselinePersonIds = new Set((baseline.persons ?? []).map((p) => p.id));
  const baselineOrgIds = new Set(
    (baseline.organizations ?? []).map((o) => o.id),
  );
  const baselineCollectionIds = new Set(
    (baseline.collections ?? []).map((c) => c.id),
  );
  const baselinePieceIds = new Set((baseline.pieces ?? []).map((p) => p.id));
  const baselinePieceVersionIds = new Set(
    (baseline.pieceVersions ?? []).map((pv) => pv.id),
  );
  const baselineMovementIds = new Set<string>();
  const baselineSectionIds = new Set<string>();
  for (const pv of baseline.pieceVersions ?? []) {
    for (const m of pv.movements ?? []) {
      if (m.id) baselineMovementIds.add(m.id);
      for (const s of m.sections ?? []) {
        if (s.id) baselineSectionIds.add(s.id);
      }
    }
  }
  const baselineTempoIndicationIds = new Set(
    (baseline.tempoIndications ?? [])
      .map((ti) => ti.id)
      .filter((id): id is string => Boolean(id)),
  );
  const baselineReferenceIds = new Set(
    (baseline.mMSourceDescription?.references ?? [])
      .map((r) => r.id)
      .filter((id): id is string => Boolean(id)),
  );
  const baselineContributionIds = new Set(
    (baseline.mMSourceContributions ?? [])
      .map((c) => c.id)
      .filter((id): id is string => Boolean(id)),
  );
  const baselineMMIds = new Set(
    (baseline.metronomeMarks ?? [])
      .map((mm) => mm.id)
      .filter((id): id is string => Boolean(id)),
  );

  // ==========================================
  // Phase 1 — Deletions (Cascading & Cleanup)
  // ==========================================

  // 1. MetronomeMarks
  const stateMMIds = new Set(
    (finalState.metronomeMarks ?? []).map((mm) => mm.id).filter(Boolean),
  );
  const deletedMMIds = Array.from(baselineMMIds).filter(
    (id) => !stateMMIds.has(id),
  );
  if (deletedMMIds.length > 0) {
    txDebug.deletedMetronomeMarks = await tx.metronomeMark.deleteMany({
      where: { id: { in: deletedMMIds } },
    });
  }

  // 2. Sections (excluding protectedEntityIds)
  const stateSectionIds = new Set<string>();
  for (const pv of finalState.pieceVersions ?? []) {
    for (const m of pv.movements ?? []) {
      for (const s of m.sections ?? []) {
        if (s.id) stateSectionIds.add(s.id);
      }
    }
  }
  const deletedSectionIds = Array.from(baselineSectionIds).filter(
    (id) => !stateSectionIds.has(id) && !protectedEntityIds.has(id),
  );
  if (deletedSectionIds.length > 0) {
    txDebug.deletedSections = await tx.section.deleteMany({
      where: { id: { in: deletedSectionIds } },
    });
  }

  // 3. Movements (excluding protectedEntityIds)
  const stateMovementIds = new Set<string>();
  for (const pv of finalState.pieceVersions ?? []) {
    for (const m of pv.movements ?? []) {
      if (m.id) stateMovementIds.add(m.id);
    }
  }
  const deletedMovementIds = Array.from(baselineMovementIds).filter(
    (id) => !stateMovementIds.has(id) && !protectedEntityIds.has(id),
  );
  if (deletedMovementIds.length > 0) {
    txDebug.deletedMovements = await tx.movement.deleteMany({
      where: { id: { in: deletedMovementIds } },
    });
  }

  // 4. References
  const stateRefIds = new Set(
    (finalState.mMSourceDescription?.references ?? [])
      .map((r) => r.id)
      .filter(Boolean),
  );
  const deletedRefIds = Array.from(baselineReferenceIds).filter(
    (id) => !stateRefIds.has(id),
  );
  if (deletedRefIds.length > 0) {
    txDebug.deletedReferences = await tx.reference.deleteMany({
      where: { id: { in: deletedRefIds } },
    });
  }

  // 5. Contributions
  const stateContribIds = new Set(
    (finalState.mMSourceContributions ?? []).map((c) => c.id).filter(Boolean),
  );
  const deletedContribIds = Array.from(baselineContributionIds).filter(
    (id) => !stateContribIds.has(id),
  );
  if (deletedContribIds.length > 0) {
    txDebug.deletedContributions = await tx.contribution.deleteMany({
      where: { id: { in: deletedContribIds } },
    });
  }

  // 6. MMSourcesOnPieceVersions (joins of the source absent from state)
  const statePvIdsOnJoin = new Set<string>(
    (finalState.mMSourceOnPieceVersions ?? [])
      .map((j) => j.pieceVersionId)
      .filter((id): id is string => Boolean(id)),
  );
  txDebug.deletedMMSourcesOnPieceVersions =
    await tx.mMSourcesOnPieceVersions.deleteMany({
      where: {
        mMSourceId,
        pieceVersionId: {
          notIn: Array.from(statePvIdsOnJoin),
        },
      },
    });

  // ==========================================
  // Phase 2 — Referentials and Musical Tree
  // ==========================================

  // Persons
  for (const p of finalState.persons ?? []) {
    if (!p.id) continue;
    if (!baselinePersonIds.has(p.id)) {
      await tx.person.create({
        data: {
          id: p.id,
          firstName: p.firstName,
          lastName: p.lastName,
          birthYear: p.birthYear,
          deathYear: p.deathYear ?? null,
          creatorId: userId,
        },
      });
    } else if (changedEntitiesByType.get("PERSON")?.has(p.id)) {
      await tx.person.update({
        where: { id: p.id },
        data: {
          firstName: p.firstName,
          lastName: p.lastName,
          birthYear: p.birthYear,
          deathYear: p.deathYear ?? null,
        },
      });
    }
  }

  // Organizations
  for (const o of finalState.organizations ?? []) {
    if (!o.id) continue;
    if (!baselineOrgIds.has(o.id)) {
      await tx.organization.create({
        data: {
          id: o.id,
          name: o.name,
          creatorId: userId,
        },
      });
    } else if (changedEntitiesByType.get("ORGANIZATION")?.has(o.id)) {
      await tx.organization.update({
        where: { id: o.id },
        data: {
          name: o.name,
        },
      });
    }
  }

  // Collections
  for (const c of finalState.collections ?? []) {
    if (!c.id) continue;
    if (!baselineCollectionIds.has(c.id)) {
      await tx.collection.create({
        data: {
          id: c.id,
          title: c.title,
          composerId: c.composerId,
          creatorId: userId,
        },
      });
    } else if (changedEntitiesByType.get("COLLECTION")?.has(c.id)) {
      await tx.collection.update({
        where: { id: c.id },
        data: {
          title: c.title,
          composerId: c.composerId,
        },
      });
    }
  }

  // TempoIndications
  for (const ti of finalState.tempoIndications ?? []) {
    if (!ti.id) continue;
    if (!baselineTempoIndicationIds.has(ti.id)) {
      await tx.tempoIndication.create({
        data: {
          id: ti.id,
          text: ti.text,
          creatorId: userId,
        },
      });
    } else if (changedEntitiesByType.get("TEMPO_INDICATION")?.has(ti.id)) {
      await tx.tempoIndication.update({
        where: { id: ti.id },
        data: {
          text: ti.text,
        },
      });
    }
  }

  // Pieces (creation / attribute updates)
  for (const p of finalState.pieces ?? []) {
    if (!p.id) continue;
    if (!baselinePieceIds.has(p.id)) {
      await tx.piece.create({
        data: {
          id: p.id,
          title: p.title,
          nickname: p.nickname ?? null,
          yearOfComposition: p.yearOfComposition ?? null,
          composerId: p.composerId,
          collectionId: p.collectionId ?? null,
          collectionRank: p.collectionRank ?? null,
          creatorId: userId,
        },
      });
    } else if (changedEntitiesByType.get("PIECE")?.has(p.id)) {
      await tx.piece.update({
        where: { id: p.id },
        data: {
          title: p.title,
          nickname: p.nickname ?? null,
          yearOfComposition: p.yearOfComposition ?? null,
          composerId: p.composerId,
          collectionId: p.collectionId ?? null,
        },
      });
    }
  }

  // Piece collection rank updates via applyRankUpdatesInTwoPhases
  const piecesByCollection = new Map<
    string,
    Array<{ id: string; rank: number }>
  >();
  for (const p of finalState.pieces ?? []) {
    if (p.collectionId && typeof p.collectionRank === "number") {
      const list = piecesByCollection.get(p.collectionId) ?? [];
      list.push({ id: p.id, rank: p.collectionRank });
      piecesByCollection.set(p.collectionId, list);
    }
  }
  for (const [collectionId, updates] of piecesByCollection.entries()) {
    await applyRankUpdatesInTwoPhases(tx, {
      model: "Piece",
      scope: { collectionId },
      updates,
    });
  }

  // PieceVersions (including newly created / forked ones)
  for (const pv of finalState.pieceVersions ?? []) {
    if (!pv.id) continue;
    if (!baselinePieceVersionIds.has(pv.id)) {
      await tx.pieceVersion.create({
        data: {
          id: pv.id,
          category: pv.category,
          pieceId: pv.pieceId,
          creatorId: userId,
        },
      });
    } else if (changedEntitiesByType.get("PIECE_VERSION")?.has(pv.id)) {
      await tx.pieceVersion.update({
        where: { id: pv.id },
        data: {
          category: pv.category,
          pieceId: pv.pieceId,
        },
      });
    }
  }

  // Movements (creation & non-rank field updates)
  for (const pv of finalState.pieceVersions ?? []) {
    // New movements are created with temporary out-of-range ranks; final ranks are
    // applied below by the 2-phase update (avoids (pieceVersionId, rank) collisions).
    const nextTemporaryMovementRank = await createTemporaryRankAllocator(tx, {
      model: "Movement",
      scope: { pieceVersionId: pv.id },
      targetRanks: (pv.movements ?? []).map((m) => m.rank),
    });
    for (const m of pv.movements ?? []) {
      if (!m.id) continue;
      if (!baselineMovementIds.has(m.id)) {
        await tx.movement.create({
          data: {
            id: m.id,
            pieceVersionId: pv.id,
            rank: nextTemporaryMovementRank(),
            key: m.key ?? null,
            isVariation: m.isVariation ?? false,
          },
        });
      } else if (changedEntitiesByType.get("MOVEMENT")?.has(m.id)) {
        await tx.movement.update({
          where: { id: m.id },
          data: {
            key: m.key ?? null,
            isVariation: m.isVariation ?? false,
          },
        });
      }
    }

    // Movement 2-phase rank updates
    const movementUpdates = (pv.movements ?? [])
      .filter((m) => typeof m.rank === "number")
      .map((m) => ({ id: m.id, rank: m.rank }));
    if (movementUpdates.length > 0) {
      await applyRankUpdatesInTwoPhases(tx, {
        model: "Movement",
        scope: { pieceVersionId: pv.id },
        updates: movementUpdates,
      });
    }
  }

  // Sections (creation & non-rank field updates)
  for (const pv of finalState.pieceVersions ?? []) {
    for (const m of pv.movements ?? []) {
      // New sections are created with temporary out-of-range ranks; final ranks are
      // applied below by the 2-phase update (avoids (movementId, rank) collisions).
      const nextTemporarySectionRank = await createTemporaryRankAllocator(tx, {
        model: "Section",
        scope: { movementId: m.id },
        targetRanks: (m.sections ?? []).map((s) => s.rank),
      });
      for (const s of m.sections ?? []) {
        if (!s.id) continue;
        // Non-rank fields, shared by creation and update
        const sectionFields = {
          metreNumerator: s.metreNumerator ?? null,
          metreDenominator: s.metreDenominator ?? null,
          isCommonTime: s.isCommonTime ?? false,
          isCutTime: s.isCutTime ?? false,
          fastestStructuralNotesPerBar: s.fastestStructuralNotesPerBar ?? null,
          fastestBelCantoNotesPerBar: s.fastestBelCantoNotesPerBar ?? null,
          fastestStaccatoNotesPerBar: s.fastestStaccatoNotesPerBar ?? null,
          fastestRepeatedNotesPerBar: s.fastestRepeatedNotesPerBar ?? null,
          fastestOrnamentalNotesPerBar: s.fastestOrnamentalNotesPerBar ?? null,
          tempoIndicationId: s.tempoIndicationId,
          comment: s.comment ?? null,
          commentForReview: s.commentForReview ?? null,
        };
        if (!baselineSectionIds.has(s.id)) {
          await tx.section.create({
            data: {
              id: s.id,
              movementId: m.id,
              rank: nextTemporarySectionRank(),
              ...sectionFields,
            },
          });
        } else if (changedEntitiesByType.get("SECTION")?.has(s.id)) {
          await tx.section.update({
            where: { id: s.id },
            data: sectionFields,
          });
        }
      }

      // Section 2-phase rank updates
      const sectionUpdates = (m.sections ?? [])
        .filter((s) => typeof s.rank === "number")
        .map((s) => ({ id: s.id, rank: s.rank }));
      if (sectionUpdates.length > 0) {
        await applyRankUpdatesInTwoPhases(tx, {
          model: "Section",
          scope: { movementId: m.id },
          updates: sectionUpdates,
        });
      }
    }
  }

  // ==========================================
  // Phase 3 — Source and Direct Children
  // ==========================================

  // MMSource update (fields are route-specific)
  txDebug.mMSource = await tx.mMSource.update({
    where: { id: mMSourceId },
    data: mMSourceData,
  });

  // References
  for (const r of finalState.mMSourceDescription?.references ?? []) {
    if (!r.id) continue;
    if (!baselineReferenceIds.has(r.id)) {
      await tx.reference.create({
        data: {
          id: r.id,
          mMSourceId,
          type: r.type,
          reference: r.reference,
        },
      });
    } else if (changedEntitiesByType.get("REFERENCE")?.has(r.id)) {
      await tx.reference.update({
        where: { id: r.id },
        data: {
          type: r.type,
          reference: r.reference,
        },
      });
    }
  }

  // Contributions
  for (const c of finalState.mMSourceContributions ?? []) {
    if (!c.id) continue;
    const personId = "personId" in c ? c.personId : null;
    const organizationId = "organizationId" in c ? c.organizationId : null;
    if (!baselineContributionIds.has(c.id)) {
      await tx.contribution.create({
        data: {
          id: c.id,
          mMSourceId,
          role: c.role,
          personId: personId ?? null,
          organizationId: organizationId ?? null,
        },
      });
    } else if (changedEntitiesByType.get("CONTRIBUTION")?.has(c.id)) {
      await tx.contribution.update({
        where: { id: c.id },
        data: {
          role: c.role,
          personId: personId ?? null,
          organizationId: organizationId ?? null,
        },
      });
    }
  }

  // MMSourcesOnPieceVersions (ensure new rows exist with temporary ranks, then apply 2-phase ranks)
  const existingJoins = await tx.mMSourcesOnPieceVersions.findMany({
    where: { mMSourceId: mMSourceId },
    select: { id: true, pieceVersionId: true, rank: true },
  });
  const existingJoinPvIds = new Set(existingJoins.map((j) => j.pieceVersionId));
  const newJoinRows = (finalState.mMSourceOnPieceVersions ?? []).filter(
    (j) => !existingJoinPvIds.has(j.pieceVersionId),
  );

  if (newJoinRows.length > 0) {
    const maxExistingRank =
      existingJoins.length > 0
        ? Math.max(...existingJoins.map((j) => j.rank))
        : 0;
    for (let i = 0; i < newJoinRows.length; i++) {
      const row = newJoinRows[i];
      await tx.mMSourcesOnPieceVersions.create({
        data: {
          mMSourceId,
          pieceVersionId: row.pieceVersionId,
          rank: maxExistingRank + 5000 + i + 1,
        },
      });
    }
  }

  const allJoinsNow = await tx.mMSourcesOnPieceVersions.findMany({
    where: { mMSourceId: mMSourceId },
    select: { id: true, pieceVersionId: true },
  });
  const joinIdByPvId = new Map(
    allJoinsNow.map((j) => [j.pieceVersionId, j.id]),
  );
  const joinRankUpdates = (finalState.mMSourceOnPieceVersions ?? [])
    .filter(
      (j) => joinIdByPvId.has(j.pieceVersionId) && typeof j.rank === "number",
    )
    .map((j) => ({
      id: joinIdByPvId.get(j.pieceVersionId)!,
      rank: j.rank,
    }));

  if (joinRankUpdates.length > 0) {
    await applyRankUpdatesInTwoPhases(tx, {
      model: "MMSourcesOnPieceVersions",
      scope: { mMSourceId: mMSourceId },
      updates: joinRankUpdates,
    });
  }

  // MetronomeMarks
  for (const mm of finalState.metronomeMarks ?? []) {
    if (!mm.id || mm.noMM) continue;
    if (!baselineMMIds.has(mm.id)) {
      await tx.metronomeMark.create({
        data: {
          id: mm.id,
          mMSourceId,
          sectionId: mm.sectionId,
          beatUnit: mm.beatUnit,
          bpm: mm.bpm,
          comment: mm.comment ?? null,
        },
      });
    } else if (changedEntitiesByType.get("METRONOME_MARK")?.has(mm.id)) {
      await tx.metronomeMark.update({
        where: { id: mm.id },
        data: {
          sectionId: mm.sectionId,
          beatUnit: mm.beatUnit,
          bpm: mm.bpm,
          comment: mm.comment ?? null,
        },
      });
    }
  }
}
