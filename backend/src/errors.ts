const errors = {
  INVALID_REQUEST:[400,false], ACCESS_DENIED:[403,false], TOO_LARGE:[413,false],
  UNSUPPORTED_MEDIA:[415,false], KEY_CONFLICT:[409,false], TURN_IN_PROGRESS:[409,false],
  LOCAL_ONLY:[422,true], RATE_LIMITED:[429,true], AI_NOT_CONFIGURED:[503,true],
  AI_UNAVAILABLE:[503,true], AI_INVALID_RESPONSE:[502,true], AI_TIMEOUT:[504,true],
  PROVIDER_RATE_LIMITED:[429,true], PROVIDER_QUOTA_EXCEEDED:[503,true],
  REQUEST_CANCELLED:[408,false], INTERNAL_ERROR:[500,true], NOT_FOUND:[404,false]
} as const
export type Code = keyof typeof errors
export class Failure extends Error {
  constructor(public code:Code){super(code)}
}
export function failure(code:Code, requestId:string) {
  const [status,fallbackAllowed]=errors[code]
  const message = fallbackAllowed?'Используйте локальный анализ.':
    code==='TURN_IN_PROGRESS'?'Предыдущая фраза ещё обрабатывается.':'Проверьте ввод и состояние раунда.'
  return {status, body:{error:{code,requestId,message,turnCommitted:false,retryable:false,fallbackAllowed}}}
}
