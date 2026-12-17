// Public-only constants. Never derive the link from the current page.
// Regenerate the matrix with node-qrcode (level Q) if publicUrl changes.
const invite = Object.freeze({
  title: 'Мам, положи трубку',
  question: ['Что ты скажешь', 'маме?'],
  // One card for every scenario: the call is chosen at random.
  story: ['Маме звонят мошенники и торопят.', 'У тебя 4 попытки помочь ей остановиться.'],
  publicUrl: 'https://capitalisming.github.io/mama/'
})
const qr = [
  '111111101001101000110001001111111',
  '100000100111100010101010101000001',
  '101110100010101110011110001011101',
  '101110100111100010100100101011101',
  '101110101100110011001101101011101',
  '100000101011011111010100001000001',
  '111111101010101010101010101111111',
  '000000000001001000111110100000000',
  '011111110001111001010010000110001',
  '001001010111000111111001001101101',
  '011111110001001111000010011010110',
  '111111011100000111111000111011100',
  '101100110000100110011111100111010',
  '000000001000100110100001001000011',
  '111011110110110110001110011000110',
  '101011001100010100100100011111100',
  '101001100111111010100011110111001',
  '110010001000011001111101001101111',
  '001110110100001010101100111110110',
  '001001001000111100100110111111110',
  '011111100000001100010100110111001',
  '100111001101110001101011001001101',
  '101011111111100110110100000111110',
  '101001000001100101011110111011110',
  '100110110110001101110010111110010',
  '000000001110111110111011100010101',
  '111111101000011000001011101010110',
  '100000101010100101101001100011111',
  '101110101110010111111110111111010',
  '101110101011000101000101110010101',
  '101110101100010100101000101100000',
  '100000101011110100100110011010100',
  '111111100011111101100011110100010'
]

const quiet = 4
const sideFor = unit => (qr.length + quiet * 2) * unit
function drawQR(ctx, unit, x, y) {
  const side = sideFor(unit)
  ctx.fillStyle = '#fff'
  ctx.fillRect(x, y, side, side)
  ctx.fillStyle = '#000'
  qr.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      if (line[col] === '1') ctx.fillRect(x + (col + quiet) * unit, y + (row + quiet) * unit, unit, unit)
    }
  })
}

export function projectQR(canvas) {
  canvas.width = canvas.height = sideFor(18)
  drawQR(canvas.getContext('2d'),18,0,0)
}

// A fixed, vector-sampled print of the telephone motif, independent of
// the live canvas, its animation clock, screen density or audio input.
function handset(ctx) {
  ctx.save()
  const path = new Path2D('M-330 82 Q-345 2 -291 -39 C-195 -126 195 -126 291 -39 Q345 2 330 82 L175 82 L156 12 Q150 -7 116 -10 Q0 -23 -116 -10 Q-150 -7 -156 12 L-175 82Z')
  const caps = new Path2D()
  for (const x of [-351,162]) caps.roundRect(x, 80, 189, 42, 15)
  ctx.font = 'bold 11px Consolas, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const dots = []
  for (let y = -104; y < 126; y += 8) {
    for (let x = -352; x < 355; x += 7) {
      if (!ctx.isPointInPath(path,x,y) && !ctx.isPointInPath(caps,x,y)) continue
      const v = Math.abs(Math.sin(x * 89 + y * 37) * 151.73) % 1
      const shade = Math.min(1, Math.abs((y - .00062 * x*x + 70) / 62))
      dots.push([x,y,v,shade])
    }
  }
  ctx.translate(553,300)
  ctx.rotate(-.225)
  ctx.scale(.88,.88)
  ctx.fillStyle = '#22684e'
  for (let i = 0; i < 450; i++) {
    const t = i / 450, a = i * .37
    ctx.fillText(i % 2 ? '#' : '%', -302 - t * 340 + 18 * Math.cos(a),
      70 - 200 * t + 54 * Math.sin(6.28 * t) + 13 * Math.sin(a))
  }
  for (const [x,y,v,shade] of dots) {
    ctx.fillStyle = v < .14 ? '#267555' : '#1b2421'
    ctx.globalAlpha = .64 + .36 * shade
    ctx.fillText(':+*#%▓█'[Math.floor(2.7 * v + 4 * shade)], x,y)
  }
  ctx.globalAlpha = 1
  ctx.strokeStyle = '#217657'
  ctx.lineCap = 'round'
  ctx.lineWidth = 15
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath()
    ctx.moveTo(318 + 52*i, -68 + 30*i)
    ctx.lineTo(362 + 78*i, -109 + 47*i)
    ctx.stroke()
  }
  ctx.restore()
}

function block(ctx, lines, x, top, width, height, size, weight, color, family = '"Segoe UI", Arial, sans-serif') {
  const step = height / lines.length
  while (size >= 20) {
    ctx.font = weight + ' ' + size + 'px ' + family
    const metrics = lines.map(line => ctx.measureText(line))
    if (metrics.every(m => Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight) <= width &&
        m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= step)) {
      ctx.fillStyle = color
      const ascent = Math.max(...metrics.map(m => m.actualBoundingBoxAscent))
      const descent = Math.max(...metrics.map(m => m.actualBoundingBoxDescent))
      lines.forEach((line,i) => ctx.fillText(line,x,top + step*i + (step + ascent - descent)/2))
      return
    }
    size--
  }
  throw Error('Card text does not fit')
}

export async function renderCard() {
  await document.fonts?.ready
  // Avoid waiting for an idle callback to encode the PNG in a background tab.
  let canvas = typeof OffscreenCanvas === 'function' && OffscreenCanvas.prototype.convertToBlob
    ? new OffscreenCanvas(1080,1350) : document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  let ctx = canvas.getContext('2d', {alpha:false})
  if (!ctx && canvas.convertToBlob) {
    canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1350
    ctx = canvas.getContext('2d', {alpha:false})
  }
  if (!ctx) throw Error('Canvas unavailable')
  const paper = '#f8f7f1', ink = '#1c2420', green = '#176346'
  ctx.fillStyle = paper
  ctx.fillRect(0,0,1080,1350)
  ctx.fillStyle = '#dbded4'
  for (let y = 140; y <= 475; y += 18)
    for (let x = 12; x < 1080; x += 18) ctx.fillRect(x,y,2,2)
  block(ctx,[invite.title],62,44,520,58,45,700,ink)
  block(ctx,['Голосовой тренажёр'],622,50,396,52,32,500,green,'Consolas, monospace')
  handset(ctx)
  block(ctx,invite.question,58,484,966,240,118,700,ink)
  block(ctx,invite.story,64,758,952,110,44,500,ink)
  ctx.fillStyle = ink
  ctx.fillRect(0,889,1080,461)
  block(ctx,['Попробуй','бесплатно'],60,966,560,163,78,650,paper)
  ctx.fillStyle = '#87dfb3'
  ctx.fillRect(64,1164,90,8)
  block(ctx,[invite.publicUrl.slice(8)],62,1200,565,66,36,500,'#a4edc7','Consolas, monospace')
  drawQR(ctx,9,1080 - sideFor(9) - 56,1350 - sideFor(9) - 46)
  if (canvas.convertToBlob) return canvas.convertToBlob({type:'image/png'})
  return new Promise((resolve,reject) => {
    canvas.toBlob(blob => blob?.size ? resolve(blob) : reject(Error('Empty PNG')), 'image/png')
  })
}
