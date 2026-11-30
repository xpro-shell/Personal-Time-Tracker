import * as d3 from 'd3';
import { Calendar, Flame, RotateCcw } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import { parseLocalYmd } from '../lib/sessionRollover';
import { normalizeVaultEntryYmd, roundHours2 } from '../lib/vaultSummary';
import { VaultEntry } from '../types/tracker';

export type DebtChartScope = 'week' | 'last_week' | 'all_time';
export type DebtChartLayout = 'cluster' | 'timeline';

interface StudyDebtBubbleChartProps {
  vaultEntries: VaultEntry[];
  activeVaultScope: DebtChartScope;
  weekStartYmd: string;
  weekEndYmd: string;
  lastWeekStartYmd: string;
  lastWeekEndYmd: string;
  onSelectVaultScope?: (scope: DebtChartScope) => void;
  onCarryForwardDateEntry?: (entry: VaultEntry) => void;
}

export interface DebtBubbleDatum {
  date: string;
  shortDate: string;
  fullDate: string;
  minutesOwed: number;
  hoursOwed: number;
  entryCount: number;
  primaryNote: string;
  entries: VaultEntry[];
}

interface BubbleSimNode extends d3.SimulationNodeDatum, DebtBubbleDatum {
  r: number;
  x: number;
  y: number;
}

