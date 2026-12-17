// DOM contract for integration with the plain-script app. Durations are milliseconds.
export type Provider = 'vosk' | 'browser'
export type Phase = 'idle'|'initializing'|'testing'|'ready'|'starting'|'recording'|'finalizing'|'transcribing'|'evaluating'|'playing'
export type VoiceProfile = 'Panic'|'Anxiety'|'Defensive'|'Confused'|'Doubtful'|'Listening'|'Calming'|'Trusting'|'Relieved'|'Phone'
export type AudioError =
  'MICROPHONE_PERMISSION_DENIED'|'MICROPHONE_NOT_FOUND'|'MICROPHONE_BUSY'|'MICROPHONE_UNSUPPORTED'|'MICROPHONE_DISCONNECTED'|
  'AUDIO_CONTEXT_SUSPENDED'|'AUDIO_CONTEXT_FAILED'|'UNSUPPORTED_AUDIO_FORMAT'|
  'RECORDING_TOO_SHORT'|'NO_SPEECH_DETECTED'|'AUDIO_CAPTURE_FAILED'|
  'STT_TIMEOUT'|'STT_UNAVAILABLE'|'STT_INVALID_RESPONSE'|'TTS_TIMEOUT'|'TTS_UNAVAILABLE'|
  'PLAYBACK_BLOCKED'|'PLAYBACK_FAILED'|'STREAM_INTERRUPTED'|'NETWORK_OFFLINE'|'OPERATION_CANCELLED'
export interface VoiceSession {sessionId:number}
export interface VoiceTurn extends VoiceSession {turnId:number;requestId:number}
export type AudioChunk = {id:number|'test';seq:number} & ({samples:Float32Array;end?:false}|{end:true})
export interface AudioLevel {rms:number;peak:number;speech:boolean;clipped:boolean}
export interface Transcript extends VoiceTurn {
  isFinal:true; text:string;original?:string;language:'ru-RU';provider:Provider;confidence?:number
  durationMs:number;speechDurationMs:number;processingTimeMs:number;emotion:'unknown'
  warnings:Array<'clipping'|'lowConfidence'|'checkMeaning'|'checkDraft'>
}
export interface Events {
  state:{value:Phase}
  'microphone:requesting':{}
  'microphone:ready':{}
  'microphone:denied':{}
  'microphone:disconnected':{}
  'recording:level':AudioLevel
  'recording:started':VoiceTurn
  'recording:stopped':VoiceTurn
  'recording:cancelled':{code:'OPERATION_CANCELLED'}
  'transcript:partial':VoiceTurn & {text:string;isFinal:false}
  'transcript:final':Transcript
  'speech:buffering':{caller:boolean}
  'playback:started':{caller:boolean}
  'playback:completed':{}
  'playback:cancelled':{code:AudioError}
  'voice:fallback':{provider:'speechSynthesis'}
  'voice:error':{code:AudioError}
}
export type VoiceMetrics = VoiceTurn & {
  provider:Provider;retry:boolean;review?:boolean;code?:AudioError;ptt_pressed:number
  capture_started?:number;first_audio_frame?:number;ptt_released?:number;capture_completed?:number
  stt_first_partial?:number;stt_final?:number;ai_request_started?:number;ai_first_result?:number
  evaluation_confirmed?:number;tts_request_started?:number;clip_ready?:number;playback_scheduled?:number
  playback_started?:number;playback_completed?:number;turn_completed?:number;failed?:number;recovered?:number
}
export interface VoiceController {
  readonly phase:Phase
  readonly rows:VoiceMetrics[]
  readonly player:{setVolume(value:number):void;cancel():void}
  addEventListener<K extends keyof Events>(event:K, fn:(e:CustomEvent<VoiceSession & Partial<VoiceTurn> & Events[K]>)=>void, options?:AddEventListenerOptions):void
  prepare(provider?:Provider,deviceId?:string):Promise<void>
  probe():void
  endProbe():void
  start(turnId:number):boolean
  stop():void
  cancel():void
  dropMic():void
  speak(text:string,caller:boolean,emotion:VoiceProfile,done:(code?:AudioError)=>void):void
  reset():void
}
