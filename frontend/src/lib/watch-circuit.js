import { circuitClock, PREP_SEC, runStep } from './circuit.js'

let circuitRun = () => null
let circuitPendingGet = () => false
let actions = {}

export function bindCircuitSource (get) {
  circuitRun = typeof get === 'function' ? get : () => null
}

export function bindCircuitActions (h) {
  actions = h && typeof h === 'object' ? h : {}
  if (typeof actions.run === 'function') circuitRun = () => actions.run() || null
  if (typeof actions.pending === 'function') circuitPendingGet = () => !!actions.pending()
}

export function _resetWatchCircuit () {
  circuitRun = () => null
  circuitPendingGet = () => false
  actions = {}
}

export function circuitPending () {
  return circuitPendingGet()
}

export function watchRestTimer (timer, run, pending) {
  const live = arguments.length >= 2 ? run : circuitRun()
  const wait = arguments.length >= 3 ? !!pending : (arguments.length < 2 && circuitPendingGet())
  if (!live && wait) return { paused: true, left: PREP_SEC }
  const cc = circuitClock(live)
  if (!cc) return timer
  const work = cc.kind === 'hold' ? { work: true } : {}
  if (cc.paused) return { paused: true, left: cc.left, ...work }
  return { endsAt: cc.endsAt, total: cc.total, ...work }
}

function call (name, arg) {
  const fn = actions[name]
  if (typeof fn === 'function') fn(arg)
}

export function consumeCircuitSetDone () {
  if (circuitPendingGet()) { call('start'); return true }
  const run = circuitRun()
  if (!run || run.ended) return false
  call('done')
  return true
}

export function consumeCircuitRest (ev, now = Date.now()) {
  if (circuitPendingGet()) {
    if (ev?.endsAt == null) call('start')
    return true
  }
  const run = circuitRun()
  if (!run || run.ended) return false
  if (ev?.endsAt == null) {
    const step = runStep(run)
    if (step?.k === 'work' && step.emom && !run.split) call('done')
    else call('skip')
    return true
  }
  const end = typeof ev.endsAt === 'number' && Number.isFinite(ev.endsAt) ? ev.endsAt : 0
  const cc = circuitClock(run, now)
  if (!cc?.endsAt) return true
  const sec = Math.round((end - cc.endsAt) / 1000)
  if (sec) call('nudge', sec)
  return true
}
