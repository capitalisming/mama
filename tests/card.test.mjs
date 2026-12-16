import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
// invite is not exported, so read the constant from the source text.
const src=readFileSync(new URL('../ui/card.js',import.meta.url),'utf8')
const block=src.match(/const invite = Object\.freeze\(\{([\s\S]*?)\n\}\)/)?.[1]??''
test('invite block is found',()=>assert.ok(block.length>0))
test('public card story is generic, not tied to the bank scenario',()=>{
  const story=block.match(/story:\s*\[([^\]]*)\]/)?.[1]
  assert.ok(story,'story is present')
  assert.doesNotMatch(story,/банк|код|СМС|смс|кредит|курьер|полици|милици/i)
  assert.match(story,/4/,'still mentions 4 attempts')
})
test('public url is unchanged',()=>assert.match(block,/publicUrl:\s*'https:\/\/capitalisming\.github\.io\/mama\/'/))
test('card text does not read round or memo state',()=>{
  const card=src.slice(src.indexOf('export async function renderCard'))
  assert.doesNotMatch(card,/#memo|game\.|scenario|history/)
})
