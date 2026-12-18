// Pending until Kyrgyz clips can be rendered; run with node --test tests/pending/lost-captions.pending.mjs
// (not matched by the *.test.* glob). Kyrgyz mode needs a Kyrgyz translation and a Kyrgyz clip
// (voice/ky-clips.json, voice/media/ky/, sha256; tests/kg-audio.test.mjs) for every Russian line,
// and the Kyrgyz TTS is not installed here, so per-scenario 'lost' captions cannot ship yet.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {scenarios} from '../../game/scenarios/index.mjs'

// 4. The 'lost' line (mama after an unusable reply) must fit the scenario, not say «времени мало» everywhere.
// NOTE: a new caption needs a re-rendered clip (scripts/generate_voice.py) named <scenario>-lost.mp3.
// The recordings are not required here; only the captions and the clip names they point to are pinned.
const PENDING_CLIPS=new Set(scenarios.map(s=>s.id+'-lost'))
const mediaDir=new URL('../../voice/media/',import.meta.url)
// A loose scenario anchor from the task: bank credit, relative grandson/accident, police,
// delivery code, friend money until tomorrow.
const FITS={
  bank:/кредит|банк|код|смс/iu,
  relative:/сын|внук|авари|дтп|деньг/iu,
  police:/милиц|счет|счёт|деньг|кредит|гкнб/iu,
  delivery:/код|посылк|курьер|заказ|достав/iu,
  friend:/друг|знаком|деньг|долг|завтра|карт/iu
}
for(const sc of scenarios){
  const row=sc.lines.find(([key])=>key==='lost')
  test(sc.id+': the lost caption does not claim "времени мало"',()=>{
    assert.ok(row,'lost line exists')
    assert.doesNotMatch(row[1],/времени\s+мало|мало\s+времени/iu)
  })
  test(sc.id+': the lost caption fits the scenario and has its own clip name',()=>{
    assert.match(row[1],FITS[sc.id],row[1])
    assert.equal(row[3],sc.id+'-lost','a changed caption must not reuse the shared recording')
    assert.ok(fs.existsSync(new URL(row[3]+'.mp3',mediaDir))||PENDING_CLIPS.has(row[3]),
      'media file '+row[3]+'.mp3 missing and not documented as pending')
  })
  test(sc.id+': every caption still maps to exactly one clip',()=>{
    const clips=new Map()
    for(const [key,text,,clip] of sc.lines){
      const id=clip||key
      if(clips.has(id))assert.equal(clips.get(id),text,'different captions share '+id)
      clips.set(id,text)
      assert.ok(fs.existsSync(new URL(id+'.mp3',mediaDir))||PENDING_CLIPS.has(id),'media file '+id+'.mp3 missing')
    }
  })
}
test('the lost captions are scenario-specific, not one shared sentence',()=>{
  const captions=scenarios.map(s=>s.lines.find(([key])=>key==='lost')[1])
  assert.equal(new Set(captions).size,scenarios.length,captions.join(' | '))
})
