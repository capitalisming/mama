import { z } from 'zod'

const env = z.object({
  APP_MODE: z.enum(['offline','mock','live']).default('offline'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.enum(['127.0.0.1','0.0.0.0']).default('127.0.0.1'),
  OPENAI_API_KEY: z.string().trim().optional(),
  OPENAI_MODEL: z.string().regex(/^[a-z0-9._-]{1,80}$/).default('gpt-6-luna'),
  ALLOWED_ORIGINS: z.string().optional(),
  AI_TIMEOUT_MS: z.coerce.number().int().min(10).max(950).default(850),
  MAX_LIVE_JOBS: z.coerce.number().int().min(1).max(50).default(10),
  LOG_EVENTS: z.enum(['true','false']).default('false')
})

export function config(raw: NodeJS.ProcessEnv = process.env) {
  const parsed = env.safeParse(raw)
  if (!parsed.success) throw Error('Invalid configuration: '+parsed.error.issues.map(i=>i.path[0]).join(', '))
  const c = parsed.data
  if (c.HOST==='0.0.0.0' && !c.ALLOWED_ORIGINS) throw Error('ALLOWED_ORIGINS required')
  const origins = c.ALLOWED_ORIGINS?.split(',').map(x=>x.trim()) ??
    ['http://127.0.0.1:'+c.PORT,'http://localhost:'+c.PORT]
  for (const x of origins) {
    if (!URL.canParse(x) || new URL(x).origin!==x ||
        !(x.startsWith('https://') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(x)))
      throw Error('Invalid ALLOWED_ORIGINS')
  }
  return {...c, origins}
}
export type Config = ReturnType<typeof config>
