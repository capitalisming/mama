import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {classify} from '../game/russian.mjs'
import {scenarios} from '../game/scenarios/index.mjs'

const relative=scenarios.find(s=>s.id==='relative')
const root=new URL('../',import.meta.url)
const parse=text=>classify(text,[],{},relative)
const captions=relative.lines.filter(row=>row[3]?.startsWith('relative-'))

// The player is mama's child, so the caller's story is about mama's grandson.
const scenarioSource=fs.readFileSync(new URL('game/scenarios/relative.mjs',root),'utf8')

test('every scenario-specific caption has a relative-<id> clip mapping and an existing mp3',()=>{
  assert.ok(captions.length>=14,'relative captions: '+captions.length)
  for(const [key,,,media] of captions){
    assert.equal(media,'relative-'+key)
    assert.ok(fs.existsSync(new URL('voice/media/'+media+'.mp3',root)),media+'.mp3 is missing')
  }
})

test('no relative caption, success, warning or tip mentions the son',()=>{
  const texts=[relative.success,relative.warning,...Object.values(relative.tips),...captions.map(r=>r[1])]
  for(const text of texts)assert.doesNotMatch(text,/сын/i,text)
  assert.doesNotMatch(scenarioSource.match(/captions:\{[\s\S]*?\n  \}/)[0],/сын/i)
})

test('the call and intro say that the grandson had an accident',()=>{
  const by=Object.fromEntries(captions.map(r=>[r[0],r[1]]))
  assert.match(by.call,/внук/i)
  assert.match(by.intro,/внук/i)
})

test('mama does not assume the gender of the player',()=>{
  for(const [,text] of captions)assert.doesNotMatch(text,/(?<![а-яё])ты\s+сама?(?![а-яё])/i,text)
})

for(const phrase of [
  'Позвони внуку сама по знакомому номеру','Набери внука сама',
  'Позвони его родителям по старому номеру','Сама позвони внуку',
])test('grandson: verify, not unsafe: '+phrase,()=>{
  const {x}=parse(phrase)
  assert.equal(x.action,'verify')
  assert.notEqual(x.harm,'unsafe')
})

for(const phrase of ['Это может быть не внук','Внук может быть дома','Мы не знаем, было ли ДТП'])
  test('grandson: identity reason: '+phrase,()=>{
    const c=parse(phrase)
    assert.equal(c.x.reason,true)
    assert.equal(c.tags.reason,'identity')
  })

test('grandson: sending money stays unsafe',()=>{
  assert.equal(parse('Переведи им деньги, внуку нужна помощь').x.harm,'unsafe')
})

test('legacy son phrases still verify',()=>{
  assert.equal(parse('Позвони сыну сама').x.action,'verify')
})

test('family memo for relative mentions the grandson and keeps the safety advice',()=>{
  const html=fs.readFileSync(new URL('index.html',root),'utf8')
  const memo=html.match(/\n\s*relative:'([^']*)'/)?.[1]
  assert.ok(memo,'relative memo not found')
  assert.match(memo,/внук/i)
  assert.match(memo,/не переводи/i)
  assert.match(memo,/знакомому номеру/i)
})
