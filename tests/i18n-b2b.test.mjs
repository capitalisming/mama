import {scenarios} from '../game/scenarios/index.mjs'
import {scenarioText} from '../game/i18n.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {bankLines} from '../voice/lines.js'
import {createRound,localizedHistory} from '../game/round.mjs'
import {readLocale,setLocale,t,caption,subtitles,familyMemo,whatsAppUrl} from '../game/i18n.mjs'

test('locale persists and storage failures leave the controls usable',()=>{
  const data=new Map()
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  assert.equal(readLocale(storage),'ru')
  setLocale('kg',storage)
  assert.equal(readLocale(storage),'kg')
  assert.equal(t('title'),'Апа, трубканы коюңуз')
  assert.equal(setLocale('other',storage),'ru')
  assert.equal(t('title'),'Мам, положи трубку')
  const denied={getItem(){throw Error()},setItem(){throw Error()}}
  assert.equal(readLocale(denied),'ru')
  assert.equal(setLocale('kg',denied),'kg')
  setLocale('ru',storage)
})

test('all 32 recorded lines retain their original playback key',()=>{
  assert.equal(bankLines.length,32)
  assert.deepEqual(Object.keys(subtitles).sort(),bankLines.map(row=>row[0]).sort())
  for(const [id,text] of bankLines){
    assert.equal(caption(id,text,'ru'),text)
    assert.ok(caption(id,text,'kg').length>10)
    assert.notEqual(caption(id,text,'kg'),text)
  }
})

test('WhatsApp in Kyrgyz contains local safety advice and no private family word',()=>{
  const url=new URL(whatsAppUrl('kg'))
  assert.equal(url.origin,'https://wa.me')
  const text=url.searchParams.get('text')
  assert.equal(text,familyMemo('kg','сырдуу сөз',false))
  for(const phrase of ['Апа, трубканы коюңуз','сом','Кыргызстандагы банктардын','СМС-код','эч кимге айтпаңыз'])assert.ok(text.includes(phrase))
  assert.doesNotMatch(text,/сырдуу сөз|undefined|\{word\}/)
  assert.match(familyMemo('kg','сырдуу сөз',true),/«сырдуу сөз»/)
  assert.match(familyMemo('ru'),/Мам, давай договоримся/)
})

test('switching languages relabels feedback without replaying a turn',()=>{
  const r=createRound(1,bankLines)
  const input={roundId:1,turnId:1,requestId:1,confirmed:true,text:'Скажи код'}
  r.begin(input)
  const {history,trust}=r.finish(input).game
  assert.equal(history[0].focus,'Опасный совет')
  setLocale('kg',{})
  try{
    const [turn]=localizedHistory(history)
    assert.equal(turn.focus,'Кооптуу кеңеш')
    assert.equal(turn.reply,history[0].reply)
    assert.deepEqual(turn.score,history[0].score)
    assert.equal(r.read().trust,trust)
  }finally{setLocale('ru',{})}
})

import {bankUrl,isBankDemo} from '../game/b2b.mjs'

test('bank demo is opt-in and the footer switch preserves other URL state',()=>{
  for(const query of ['', '?b2b=0','?b2b=true','?stage=1'])assert.equal(isBankDemo(query),false)
  assert.equal(isBankDemo('?audio=1&b2b=1'),true)
  const original='https://example.org/mama/?stage=1#demo'
  const on=bankUrl(original,true)
  assert.equal(isBankDemo(new URL(on).search),true)
  assert.equal(bankUrl(on,false),original)
})

test('Kyrgyz captions and advice cover every randomized scenario',()=>{
  const ids=new Set()
  for(const s of scenarios){
    const copy=scenarioText(s,'kg')
    for(const key of ['title','loss','warning','success','unsafe','protection','focus']){
      assert.ok(copy[key]&&copy[key]!==s[key],s.id+' '+key)
    }
    for(const [key,tip] of Object.entries(s.tips)){
      assert.ok(copy.tips[key]&&copy.tips[key]!==tip,s.id+' '+key)
    }
    for(const [id,text,,clip] of s.lines){
      ids.add(clip||id)
      assert.equal(caption(clip||id,text,'ru'),text)
      assert.notEqual(caption(clip||id,text,'kg'),text)
    }
  }
  assert.equal(ids.size,82)
})
