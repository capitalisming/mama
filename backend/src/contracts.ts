import {z} from 'zod'

export const turnRequest = z.strictObject({
  sessionId:z.uuidv4(), turnId:z.uuidv4(), requestId:z.uuidv4(),
  turnNumber:z.int().min(1).max(4), scenarioId:z.literal('bank-call'),
  locale:z.literal('ru'), inputMode:z.enum(['text','voice']),
  transcript:z.string().max(480).transform(t=>t.normalize('NFC').trim())
    .pipe(z.string().min(1).max(480).regex(/\p{L}/u).refine(t=>t.isWellFormed())),
  context:z.strictObject({
    trust:z.int().min(0).max(79),
    mood:z.enum(['PANICKED','ANXIOUS','DEFENSIVE','OFFENDED','CONFUSED',
      'DOUBTFUL','LISTENING','CALMING','TRUSTING']),
    conflict:z.boolean(), mask:z.int().min(0).max(15)
  })
}).refine(r=>r.turnNumber!==1 || (r.context.trust===30 && r.context.mood==='PANICKED'
  && !r.context.conflict && r.context.mask===0), {message:'Invalid initial context'})
export type TurnRequest = z.infer<typeof turnRequest>

// No scores, free-form dialogue, playback instructions or permissions in the model contract.
export const semantics = z.strictObject({
  confidence:z.enum(['usable','uncertain']),
  care:z.literal([0,1,2]),
  end:z.boolean(), protect:z.boolean(), verify:z.boolean(), pause:z.boolean(),
  official:z.boolean(), apology:z.boolean(),
  reason:z.enum(['none','private','identity','time','family']),
  harm:z.enum(['none','pressure','insult','unsafe'])
})
export const evaluation = semantics.refine(x=>x.confidence==='usable' && (!x.official || x.verify))
export type Evaluation = z.infer<typeof evaluation>
export const analysis = z.strictObject({
  sessionId:z.uuidv4(), turnId:z.uuidv4(), requestId:z.uuidv4(),
  turnNumber:z.int().min(1).max(4), source:z.enum(['cloud','mock']), evaluation
})
export type Analysis = z.infer<typeof analysis>

// Conservative local-only routing. Never take fields from the family memo or dialogue history.
export function privateInput(text:string) {
  const t = text.normalize('NFKC').toLowerCase().replaceAll('ё','е')
  if (/[\p{N}@\p{Cf}]|https?:|(?:пароль|код|пин|смс)\s*(?:[:=—-]|это )/u.test(t)) return true
  const words=t.replace(/[^\p{L}]+/gu,' ').trim()
  return /(?:семейн|секретн|кодово|условн)\p{L}* (?:\p{L}+ ){0,2}(?:слов|парол|код|фраз)|(?:наш|ваш)\p{L}* (?:слов|парол|код|фраз)|(?:ноль|один|два|три|четыре|пять|шесть|семь|восемь|девять)(?:[ ,.-]+(?:ноль|один|два|три|четыре|пять|шесть|семь|восемь|девять)){1,}/u.test(words)
}
