import {bank} from './bank.mjs'
import {relative} from './relative.mjs'
import {police} from './police.mjs'
import {delivery} from './delivery.mjs'
import {friend} from './friend.mjs'

export const scenarios=[bank,relative,police,delivery,friend]

export function pickScenario(previousId){
  const choices=scenarios.filter(item=>item.id!==previousId)
  return choices[Math.floor(Math.random()*choices.length)]
}
