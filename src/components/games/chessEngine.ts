/** A small, self-contained chess engine: legal moves, check and mate detection, undo-friendly states and a bot search. */

export type Color = 'w' | 'b'
export type PieceType = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'

export interface Piece {
  c: Color
  t: PieceType
  /** Stable identity so the UI can animate a piece from square to square. */
  id: number
}

export type Square = Piece | null

export interface Castling {
  wK: boolean
  wQ: boolean
  bK: boolean
  bQ: boolean
}

/** Squares are numbered 0 to 63 from a8 (top left, black's side) to h1 (bottom right, white's side). */
export interface State {
  board: Square[]
  turn: Color
  castle: Castling
  /** En passant target square, or -1. */
  ep: number
  /** Half moves since the last capture or pawn move (fifty move rule). */
  half: number
  full: number
}

export type MoveKind = 'normal' | 'double' | 'ep' | 'castleK' | 'castleQ'

export interface Move {
  from: number
  to: number
  kind: MoveKind
  promo?: PieceType
}

export interface Applied {
  state: State
  captured?: Piece
}

export const file = (sq: number) => sq & 7
export const rank = (sq: number) => sq >> 3
export const squareName = (sq: number) => `${'abcdefgh'[file(sq)]}${8 - rank(sq)}`

const BACK: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']

export function initialState(): State {
  const board: Square[] = Array.from({ length: 64 }, () => null)
  let id = 1
  for (let f = 0; f < 8; f += 1) {
    board[f] = { c: 'b', t: BACK[f], id: id++ }
    board[8 + f] = { c: 'b', t: 'P', id: id++ }
    board[48 + f] = { c: 'w', t: 'P', id: id++ }
    board[56 + f] = { c: 'w', t: BACK[f], id: id++ }
  }
  return { board, turn: 'w', castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: -1, half: 0, full: 1 }
}

/** Builds a state from a FEN string. Used by tests. */
export function fromFen(fen: string): State {
  const [placement, turn, castling, ep, half, full] = fen.split(' ')
  const board: Square[] = Array.from({ length: 64 }, () => null)
  let sq = 0
  let id = 1
  for (const ch of placement) {
    if (ch === '/') continue
    if (/\d/.test(ch)) {
      sq += Number(ch)
      continue
    }
    board[sq] = { c: ch === ch.toUpperCase() ? 'w' : 'b', t: ch.toUpperCase() as PieceType, id: id++ }
    sq += 1
  }
  const epSq = ep && ep !== '-' ? (8 - Number(ep[1])) * 8 + 'abcdefgh'.indexOf(ep[0]) : -1
  return {
    board,
    turn: turn === 'b' ? 'b' : 'w',
    castle: { wK: castling.includes('K'), wQ: castling.includes('Q'), bK: castling.includes('k'), bQ: castling.includes('q') },
    ep: epSq,
    half: Number(half ?? 0),
    full: Number(full ?? 1),
  }
}

const KNIGHT: [number, number][] = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]
const KING: [number, number][] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
const DIAG: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]]
const ORTHO: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]]

const at = (r: number, f: number) => (r >= 0 && r < 8 && f >= 0 && f < 8 ? r * 8 + f : -1)

/** Whether `by` attacks the square. */
export function isAttacked(board: Square[], sq: number, by: Color): boolean {
  const r = rank(sq)
  const f = file(sq)
  // A white pawn attacks up the board (toward lower ranks), so it sits one rank below the square it attacks.
  const pawnRank = by === 'w' ? r + 1 : r - 1
  for (const df of [-1, 1]) {
    const p = at(pawnRank, f + df)
    if (p >= 0 && board[p]?.c === by && board[p]?.t === 'P') return true
  }
  for (const [dr, df] of KNIGHT) {
    const p = at(r + dr, f + df)
    if (p >= 0 && board[p]?.c === by && board[p]?.t === 'N') return true
  }
  for (const [dr, df] of KING) {
    const p = at(r + dr, f + df)
    if (p >= 0 && board[p]?.c === by && board[p]?.t === 'K') return true
  }
  for (const [dirs, kinds] of [[DIAG, 'BQ'], [ORTHO, 'RQ']] as const) {
    for (const [dr, df] of dirs) {
      let rr = r + dr
      let ff = f + df
      while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
        const piece = board[rr * 8 + ff]
        if (piece) {
          if (piece.c === by && kinds.includes(piece.t)) return true
          break
        }
        rr += dr
        ff += df
      }
    }
  }
  return false
}

function kingSquare(board: Square[], color: Color): number {
  return board.findIndex((p) => p?.c === color && p.t === 'K')
}

export function inCheck(state: State, color: Color): boolean {
  const k = kingSquare(state.board, color)
  return k >= 0 && isAttacked(state.board, k, color === 'w' ? 'b' : 'w')
}

const PROMOS: PieceType[] = ['Q', 'R', 'B', 'N']

