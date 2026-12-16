// The call and result reuse the same glyphs as the welcome screen.
// Rendering observes the round and playback. It never schedules a game event.
function mountHandset(canvas, {cells, ramp, ink, output, input, latch}) {
  const call = canvas.closest('.call')
  const ctx = canvas.getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const tau = Math.PI * 2
  const clamp = n => Math.max(0, Math.min(1, n))
  const pulse = n => Math.sin(Math.PI * clamp(n / .31)) ** 2
  const seated = !call || call.dataset.result === 'win'
  const origin = canvas.motionOrigin ??= performance.now()
  const trust = Number(call?.querySelector('[role=meter]').getAttribute('aria-valuenow') || 0)
  const tension = clamp((80 - trust) / 50)
  let edge, height, animation, previous = 0, level = 0, accent

  function mark(x, y, glyph, alpha, color = 0) {
    ctx.fillStyle = color === 2 ? accent : ink[color]
    ctx.globalAlpha = clamp(alpha)
    ctx.fillText(glyph, x, y)
  }
  function paint(now) {
    const still = reduced.matches
    const phase = call?.dataset.phase
    const t = still || !call ? 5 : (now - origin) / 1000
    const caller = phase === 'caller'
    const waiting = phase === 'waiting'
    const elapsed = (now - Number(call?.dataset.since || origin)) / 1000
    const voice = call?.classList.contains('speaking')
    // System voices have no Web Audio samples. Only animate them while speaking.
    const energy = voice ? output() ?? (.32 + .22 * Math.sin(t * 10)) : input()
    level += (energy - level) * (energy > level ? .64 : .24)
    const amp = still || waiting ? 0 : level
    const ring = caller && !still ? pulse(t % 2.35 - .1) + pulse(t % 2.35 - .54) : 0
    const drop = seated ? clamp((t - .2) / .68) : 0
    const settle = drop * drop * (3 - 2 * drop)
    const bounce = seated && t > .88 ? Math.abs(Math.sin(18 * (t - .88))) * Math.exp(-8 * (t - .88)) * 11 : 0
    if (seated && drop === 1 && !canvas.landed) {
      canvas.landed = true
      if (call && !still && t < 1.25) latch()
    }
    const tilt = -(1 - settle) * (.32 + amp * (.012 + .024 * tension) + ring * .073 * Math.sin(64 * t))
    const cs = Math.cos(tilt), sn = Math.sin(tilt)
    const x0 = ring * 3 * Math.sin(48 * t)
    const y0 = -7 + 42 * settle - bounce - 10 * ring - amp * (4 + 5 * tension)
    ctx.clearRect(-edge - 1, -height / 2 - 1, edge * 2 + 2, height + 2)
    for (let k = 0; k < 3 && (ring || amp); k++) {
      const u = (t * .54 + k / 3) % 1, r = 103 + 104 * u
      ctx.globalAlpha = (.18 * ring + .18 * amp) * Math.sin(Math.PI * u) * (1 - settle)
      ctx.strokeStyle = accent
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 1.27, r * .76, 0, 0, tau)
      ctx.stroke()
    }
    if (seated) {
      for (let x = -214; x < 214; x += 4) for (let y = 0; y < 6; y++) {
        if (y < 3 && (Math.abs(x) <= 94 || Math.abs(x) >= 207)) continue
        mark(x, 98 + y * 5, '#', clamp(t * 5) * (.78 - y * .085))
      }
    }
    if (waiting) for (let j = 0; j < 3; j++) {
      ctx.fillStyle = accent
      ctx.globalAlpha = still ? .65 : .55 + .4 * Math.sin(elapsed * 7 - j * 1.25)
      ctx.beginPath()
      ctx.arc((j - 1) * 21, 61, 4, 0, tau)
      ctx.fill()
    }
    const travel = waiting && !still ? elapsed % 1.7 : -1
    const ax = x0 - 191 * cs - 23 * sn, ay = y0 - 191 * sn + 23 * cs
    const coils = Math.min(108, (edge + ax) * .52)
    for (let j = 0; j < 300; j++) {
      const u = j / 300, a = u * coils
      const wave = travel < 0 ? 0 : Math.exp(-(((1 - travel / .8 - u) * 7) ** 2))
      const lift = 36 * Math.sin(u * Math.PI) + 9 * Math.sin(a)
      const recoil = (1 - settle) * u * Math.sin(t * 8 - u * 10) * (ring * 14 + amp * 9)
      mark(ax - (edge + ax + 20) * u + 8 * Math.cos(a), ay + lift - 85 * u + recoil - wave * 9,
        wave > .05 ? '█' : '#', (.66 + .16 * Math.cos(a)) * (1 - u ** 2) + wave, wave > .15 ? 2 : 0)
    }
    for (const q of cells) {
      const x = q.x * cs - q.y * sn + x0, y = q.x * sn + q.y * cs + y0
      const shine = travel < 0 ? 0 : .85 * Math.exp(-(((q.x + 230 - (travel - .67) * 950) / 56) ** 2))
      const lit = Math.sin(q.phase + 12 * t) > 1 - amp * .76 - ring * .85 - shine
      mark(x, y, ramp[lit ? Math.max(q.shade - 1, 0) : q.shade], q.alpha * 1.08, lit ? 2 : q.color)
    }
    if (!seated && (amp || ring)) for (const k of [-1, 1]) for (let j = 0; j < 3; j++) {
      const u = (t * .95 + j / 3) % 1, r = 25 + u * 54
      for (let m = -12; m <= 12; m++) {
        const a = tilt + m * .058
        mark(x0 + k * (183 * cs + r * Math.cos(a)) - 20 * sn, y0 + k * (183 * sn + r * Math.sin(a)) + 20 * cs,
          m % 3 ? '+' : '#', (amp + ring) * (1 - u) * Math.cos(m / 11), 2)
      }
    }
    ctx.globalAlpha = 1
    return !!call && (!seated && (caller || waiting || voice || call.querySelector('#mic.live')) ||
      level > .012 || (seated && t < 1.8))
  }
  function tick(now) {
    if (now - previous > 1000 / 32) {
      previous = now
      if (!paint(now)) return
    }
    animation = requestAnimationFrame(tick)
  }
  function refresh() {
    cancelAnimationFrame(animation)
    if (document.hidden || !canvas.isConnected || !edge) return
    accent = getComputedStyle(call || canvas).getPropertyValue(call ? '--tone' : '--good').trim()
    if (paint(performance.now()) && !reduced.matches) animation = requestAnimationFrame(tick)
  }
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    const scale = Math.min(w / 625, h / 317), d = Math.min(2.5, devicePixelRatio)
    if (!scale) return
    edge = w / scale / 2
    height = h / scale
    canvas.width = w * d
    canvas.height = h * d
    ctx.setTransform(scale * d, 0, 0, scale * d, w * d / 2, h * d / 2)
    ctx.font = 'bold 6.4px Consolas,monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 1.4
    ctx.setLineDash([1, 6])
    refresh()
  }
  const observer = new ResizeObserver(size)
  observer.observe(canvas)
  const state = new MutationObserver(refresh)
  if (call) state.observe(call, {attributes:true, attributeFilter:['data-phase','class']})
  document.addEventListener('visibilitychange', refresh)
  reduced.addEventListener('change', refresh)
  size()
  return () => {
    observer.disconnect()
    state.disconnect()
    document.removeEventListener('visibilitychange', refresh)
    reduced.removeEventListener('change', refresh)
    cancelAnimationFrame(animation)
  }
}
