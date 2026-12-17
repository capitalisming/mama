import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {scenarios} from '../game/scenarios/index.mjs'
import captions from '../i18n/ky.json' with {type:'json'}
import manifest from '../voice/ky-clips.json' with {type:'json'}

test('KG subtitles and voice roles match the audio of every reachable line',()=>{
  const directory=new URL('../voice/media/ky/',import.meta.url)
  const used=new Set()
  for(const sc of scenarios){
    for(const [id,ru,,name=id] of sc.lines){
      const entry=manifest[name]
      assert.ok(entry?.text,name)
      assert.equal(entry.text,captions.exact[ru],name)
      assert.equal(entry.voice,id==='call'?'man':'woman',name)
      if(used.has(name))continue
      used.add(name)
      const mp3=readFileSync(new URL(name+'.mp3',directory))
      assert.equal(createHash('sha256').update(mp3).digest('hex'),entry.sha256,name)
    }
  }
  for(const [key,text] of Object.entries(captions.extraLines)){
    assert.ok(!used.has(key))
    assert.equal(manifest[key].voice,'woman')
    assert.equal(manifest[key].text,text)
    const mp3=readFileSync(new URL(key+'.mp3',directory))
    assert.equal(createHash('sha256').update(mp3).digest('hex'),manifest[key].sha256)
    used.add(key)
  }
  assert.deepEqual([...used].sort(),Object.keys(manifest).sort())
  assert.deepEqual(readdirSync(directory).sort(),[...used].map(k=>k+'.mp3').sort())
})
