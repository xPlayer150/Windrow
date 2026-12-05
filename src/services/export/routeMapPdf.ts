import type { jsPDF } from 'jspdf'
import { routeLines, stepGeometry } from '../../algorithms/routing/routeGeometry'
import type { Depot } from '../../types/fleet'
import type { LngLat, RoadNetwork } from '../../types/geo'
import type { ClearingPlan, VehicleRoute } from '../../types/plan'
import type { PriorityTier } from '../../types/priority'
import { formatDuration, formatKm } from '../../utils/format'
import { CLOSED_COLOR, PRIORITY_COLORS } from '../../theme/palette'
import { BRAND, LETTERS, LOGO_BOX, MARK_INK, MARK_SKY } from '../../components/dashboard/logoPaths'

/**
 * Printable winter-maintenance route maps, laid out like municipal plow route
 * sheets: a map frame with a neatline, and a title block with legend, north
 * arrow, scale bar and notes. Page 1 is an overview coloured by priority; each
 * plow then gets its own sheet with its route, numbered street runs and a run list.
 *
 * Vector only (no basemap tiles), so it prints crisply and needs no network.
 */

export interface RouteMapInput {
  areaName: string
  municipality: string
  network: RoadNetwork
  plan: ClearingPlan
  /** Tier per segment id; null draws required roads in one colour. */
  tiers: ReadonlyMap<string, PriorityTier> | null
  plows: { id: string; label: string }[]
  plowColors: ReadonlyMap<string, string>
  depots: Depot[]
  /** Credit line for the road data, e.g. "City of Mississauga Open Data". */
  roadCredit: string
  generatedAt: Date
}

// Letter landscape, in points.
const PAGE = { w: 792, h: 612 }
const M = 22
const PANEL_W = 206
const MAP = { x: M, y: M, w: PAGE.w - 2 * M - PANEL_W - 10, h: PAGE.h - 2 * M }
const PANEL = { x: MAP.x + MAP.w + 10, y: M, w: PANEL_W, h: PAGE.h - 2 * M }

const NAVY = BRAND.navy
const SLATE = '#4a5b70'
const ROAD_GREY = '#c9d1db'
const CLOSED = CLOSED_COLOR
const TIER_COLORS: Record<PriorityTier, string> = PRIORITY_COLORS
const TIER_WIDTH: Record<PriorityTier, number> = { critical: 2.4, high: 1.9, medium: 1.4, low: 1 }
const TIER_LABEL: Record<PriorityTier, string> = {
  critical: 'Critical priority',
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
}
const TIERS: PriorityTier[] = ['low', 'medium', 'high', 'critical']

type RGB = [number, number, number]

/** Parses "#rrggbb", "#rgb" or "hsl(h, s%, l%)" into 0–255 RGB. */
export function toRgb(color: string): RGB {
  const c = color.trim()
  if (c.startsWith('#')) {
    const hex = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1)
    const n = parseInt(hex, 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const m = /hsl\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i.exec(c)
  if (m) {
    const h = Number(m[1]) / 360
    const s = Number(m[2]) / 100
    const l = Number(m[3]) / 100
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    const f = (t: number) => {
      const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t
      const v = u < 1 / 6 ? p + (q - p) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p
      return Math.round(v * 255)
    }
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)]
  }
  return [0, 0, 0]
}

const draw = (doc: jsPDF, color: string) => doc.setDrawColor(...toRgb(color))
const fill = (doc: jsPDF, color: string) => doc.setFillColor(...toRgb(color))
const ink = (doc: jsPDF, color: string) => doc.setTextColor(...toRgb(color))

// ---------- logo ----------

/**
 * Traces an SVG path (absolute M, H, V, L, Q, C, Z only, as in the brand files)
 * into the current jsPDF path. Quadratic curves become cubics.
 */
