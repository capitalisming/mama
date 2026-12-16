// These regressions use bank-specific dialogue and recorded microphone fixtures.
module.exports=page=>page.route('**/game/scenarios/index.mjs',route=>route.fulfill({
  contentType:'text/javascript',
  body:`export * from './index.mjs?catalog'
        import {bank} from './bank.mjs'
        export const pickScenario=()=>bank`
}))
