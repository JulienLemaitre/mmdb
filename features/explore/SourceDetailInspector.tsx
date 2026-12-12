"use client";

import React, { useEffect } from "react";
import { MMSourceFull } from "@/types/dbTypes";
import { TempoIndication } from "@/types/prismaSelections";
import MMSourceDetailsCompact from "@/features/explore/MMSourceDetailsCompact";
import { displaySourceYear } from "@/utils/displaySourceYear";
import getSourceTypeLabel from "@/utils/getSourceTypeLabel";
import getReferenceTypeLabel from "@/utils/getReferenceTypeLabel";
import getRoleLabel from "@/utils/getRoleLabel";
import getIMSLPPermaLink from "@/utils/getIMSLPPermaLink";
import getPersonName from "@/utils/getPersonName";

export type InspectedSourceContext = {
  mMSource: MMSourceFull;
  highlightLabel?: string;
  sectionId?: string;
};

type SourceDetailInspectorProps = {
  inspected: InspectedSourceContext | null;
  tempoIndicationList: TempoIndication[];
  tempoIndicationIds?: string[];
  presentation?: "modal" | "drawer";
  onClose: () => void;
};

function InspectorContent({
  inspected,
  tempoIndicationList,
  tempoIndicationIds,
  onClose,
}: {
  inspected: InspectedSourceContext;
  tempoIndicationList: TempoIndication[];
  tempoIndicationIds?: string[];
  onClose: () => void;
}) {
  const { mMSource, highlightLabel } = inspected;
  const composers = Array.from(
    new Set(
      (mMSource.pieceVersions ?? []).map((pvs) =>
        getPersonName(pvs.pieceVersion.piece.composer),
      ),
    ),
  ).join(", ");

  const allCollections = (mMSource.pieceVersions ?? [])
    .map((pvs: any) => pvs.pieceVersion?.piece?.collection)
    .filter((c: any) => c !== null && c !== undefined);

  const completedCollectionIds = allCollections
    .filter((collection: any) => {
      const collectionPiecesCount = collection?._count?.pieces;
      const sourceCollectionPiecesCount = mMSource.pieceVersions.filter(
        (pvs: any) => pvs.pieceVersion?.piece?.collectionId === collection.id,
      ).length;
      return collectionPiecesCount === sourceCollectionPiecesCount;
    })
    .map((c: any) => c.id);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="shrink-0 flex items-start justify-between gap-3 p-4 border-b border-base-300 bg-base-200/60">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-info badge-sm font-semibold">
              {displaySourceYear(mMSource)}
            </span>
            <span className="badge badge-outline badge-sm">
              {getSourceTypeLabel(mMSource.type)}
            </span>
            {mMSource.reviewState === "APPROVED" && (
              <span className="badge badge-secondary badge-outline badge-xs">
                Reviewed
              </span>
            )}
          </div>
          <h3 className="text-base font-bold leading-snug break-words">
            {mMSource.title || composers || "Source record"}
          </h3>
          {composers && (
            <div className="text-xs opacity-75">Composer(s): {composers}</div>
          )}
          {highlightLabel && (
            <div className="text-xs px-2 py-1 rounded bg-primary/10 border border-primary/30 text-primary font-medium mt-1">
              Selected: {highlightLabel}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close source inspector"
          className="btn btn-ghost btn-sm btn-circle shrink-0"
        >
          ✕
        </button>
      </div>

      <div className="p-4 space-y-4 overflow-y-auto flex-1 min-h-0">
        {/* Contributors & References & Link */}
        <div className="rounded-lg border border-base-300 bg-base-200/30 p-3 space-y-2 text-xs">
          {mMSource.contributions && mMSource.contributions.length > 0 && (
            <div>
              <div className="uppercase text-[10px] font-bold opacity-65 mb-1">
                Contributors (Editors / Providers)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {mMSource.contributions.map((c) => (
                  <span key={c.id} className="badge badge-sm badge-ghost gap-1">
                    <span className="font-semibold">{getRoleLabel(c.role)}:</span>
                    <span>
                      {c.person
                        ? getPersonName(c.person)
                        : (c.organization?.name ?? "Unknown")}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {mMSource.references && mMSource.references.length > 0 && (
            <div>
              <div className="uppercase text-[10px] font-bold opacity-65 mb-0.5">
                References
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {mMSource.references.map((ref) => (
                  <span key={`${ref.type}-${ref.reference}`}>
                    <span className="font-semibold">
                      {getReferenceTypeLabel(ref.type)}:{" "}
                    </span>
                    {ref.reference}
                  </span>
                ))}
              </div>
            </div>
          )}

          {mMSource.link && (
            <div>
              <span className="uppercase text-[10px] font-bold opacity-65 mr-1.5">
                Source Link:
              </span>
              <a
                href={getIMSLPPermaLink(mMSource.link)}
                target="_blank"
                rel="noreferrer"
                className="link link-primary break-all"
              >
                {mMSource.link}
              </a>
            </div>
          )}

          {mMSource.comment && (
            <div className="italic opacity-80">
              <span className="font-semibold not-italic">Comment: </span>
              {mMSource.comment}
            </div>
          )}
        </div>

        {/* Musical Contents */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide opacity-75">
              Metronome Marks in Source
            </h4>
            {tempoIndicationIds && tempoIndicationIds.length > 0 && (
              <span className="text-[11px] opacity-65">
                Filtered to matching tempo(s)
              </span>
            )}
          </div>
          <MMSourceDetailsCompact
            mMSource={mMSource}
            tempoIndicationList={tempoIndicationList}
            tempoIndicationIds={tempoIndicationIds}
            completedCollectionIds={completedCollectionIds}
          />
        </div>
      </div>
    </div>
  );
}

export default function SourceDetailInspector({
  inspected,
  tempoIndicationList,
  tempoIndicationIds = [],
  presentation = "modal",
  onClose,
}: SourceDetailInspectorProps) {
  useEffect(() => {
    if (!inspected) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inspected, onClose]);

  if (!inspected) return null;

  if (presentation === "drawer") {
    return (
      <div
        className="fixed inset-0 z-50 flex justify-end bg-black/35"
        role="dialog"
        aria-modal="true"
        aria-label="Source detail drawer"
        onClick={onClose}
      >
        <div
          className="bg-base-100 border-l border-base-300 shadow-2xl w-full max-w-xl h-full overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <InspectorContent
            inspected={inspected}
            tempoIndicationList={tempoIndicationList}
            tempoIndicationIds={tempoIndicationIds}
            onClose={onClose}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Source detail inspector"
      onClick={onClose}
    >
      <div
        className="bg-base-100 border border-base-300 rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <InspectorContent
          inspected={inspected}
          tempoIndicationList={tempoIndicationList}
          tempoIndicationIds={tempoIndicationIds}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
