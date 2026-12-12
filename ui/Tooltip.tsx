import React from "react";
import getSourceTypeLabel from "@/utils/getSourceTypeLabel";
import getRoleLabel from "@/utils/getRoleLabel";
import getNoteValueLabel from "@/utils/getNoteValueLabel";
import getNoteValueLabelFromNotesPerBar from "@/utils/getNoteValueLabelFromNotesPerBar";
import SectionMeter from "@/features/section/ui/SectionMeter";
import { displaySourceYear } from "@/utils/displaySourceYear";
import { CONTRIBUTION_ROLE } from "@/prisma/client/enums";

const NOTE_TYPE_STYLES: Record<
  string,
  { color: string; label: string }
> = {
  structural: { color: "#00569c", label: "Structural" },
  repeated: { color: "#eb39ff", label: "Repeated" },
  ornamental: { color: "#fdb925", label: "Ornamental" },
  staccato: { color: "#07a800", label: "Staccato" },
};

function NoteTypeShape({
  noteType,
  color,
}: {
  noteType: string;
  color: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-3 h-3 shrink-0"
      aria-hidden="true"
    >
      {noteType === "structural" && <circle cx="8" cy="8" r="6" fill={color} />}
      {noteType === "repeated" && (
        <polygon points="8,1 15,8 8,15 1,8" fill={color} />
      )}
      {noteType === "ornamental" && (
        <polygon points="8,1.5 15,14 1,14" fill={color} />
      )}
      {noteType === "staccato" && (
        <rect x="2" y="2" width="12" height="12" rx="1.5" fill={color} />
      )}
    </svg>
  );
}

