import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {scenarios} from '../game/scenarios/index.mjs'

const {bankLines}=createRequire(import.meta.url)('../voice/lines.js')

// Mama must never address the player in a gendered way: the player may be a son or a daughter.
// Checked (second person only; mama's own «сама» about herself is allowed):
//  - «ты [точно/уже/...] сам/сама/сами»
//  - «ты сделал(а)», «ты уверен(а)», «ты успел(а)», «ты прав(а)», «ты смог/могла»,
//    «ты понял(а)», «ты проверил(а)», «ты позвонил(а)», «ты готов(а)», «ты должен/должна», «ты один/одна» ...
//  - «раз/если/когда/что ты сам ...» (same «ты сам» rule, anywhere in the line)
const FILL='(?:\\s+(?:точно|уже|всё|все|же|ведь|тоже|сейчас|правда|действительно|лично|вот))*'
const FORMS='(?:сам[аи]?|один|одна|рад|рада|уверен[а]?|прав[а]?|готов[а]?|должен|должна|обязан[а]?|согласен|согласна|'+
  'сделал[а]?|успел[а]?|смог|смогла|понял[а]?|проверил[а]?|позвонил[а]?|узнал[а]?|сказал[а]?|нашёл|нашла|нашел|'+
  'решил[а]?|хотел[а]?|мог|могла|знал[а]?|слышал[а]?|видел[а]?|звонил[а]?|говорил[а]?|просил[а]?|ждал[а]?|вернулся|вернулась)'
const GENDERED=new RegExp('(?<![\\p{L}\\d])ты'+FILL+'\\s+'+FORMS+'(?![\\p{L}\\d])','iu')

const texts=[]
for(const [id,caption] of bankLines.map(r=>[r[0],r[1]])) texts.push([`voice/lines.js:${id}`,caption])
for(const s of scenarios){
  for(const [id,caption] of s.lines.map(r=>[r[0],r[1]])) texts.push([`${s.id}.lines:${id}`,caption])
  for(const k of ['success','warning','unsafe','clarify','clarifyCall','loss','focus','protection']){
    if(typeof s[k]==='string') texts.push([`${s.id}.${k}`,s[k]])
  }
  for(const [k,v] of Object.entries(s.tips||{})) if(typeof v==='string') texts.push([`${s.id}.tips.${k}`,v])
}

test('the checker catches gendered address (sanity)',()=>{
  for(const bad of ['Ты сам позвонишь?','А ты точно сам всё проверишь?','Раз ты сам проверишь','Ты сделал всё верно','Ты уверена?','Ты успел?','Ты прав.','Ты права.'])
    assert.match(bad,GENDERED,bad)
  for(const ok of ['Я проверю сама.','Наберу сама','Хорошо, что ты рядом.','Как самой всё проверить?','Ты проверишь заказ?','Давай вместе.'])
    assert.doesNotMatch(ok,GENDERED,ok)
})

test('texts were collected from every scenario and the shared lines',()=>{
  assert.ok(scenarios.length>=5)
  assert.ok(texts.length>100)
})

test('mama never addresses the player with gendered words',()=>{
  const bad=texts.filter(([,t])=>GENDERED.test(t)).map(([where,t])=>`${where}: ${t}`)
  assert.deepEqual(bad,[])
})