export function traceSvgPath(doc: jsPDF, d: string, tx: (x: number, y: number) => [number, number]) {
  const tokens = d.match(/[MHVLQCZ]|-?\d*\.?\d+/gi) ?? []
  let i = 0
  let cmd = ''
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  const n = () => Number(tokens[i++])
  while (i < tokens.length) {
    if (/[A-Z]/i.test(tokens[i])) cmd = tokens[i++].toUpperCase()
    switch (cmd) {
      case 'M':
        cx = n()
        cy = n()
        sx = cx
        sy = cy
        doc.moveTo(...tx(cx, cy))
        cmd = 'L'
        break
      case 'L':
        cx = n()
        cy = n()
        doc.lineTo(...tx(cx, cy))
        break
      case 'H':
        cx = n()
        doc.lineTo(...tx(cx, cy))
        break
      case 'V':
        cy = n()
        doc.lineTo(...tx(cx, cy))
        break
      case 'Q': {
        const qx = n()
        const qy = n()
        const x = n()
        const y = n()
        const c1 = tx(cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy))
        const c2 = tx(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y))
        doc.curveTo(c1[0], c1[1], c2[0], c2[1], ...tx(x, y))
        cx = x
        cy = y
        break
      }
      case 'C': {
        const c1 = tx(n(), n())
        const c2 = tx(n(), n())
        cx = n()
        cy = n()
        doc.curveTo(c1[0], c1[1], c2[0], c2[1], ...tx(cx, cy))
        break
      }
      case 'Z':
        doc.close()
        cx = sx
        cy = sy
        break
      default:
        i++
    }
  }
}

/** Windrow logo (mark and wordmark) with its top-left at x, y and the given height in points. */
function drawLogo(doc: jsPDF, x: number, y: number, h: number, ink: string) {
  const k = h / LOGO_BOX.h
  const tx = (px: number, py: number): [number, number] => [x + (px - LOGO_BOX.x) * k, y + (py - LOGO_BOX.y) * k]
  fill(doc, BRAND.sky)
  for (const d of MARK_SKY) traceSvgPath(doc, d, tx)
  doc.fill()
  fill(doc, ink)
  for (const d of MARK_INK) traceSvgPath(doc, d, tx)
  doc.fill()
  for (const d of LETTERS) traceSvgPath(doc, d, tx)
  doc.fillEvenOdd()
}

// ---------- projection ----------

type Box = [w: number, s: number, e: number, n: number]

interface Projection {
  project: (p: LngLat) => [number, number]
  /** Points per metre on the page. */
  ptPerM: number
  view: Box
}

function boxOf(lines: Iterable<LngLat[]>, extra: LngLat[] = []): Box | null {
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  const add = ([x, y]: LngLat) => {
    if (x < w) w = x
    if (x > e) e = x
    if (y < s) s = y
    if (y > n) n = y
  }
  for (const l of lines) for (const p of l) add(p)
  for (const p of extra) add(p)
  return Number.isFinite(w) ? [w, s, e, n] : null
}

const M_PER_DEG_LAT = 111_320

function fit(box: Box, frame: typeof MAP, pad = 0.06): Projection {
  const [w, s, e, n] = box
  const lat0 = (s + n) / 2
  const kx = Math.cos((lat0 * Math.PI) / 180)
  // Never zoom closer than ~400 m across, so a one-street route still has context.
  const minSpan = 400 / M_PER_DEG_LAT
  const dx = Math.max((e - w) * kx, minSpan) * (1 + 2 * pad)
  const dy = Math.max(n - s, minSpan) * (1 + 2 * pad)
  const scale = Math.min(frame.w / dx, frame.h / dy)
  const cx = (w + e) / 2
  const cy = (s + n) / 2
  const halfW = frame.w / scale / 2
  const halfH = frame.h / scale / 2
  return {
    project: ([x, y]) => [frame.x + frame.w / 2 + (x - cx) * kx * scale, frame.y + frame.h / 2 - (y - cy) * scale],
    ptPerM: scale / M_PER_DEG_LAT,
    view: [cx - halfW / kx, cy - halfH, cx + halfW / kx, cy + halfH],
  }
}

const intersects = (a: Box, b: Box) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]