function getCompactRoleLabel(role: CONTRIBUTION_ROLE): string {
  if (role === CONTRIBUTION_ROLE.MM_PROVIDER) return "MM Provider";
  return getRoleLabel(role);
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

const Tooltip = ({
  node,
  left,
  width,
  top,
  bottom,
  opacity,
  clickable = false,
}: {
  node: any;
  left?: string;
  width?: string;
  bottom?: string;
  top?: string;
  opacity: number;
  clickable?: boolean;
}) => {
  const { data } = node || {};
  const { meta } = data || {};
  if (!meta) return null;

  const { noteType, notesPerBar, composer, piece, movement, section, mm } = meta;
  const { mMSource } = mm;

  const noteStyle = NOTE_TYPE_STYLES[noteType] ?? {
    color: "#00569c",
    label: noteType,
  };

  const npsValue = Number(data.yVal ?? data.y);
  const noteValueLabel = getNoteValueLabelFromNotesPerBar({
    notesPerBar,
    metreNumerator: section?.metreNumerator,
    metreDenominator: section?.metreDenominator,
  });

  // Group contributors by role so repeated roles stay on a single line
  const groupedContributors: Array<{ roleLabel: string; names: string[] }> = [];
  const roleMap = new Map<string, string[]>();
  (mMSource?.contributions ?? []).forEach((contribution: any) => {
    const roleLabel = getCompactRoleLabel(contribution.role);
    const name = contribution.person
      ? cleanText(
          `${contribution.person.firstName ?? ""} ${contribution.person.lastName ?? ""}`,
        )
      : cleanText(contribution.organization?.name ?? "");
    if (!name) return;
    const existing = roleMap.get(roleLabel);
    if (existing) {
      if (!existing.includes(name)) existing.push(name);
    } else {
      const list = [name];
      roleMap.set(roleLabel, list);
      groupedContributors.push({ roleLabel, names: list });
    }
  });

  const positionParts: string[] = [];
  if (movement?.rank) positionParts.push(`Mvt ${movement.rank}`);
  if (section?.rank) positionParts.push(`Sec. ${section.rank}`);
  const positionLabel = positionParts.join(" · ");

  const pieceTitle = piece?.title ? cleanText(piece.title) : "";
  const sourceTitle = mMSource?.title ? cleanText(mMSource.title) : "";
  const showDistinctSourceTitle =
    Boolean(sourceTitle) &&
    sourceTitle.toLowerCase() !== pieceTitle.toLowerCase();

  return (
    <div
      className="rounded-lg bg-base-100/95 text-base-content border border-base-300 shadow-xl fixed pointer-events-none transition-opacity ease-in-out duration-150 overflow-hidden z-50 backdrop-blur-xs"
      style={{ left, top, bottom, width, opacity }}
    >
      {/* Block 1: Top 2-column metric header with colored left border + vertical divider */}
      <div
        className="grid grid-cols-2 divide-x divide-base-300/80 bg-base-200/70 border-b border-base-300"
        style={{ borderLeft: `4px solid ${noteStyle.color}` }}
      >
        <div className="px-3 py-2">
          <div className="text-sm font-bold leading-tight tabular-nums">
            {Number.isFinite(npsValue) ? npsValue.toFixed(2) : "—"}{" "}
            <span className="text-xs font-medium opacity-75">notes/s</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium opacity-85">
            <NoteTypeShape noteType={noteType} color={noteStyle.color} />
            <span>{noteStyle.label}</span>
          </div>
        </div>

        <div className="px-3 py-2 text-left flex flex-col justify-center">
          {noteValueLabel ? (
            <>
              <div className="text-xs font-semibold leading-tight">
                {noteValueLabel}
              </div>
              <div className="text-[11px] opacity-75 mt-0.5 tabular-nums">
                {notesPerBar} notes/bar
              </div>
            </>
          ) : typeof notesPerBar === "number" ? (
            <div className="text-xs font-semibold tabular-nums">
              {notesPerBar} notes/bar
            </div>
          ) : (
            <div className="text-xs opacity-50">—</div>
          )}
        </div>
      </div>

      {/* Block 2: Full-width Tempo Indication + sober MM · Metre */}
      <div className="px-3 py-2 border-b border-base-300/70 space-y-0.5">
        {section?.tempoIndication?.text && (
          <div className="text-sm italic font-medium leading-snug text-secondary">
            {section.tempoIndication.text}
          </div>
        )}
        <div className="text-xs opacity-90 flex flex-wrap items-center gap-x-1.5">
          <span className="font-semibold">
            {getNoteValueLabel(mm.beatUnit)} = {mm.bpm}
          </span>
          <span className="opacity-50">·</span>
          <span>
            <SectionMeter section={section} />
          </span>
        </div>
      </div>

      {/* Block 3: Work title + Composer · Movement / Section */}
      <div className="px-3 py-2 border-b border-base-300/70 space-y-0.5">
        {pieceTitle && (
          <div className="text-xs font-bold leading-snug text-accent">
            {pieceTitle}
          </div>
        )}
        <div className="text-[11px] opacity-80 leading-snug">
          <span>{composer}</span>
          {positionLabel && (
            <>
              <span className="mx-1.5 opacity-50">·</span>
              <span>{positionLabel}</span>
            </>
          )}
        </div>
      </div>

      {/* Block 4: Source & grouped Contributors key-value grid */}
      <div className="px-3 py-2 text-[11px] space-y-1">
        <div className="grid grid-cols-[84px_1fr] gap-x-2 gap-y-1 items-baseline">
          <span className="uppercase text-[10px] font-semibold tracking-wide opacity-55">
            Source
          </span>
          <span className="leading-snug">
            <span className="font-semibold text-info">
              {displaySourceYear(mMSource)}
            </span>
            <span className="mx-1 opacity-50">·</span>
            <span>{getSourceTypeLabel(mMSource.type)}</span>
            {showDistinctSourceTitle && (
              <span className="block opacity-75">{sourceTitle}</span>
            )}
          </span>

          {groupedContributors.map(({ roleLabel, names }) => (
            <React.Fragment key={roleLabel}>
              <span className="uppercase text-[10px] font-semibold tracking-wide opacity-55">
                {roleLabel}
              </span>
              <span className="leading-snug">{names.join(", ")}</span>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Footer click hint */}
      {clickable && (
        <div className="px-3 py-1.5 bg-base-200/50 border-t border-base-300/70 text-[11px] italic opacity-70">
          Click point to inspect source details
        </div>
      )}
    </div>
  );
};

export default Tooltip;
