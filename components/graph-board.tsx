"use client";

import { useId, useRef, useState } from "react";
import {
  VIEW,
  classifyShift,
  curveLabel,
  curveFamily,
  curveStroke,
  fromSvg,
  intersectionPoint,
  marketOutcome,
  pathFromSamples,
  quantityDemand,
  quantitySupply,
  samplesForCurve,
  snapPoint,
  toSvg,
  type CurveId,
  type GraphAnswer,
  type PublicGraph,
} from "@/lib/graph/model";

type Drag =
  | { kind: "curve"; curve: CurveId; startX: number; origin: number }
  | { kind: "floor" | "ceiling"; startY: number; origin: number }
  | { kind: "quota"; startX: number; origin: number }
  | { kind: "tax"; startY: number; origin: number }
  | { kind: "e1" | "e2" };

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function labelSpot(curve: CurveId, shift: number, tax: number): { x: number; y: number } {
  if (curveFamily(curve) === "vertical") return { x: clamp(40 + shift + 1.5, 4, 90), y: 86 };
  const samples = samplesForCurve(curve, shift, tax).filter((point) => point.x >= 8 && point.x <= 90 && point.y >= 14 && point.y <= 88);
  return samples[samples.length - 1] ?? { x: 70, y: 30 };
}

function shiftText(value: number): string {
  const direction = classifyShift(value);
  if (direction === "none") return "on the original curve";
  return `shifted ${direction}`;
}