function polyline(doc: jsPDF, pr: Projection, pts: LngLat[]) {
  if (pts.length < 2) return
  const [x0, y0] = pr.project(pts[0])
  doc.moveTo(x0, y0)
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pr.project(pts[i])
    doc.lineTo(x, y)
  }
}

function strokeLines(doc: jsPDF, pr: Projection, lines: LngLat[][], color: string, width: number, dash?: number[]) {
  if (lines.length === 0) return
  draw(doc, color)
  doc.setLineWidth(width)
  doc.setLineDashPattern(dash ?? [], 0)
  for (const l of lines) polyline(doc, pr, l)
  doc.stroke()
  if (dash) doc.setLineDashPattern([], 0)
}

function withClip(doc: jsPDF, body: () => void) {
  doc.saveGraphicsState()
  doc.rect(MAP.x, MAP.y, MAP.w, MAP.h, null)
  doc.clip()
  doc.discardPath()
  body()
  doc.restoreGraphicsState()
}

// ---------- map furniture ----------

function northArrow(doc: jsPDF, x: number, y: number) {
  fill(doc, NAVY)
  draw(doc, NAVY)
  doc.setLineWidth(0.6)
  doc.triangle(x, y, x - 6, y + 18, x, y + 13, 'F')
  doc.triangle(x, y, x + 6, y + 18, x, y + 13, 'S')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  ink(doc, NAVY)
  doc.text('N', x, y - 3, { align: 'center' })
}

/** Picks a round length (1, 2, 5 × 10^k metres) that fits in maxPt. */
function scaleBar(doc: jsPDF, pr: Projection, x: number, y: number, maxPt: number) {
  const maxM = maxPt / pr.ptPerM
  const pow = 10 ** Math.floor(Math.log10(maxM))
  const metres = [5, 2, 1].map((k) => k * pow).find((v) => v <= maxM) ?? pow
  const len = metres * pr.ptPerM
  draw(doc, NAVY)
  doc.setLineWidth(0.6)
  for (let i = 0; i < 4; i++) {
    fill(doc, i % 2 ? '#ffffff' : NAVY)
    doc.rect(x + (len / 4) * i, y, len / 4, 4, 'FD')
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  ink(doc, SLATE)
  doc.text('0', x, y + 11, { align: 'center' })
  doc.text(metres >= 1000 ? `${metres / 1000} km` : `${metres} m`, x + len, y + 11, { align: 'center' })
}

function depotMarker(doc: jsPDF, pr: Projection, d: Depot, label = true) {
  const [x, y] = pr.project(d.position)
  fill(doc, NAVY)
  draw(doc, '#ffffff')
  doc.setLineWidth(1)
  doc.rect(x - 4, y - 4, 8, 8, 'FD')
  if (!label) return
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  ink(doc, NAVY)
  doc.text(d.name, x + 7, y + 2.5)
}

/** Neatline, title band and footer shared by every sheet. Returns the y where panel content starts. */
function frame(doc: jsPDF, input: RouteMapInput, subtitle: string, page: number, pages: number): number {
  draw(doc, NAVY)
  doc.setLineWidth(1.2)
  doc.rect(MAP.x, MAP.y, MAP.w, MAP.h, 'S')
  doc.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 'S')

  fill(doc, NAVY)
  doc.rect(PANEL.x, PANEL.y, PANEL.w, 64, 'F')
  fill(doc, BRAND.sky)
  doc.rect(PANEL.x, PANEL.y + 64, PANEL.w, 2.5, 'F')
  drawLogo(doc, PANEL.x + 10, PANEL.y + 10, 13, BRAND.white)
  ink(doc, '#ffffff')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12.5)
  doc.text('WINTER MAINTENANCE', PANEL.x + 10, PANEL.y + 42)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text('Snow plow route plan', PANEL.x + 10, PANEL.y + 55)

  ink(doc, NAVY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(input.areaName, PANEL.x + 10, PANEL.y + 84)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  ink(doc, SLATE)
  doc.text(input.municipality, PANEL.x + 10, PANEL.y + 96)
  ink(doc, NAVY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text(subtitle, PANEL.x + 10, PANEL.y + 113)

  // Footer notes.
  const fy = PANEL.y + PANEL.h - 58
  draw(doc, ROAD_GREY)
  doc.setLineWidth(0.5)
  doc.line(PANEL.x + 8, fy, PANEL.x + PANEL.w - 8, fy)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6)
  ink(doc, SLATE)
  const when = input.generatedAt.toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }).replace(/\.$/, '')
  const notes = [
    `Generated by Windrow, ${when}.`,
    'Planning aid only. Not an official municipal map.',
    'Times are estimates from planned plow speeds.',
    `Roads: ${input.roadCredit}.`,
  ]
  notes.forEach((t, i) => doc.text(t, PANEL.x + 10, fy + 11 + i * 8, { maxWidth: PANEL.w - 20 }))
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  ink(doc, NAVY)
  doc.text(`Sheet ${page} of ${pages}`, PANEL.x + PANEL.w - 10, PANEL.y + PANEL.h - 6, { align: 'right' })
  return PANEL.y + 126
}

