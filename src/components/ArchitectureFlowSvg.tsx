import React from 'react';
import type { ArchitectureEdge, ArchitectureNode } from '../harness/types';

interface ArchitectureFlowSvgProps {
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
}

const LAYER_ORDER: ArchitectureNode['layer'][] = ['fe', 'api', 'service', 'data'];

const LAYER_META: Record<
  ArchitectureNode['layer'],
  { label: string; fill: string; stroke: string; text: string }
> = {
  fe: { label: 'FE', fill: '#edf4f7', stroke: '#7ea2b5', text: '#264556' },
  api: { label: 'API', fill: '#f6efe8', stroke: '#c58f6a', text: '#6f4224' },
  service: { label: 'SVC', fill: '#eef4ef', stroke: '#84a587', text: '#355437' },
  data: { label: 'DATA', fill: '#f3eff7', stroke: '#a18ab5', text: '#4a385c' },
};

export const ArchitectureFlowSvg: React.FC<ArchitectureFlowSvgProps> = ({ nodes, edges }) => {
  if (nodes.length === 0) return null;

  const width = 320;
  const rowGap = 54;
  const topPad = 14;
  const boxH = 28;
  const leftLabelW = 36;
  const usableW = width - leftLabelW - 10;

  const activeLayers = LAYER_ORDER.filter((layer) => nodes.some((n) => n.layer === layer));
  const positions = new Map<string, { x: number; y: number; w: number; h: number }>();

  activeLayers.forEach((layer, rowIdx) => {
    const rowNodes = nodes.filter((n) => n.layer === layer);
    const y = topPad + rowIdx * rowGap;
    const count = rowNodes.length;
    const gap = 8;
    const boxW = Math.min(138, (usableW - gap * (count - 1)) / count);
    const totalW = count * boxW + (count - 1) * gap;
    const startX = leftLabelW + (usableW - totalW) / 2;

    rowNodes.forEach((node, colIdx) => {
      positions.set(node.id, {
        x: startX + colIdx * (boxW + gap),
        y,
        w: boxW,
        h: boxH,
      });
    });
  });

  const height = topPad + activeLayers.length * rowGap;

  return (
    <div className="arch-diagram-box">
      <div className="mini-eyebrow-row">
        <span className="mini-eyebrow">Data-Flow Sketch</span>
        <span className="arch-legend-pill">
          <i className="legend-dot-changed" /> Changed
        </span>
      </div>

      <svg
        className="arch-flow-svg"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label="Architecture data flow diagram"
      >
        <defs>
          <marker
            id="arch-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 8 4 L 0 7 z" fill="#5c7788" />
          </marker>
        </defs>

        {/* Tier guide labels */}
        {activeLayers.map((layer, rowIdx) => {
          const y = topPad + rowIdx * rowGap + boxH / 2 + 3;
          return (
            <text
              key={layer}
              x={6}
              y={y}
              fontSize="8.5"
              fontWeight="600"
              fill="#8c959f"
              letterSpacing="0.06em"
            >
              {LAYER_META[layer].label}
            </text>
          );
        })}

        {/* Edges */}
        {edges.map((edge, idx) => {
          const from = positions.get(edge.from);
          const to = positions.get(edge.to);
          if (!from || !to) return null;

          const sameRow = Math.abs(from.y - to.y) < 4;
          let d: string;
          let labelX: number;
          let labelY: number;

          if (sameRow) {
            const leftToRight = from.x < to.x;
            const x1 = leftToRight ? from.x + from.w : from.x;
            const x2 = leftToRight ? to.x : to.x + to.w;
            const yMid = from.y + from.h / 2;
            d = `M ${x1} ${yMid} L ${x2} ${yMid}`;
            labelX = (x1 + x2) / 2;
            labelY = yMid - 5;
          } else {
            const x1 = from.x + from.w / 2;
            const y1 = from.y + from.h;
            const x2 = to.x + to.w / 2;
            const y2 = to.y - 2;
            const midY = (y1 + y2) / 2;
            d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
            labelX = (x1 + x2) / 2;
            labelY = midY + 3;
          }

          return (
            <g key={`${edge.from}_${edge.to}_${idx}`}>
              <path
                d={d}
                fill="none"
                stroke={edge.isNew ? '#3d5a6c' : '#a4aeb7'}
                strokeWidth={edge.isNew ? 1.5 : 1.1}
                strokeDasharray={edge.isNew ? undefined : '3 2'}
                markerEnd="url(#arch-arrow)"
              />
              {edge.label && !sameRow && (
                <g>
                  <rect
                    x={labelX - Math.min(72, edge.label.length * 2.6 + 8)}
                    y={labelY - 8}
                    width={Math.min(144, edge.label.length * 5.2 + 16)}
                    height={12}
                    rx={6}
                    fill="#fffefb"
                    stroke="#e5e0d5"
                    strokeWidth={0.8}
                  />
                  <text
                    x={labelX}
                    y={labelY + 0.5}
                    textAnchor="middle"
                    fontSize="8"
                    fill="#4e5c68"
                    fontFamily="var(--font-mono)"
                  >
                    {edge.label.length > 26 ? `${edge.label.slice(0, 25)}…` : edge.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Nodes */}
        {nodes.map((node) => {
          const pos = positions.get(node.id);
          if (!pos) return null;
          const style = LAYER_META[node.layer];
          return (
            <g key={node.id}>
              <rect
                x={pos.x}
                y={pos.y}
                width={pos.w}
                height={pos.h}
                rx={6}
                fill={style.fill}
                stroke={node.isChanged ? style.stroke : '#d8d3c9'}
                strokeWidth={node.isChanged ? 1.6 : 1}
              />
              {node.isChanged && (
                <circle cx={pos.x + pos.w - 7} cy={pos.y + 7} r={2.6} fill={style.stroke} />
              )}
              <text
                x={pos.x + pos.w / 2}
                y={pos.y + pos.h / 2 + 3.5}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill={style.text}
              >
                {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