export function GraphBoard({
  graph,
  value,
  onChange,
  readOnly = false,
  annotated = false,
}: {
  graph: PublicGraph;
  value: GraphAnswer;
  onChange?: (next: GraphAnswer) => void;
  readOnly?: boolean;
  annotated?: boolean;
}) {
  const clipId = useId().replace(/:/g, "");
  const valueRef = useRef(value);
  valueRef.current = value;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [live, setLive] = useState("Graph ready.");
  const editable = !readOnly && !!onChange;

  function emit(next: GraphAnswer, message: string) {
    valueRef.current = next;
    onChange?.(next);
    setLive(message);
  }

  function setShift(curve: CurveId, next: number, announce = true) {
    const current = valueRef.current;
    emit(
      { ...current, shifts: { ...current.shifts, [curve]: clamp(next, -28, 28) } },
      announce ? `${curveLabel(graph, curve)} ${shiftText(next)}.` : live,
    );
  }

  function pointerData(event: React.PointerEvent) {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0, sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * VIEW.w;
    const sy = ((event.clientY - rect.top) / rect.height) * VIEW.h;
    const data = fromSvg(sx, sy);
    return { ...data, sx, sy };
  }

  function hit(event: React.PointerEvent): Drag | null {
    const point = pointerData(event);
    const near = (sx: number, sy: number) => Math.hypot(point.sx - sx, point.sy - sy) < 16;
    const currentValue = valueRef.current;
    for (const mark of ["e2", "e1"] as const) {
      const placed = currentValue[mark];
      if (!placed) continue;
      const dot = toSvg(placed);
      if (near(dot.x, dot.y)) return { kind: mark };
    }
    if (currentValue.floor != null && graph.tools.includes("floor")) {
      const y = toSvg({ x: 0, y: currentValue.floor }).y;
      if (Math.abs(point.sy - y) < 12) return { kind: "floor", startY: point.y, origin: currentValue.floor };
    }
    if (currentValue.ceiling != null && graph.tools.includes("ceiling")) {
      const y = toSvg({ x: 0, y: currentValue.ceiling }).y;
      if (Math.abs(point.sy - y) < 12) return { kind: "ceiling", startY: point.y, origin: currentValue.ceiling };
    }
    if (currentValue.quota != null && graph.tools.includes("quota")) {
      const x = toSvg({ x: currentValue.quota, y: 0 }).x;
      if (Math.abs(point.sx - x) < 12) return { kind: "quota", startX: point.x, origin: currentValue.quota };
    }
    let best: { curve: CurveId; distance: number } | null = null;
    for (const curve of graph.draggable) {
      const tax = curve === "supply" || curve === "lfSupply" ? currentValue.tax ?? 0 : 0;
      for (const sample of samplesForCurve(curve, currentValue.shifts[curve] ?? 0, tax)) {
        const svg = toSvg(sample);
        const distance = Math.hypot(point.sx - svg.x, point.sy - svg.y);
        if (!best || distance < best.distance) best = { curve, distance };
      }
    }
    if (best && best.distance < 16) {
      return { kind: "curve", curve: best.curve, startX: point.x, origin: currentValue.shifts[best.curve] ?? 0 };
    }
    if (currentValue.tax != null && graph.tools.includes("tax")) {
      return { kind: "tax", startY: point.y, origin: currentValue.tax };
    }
    return null;
  }

  function onPointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (!editable) return;
    const point = pointerData(event);
    const target = hit(event);
    if (target) {
      drag.current = target;
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (graph.marks.length > 0 && point.x >= -2 && point.x <= 102 && point.y >= -2 && point.y <= 102) {
      const current = valueRef.current;
      const snapped = snapPoint(graph.type, current, point);
      const which = !current.e1 ? "e1" : "e2";
      emit({ ...current, [which]: snapped }, which === "e1" ? "E1 placed. Dotted lines show P1 and Q1." : "E2 placed. Dotted lines show P2 and Q2.");
      drag.current = { kind: which };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  function onPointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const current = drag.current;
    if (!current || !editable) return;
    const point = pointerData(event);
    const latest = valueRef.current;
    if (current.kind === "curve") {
      setShift(current.curve, current.origin + (point.x - current.startX));
    } else if (current.kind === "floor" || current.kind === "ceiling") {
      const next = clamp(current.origin + (point.y - current.startY), 4, 96);
      emit({ ...latest, [current.kind]: next }, `${current.kind === "floor" ? "Price floor" : "Price ceiling"} moved.`);
    } else if (current.kind === "quota") {
      const next = clamp(current.origin + (point.x - current.startX), 4, 96);
      emit({ ...latest, quota: next }, "Quota moved.");
    } else if (current.kind === "tax") {
      const next = clamp(current.origin + (current.startY - point.y), 0, 36);
      emit({ ...latest, tax: next }, "Wedge resized.");
    } else if (current.kind === "e1" || current.kind === "e2") {
      const snapped = snapPoint(graph.type, latest, point);
      emit({ ...latest, [current.kind]: snapped }, `${current.kind.toUpperCase()} moved.`);
    }
  }

  function onPointerUp() {
    drag.current = null;
  }

  const help = [
    "Drag a curve left or right, or use the buttons.",
    graph.tools.includes("floor") ? "Place the price floor and drag it up or down." : "",
    graph.tools.includes("ceiling") ? "Place the price ceiling and drag it up or down." : "",
    graph.tools.includes("quota") ? "Place the quota and drag it left or right." : "",
    graph.tools.includes("tax") ? "Add the wedge, then drag to change the gap." : "",
    graph.marks.includes("e2")
      ? "Tap the original intersection for E1, then the new intersection for E2."
      : graph.marks.includes("e1")
        ? "Tap the original intersection for E1."
        : "",
  ]
    .filter(Boolean)
    .join(" ");

  const pair =
    graph.type === "market"
      ? { hD: value.shifts.demand ?? 0, hS: value.shifts.supply ?? 0 }
      : graph.type === "loanable"
        ? { hD: value.shifts.lfDemand ?? 0, hS: value.shifts.lfSupply ?? 0 }
        : null;
  const outcome = pair ? marketOutcome(pair.hD, pair.hS, value) : null;

  return (
    <div className="graph-board">
      <p className="muted" id={`${clipId}-help`}>{readOnly ? "Review diagram." : help}</p>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
        role="group"
        aria-describedby={`${clipId}-help`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <title>{`${graph.axis.y} against ${graph.axis.x}`}</title>
        <rect x={VIEW.left} y={VIEW.top} width={VIEW.right - VIEW.left} height={VIEW.bottom - VIEW.top} fill="none" stroke="var(--line)" />
        {[25, 50, 75].map((tick) => {
          const vertical = toSvg({ x: tick, y: 0 }).x;
          const horizontal = toSvg({ x: 0, y: tick }).y;
          return (
            <g key={tick} stroke="var(--line)" strokeWidth="1">
              <line x1={vertical} x2={vertical} y1={VIEW.top} y2={VIEW.bottom} />
              <line x1={VIEW.left} x2={VIEW.right} y1={horizontal} y2={horizontal} />
            </g>
          );
        })}
        <text x="18" y={(VIEW.top + VIEW.bottom) / 2} transform={`rotate(-90 18 ${(VIEW.top + VIEW.bottom) / 2})`} textAnchor="middle" fill="var(--muted)" fontSize="13">
          {graph.axis.y}
        </text>
        <text x={VIEW.right} y={VIEW.bottom + 28} textAnchor="end" fill="var(--muted)" fontSize="13">
          {graph.axis.x}
        </text>
        <clipPath id={clipId}>
          <rect x={VIEW.left} y={VIEW.top} width={VIEW.right - VIEW.left} height={VIEW.bottom - VIEW.top} />
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          {graph.draggable.map((curve) => (
            <path key={`ghost-${curve}`} d={pathFromSamples(samplesForCurve(curve, 0, 0))} fill="none" stroke="var(--ghost)" strokeWidth="1.5" strokeDasharray="4 4" />
          ))}
          {(graph.guides ?? []).map((curve) => {
            const shift = curve === "mr" ? value.shifts.demand ?? 0 : 0;
            return <path key={curve} d={pathFromSamples(samplesForCurve(curve, shift))} fill="none" stroke={curveStroke(curve)} strokeWidth="2" />;
          })}
          {graph.draggable.map((curve) => {
            const tax = curve === "supply" || curve === "lfSupply" ? value.tax ?? 0 : 0;
            const samples = samplesForCurve(curve, value.shifts[curve] ?? 0, tax);
            return (
              <path key={curve} d={pathFromSamples(samples)} fill="none" stroke={curveStroke(curve)} strokeWidth="2.75" />
            );
          })}
          {value.floor != null ? <ControlLine horizontal value={value.floor} label="Price floor" /> : null}
          {value.ceiling != null ? <ControlLine horizontal value={value.ceiling} label="Price ceiling" /> : null}
          {value.quota != null ? <ControlLine horizontal={false} value={value.quota} label="Quota" /> : null}
          {outcome && value.tax ? (
            <line
              x1={toSvg(outcome).x}
              x2={toSvg(outcome).x}
              y1={toSvg({ x: 0, y: outcome.y }).y}
              y2={toSvg({ x: 0, y: outcome.sellerY ?? outcome.y }).y}
              stroke="var(--floor)"
              strokeWidth="3"
            />
          ) : null}
          {pair && value.ceiling != null ? (
            <QuantityGap price={value.ceiling} qd={quantityDemand(value.ceiling, pair.hD)} qs={quantitySupply(value.ceiling, pair.hS, value.tax ?? 0)} />
          ) : null}
          {pair && value.floor != null ? (
            <QuantityGap price={value.floor} qd={quantityDemand(value.floor, pair.hD)} qs={quantitySupply(value.floor, pair.hS, value.tax ?? 0)} />
          ) : null}
          {pair && value.quota != null ? (
            <QuantityGap
              price={90 + pair.hD - value.quota}
              qd={value.quota}
              qs={quantitySupply(90 + pair.hD - value.quota, pair.hS, value.tax ?? 0)}
              label="quota"
            />
          ) : null}
          {pair && value.tax && outcome?.sellerY != null ? <DeadweightLoss hD={pair.hD} hS={pair.hS} tax={value.tax} /> : null}
        </g>
        {value.e1 ? <EquilibriumMark point={value.e1} name="E1" price="P1" quantity="Q1" /> : null}
        {value.e2 ? <EquilibriumMark point={value.e2} name="E2" price="P2" quantity="Q2" /> : null}
        {outcome && value.tax && outcome.sellerY != null ? (
          <g>
            <text x={toSvg(outcome).x + 8} y={toSvg({ x: 0, y: outcome.y }).y - 4} fontSize="12" fontWeight="700" fill="var(--ink)">Pb</text>
            <text x={toSvg(outcome).x + 8} y={toSvg({ x: 0, y: outcome.sellerY }).y + 12} fontSize="12" fontWeight="700" fill="var(--ink)">Ps</text>
          </g>
        ) : null}
        {graph.draggable.map((curve) => {
          const tax = curve === "supply" || curve === "lfSupply" ? value.tax ?? 0 : 0;
          const spot = labelSpot(curve, value.shifts[curve] ?? 0, tax);
          const pos = toSvg(spot);
          return (
            <text key={`label-${curve}`} x={pos.x} y={pos.y} fontSize="13" fontWeight="700" fill="var(--ink)">
              {curveLabel(graph, curve)}
            </text>
          );
        })}
      </svg>
      <p className="legend" aria-hidden="true">
        <span><i className="swatch" style={{ background: "var(--ghost)" }} /> original</span>
        <span><i className="swatch" style={{ background: "var(--demand)" }} /> downward curve</span>
        <span><i className="swatch" style={{ background: "var(--supply)" }} /> upward curve</span>
        {graph.tools.includes("point") ? <span><i className="swatch" style={{ background: "var(--ink)", height: "0.55rem", borderRadius: "99px" }} /> your mark</span> : null}
      </p>
      {editable ? (
        <div className="graph-tools">
          {graph.draggable.map((curve) => (
            <div className="tool-group" key={curve}>
              <strong>{curveLabel(graph, curve)}</strong>
              <span className="muted">{shiftText(value.shifts[curve] ?? 0)}</span>
              <button type="button" className="text-btn" onClick={() => setShift(curve, (value.shifts[curve] ?? 0) - 4)}>Left</button>
              <button type="button" className="text-btn" onClick={() => setShift(curve, (value.shifts[curve] ?? 0) + 4)}>Right</button>
            </div>
          ))}
          {graph.tools.includes("floor") ? (
            <ControlButtons
              label="Price floor"
              placed={value.floor != null}
              onAdd={() => emit({ ...value, floor: 50 }, "Price floor added. Drag it above or below equilibrium.")}
              onNudge={(delta) => emit({ ...value, floor: clamp((value.floor ?? 50) + delta, 4, 96) }, "Price floor moved.")}
              onClear={() => emit({ ...value, floor: null }, "Price floor removed.")}
            />
          ) : null}
          {graph.tools.includes("ceiling") ? (
            <ControlButtons
              label="Price ceiling"
              placed={value.ceiling != null}
              onAdd={() => emit({ ...value, ceiling: 50 }, "Price ceiling added.")}
              onNudge={(delta) => emit({ ...value, ceiling: clamp((value.ceiling ?? 50) + delta, 4, 96) }, "Price ceiling moved.")}
              onClear={() => emit({ ...value, ceiling: null }, "Price ceiling removed.")}
            />
          ) : null}
          {graph.tools.includes("quota") ? (
            <ControlButtons
              label="Quota"
              placed={value.quota != null}
              horizontal
              onAdd={() => emit({ ...value, quota: 40 }, "Quota added.")}
              onNudge={(delta) => emit({ ...value, quota: clamp((value.quota ?? 40) + delta, 4, 96) }, "Quota moved.")}
              onClear={() => emit({ ...value, quota: null }, "Quota removed.")}
            />
          ) : null}
          {graph.tools.includes("tax") ? (
            <div className="tool-group">
              <strong>Wedge</strong>
              {value.tax == null ? (
                <button type="button" className="text-btn" onClick={() => emit({ ...value, tax: 10 }, "Wedge added.")}>Add wedge</button>
              ) : (
                <>
                  <button type="button" className="text-btn" onClick={() => emit({ ...value, tax: clamp(value.tax! - 2, 0, 36) }, "Wedge smaller.")}>Smaller</button>
                  <button type="button" className="text-btn" onClick={() => emit({ ...value, tax: clamp(value.tax! + 2, 0, 36) }, "Wedge larger.")}>Larger</button>
                  <button type="button" className="text-btn" onClick={() => emit({ ...value, tax: null }, "Wedge removed.")}>Remove</button>
                </>
              )}
            </div>
          ) : null}
          {graph.marks.length > 0 ? (
            <div className="tool-group">
              <strong>Equilibria</strong>
              <button type="button" className="text-btn" onClick={() => {
                const current = valueRef.current;
                const guess = snapPoint(graph.type, { ...current, shifts: {}, tax: null }, { x: 40, y: 50 });
                emit({ ...current, e1: guess }, "E1 placed at the original equilibrium.");
              }}>{value.e1 ? "E1 set" : "Place E1"}</button>
              {graph.marks.includes("e2") ? (
                <button type="button" className="text-btn" onClick={() => {
                  const current = valueRef.current;
                  const guess = intersectionPoint(graph.type, current) ?? { x: 50, y: 50 };
                  emit({ ...current, e2: guess }, "E2 placed at the intersection of the curves you drew.");
                }}>{value.e2 ? "E2 set" : "Place E2"}</button>
              ) : null}
              <button type="button" className="text-btn" onClick={() => emit({ ...valueRef.current, e1: null, e2: null }, "Marks removed.")}>Remove</button>
            </div>
          ) : null}
        </div>
      ) : null}
      <p className="live" aria-live="polite">{live}</p>
    </div>
  );
}

function EquilibriumMark({
  point,
  name,
  price,
  quantity,
}: {
  point: { x: number; y: number };
  name: string;
  price: string;
  quantity: string;
}) {
  const dot = toSvg(point);
  const axisY = toSvg({ x: 0, y: 0 }).y;
  const axisX = toSvg({ x: 0, y: point.y }).x;
  return (
    <g>
      <line x1={dot.x} x2={dot.x} y1={dot.y} y2={axisY} stroke="var(--ink)" strokeWidth="1.25" strokeDasharray="3 3" />
      <line x1={dot.x} x2={axisX} y1={dot.y} y2={dot.y} stroke="var(--ink)" strokeWidth="1.25" strokeDasharray="3 3" />
      <circle cx={dot.x} cy={dot.y} r="6" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
      <text x={dot.x + 8} y={dot.y - 8} fontSize="13" fontWeight="700" fill="var(--ink)">{name}</text>
      <text x={axisX + 4} y={dot.y - 4} fontSize="12" fontWeight="700" fill="var(--ink)">{price}</text>
      <text x={dot.x + 4} y={axisY - 4} fontSize="12" fontWeight="700" fill="var(--ink)">{quantity}</text>
    </g>
  );
}

function QuantityGap({ price, qd, qs, label }: { price: number; qd: number; qs: number; label?: string }) {
  const left = Math.min(qd, qs);
  const right = Math.max(qd, qs);
  const y = toSvg({ x: 0, y: price }).y;
  const x1 = toSvg({ x: left, y: 0 }).x;
  const x2 = toSvg({ x: right, y: 0 }).x;
  const shortage = qd > qs;
  return (
    <g>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke="var(--miss)" strokeWidth="5" strokeLinecap="round" />
      <line x1={x1} x2={x1} y1={y} y2={VIEW.bottom} stroke="var(--ink)" strokeWidth="1.1" strokeDasharray="3 3" />
      <line x1={x2} x2={x2} y1={y} y2={VIEW.bottom} stroke="var(--ink)" strokeWidth="1.1" strokeDasharray="3 3" />
      <text x={(x1 + x2) / 2} y={y - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--miss)">
        {label ?? (shortage ? "shortage" : "surplus")}
      </text>
      <text x={toSvg({ x: qd, y: 0 }).x} y={VIEW.bottom - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">Qd</text>
      <text x={toSvg({ x: qs, y: 0 }).x} y={VIEW.bottom - 22} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">Qs</text>
    </g>
  );
}

function DeadweightLoss({ hD, hS, tax }: { hD: number; hS: number; tax: number }) {
  const before = marketOutcome(hD, hS, { floor: null, ceiling: null, quota: null, tax: null });
  const after = marketOutcome(hD, hS, { floor: null, ceiling: null, quota: null, tax });
  if (!before || !after || after.sellerY == null) return null;
  const a = toSvg(before);
  const buyer = toSvg(after);
  const seller = toSvg({ x: after.x, y: after.sellerY });
  return <polygon points={`${buyer.x},${buyer.y} ${seller.x},${seller.y} ${a.x},${a.y}`} fill="var(--floor)" opacity="0.28" />;
}

function ControlLine({ horizontal, value, label }: { horizontal: boolean; value: number; label: string }) {
  if (horizontal) {
    const y = toSvg({ x: 0, y: value }).y;
    return (
      <g>
        <line x1={VIEW.left} x2={VIEW.right} y1={y} y2={y} stroke="var(--floor)" strokeWidth="2" />
        <text x={VIEW.left + 6} y={y - 6} fill="var(--floor)" fontSize="12">{label}</text>
      </g>
    );
  }
  const x = toSvg({ x: value, y: 0 }).x;
  return (
    <g>
      <line x1={x} x2={x} y1={VIEW.top} y2={VIEW.bottom} stroke="var(--floor)" strokeWidth="2" />
      <text x={x + 6} y={VIEW.top + 16} fill="var(--floor)" fontSize="12">{label}</text>
    </g>
  );
}

function ControlButtons({
  label,
  placed,
  horizontal = false,
  onAdd,
  onNudge,
  onClear,
}: {
  label: string;
  placed: boolean;
  horizontal?: boolean;
  onAdd: () => void;
  onNudge: (delta: number) => void;
  onClear: () => void;
}) {
  return (
    <div className="tool-group">
      <strong>{label}</strong>
      {placed ? (
        <>
          <button type="button" className="text-btn" onClick={() => onNudge(horizontal ? -4 : 4)}>{horizontal ? "Left" : "Up"}</button>
          <button type="button" className="text-btn" onClick={() => onNudge(horizontal ? 4 : -4)}>{horizontal ? "Right" : "Down"}</button>
          <button type="button" className="text-btn" onClick={onClear}>Remove</button>
        </>
      ) : (
        <button type="button" className="text-btn" onClick={onAdd}>Add</button>
      )}
    </div>
  );
}