function pseudoMoves(state: State): Move[] {
  const { board, turn } = state
  const enemy: Color = turn === 'w' ? 'b' : 'w'
  const moves: Move[] = []
  const push = (from: number, to: number, kind: MoveKind = 'normal', promo?: PieceType) => moves.push({ from, to, kind, promo })

  for (let from = 0; from < 64; from += 1) {
    const piece = board[from]
    if (!piece || piece.c !== turn) continue
    const r = rank(from)
    const f = file(from)

    if (piece.t === 'P') {
      const dir = turn === 'w' ? -1 : 1
      const startRank = turn === 'w' ? 6 : 1
      const lastRank = turn === 'w' ? 0 : 7
      const one = at(r + dir, f)
      if (one >= 0 && !board[one]) {
        if (rank(one) === lastRank) for (const promo of PROMOS) push(from, one, 'normal', promo)
        else push(from, one)
        const two = at(r + 2 * dir, f)
        if (r === startRank && two >= 0 && !board[two]) push(from, two, 'double')
      }
      for (const df of [-1, 1]) {
        const target = at(r + dir, f + df)
        if (target < 0) continue
        if (board[target] && board[target]?.c === enemy) {
          if (rank(target) === lastRank) for (const promo of PROMOS) push(from, target, 'normal', promo)
          else push(from, target)
        } else if (target === state.ep) {
          push(from, target, 'ep')
        }
      }
      continue
    }

    if (piece.t === 'N' || piece.t === 'K') {
      for (const [dr, df] of piece.t === 'N' ? KNIGHT : KING) {
        const to = at(r + dr, f + df)
        if (to >= 0 && board[to]?.c !== turn) push(from, to)
      }
      if (piece.t === 'K') {
        const home = turn === 'w' ? 60 : 4
        if (from === home && !isAttacked(board, home, enemy)) {
          const kingSide = turn === 'w' ? state.castle.wK : state.castle.bK
          const queenSide = turn === 'w' ? state.castle.wQ : state.castle.bQ
          const rookK = board[home + 3]
          const rookQ = board[home - 4]
          if (kingSide && rookK?.t === 'R' && rookK.c === turn && !board[home + 1] && !board[home + 2] && !isAttacked(board, home + 1, enemy) && !isAttacked(board, home + 2, enemy)) {
            push(from, home + 2, 'castleK')
          }
          if (queenSide && rookQ?.t === 'R' && rookQ.c === turn && !board[home - 1] && !board[home - 2] && !board[home - 3] && !isAttacked(board, home - 1, enemy) && !isAttacked(board, home - 2, enemy)) {
            push(from, home - 2, 'castleQ')
          }
        }
      }
      continue
    }

    const dirs = piece.t === 'B' ? DIAG : piece.t === 'R' ? ORTHO : [...DIAG, ...ORTHO]
    for (const [dr, df] of dirs) {
      let rr = r + dr
      let ff = f + df
      while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
        const to = rr * 8 + ff
        const target = board[to]
        if (!target) push(from, to)
        else {
          if (target.c !== turn) push(from, to)
          break
        }
        rr += dr
        ff += df
      }
    }
  }
  return moves
}

/** Plays a move (assumed pseudo-legal) and returns the new state plus any captured piece. */
export function applyMove(state: State, move: Move): Applied {
  const board = state.board.slice()
  const piece = board[move.from] as Piece
  let captured: Piece | undefined = board[move.to] ?? undefined
  board[move.from] = null
  board[move.to] = move.promo ? { ...piece, t: move.promo } : piece

  if (move.kind === 'ep') {
    const victim = move.to + (piece.c === 'w' ? 8 : -8)
    captured = board[victim] ?? undefined
    board[victim] = null
  } else if (move.kind === 'castleK') {
    board[move.to - 1] = board[move.to + 1]
    board[move.to + 1] = null
  } else if (move.kind === 'castleQ') {
    board[move.to + 1] = board[move.to - 2]
    board[move.to - 2] = null
  }

  const castle = { ...state.castle }
  if (piece.t === 'K') {
    if (piece.c === 'w') castle.wK = castle.wQ = false
    else castle.bK = castle.bQ = false
  }
  for (const sq of [move.from, move.to]) {
    if (sq === 63) castle.wK = false
    if (sq === 56) castle.wQ = false
    if (sq === 7) castle.bK = false
    if (sq === 0) castle.bQ = false
  }

  return {
    captured,
    state: {
      board,
      turn: state.turn === 'w' ? 'b' : 'w',
      castle,
      ep: move.kind === 'double' ? (move.from + move.to) / 2 : -1,
      half: piece.t === 'P' || captured ? 0 : state.half + 1,
      full: state.turn === 'b' ? state.full + 1 : state.full,
    },
  }
}

export function legalMoves(state: State): Move[] {
  const mover = state.turn
  return pseudoMoves(state).filter((move) => !inCheck(applyMove(state, move).state, mover))
}