function formatMinutesHm(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h 00m`;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

export const StudyDebtBubbleChart: React.FC<StudyDebtBubbleChartProps> = ({
  vaultEntries,
  activeVaultScope,
  weekStartYmd,
  weekEndYmd,
  lastWeekStartYmd,
  lastWeekEndYmd,
  onSelectVaultScope,
  onCarryForwardDateEntry,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [chartWidth, setChartWidth] = useState<number>(760);
  const [layoutMode, setLayoutMode] = useState<DebtChartLayout>('cluster');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredBubble, setHoveredBubble] = useState<{
    datum: DebtBubbleDatum;
    x: number;
    y: number;
    r: number;
  } | null>(null);

  // Track whether this week has any unreconciled study debt; if not on initial mount, show All Time by default
  const hasThisWeekStudyDebt = useMemo(
    () =>
      vaultEntries.some((entry) => {
        if (entry.type !== 'unreconciled_study_debt' || (entry.hoursLost || 0) <= 0) return false;
        const ymd = normalizeVaultEntryYmd(entry.date || '');
        return !!ymd && ymd >= weekStartYmd && ymd <= weekEndYmd;
      }),
    [vaultEntries, weekStartYmd, weekEndYmd]
  );

  const [chartScope, setChartScope] = useState<DebtChartScope>(() =>
    activeVaultScope === 'week' && !hasThisWeekStudyDebt ? 'all_time' : activeVaultScope
  );

  // Sync chart scope whenever parent tab switcher explicitly changes
  const prevParentScopeRef = useRef<DebtChartScope>(activeVaultScope);
  useEffect(() => {
    if (prevParentScopeRef.current !== activeVaultScope) {
      prevParentScopeRef.current = activeVaultScope;
      setChartScope(activeVaultScope);
      setSelectedDate(null);
      setHoveredBubble(null);
    }
  }, [activeVaultScope]);

  // Measure responsive SVG width
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 120) setChartWidth(w);
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Aggregate unreconciled_study_debt entries by specific YYYY-MM-DD date
  const allDebtDaysCount = useMemo(() => {
    const dates = new Set<string>();
    for (const entry of vaultEntries) {
      if (entry.type !== 'unreconciled_study_debt' || (entry.hoursLost || 0) <= 0) continue;
      const ymd = normalizeVaultEntryYmd(entry.date || '');
      if (ymd) dates.add(ymd);
    }
    return dates.size;
  }, [vaultEntries]);

  const debtData = useMemo<DebtBubbleDatum[]>(() => {
    const byDate = new Map<
      string,
      { minutesRaw: number; entries: VaultEntry[]; notes: string[] }
    >();

    for (const entry of vaultEntries) {
      if (entry.type !== 'unreconciled_study_debt') continue;
      const hours = typeof entry.hoursLost === 'number' && Number.isFinite(entry.hoursLost)
        ? Math.max(0, entry.hoursLost)
        : 0;
      if (hours <= 0) continue;

      const ymd = normalizeVaultEntryYmd(entry.date || '');
      if (!ymd) continue;

      if (chartScope === 'week' && (ymd < weekStartYmd || ymd > weekEndYmd)) continue;
      if (chartScope === 'last_week' && (ymd < lastWeekStartYmd || ymd > lastWeekEndYmd)) continue;

      const mins = Math.max(1, Math.round(hours * 60));
      const existing = byDate.get(ymd);
      if (existing) {
        existing.minutesRaw += mins;
        existing.entries.push(entry);
        if (entry.note?.trim()) existing.notes.push(entry.note.trim());
      } else {
        byDate.set(ymd, {
          minutesRaw: mins,
          entries: [entry],
          notes: entry.note?.trim() ? [entry.note.trim()] : [],
        });
      }
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ymd, group]) => {
        const d = parseLocalYmd(ymd);
        return {
          date: ymd,
          shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          fullDate: d.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          minutesOwed: group.minutesRaw,
          hoursOwed: roundHours2(group.minutesRaw / 60),
          entryCount: group.entries.length,
          primaryNote: group.notes[0] || '',
          entries: group.entries,
        };
      });
  }, [vaultEntries, chartScope, weekStartYmd, weekEndYmd, lastWeekStartYmd, lastWeekEndYmd]);

  const totalMinutesOwed = useMemo(
    () => d3.sum(debtData, (d) => d.minutesOwed),
    [debtData]
  );

  const selectedDatum = useMemo(
    () => (selectedDate ? debtData.find((d) => d.date === selectedDate) ?? null : null),
    [debtData, selectedDate]
  );

  // Clear stale selection if scope changes
  useEffect(() => {
    if (selectedDate && !debtData.some((d) => d.date === selectedDate)) {
      setSelectedDate(null);
    }
  }, [debtData, selectedDate]);

  const chartHeight = chartWidth < 520 ? 300 : 340;

  // D3 Layout & SVG Rendering
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (debtData.length === 0) return;

    const width = Math.max(280, chartWidth);
    const height = chartHeight;
    const isTimeline = layoutMode === 'timeline';
    const bottomAxisHeight = isTimeline ? 42 : 16;
    const usableHeight = height - bottomAxisHeight;
    const pad = 16;

    const maxMinutes = d3.max(debtData, (d) => d.minutesOwed) ?? 60;
    const rawMinR = width < 480 ? 18 : 22;
    const rawMaxR = Math.min(72, Math.max(42, Math.floor(Math.min(width, usableHeight) * 0.23)));

    const radiusScale = d3
      .scaleSqrt<number, number>()
      .domain([0, Math.max(60, maxMinutes)])
      .range([rawMinR, rawMaxR]);

    // Ensure total bubble area fits cleanly inside viewport even with many dates
    const rawRadii = debtData.map((d) => Math.max(rawMinR, radiusScale(d.minutesOwed)));
    const totalCircleArea = d3.sum(rawRadii, (r) => Math.PI * r * r);
    const maxBudgetArea = (width - pad * 2) * (usableHeight - pad * 2) * 0.44;
    const fitFactor =
      totalCircleArea > maxBudgetArea ? Math.sqrt(maxBudgetArea / totalCircleArea) : 1;

    const xPointScale = d3
      .scalePoint<string>()
      .domain(debtData.map((d) => d.date))
      .range([pad + rawMaxR * fitFactor, width - pad - rawMaxR * fitFactor])
      .padding(0.45);

    const simNodes: BubbleSimNode[] = debtData.map((d, i) => {
      const r = Math.max(15, Math.round(Math.max(rawMinR, radiusScale(d.minutesOwed)) * fitFactor));
      const initialX = isTimeline
        ? (xPointScale(d.date) ?? width / 2)
        : width / 2 + (i - (debtData.length - 1) / 2) * 14;
      const initialY = usableHeight / 2 + ((i % 3) - 1) * 8;
      return {
        ...d,
        r,
        x: initialX,
        y: initialY,
      };
    });

    const simulation = d3
      .forceSimulation<BubbleSimNode>(simNodes)
      .force(
        'x',
        isTimeline
          ? d3.forceX<BubbleSimNode>((d) => xPointScale(d.date) ?? width / 2).strength(0.55)
          : d3.forceX<BubbleSimNode>(width / 2).strength(0.085)
      )
      .force('y', d3.forceY<BubbleSimNode>(usableHeight / 2).strength(isTimeline ? 0.22 : 0.12))
      .force(
        'collide',
        d3.forceCollide<BubbleSimNode>((d) => d.r + 5).strength(0.96).iterations(3)
      )
      .stop();

    for (let tick = 0; tick < 220; tick++) {
      simulation.tick();
      for (const node of simNodes) {
        node.x = Math.max(pad + node.r, Math.min(width - pad - node.r, node.x));
        node.y = Math.max(pad + node.r, Math.min(usableHeight - pad - node.r, node.y));
      }
    }

    // SVG Definitions: rich crimson bubble gradient & soft red glow filter
    const defs = svg.append('defs');

    const grad = defs
      .append('radialGradient')
      .attr('id', 'study-debt-red-bubble-grad')
      .attr('cx', '35%')
      .attr('cy', '30%')
      .attr('r', '70%');

    grad.append('stop').attr('offset', '0%').attr('stop-color', '#f87171');
    grad.append('stop').attr('offset', '52%').attr('stop-color', '#dc2626');
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#7f1d1d');

    const selectedGrad = defs
      .append('radialGradient')
      .attr('id', 'study-debt-red-bubble-selected')
      .attr('cx', '35%')
      .attr('cy', '30%')
      .attr('r', '70%');

    selectedGrad.append('stop').attr('offset', '0%').attr('stop-color', '#fca5a5');
    selectedGrad.append('stop').attr('offset', '48%').attr('stop-color', '#ef4444');
    selectedGrad.append('stop').attr('offset', '100%').attr('stop-color', '#991b1b');

    const glowFilter = defs
      .append('filter')
      .attr('id', 'study-debt-red-glow')
      .attr('x', '-30%')
      .attr('y', '-30%')
      .attr('width', '160%')
      .attr('height', '160%');

    glowFilter
      .append('feDropShadow')
      .attr('dx', 0)
      .attr('dy', 4)
      .attr('stdDeviation', 6)
      .attr('flood-color', '#dc2626')
      .attr('flood-opacity', 0.35);

    // Subtle baseline & chronological labels in Timeline mode
    if (isTimeline) {
      const axisY = height - 26;
      svg
        .append('line')
        .attr('x1', pad)
        .attr('x2', width - pad)
        .attr('y1', axisY)
        .attr('y2', axisY)
        .attr('stroke', 'var(--chart-grid, #27272a)')
        .attr('stroke-width', 1);

      const maxTicks = width < 520 ? 5 : 9;
      const tickStep = Math.max(1, Math.ceil(simNodes.length / maxTicks));

      const axisGroup = svg.append('g').attr('class', 'debt-timeline-axis');
      simNodes.forEach((node, idx) => {
        if (idx % tickStep !== 0 && idx !== simNodes.length - 1) return;
        const tx = xPointScale(node.date) ?? node.x;

        axisGroup
          .append('line')
          .attr('x1', tx)
          .attr('x2', tx)
          .attr('y1', axisY - 3)
          .attr('y2', axisY + 3)
          .attr('stroke', 'var(--chart-empty, #3f3f46)')
          .attr('stroke-width', 1);

        axisGroup
          .append('text')
          .attr('x', tx)
          .attr('y', axisY + 16)
          .attr('text-anchor', 'middle')
          .attr('fill', 'currentColor')
          .attr('class', 'text-[10px] font-mono opacity-65 select-none')
          .text(node.shortDate);
      });
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animMs = reducedMotion ? 0 : 280;

    // Bubble Groups via D3 data join
    const layer = svg.append('g').attr('class', 'debt-bubbles-layer');

    const nodeGroups = layer
      .selectAll<SVGGElement, BubbleSimNode>('g.debt-bubble-node')
      .data(simNodes, (d) => d.date)
      .join('g')
      .attr('class', 'debt-bubble-node cursor-pointer focus:outline-none')
      .attr('transform', (d) => `translate(${d.x}, ${d.y})`)
      .attr('role', 'button')
      .attr('tabindex', 0)
      .attr(
        'aria-label',
        (d) =>
          `${d.fullDate}: ${d.minutesOwed} minutes (${formatMinutesHm(d.minutesOwed)}) unreconciled study debt`
      );

    // Outer highlight ring for selected date
    nodeGroups
      .filter((d) => d.date === selectedDate)
      .append('circle')
      .attr('r', (d) => d.r + 5)
      .attr('fill', 'none')
      .attr('stroke', '#fca5a5')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '4 3')
      .attr('opacity', 0.9);

    // Main Red Bubble
    const circles = nodeGroups
      .append('circle')
      .attr('r', animMs > 0 ? 0 : (d) => d.r)
      .attr('fill', (d) =>
        d.date === selectedDate
          ? 'url(#study-debt-red-bubble-selected)'
          : 'url(#study-debt-red-bubble-grad)'
      )
      .attr('stroke', (d) => (d.date === selectedDate ? '#fecaca' : 'rgba(252, 165, 165, 0.5)'))
      .attr('stroke-width', (d) => (d.date === selectedDate ? 2 : 1.25))
      .attr('filter', 'url(#study-debt-red-glow)');

    if (animMs > 0) {
      circles
        .transition()
        .duration(animMs)
        .ease(d3.easeCubicOut)
        .attr('r', (d) => d.r);
    }

    // Inner text: minutes owed + date (when bubble diameter supports it)
    nodeGroups.each(function (d) {
      const g = d3.select(this);
      if (d.r >= 32) {
        g.append('text')
          .attr('text-anchor', 'middle')
          .attr('dy', '-0.12em')
          .attr('fill', '#ffffff')
          .attr('font-size', d.r >= 48 ? '13px' : '11px')
          .attr('font-weight', '700')
          .attr('class', 'font-mono tabular-nums pointer-events-none select-none')
          .style('text-shadow', '0 1px 2px rgba(69, 10, 10, 0.75)')
          .text(`${d.minutesOwed}m`);

        g.append('text')
          .attr('text-anchor', 'middle')
          .attr('dy', '1.15em')
          .attr('fill', 'rgba(254, 226, 226, 0.92)')
          .attr('font-size', d.r >= 48 ? '10px' : '9px')
          .attr('font-weight', '500')
          .attr('class', 'font-sans pointer-events-none select-none')
          .text(d.shortDate);
      } else if (d.r >= 20) {
        g.append('text')
          .attr('text-anchor', 'middle')
          .attr('dy', '0.35em')
          .attr('fill', '#ffffff')
          .attr('font-size', '10px')
          .attr('font-weight', '700')
          .attr('class', 'font-mono tabular-nums pointer-events-none select-none')
          .style('text-shadow', '0 1px 2px rgba(69, 10, 10, 0.75)')
          .text(`${d.minutesOwed}m`);
      }
    });

    // Interactions (Hover, Focus, Click, Keyboard)
    nodeGroups
      .on('mouseenter focus', function (_event, d) {
        d3.select(this)
          .select('circle')
          .transition()
          .duration(140)
          .attr('stroke', '#ffffff')
          .attr('stroke-width', 2);

        setHoveredBubble({
          datum: d,
          x: d.x,
          y: d.y,
          r: d.r,
        });
      })
      .on('mouseleave blur', function (_event, d) {
        d3.select(this)
          .select('circle')
          .transition()
          .duration(140)
          .attr('stroke', d.date === selectedDate ? '#fecaca' : 'rgba(252, 165, 165, 0.5)')
          .attr('stroke-width', d.date === selectedDate ? 2 : 1.25);

        setHoveredBubble((prev) => (prev?.datum.date === d.date ? null : prev));
      })
      .on('click', (_event, d) => {
        playDeskClick();
        setSelectedDate((prev) => (prev === d.date ? null : d.date));
      })
      .on('keydown', (event: KeyboardEvent, d) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          playDeskClick();
          setSelectedDate((prev) => (prev === d.date ? null : d.date));
        }
      });
  }, [debtData, chartWidth, chartHeight, layoutMode, selectedDate]);

  const handleScopeSwitch = (nextScope: DebtChartScope) => {
    playDeskClick();
    setChartScope(nextScope);
    setSelectedDate(null);
    setHoveredBubble(null);
    onSelectVaultScope?.(nextScope);
  };

  // Keep tooltip positioned inside container bounds
  const tooltipStyle = useMemo(() => {
    if (!hoveredBubble) return null;
    const tipWidth = 220;
    const clampedLeft = Math.max(
      12,
      Math.min(chartWidth - tipWidth - 12, hoveredBubble.x - tipWidth / 2)
    );
    const showBelow = hoveredBubble.y - hoveredBubble.r < 92;
    const topPos = showBelow
      ? Math.min(chartHeight - 86, hoveredBubble.y + hoveredBubble.r + 10)
      : Math.max(8, hoveredBubble.y - hoveredBubble.r - 82);

    return {
      left: `${clampedLeft}px`,
      top: `${topPos}px`,
      width: `${tipWidth}px`,
    };
  }, [hoveredBubble, chartWidth, chartHeight]);

  return (
    <div className="studio-card p-6 rounded-2xl bg-[var(--surface-card)] border border-zinc-800/90 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-red-400 shrink-0" />
            <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              Unreconciled Study Debt Map
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-1">
            <span>Bubble size reflects minutes owed per date</span>
            {debtData.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-red-400 font-semibold">
                  {totalMinutesOwed.toLocaleString()} min ({formatMinutesHm(totalMinutesOwed)})
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {debtData.length} {debtData.length === 1 ? 'date' : 'dates'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Interactive Scope & Layout Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Study debt timeframe"
            className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-mono"
          >
            <button
              type="button"
              role="tab"
              aria-selected={chartScope === 'week'}
              onClick={() => handleScopeSwitch('week')}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                chartScope === 'week'
                  ? 'bg-red-500 text-white font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              This Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartScope === 'last_week'}
              onClick={() => handleScopeSwitch('last_week')}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                chartScope === 'last_week'
                  ? 'bg-red-500 text-white font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Last Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartScope === 'all_time'}
              onClick={() => handleScopeSwitch('all_time')}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                chartScope === 'all_time'
                  ? 'bg-red-500 text-white font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              All Time
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Bubble arrangement"
            className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-mono"
          >
            <button
              type="button"
              role="tab"
              aria-selected={layoutMode === 'cluster'}
              onClick={() => {
                playDeskClick();
                setLayoutMode('cluster');
              }}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                layoutMode === 'cluster'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Cluster
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={layoutMode === 'timeline'}
              onClick={() => {
                playDeskClick();
                setLayoutMode('timeline');
              }}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                layoutMode === 'timeline'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Timeline
            </button>
          </div>
        </div>
      </div>

      {/* D3 SVG Canvas */}
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden rounded-xl bg-[var(--surface-well)] border border-zinc-800/70"
      >
        {debtData.length > 0 ? (
          <>
            <svg
              ref={svgRef}
              width={chartWidth}
              height={chartHeight}
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="block w-full h-auto text-zinc-400"
              role="img"
              aria-label={`D3 bubble chart showing ${debtData.length} dates with unreconciled study debt totaling ${totalMinutesOwed} minutes`}
            />

            {/* Floating Hover / Focus Tooltip */}
            {hoveredBubble && tooltipStyle && (
              <div
                style={tooltipStyle}
                className="pointer-events-none absolute z-20 rounded-xl bg-[var(--surface-panel)] border border-red-500/40 px-3 py-2 shadow-xl text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white truncate">
                    {hoveredBubble.datum.fullDate}
                  </span>
                </div>
                <div className="mt-1 font-mono tabular-nums text-red-400 font-bold">
                  -{hoveredBubble.datum.minutesOwed} min owed
                  <span className="text-zinc-400 font-normal ml-1.5">
                    ({formatMinutesHm(hoveredBubble.datum.minutesOwed)})
                  </span>
                </div>
                {hoveredBubble.datum.primaryNote && (
                  <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2 leading-snug">
                    {hoveredBubble.datum.primaryNote}
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="py-12 px-4 text-center space-y-3">
            <p className="text-xs font-sans text-zinc-400">
              No unreconciled study debt entries recorded for{' '}
              {chartScope === 'week'
                ? 'this week'
                : chartScope === 'last_week'
                ? 'last week'
                : 'any uncompacted date'}
              .
            </p>
            {chartScope !== 'all_time' && allDebtDaysCount > 0 && (
              <button
                type="button"
                onClick={() => handleScopeSwitch('all_time')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-red-400" />
                <span>View All Dates ({allDebtDaysCount})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Selected Date Inspection Strip (Clean Typographic Row, No Nested Cards) */}
      {selectedDatum && (
        <div className="pt-3 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <Calendar className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="font-semibold text-white">{selectedDatum.fullDate}</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-red-400 font-bold tabular-nums">
                -{selectedDatum.minutesOwed} min ({formatMinutesHm(selectedDatum.minutesOwed)})
              </span>
              {selectedDatum.entryCount > 1 && (
                <>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="text-zinc-400 tabular-nums">
                    {selectedDatum.entryCount} entries
                  </span>
                </>
              )}
            </div>
            {selectedDatum.primaryNote && (
              <p className="text-zinc-400 font-sans truncate">{selectedDatum.primaryNote}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onCarryForwardDateEntry &&
              selectedDatum.entries[0] &&
              selectedDatum.date >= weekStartYmd &&
              selectedDatum.date <= weekEndYmd && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onCarryForwardDateEntry(selectedDatum.entries[0]);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-emerald-400 hover:bg-emerald-300 text-zinc-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Reclaim &amp; Carry Forward
                </button>
              )}
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