function legendLine(doc: jsPDF, x: number, y: number, color: string, width: number, label: string, dash?: number[]) {
  draw(doc, color)
  doc.setLineWidth(width)
  doc.setLineDashPattern(dash ?? [], 0)
  doc.line(x, y, x + 22, y)
  doc.setLineDashPattern([], 0)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  ink(doc, NAVY)
  doc.text(label, x + 28, y + 2.5)
}

function sectionTitle(doc: jsPDF, y: number, title: string) {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  ink(doc, SLATE)
  doc.text(title.toUpperCase(), PANEL.x + 10, y)
}

function statRows(doc: jsPDF, y: number, rows: [string, string][]): number {
  doc.setFontSize(7.5)
  for (const [k, v] of rows) {
    doc.setFont('helvetica', 'normal')
    ink(doc, SLATE)
    doc.text(k, PANEL.x + 10, y)
    doc.setFont('helvetica', 'bold')
    ink(doc, NAVY)
    doc.text(v, PANEL.x + PANEL.w - 10, y, { align: 'right' })
    y += 10
  }
  return y
}

// ---------- street runs ----------

export interface StreetRun {
  n: number
  name: string
  lengthM: number
  startMin: number
  endMin: number
  start: LngLat
}

/** Consecutive clearing steps on the same street, in driving order. Travel steps end a run. */
export function streetRuns(network: RoadNetwork, route: VehicleRoute): StreetRun[] {
  const runs: StreetRun[] = []
  let cur: StreetRun | null = null
  for (const step of route.steps) {
    if (step.kind !== 'service') {
      cur = null
      continue
    }
    const name = network.segments.get(step.segmentId)?.name?.trim() || 'Unnamed road'
    if (cur && cur.name === name) {
      cur.lengthM += step.lengthM
      cur.endMin = step.endMin
      continue
    }
    const geom = stepGeometry(network, step)
    if (!geom.length) continue
    cur = { n: runs.length + 1, name, lengthM: step.lengthM, startMin: step.startMin, endMin: step.endMin, start: geom[0] }
    runs.push(cur)
  }
  return runs
}

// ---------- sheets ----------

function background(doc: jsPDF, pr: Projection, network: RoadNetwork, skip?: ReadonlySet<string>) {
  const lines: LngLat[][] = []
  for (const s of network.segments.values()) {
    if (skip?.has(s.id)) continue
    const b = boxOf([s.geometry])
    if (b && intersects(b, pr.view)) lines.push(s.geometry)
  }
  strokeLines(doc, pr, lines, ROAD_GREY, 0.5)
}