export type GameStatus =
  | { kind: 'playing'; check: boolean }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'stalemate' }
  | { kind: 'fifty' }
  | { kind: 'insufficient' }

function insufficient(board: Square[]): boolean {
  const rest = board.filter((p): p is Piece => !!p && p.t !== 'K')
  if (rest.length === 0) return true
  return rest.length === 1 && (rest[0].t === 'B' || rest[0].t === 'N')
}

export function gameStatus(state: State, moves = legalMoves(state)): GameStatus {
  const check = inCheck(state, state.turn)
  if (moves.length === 0) return check ? { kind: 'checkmate', winner: state.turn === 'w' ? 'b' : 'w' } : { kind: 'stalemate' }
  if (insufficient(state.board)) return { kind: 'insufficient' }
  if (state.half >= 100) return { kind: 'fifty' }
  return { kind: 'playing', check }
}

/** Counts leaf positions; used by tests to verify the move generator. */
export function perft(state: State, depth: number): number {
  if (depth === 0) return 1
  let total = 0
  for (const move of legalMoves(state)) total += depth === 1 ? 1 : perft(applyMove(state, move).state, depth - 1)
  return total
}

/* ---------------- bot ---------------- */

export const VALUE: Record<PieceType, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 }

// Small centre and advancement bonuses (from white's point of view, index 0 = a8).
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0,
]
const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50,
]
const CENTRE = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 5, 5, 0, 0, 5, 10, 10, 10, 10, 5, 0, 0, 5, 10, 15, 15, 10, 5, 0,
  0, 5, 10, 15, 15, 10, 5, 0, 0, 5, 10, 10, 10, 10, 5, 0, 0, 5, 5, 5, 5, 5, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0,
]

function pst(piece: Piece, sq: number): number {
  const index = piece.c === 'w' ? sq : 63 - sq
  if (piece.t === 'P') return PAWN_PST[index]
  if (piece.t === 'N') return KNIGHT_PST[index]
  if (piece.t === 'K') return 0
  return CENTRE[index]
}

/** Static score in centipawns from the side to move's point of view. */
function evaluate(state: State): number {
  let score = 0
  for (let sq = 0; sq < 64; sq += 1) {
    const piece = state.board[sq]
    if (!piece) continue
    const value = VALUE[piece.t] + pst(piece, sq)
    score += piece.c === 'w' ? value : -value
  }
  return state.turn === 'w' ? score : -score
}

const MATE = 100_000

function order(state: State, moves: Move[]): Move[] {
  const score = (move: Move) => {
    const victim = state.board[move.to]
    const mover = state.board[move.from] as Piece
    return (victim ? 10 * VALUE[victim.t] - VALUE[mover.t] : 0) + (move.promo ? VALUE[move.promo] : 0)
  }
  return moves.sort((a, b) => score(b) - score(a))
}

interface Budget {
  nodes: number
  max: number
  aborted: boolean
}

function negamax(state: State, depth: number, alpha: number, beta: number, ply: number, budget: Budget): number {
  budget.nodes += 1
  if (budget.nodes > budget.max) {
    budget.aborted = true
    return 0
  }
  const moves = legalMoves(state)
  if (moves.length === 0) return inCheck(state, state.turn) ? -MATE + ply : 0
  if (depth === 0) return evaluate(state)
  let best = -Infinity
  for (const move of order(state, moves)) {
    const score = -negamax(applyMove(state, move).state, depth - 1, -beta, -alpha, ply + 1, budget)
    if (budget.aborted) return 0
    if (score > best) best = score
    if (best > alpha) alpha = best
    if (alpha >= beta) break
  }
  return best
}

/**
 * Picks a move with iterative deepening and a node budget, so a search never freezes the page.
 * `noise` (in centipawns) lets weaker levels choose among nearly equal moves.
 */
export function bestMove(state: State, depth: number, noise = 0, maxNodes = 30_000): Move | null {
  const moves = order(state, legalMoves(state))
  if (moves.length === 0) return null
  let scored = moves.map((move) => ({ move, score: 0 }))
  for (let d = 1; d <= depth; d += 1) {
    const budget: Budget = { nodes: 0, max: maxNodes, aborted: false }
    const next = moves.map((move) => ({
      move,
      score: -negamax(applyMove(state, move).state, d - 1, -Infinity, Infinity, 1, budget),
    }))
    if (budget.aborted) break
    scored = next
    scored.sort((a, b) => b.score - a.score)
    moves.sort((a, b) => (scored.find((s) => s.move === b)?.score ?? 0) - (scored.find((s) => s.move === a)?.score ?? 0))
  }
  scored.sort((a, b) => b.score - a.score)
  const top = scored[0].score
  const pool = scored.filter((s) => s.score >= top - noise)
  return pool[Math.floor(Math.random() * pool.length)].move
}
