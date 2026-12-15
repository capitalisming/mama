// The page renders each screen in one replacement of main's direct children.
const root = document.querySelector('main')
const params = new URLSearchParams(location.search).getAll('stage')
const stage = params.length === 1 && params[0] === '1'
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const status = document.getElementById('trustUpdate')
let firstReply = false
let controlsObserver
let previous
let finishMotion

if (stage) {
  document.documentElement.dataset.stage = 'true'
  // Route only the stage start gesture. begin(false) is the existing entry
  // for an unprepared mic. begin(true) requires an already live device.
  root.addEventListener('click', event => {
    if (!event.target.closest('#start') || typeof begin !== 'function') return
    event.stopPropagation()
    firstReply = true
    begin(false)
  }, true)
}

function offerVoice(call) {
  if (!firstReply || call.dataset.speaker !== 'mother') return
  firstReply = false
  const box = call.querySelector('#controls')
  // Playback can finish synchronously (muted) or asynchronously. Activate
  // the normal voice option once, never after a retry, edit or disconnect.
  function ready() {
    const button = box.querySelector('#switch')
    if (!button) return
    controlsObserver?.disconnect()
    if (box.isConnected && !document.hidden && !call.querySelector('#notice').textContent &&
        box.querySelector('textarea')?.value === '') button.click()
  }
  controlsObserver = new MutationObserver(ready)
  controlsObserver.observe(box, {childList:true})
  ready()
}

function renderCall() {
  finishMotion?.()
  controlsObserver?.disconnect()
  const call = root.querySelector('.call')
  if (!call) {
    firstReply = false
    previous = null
    status.textContent = ''
    return
  }
  offerVoice(call)
  const {round, turn, result} = call.dataset
  const meter = call.querySelector('.meter')
  const bar = meter.querySelector('.bar')
  const number = meter.querySelector('.num')
  const delta = meter.querySelector('.delta')
  const end = Number(bar.getAttribute('aria-valuenow'))
  const start = previous?.value
  const fresh = previous?.round === round && Number(turn) === previous.turn + 1
  if (fresh && previous.halo) call.style.setProperty('--prior', previous.halo)
  const halo = getComputedStyle(call).getPropertyValue('--halo')
  previous = {round, turn:Number(turn), value:end, halo}

  // Only the visual interpolation changes. The native meter always exposes
  // the committed value. No counters, points or outcomes are inferred here.
  bar.classList.add('measured')
  function paint(value) {
    bar.style.setProperty('--portion', value / 100)
    const label = Math.round(value) + '%'
    if (number.textContent !== label) number.textContent = label
  }
  paint(end)
  if (!delta) return
  const change = Number(delta.dataset.points)
  const points = delta.textContent.replace('-', '−')
  delta.textContent = points
  if (!fresh) return
  status.textContent = 'Доверие ' + end + '%. ' + (change ? points : 'Без изменений.') +
    ' Мама — ' + call.querySelector('.emotion').textContent.toLowerCase() + '.'
  if (reduced.matches || document.hidden) return

  meter.classList.add('react')
  if (result === 'win') meter.classList.add('resolved')
  if (!change) return
  let frame
  const origin = performance.now()
  finishMotion = () => {
    cancelAnimationFrame(frame)
    paint(end)
    finishMotion = null
  }
  function tick(now) {
    const t = Math.min(1, Math.max(0, (now - origin) / 680))
    if (t >= 1 || !meter.isConnected) return finishMotion()
    paint(start + (end - start) * (1 - (1 - t) ** 3))
    frame = requestAnimationFrame(tick)
  }
  paint(start)
  frame = requestAnimationFrame(tick)
}
new MutationObserver(renderCall).observe(root, {childList:true})
reduced.addEventListener('change', () => finishMotion?.())
document.addEventListener('visibilitychange', () => {
  if (document.hidden) finishMotion?.()
})
renderCall()