function overviewSheet(doc: jsPDF, input: RouteMapInput, pages: number) {
  const { network, plan } = input
  const required = [...network.segments.values()].filter((s) => s.required)
  const depots = input.depots.filter((d) => plan.routes.some((r) => r.depotId === d.id))
  const box = boxOf(
    required.map((s) => s.geometry),
    depots.map((d) => d.position),
  ) ?? boxOf([...network.segments.values()].map((s) => s.geometry))
  if (!box) return
  const pr = fit(box, MAP)
  const closed = new Set(plan.closedSegmentIds)

  withClip(doc, () => {
    background(doc, pr, network, new Set(required.map((s) => s.id)))
    const byTier: Record<PriorityTier, LngLat[][]> = { low: [], medium: [], high: [], critical: [] }
    for (const s of required) if (!closed.has(s.id)) byTier[input.tiers?.get(s.id) ?? 'low'].push(s.geometry)
    for (const t of TIERS) strokeLines(doc, pr, byTier[t], TIER_COLORS[t], TIER_WIDTH[t])
    strokeLines(doc, pr, required.filter((s) => closed.has(s.id)).map((s) => s.geometry), CLOSED, 2, [3, 2])
    for (const d of depots) depotMarker(doc, pr, d)
  })

  let y = frame(doc, input, 'Overview: roads by clearing priority', 1, pages)
  sectionTitle(doc, y, 'Legend')
  y += 12
  for (const t of [...TIERS].reverse()) {
    if (input.tiers || t === 'low') legendLine(doc, PANEL.x + 12, y, TIER_COLORS[t], TIER_WIDTH[t], input.tiers ? TIER_LABEL[t] : 'Road to clear')
    if (input.tiers || t === 'low') y += 12
  }
  if (closed.size) {
    legendLine(doc, PANEL.x + 12, y, CLOSED, 2, 'Closed, not cleared', [3, 2])
    y += 12
  }
  legendLine(doc, PANEL.x + 12, y, ROAD_GREY, 1, 'Other road')
  y += 12
  fill(doc, NAVY)
  doc.rect(PANEL.x + 19, y - 4, 8, 8, 'F')
  doc.setFont('helvetica', 'normal')
  doc.text('Depot', PANEL.x + 40, y + 2.5)
  y += 20

  const t = plan.totals
  sectionTitle(doc, y, 'Plan summary')
  y += 12
  y = statRows(doc, y, [
    ['Plows with routes', String(plan.routes.filter((r) => r.servicedSegmentIds.length).length)],
    ['Road segments to clear', `${t.assignedSegments.toLocaleString()} of ${t.requiredSegments.toLocaleString()}`],
    ['Plowing distance', formatKm(t.serviceDistanceM)],
    ['Travel-only distance', formatKm(t.deadheadDistanceM)],
    ['Est. time to clear all', formatDuration(t.completionMin)],
  ])
  y += 8
  sectionTitle(doc, y, 'Route sheets')
  y += 12
  doc.setFontSize(7.5)
  const label = new Map(input.plows.map((p) => [p.id, p.label]))
  let sheet = 2
  for (const r of plan.routes) {
    if (!r.servicedSegmentIds.length) continue
    if (y > PANEL.y + PANEL.h - 120) break
    fill(doc, input.plowColors.get(r.plowId) ?? NAVY)
    doc.circle(PANEL.x + 14, y - 2.5, 3, 'F')
    doc.setFont('helvetica', 'normal')
    ink(doc, NAVY)
    doc.text(label.get(r.plowId) ?? r.plowId, PANEL.x + 22, y)
    ink(doc, SLATE)
    doc.text(`Sheet ${sheet}`, PANEL.x + PANEL.w - 10, y, { align: 'right' })
    sheet += sheetsForRoute(input, r)
    y += 10
  }
  northArrow(doc, MAP.x + MAP.w - 24, MAP.y + 16)
  whiteBox(doc, MAP.x + 8, MAP.y + MAP.h - 24, 116, 18)
  scaleBar(doc, pr, MAP.x + 16, MAP.y + MAP.h - 20, 100)
}

function whiteBox(doc: jsPDF, x: number, y: number, w: number, h: number) {
  fill(doc, '#ffffff')
  draw(doc, ROAD_GREY)
  doc.setLineWidth(0.5)
  doc.rect(x, y, w, h, 'FD')
}

const RUNS_ON_SHEET = 26
const RUNS_PER_CONTINUATION = 3 * 52

