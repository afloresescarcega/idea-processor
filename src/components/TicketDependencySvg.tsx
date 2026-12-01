import React from 'react';
import type { OwnerArea, TicketSlice } from '../harness/types';

interface TicketDependencySvgProps {
  tickets: TicketSlice[];
  onSelectTicket: (ticket: TicketSlice) => void;
}

const AREA_COLOR: Record<OwnerArea, string> = {
  FE: '#3d5a6c',
  BE: '#9c6644',
  Infra: '#5f7a61',
  UX: '#7b5e7b',
};

export const TicketDependencySvg: React.FC<TicketDependencySvgProps> = ({
  tickets,
  onSelectTicket,
}) => {
  if (tickets.length === 0) return null;

  const phases = Array.from(new Set(tickets.map((t) => t.phase))).sort((a, b) => a - b);
  const width = 320;
  const colW = width / Math.max(1, phases.length);
  const nodeW = Math.min(88, colW - 14);
  const nodeH = 26;
  const rowGap = 36;
  const topPad = 24;

  const posMap = new Map<string, { x: number; y: number; ticket: TicketSlice }>();
  let maxRows = 1;

  phases.forEach((phase, colIdx) => {
    const colTickets = tickets.filter((t) => t.phase === phase);
    maxRows = Math.max(maxRows, colTickets.length);
    colTickets.forEach((t, rowIdx) => {
      const x = colIdx * colW + (colW - nodeW) / 2;
      const y = topPad + rowIdx * rowGap;
      posMap.set(t.id, { x, y, ticket: t });
    });
  });

  const height = topPad + maxRows * rowGap + 6;

  return (
    <div className="ticket-dag-box">
      <div className="mini-eyebrow-row">
        <span className="mini-eyebrow">Dependency Flow</span>
        <span className="dag-hint">Click slice to locate in draft</span>
      </div>

      <svg
        className="ticket-dag-svg"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label="Ticket dependency flow"
      >
        <defs>
          <marker
            id="dag-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M 0 1 L 8 4 L 0 7 z" fill="#8fa0ad" />
          </marker>
        </defs>

        {/* Phase column headers */}
        {phases.map((phase, colIdx) => (
          <text
            key={phase}
            x={colIdx * colW + colW / 2}
            y={12}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="600"
            fill="#8c959f"
            letterSpacing="0.06em"
          >
            {`PHASE ${phase}`}
          </text>
        ))}

        {/* Dependency curves */}
        {tickets.map((t) =>
          t.dependsOn.map((depId) => {
            const from = posMap.get(depId);
            const to = posMap.get(t.id);
            if (!from || !to) return null;
            const x1 = from.x + nodeW;
            const y1 = from.y + nodeH / 2;
            const x2 = to.x - 2;
            const y2 = to.y + nodeH / 2;
            const midX = (x1 + x2) / 2;
            return (
              <path
                key={`${depId}->${t.id}`}
                d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke="#9eb0bc"
                strokeWidth={1.25}
                markerEnd="url(#dag-arrow)"
              />
            );
          })
        )}

        {/* Ticket pills */}
        {tickets.map((t) => {
          const p = posMap.get(t.id);
          if (!p) return null;
          const dotColor = AREA_COLOR[t.area];
          return (
            <g
              key={t.id}
              className="dag-ticket-node"
              onClick={() => onSelectTicket(t)}
              style={{ cursor: 'pointer' }}
            >
              <title>{`${t.id} (${t.area} · ${t.size}): ${t.title}`}</title>
              <rect
                x={p.x}
                y={p.y}
                width={nodeW}
                height={nodeH}
                rx={6}
                fill="#fffefb"
                stroke="#dad4c8"
                strokeWidth={1.1}
              />
              <circle cx={p.x + 10} cy={p.y + nodeH / 2} r={3.2} fill={dotColor} />
              <text
                x={p.x + 18}
                y={p.y + nodeH / 2 + 3.2}
                fontSize="9"
                fontWeight="600"
                fill="#1e242b"
                fontFamily="var(--font-mono)"
              >
                {t.id}
              </text>
              <text
                x={p.x + nodeW - 6}
                y={p.y + nodeH / 2 + 3}
                textAnchor="end"
                fontSize="8"
                fontWeight="600"
                fill={dotColor}
              >
                {t.area}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