function sheetsForRoute(input: RouteMapInput, r: VehicleRoute): number {
  const n = streetRuns(input.network, r).length
  return 1 + Math.ceil(Math.max(0, n - RUNS_ON_SHEET) / RUNS_PER_CONTINUATION)
}

function runMarker(doc: jsPDF, pr: Projection, run: StreetRun, color: string) {
  const [x, y] = pr.project(run.start)
  const label = String(run.n)
  const r = label.length > 2 ? 5.6 : 4.6
  fill(doc, '#ffffff')
  draw(doc, color)
  doc.setLineWidth(1.1)
  doc.circle(x, y, r, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(label.length > 2 ? 5 : 6)
  ink(doc, NAVY)
  doc.text(label, x, y + 2, { align: 'center' })
}

/** Drop markers that would overlap one already placed. The first and last run always stay. */
function spreadMarkers(runs: StreetRun[], pr: Projection, minGap = 11): StreetRun[] {
  if (runs.length <= 2) return runs
  const last = runs[runs.length - 1]
  const placed: [number, number][] = [pr.project(last.start)]
  const kept: StreetRun[] = []
  for (const run of runs.slice(0, -1)) {
    const [x, y] = pr.project(run.start)
    const clash = placed.some(([px, py]) => Math.hypot(px - x, py - y) < minGap)
    if (clash && kept.length > 0) continue
    placed.push([x, y])
    kept.push(run)
  }
  return [...kept, last]
}

function runRow(doc: jsPDF, x: number, y: number, w: number, run: StreetRun) {
  doc.setFontSize(6.8)
  doc.setFont('helvetica', 'bold')
  ink(doc, NAVY)
  doc.text(String(run.n), x + 12, y, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  const name = doc.splitTextToSize(run.name, w - 72)[0] as string
  doc.text(name, x + 16, y)
  ink(doc, SLATE)
  doc.text(`${(run.lengthM / 1000).toFixed(2)} km`, x + w - 30, y, { align: 'right' })
  doc.text(formatClock(run.startMin), x + w, y, { align: 'right' })
}

/** "+1:05" from operation start. */
const formatClock = (min: number) => `+${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, '0')}`

function routeSheet(doc: jsPDF, input: RouteMapInput, route: VehicleRoute, page: number, pages: number): number {
  const { network } = input
  const color = input.plowColors.get(route.plowId) ?? NAVY
  const label = input.plows.find((p) => p.id === route.plowId)?.label ?? route.plowId
  const depot = input.depots.find((d) => d.id === route.depotId)
  const lines = routeLines(network, route.steps)
  const runs = streetRuns(network, route)
  const box = boxOf(lines.service, depot ? [depot.position] : [])
  if (!box) return 0
  const pr = fit(box, MAP, 0.08)

  // Mark every run when they fit; otherwise every k-th, keeping the first and last.
  const every = Math.max(1, Math.ceil(runs.length / 60))
  const candidates = runs.filter((_, i) => i % every === 0 || i === runs.length - 1)
  const marked = spreadMarkers(candidates, pr)

  withClip(doc, () => {
    background(doc, pr, network)
    strokeLines(doc, pr, lines.deadhead, color, 0.9, [2.5, 2])
    strokeLines(doc, pr, lines.service, '#ffffff', 3.6)
    strokeLines(doc, pr, lines.service, color, 2.4)
    for (const run of [...marked].reverse()) runMarker(doc, pr, run, color)
    if (depot) depotMarker(doc, pr, depot)
  })

  let y = frame(doc, input, `Route sheet: ${label}`, page, pages)
  sectionTitle(doc, y, 'Legend')
  y += 12
  legendLine(doc, PANEL.x + 12, y, color, 2.4, 'Plow and salt')
  y += 12
  legendLine(doc, PANEL.x + 12, y, color, 0.9, 'Travel, blade up', [2.5, 2])
  y += 12
  fill(doc, '#ffffff')
  draw(doc, color)
  doc.setLineWidth(1.1)
  doc.circle(PANEL.x + 23, y - 2.5, 4.6, 'FD')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  ink(doc, NAVY)
  doc.text(marked.length < runs.length ? 'Start of run (some hidden for space)' : 'Start of run, in order', PANEL.x + 40, y)
  y += 16

  sectionTitle(doc, y, 'Route')
  y += 12
  y = statRows(doc, y, [
    ['Depot', depot?.name ?? '—'],
    ['Segments', route.servicedSegmentIds.length.toLocaleString()],
    ['Plowing / travel', `${formatKm(route.serviceDistanceM)} / ${formatKm(route.deadheadDistanceM)}`],
    ['Roads cleared by', formatClock(route.clearingDoneMin)],
    ['Back at depot', formatClock(route.returnMin)],
  ])
  y += 6
  sectionTitle(doc, y, 'Order of streets')
  y += 11
  const shown = runs.slice(0, RUNS_ON_SHEET)
  for (const run of shown) {
    runRow(doc, PANEL.x + 4, y, PANEL.w - 14, run)
    y += 8.6
  }
  if (runs.length > shown.length) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(6.8)
    ink(doc, SLATE)
    doc.text(`Continued on next sheet (${runs.length - shown.length} more).`, PANEL.x + 10, y + 2)
  }

  northArrow(doc, MAP.x + MAP.w - 24, MAP.y + 16)
  whiteBox(doc, MAP.x + 8, MAP.y + MAP.h - 24, 116, 18)
  scaleBar(doc, pr, MAP.x + 16, MAP.y + MAP.h - 20, 100)

  // Continuation sheets: the rest of the run list in three columns.
  let used = 1
  for (let i = RUNS_ON_SHEET; i < runs.length; i += RUNS_PER_CONTINUATION) {
    doc.addPage('letter', 'landscape')
    used++
    const chunk = runs.slice(i, i + RUNS_PER_CONTINUATION)
    draw(doc, NAVY)
    doc.setLineWidth(1.2)
    doc.rect(M, M, PAGE.w - 2 * M, PAGE.h - 2 * M, 'S')
    fill(doc, NAVY)
    doc.rect(M, M, PAGE.w - 2 * M, 28, 'F')
    fill(doc, BRAND.sky)
    doc.rect(M, M + 28, PAGE.w - 2 * M, 2, 'F')
    drawLogo(doc, M + 10, M + 8, 12, BRAND.white)
    ink(doc, '#ffffff')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.text(`Route sheet: ${label} (continued)`, M + 130, M + 18)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(`${input.areaName}, ${input.municipality}`, PAGE.w - M - 10, M + 18, { align: 'right' })
    const colW = (PAGE.w - 2 * M - 40) / 3
    chunk.forEach((run, j) => {
      const col = Math.floor(j / 52)
      const row = j % 52
      runRow(doc, M + 10 + col * (colW + 10), M + 46 + row * 10, colW, run)
    })
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    ink(doc, NAVY)
    doc.text(`Sheet ${page + used - 1} of ${pages}`, PAGE.w - M - 10, PAGE.h - M - 6, { align: 'right' })
  }
  return used
}

/** Builds the full PDF: overview first, then one or more sheets per plow route. */
export async function buildRouteMapPdf(input: RouteMapInput): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true })
  doc.setProperties({ title: `Winter maintenance route plan, ${input.areaName}`, creator: 'Windrow' })
  doc.setLineCap('round')
  doc.setLineJoin('round')
  const routes = input.plan.routes.filter((r) => r.servicedSegmentIds.length > 0)
  const pages = 1 + routes.reduce((s, r) => s + sheetsForRoute(input, r), 0)
  overviewSheet(doc, input, pages)
  let page = 2
  for (const r of routes) {
    doc.addPage('letter', 'landscape')
    page += routeSheet(doc, input, r, page, pages)
  }
  return doc
}

export function routeMapFileName(areaName: string, at: Date): string {
  const slug = areaName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const d = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
  return `windrow-route-maps-${slug}-${d}.pdf`
}
