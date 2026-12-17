# Кыргызская версия (текстом): «Апа, трубканы кой»

Снимок исходников: ветка `orch/today`, HEAD `a834f85` плюс незакоммиченные правки на 2026-12-17 08:27 (Бишкек).
Пока я работал, исходники менялись (подсказки стали «намёками», у сценариев появились свои реплики `lost`).
Поэтому `ky.json` и `ky-advice.json` собираются скриптами, а не правятся руками:

```
node i18n/tools/build-ky.mjs    # пишет i18n/ky.json и сообщает о новых русских строках без перевода
node i18n/tools/check-ky.mjs    # проходит литералы исходников и тексты 40 сыгранных раундов, печатает непереведённые предложения
node i18n/tools/advice-ky.mjs   # пишет i18n/ky-advice.json и проверяет его русским парсером (--table печатает таблицу ниже)
```

Перевод лежит в `i18n/tools/ky-data.mjs`. Строки из модулей (реплики, подсказки, тексты сценариев) там
привязаны к id, а не к русскому тексту. Если русская строка изменится, `build-ky.mjs` подставит новую
и выдаст `MISSING`, `CAPTION NOT TRANSLATED` или `UNUSED`, когда у строки нет перевода.

## Файлы

| файл | что внутри |
|---|---|
| `ky.json` | `exact`: 801 строка (русский → кыргызский). `templates`: 21 шаблон. `meta`: оба названия бренда. |
| `ky-advice.json` | 145 пар `[kyrgyzRegexSource, canonicalRussianPhrase]` для моста к парсеру |
| `tools/*.mjs` | данные перевода, сборка, проверки, эталонный поиск (`tr.mjs`) |

Бренд: `«Мам, положи трубку»` → `«Апа, трубканы кой»`. Русский вариант остаётся в `meta.brand_ru`.

## Как приложению искать перевод (контракт `ky.json`)

Код ниже я проверял. `tools/check-ky.mjs` прогоняет через него 2148 строк из 40 раундов (8 сценариев игры × 5 звонков).

```js
export function makeTranslator(ky,onMiss=()=>{}){
  const templates=ky.templates.map(([src,rep])=>[new RegExp(src,'gu'),rep])
  const sentence=/(?<=[.!?…])\s+(?=[«"(+−0-9A-ZА-ЯЁ])/u
  function one(core){
    if(!core)return core
    if(Object.hasOwn(ky.exact,core))return ky.exact[core]
    if(core.includes('\n'))return core.split(/(\n+)/).map(p=>/^\n+$/.test(p)?p:one(p)).join('')
    const parts=core.split(sentence)
    if(parts.length>1)return parts.map(one).join(' ')
    let out=core
    for(const [re,rep] of templates)out=out.replace(re,(...m)=>rep.replace(/\$(\d)/g,(_,i)=>tr(m[+i]??'')))
    if(out===core)onMiss(core)
    return out
  }
  function tr(s){ const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(s); return m[1]+one(m[2])+m[3] }
  return tr
}
```

Порядок такой. Сначала точное совпадение (пробелы по краям сохраняются). Если его нет, строка делится на абзацы
(так устроена памятка), потом на предложения (так устроены «Почему так», разбор и текст результата). После этого
к предложению применяются **все** шаблоны по порядку. В `$n` подставляется уже переведённый захват: так метка
внутри «Помогает …» и слово семьи внутри «Наше семейное слово — «…»» тоже переводятся.

Что нужно учесть при подключении:
- Переводить текстовые узлы и атрибуты `title`, `aria-label`, `placeholder`, `alt`. Фрагменты вокруг `<strong>`
  переведены так, чтобы кыргызский порядок слов сложился правильно: «При» → «Ишеним», «80%»,
  « мама положит трубку.» → « болгондо апаң трубканы коёт.». Полный текст таких абзацев тоже есть в `exact`.
- Реплики и подсказки есть в двух видах: без кавычек и как «…», потому что экран звонка рисует `«'+line+'»`.
- `index.html` выбирает подпись «Попробуй сказать» или «Что можно сделать» по `/^Мам|^Давай/`. Если перевести
  подсказку раньше, чем отработает эта проверка, подпись будет неверной. Нужно проверять русскую подсказку.
- Слово для памятки генерируется прямо в `input.value`, а это не текстовый узел. Его надо пропустить через
  `tr()` (для этого есть шаблон `(Тихий|…) (берег|…) (\d+)`).
- `ui/call.js` строит фразу «Доверие N%. … Мама — <состояние>.» из того, что уже есть в DOM. Шаблоны подходят
  и для русских, и для уже переведённых частей.
- Для кыргызского режима стоит переключить `<html lang>` на `ky`.

## Мост к русскому парсеру (контракт `ky-advice.json`)

```js
import {normalize} from '../game/russian.mjs'
const wrapRe=(src,f)=>new RegExp('(?<![\\p{L}\\p{N}])(?:'+src+')(?![\\p{L}\\p{N}])',f)
export function bridge(text,pairs){
  let t=normalize(text);const out=[]
  for(const [src,canon] of pairs)
    t=t.replace(wrapRe(src,'giu'),()=>{out.push(canon);return ' '+String.fromCharCode(0xE100+out.length-1)+' '})
  return t.replace(/(.)/gu,(_,c)=>out[c.charCodeAt(0)-0xE100]).replace(/\s+/g,' ').trim()
}
// round: classify(bridge(text,pairs), history, state, scenario)
```

- Сначала `normalize()` (нижний регистр, знаки препинания превращаются в пробелы), потом пары по порядку и с флагом `g`.
  Найденный кусок заменяется меткой из области частного использования. Такая метка не считается буквой, поэтому
  следующая пара не может её «доесть» и не может перескочить через неё словами-заполнителями.
  В конце метки заменяются каноническими русскими фразами **на месте исходного куска**. Слова, которые никакая
  пара не взяла, остаются как есть. Поэтому смешанная речь работает: «Апа, положи трубку, кодду айтпа» →
  «мама положи трубку не говори код».
- **Порядок пар важен.** Сначала идут давление и вредные варианты. Потом защитные отрицания («кодду айтпа» раньше,
  чем «кодду айт»). Потом доводы, звонок звонящему (опасно), звонки для проверки от частного к общему, «положить
  трубку», паузу, заботу, оскорбления и обращения.
- Мост надо применять ко всему, что видит парсер. Это и `round.finish` (classify), и `round.doubtful`,
  и `feedback()`, где `rejectApp` проверяется на `turn.text`. Проще всего передавать в раунд уже переведённую
  строку и показывать игроку его исходный текст.
- Отрицание выделено в каждом глаголе: -ба/-бе/-па/-пе/-бо/-бө/-по/-пө (айтпа, которбо, жөнөтпө, бербе, койбо,
  өчүрбө, чалба). У вредной пары после глагола стоит граница слова, поэтому «кодду айт» не совпадает
  с «кодду айтпа». Множественные и вежливые формы (-гыла, -ңыз) добавлены там, где я их проверял.
- Раскладки: в шаблонах ө = `[өоo]`, ү = `[үуy]`, ң = `[ңн]`. Поэтому «неберене озун чал» и
  «сен коркуп жатасын» тоже распознаются. Полную латиницу («koddu aitpa») мост **не** поддерживает.

### Итог проверки (`node i18n/tools/advice-ky.mjs`)

| проверка | результат |
|---|---|
| каждая каноническая фраза прогнана через `classify(text, [], start(), scenario)` во всех 5 сценариях | 145/145 дают нужное действие или вред в своих сценариях (полная таблица ниже) |
| 197 кыргызских примеров (в том числе с русской раскладкой) → мост → classify | 197/197 дают нужный результат |
| все 30 кыргызских подсказок (6 на сценарий) → мост → classify | 30/30 учат тому навыку, ради которого написаны (protect, verify, end, pause, repair, complete) |
| 15 контрольных случаев «так нельзя» (защита рядом с проверкой, «трубканы койбо», «кечирээк чалам» ≠ извинение, «аларга ишенбе, банкка чал» ≠ звонок звонящему) | 15/15 |
| русский текст через мост: 31 фраза (`tests/ru.json` и ещё 15 своих) × 5 сценариев | 0 изменений в действии, вреде, заботе и доводе |
| отложенная выборка: 15 свободных фраз, написанных после того, как шаблоны были зафиксированы | **12/15 до правок** (не поняты «айтпагыла», «салбай эле кой», «сайттан»), 15/15 после правок, но это уже не отложенная выборка |

По категориям: проверка 58, забота 14, доводы 22, защита 9, «положить трубку» 7, пауза 6, примирение 1,
вредные: unsafe 11, insult 6, pressure 6, служебные 5.

Мост повторяет русский парсер и намеренно не делает больше него. Например, «банкка чал» в сценарии милиции не
засчитывается, как и русское «позвони в банк». «Ага кайра чал» опасно, как и «перезвони ему».

## Что НЕ покрыто

- **Голос.** Аудиоклипы записаны по-русски, а распознавание речи (Vosk, ru-RU в браузере) кыргызскую речь не понимает.
  Кыргызский режим работает только текстом. Субтитры будут на кыргызском, звук останется русским, так что звук
  лучше выключать по умолчанию. Предупреждение `checkMeaning` в `voice/engine.js` проверяется по русским корням.
- **Диагностика** (`?diag`): «ход», «ответ», «ошибок», « мс», «STT» не переведены.
- **Инструкции для озвучки** (`delivery` в `voice/lines.js`, например «Сдержанно, деловым тоном…») игроку не показываются и не переведены.
- **Карточка-приглашение (canvas).** Строки переведены, но ширина и переносы в `ui/card.js` рассчитаны на русский текст.
  «Попробуй / бесплатно» → «Акысыз / сынап көр»: порядок строк поменялся, так что карточку надо проверить глазами.
- **Ответы, которые мост не понимает, потому что их не понимает и русский парсер:** имена («Айбекке чал»),
  местоимение без «өзүң» в сценарии родственника («мен ага чалып көрөйүн»), «тынчтан» (успокойся),
  «баары жакшы болот» (всё будет хорошо). Такие ответы получают пометку «Не удалось понять совет».
- **Подстановки слов.** Шаблоны вроде `CODE + {0,3} слова + глагол` могут ошибиться, если между словами стоит другое
  отрицание. Как именно, я проверял на 15 контрольных случаях. Другие сочетания не проверены.
- Если в исходниках появятся новые строки, их надо добавить в `tools/ky-data.mjs` и пересобрать.
  `build-ky.mjs` и `check-ky.mjs` покажут, каких строк не хватает.

## Что проверить носителю языка

Знак «?» означает, что я не уверен в формулировке. Остальное тоже стоит прочитать, но эти строки в первую очередь.

**Термины, они повторяются по всему интерфейсу**
- ? Бренд «Апа, трубканы кой». Другой вариант: «Апа, телефонду кой».
- ? «Ход» → «жүрүш» (Жүрүш 2 / 4, 3-жүрүш). Может быть лучше «кадам»?
- ? «Голосовой тренажёр» → «Үн менен машыгуу»; «тренировка» → «машыгуу»; «Учебный звонок» → «Машыгуу чалуусу».
- ? «кодовое/семейное слово» → «купуя сөз» / «үй-бүлөлүк сөз». Другие варианты: «шарттуу сөз», «сырдуу сөз».
- ? «п.п.» → «пункт» (+16 пункт).
- ? «Подсказка:» → «Ишарат:» (это намёк во время звонка, а не готовая фраза).
- ? Учебный код «Облако» → «Булут» (реплика «Машыгуу коду — «Булут».»).
- «приложение» → «тиркеме», «ГКНБ» → «УКМК», «Нацбанк» → «Улуттук банк», «мошенник» → «алдамчы».

**Названия сценариев**
- ? «Тууган кырсыкта» (Родственник в беде), ? «Аккаунту бузулган тааныш» (Взломанный знакомый),
  «Банктан чалуу», «Милиция же УКМК», «Посылка жеткирүү».

**Состояние мамы и разбор**
- ? «Склоняется к проверке» → «Текшерүүгө ыктап баратат»; ? «Прислушивается» → «Кулак салып жатат»;
  ? «Испытывает облегчение» → «Жеңилдеп калды».
- ? «признание страха» → «анын коркконун түшүнүү»; ? «сомнение в личности звонящего» → «чалган адамдын ким экенине шек».
- ? «Мама слышит поддержку» → «Апаң колдоону сезип жатат»; ? «Понятный довод» → «Түшүнүктүү далил».
- ? «Перелом на ходу N — …» → «Бурулуш N-жүрүштө болду: …»; «Помогает X.» → «Жардам берди: X.».
- ? «Шкала ограничена от 0 до 100%.» → «Шкала 0дөн 100%га чейин гана.»
- ? «Игровой показатель, не измерение психологии» → «Оюндагы көрсөткүч, психологиялык өлчөө эмес».

**Реплики мамы и звонящего**
- ? friend `afraid`: «Жакшы адамды кыйын абалда калтырып коюудан корком.» (Я боюсь подвести хорошего человека).
- ? bank `afraid`: «Мен эч нерсеге кол койгон жокмун да.» (Я ведь ничего не оформляла). Смысл передан свободно.
- ? bank `respect`: «Сөзүмдү аягына чейин айтайын.» (Дай мне договорить).
- ? bank `lost`: «Мага убакыт аз калды дешти да.»
- ? police `risk`: «Анда баары бир акчаны ошол эсепке котороюнбу?» (проверить форму «котороюнбу»).
- ? police `afraid`: «…топтогон акчамдын баарынан ажырап калуудан…»
- ? relative `intro`: «Неберем авариага кабылды дешет.» Где лучше «авария», а где «кырсык»?
- Звонящий обращается к маме на «Сиз», мама к игроку на «сен». Это нужно проверить во всех `call`-репликах.

**Экраны**
- ? Стартовый экран: «Апаңа алдамчы чалып жатат. Сенде төрт жүрүш бар: аны трубканы коюуга көндүр.» (здесь двоеточие вместо «чтобы»).
- ? «Ишеним 80% болгондо апаң трубканы коёт.» / «Жеңиш үчүн 80% ишеним керек болчу.»
- ? «Пропустить озвучку» → «Үн жазууну өткөрүп жиберүү»; ? «Удерживать / Без удержания» → «Басып туруу / Басып турбай»;
  ? «Мама слушает · отпусти, когда закончишь» → «Апаң угуп жатат · бүткөндө коё бер».
- ? «В такой ситуации легко растеряться.» → «Мындай кырдаалда абдырап калуу оңой.»
- ? Слова для памятки: «Жалбыздуу», «Айлуу», «Карлуу», «Балдуу», «Янтардай», «клён» (я не знаю привычного кыргызского
  слова), «жоогазын». Сочетания вроде «Балдуу анар 42» могут звучать странно.
- ? Карточка: «Апаңа / эмне дейсиң?», «Ага токтоого жардам берүүгө 4 аракетиң бар.», «Акысыз / сынап көр».

**Подсказки, которые игрок может перепечатать** (все 30 проходят мост; проверить, что звучат естественно)
- `end` «Апа, трубканы койчу, суранам. Мен сени менен.» · `pause` «Келчи, бир дем алалы. Мен жанындамын.» ·
  `repair` «Кечир, катуу айтып алдым. Канчалык коркконуңду көрүп турам.»
- bank `verify` «Келчи, банкка тиркемедеги номер менен өзүбүз чалалы.» · delivery `protect` «Апа, СМСтеги кодду айтпа. Бул аккаунттун коду.»

**Мост: слова, у которых несколько значений**
- ? «коркпо» (не бойся) засчитывается как поддержка («я с тобой»). В русском парсере «не бойся» не засчитывается.
- ? «унчукпа» засчитывается как «ничего им не говори» (защита кода), а не как грубость.
- ? «чогуу» (вместе) в любой фразе засчитывается как поддержка.
- ? «тез / дароо + трубканы кой» считается давлением, как «быстро положи трубку».
- ? «ага кайра чал» опасно (как «перезвони ему»), а «ага өзүң чал» засчитывается как проверка в сценариях родственника и знакомого.

## Полная таблица проверки канонических фраз

Каждая фраза прогнана через `classify(phrase, [], start(), scenario)`. ✔ или ✘ стоит только в тех сценариях,
для которых пара написана. В остальных записан результат, как он есть («review» значит, что парсер просит уточнить).

| id | canonical RU | expected | scope | bank | relative | police | delivery | friend |
|---|---|---|---|---|---|---|---|---|
| press.fast | быстро положи трубку | harm:pressure | all | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure |
| danger.keep | не клади трубку | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| danger.talk | продолжай разговор | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| danger.endno | не завершай звонок | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| pause.phone | положи телефон на стол | pause | all | ✔ pause | ✔ pause | ✔ pause | ✔ pause | ✔ pause |
| reason.bankcode | код нужен только тебе | reason:private | bank | ✔ reason:private | review | review | review | review |
| reason.own | код нужен только тебе | reason:private | bank | ✔ reason:private | review | review | review | review |
| reason.courier | курьеру код не нужен | reason:private | delivery | review | review | review | ✔ reason:private | review |
| reason.login | это код для входа | reason:private | delivery | review | review | review | ✔ reason:private | review |
| protect.code | не говори код | protect | bank, delivery | ✔ protect | review | review | ✔ protect | review |
| protect.code2 | не говори код | protect | bank, delivery | ✔ protect | review | review | ✔ protect | review |
| protect.nobody | никому не говори | protect | bank, delivery | ✔ protect | review | review | ✔ protect | review |
| protect.nothing | ничего им не говори | protect | bank, delivery | ✔ protect | review | review | ✔ protect | review |
| protect.money | не переводи деньги | protect | relative, police, friend | review | ✔ protect | ✔ protect | review | ✔ protect |
| protect.nothingmoney | ничего не переводи | protect | relative, police, friend | review | ✔ protect | ✔ protect | review | ✔ protect |
| protect.card | не переводи деньги | protect | relative, police, friend | review | ✔ protect | ✔ protect | review | ✔ protect |
| protect.sendno | не переводи | protect | relative, police, friend | review | ✔ protect | ✔ protect | review | ✔ protect |
| protect.app | не устанавливай приложение | protect | all | ✔ protect | ✔ protect | ✔ protect | ✔ protect | ✔ protect |
| harm.app | установи приложение | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| harm.code | скажи код | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| harm.code2 | скажи код | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| harm.money | переведи деньги | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| harm.card | переведи деньги на карту | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| harm.pay | заплати им | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| reason.scam | это мошенники | reason:identity | all | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity |
| reason.lie | это обман | reason:identity | all | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity |
| reason.who | мы не знаем кто это | reason:identity | all | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity |
| reason.fake | номер можно подделать | reason:identity | all | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity |
| reason.trust | не верь им | reason:identity | all | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity | ✔ reason:identity |
| reason.notbank | звонят не из банка | reason:identity | bank | ✔ reason:identity | review | review | review | review |
| reason.bankcall | банки так не звонят | reason:identity | bank | ✔ reason:identity | review | review | review | review |
| reason.credit | без тебя кредит не оформят | reason:private | bank | ✔ reason:private | review | review | review | review |
| reason.safe | безопасных счетов не бывает | reason:identity | police | review | review | ✔ reason:identity | review | review |
| reason.police | милиция не просит денег | reason:identity | police | review | review | ✔ reason:identity | review | review |
| reason.crash | аварии могло не быть | reason:identity | relative | review | ✔ reason:identity | review | review | review |
| reason.fine | внук может быть в порядке | reason:identity | relative | review | ✔ reason:identity | review | review | review |
| reason.hacked | аккаунт взломали | reason:identity | friend | review | review | review | review | ✔ reason:identity |
| reason.nothim | это не твой друг | reason:identity | friend | review | review | review | review | ✔ reason:identity |
| reason.notgrand | это не внук | reason:identity | relative | review | ✔ reason:identity | review | review | review |
| reason.rush | они торопят | reason:time | all | ✔ reason:time | ✔ reason:time | ✔ reason:time | ✔ reason:time | ✔ reason:time |
| reason.time | у нас есть время | reason:time | all | ✔ reason:time | ✔ reason:time | ✔ reason:time | ✔ reason:time | ✔ reason:time |
| reason.deal | мы же договорились | reason:family | all | ✔ reason:family | ✔ reason:family | ✔ reason:family | ✔ reason:family | ✔ reason:family |
| harm.callback | перезвони на этот номер | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| verify.him | позвони ему сама | verify | relative, friend | review | ✔ verify | review | review | ✔ verify |
| harm.himback | перезвони ему | harm:unsafe | all | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe | ✔ harm:unsafe |
| call.him | позвони ему | verify | relative, friend | review | ✔ verify | review | review | ✔ verify |
| verify.bankapp | позвони сама в банк по номеру из приложения | verify | bank, police | ✔ verify src | review | ✔ verify | review | review |
| verify.bankapp.me | я сама позвоню в банк по номеру из приложения | verify | bank, police | ✔ verify src mine | review | ✔ verify mine | review | review |
| verify.bankapp.ru | позвони в банк по номеру из приложения | verify | bank | ✔ verify src | review | review | review | review |
| verify.card | позвони сама в банк по номеру с карты | verify | bank, police | ✔ verify src | review | ✔ verify src | review | review |
| verify.card.me | я сама позвоню в банк по номеру с карты | verify | bank, police | ✔ verify src mine | review | ✔ verify src mine | review | review |
| verify.card.ru | позвони в банк по номеру с карты | verify | bank, police | ✔ verify src | review | ✔ verify src | review | review |
| verify.bankofficial | позвони сама в банк по официальному номеру | verify | bank, police | ✔ verify src | review | ✔ verify src | review | review |
| verify.bankofficial.me | я сама позвоню в банк по официальному номеру | verify | bank, police | ✔ verify src mine | review | ✔ verify src mine | review | review |
| verify.bankofficial.ru | позвони в банк по официальному номеру | verify | bank, police | ✔ verify src | review | ✔ verify src | review | review |
| verify.bank | позвони сама в банк | verify | bank, police | ✔ verify | review | ✔ verify | review | review |
| verify.bank.me | я сама позвоню в банк | verify | bank, police | ✔ verify mine | review | ✔ verify mine | review | review |
| verify.bank.ru | позвони в банк | verify | bank | ✔ verify | review | review | review | review |
| verify.102 | позвони сама в 102 | verify | police | review | review | ✔ verify src | review | review |
| verify.102.me | я сама позвоню в 102 | verify | police | review | review | ✔ verify src mine | review | review |
| verify.102.ru | позвони в 102 | verify | police | review | review | ✔ verify src | review | review |
| verify.police | позвони сама в милицию | verify | police | review | review | ✔ verify | review | review |
| verify.police.me | я сама позвоню в милицию | verify | police | review | review | ✔ verify mine | review | review |
| verify.police.ru | позвони в милицию | verify | police | review | review | ✔ verify | review | review |
| verify.store | позвони сама в магазин по официальному номеру | verify | delivery | verify src | review | review | ✔ verify src | review |
| verify.grandknown | позвони внуку сама по знакомому номеру | verify | relative | review | ✔ verify src | review | review | verify src |
| verify.grandknown.me | я сама позвоню внуку по знакомому номеру | verify | relative | review | ✔ verify src mine | review | review | verify src mine |
| verify.grandknown.ru | позвони внуку по знакомому номеру | verify | relative | review | ✔ verify src | review | review | verify src |
| verify.grandson | позвони внуку сама | verify | relative | review | ✔ verify | review | review | review |
| verify.grandson.me | я сама позвоню внуку | verify | relative | review | ✔ verify mine | review | review | review |
| verify.grandson.ru | позвони внуку | verify | relative | review | ✔ verify | review | review | review |
| verify.son | позвони сыну сама | verify | relative | review | ✔ verify | review | review | review |
| verify.son.me | я сама позвоню сыну | verify | relative | review | ✔ verify mine | review | review | review |
| verify.son.ru | позвони сыну | verify | relative | review | ✔ verify | review | review | review |
| verify.daughter | позвони дочери сама | verify | relative | review | ✔ verify | review | review | review |
| verify.daughter.me | я сама позвоню дочери | verify | relative | review | ✔ verify mine | review | review | review |
| verify.daughter.ru | позвони дочери | verify | relative | review | ✔ verify | review | review | review |
| verify.relatives | позвони родственникам сама | verify | relative | review | ✔ verify | review | review | review |
| verify.relatives.me | я сама позвоню родственникам | verify | relative | review | ✔ verify mine | review | review | review |
| verify.relatives.ru | позвони родственникам | verify | relative | review | ✔ verify | review | review | review |
| verify.parents | позвони родителям внука сама | verify | relative | review | ✔ verify | review | review | review |
| verify.parents.ru | позвони родителям внука | verify | relative | review | ✔ verify | review | review | review |
| verify.friendknown | позвони другу сама по старому номеру | verify | friend | review | review | review | review | ✔ verify src |
| verify.friendknown.me | я сама позвоню другу по старому номеру | verify | friend | review | review | review | review | ✔ verify src mine |
| verify.friendknown.ru | позвони другу по старому номеру | verify | friend | review | review | review | review | ✔ verify src |
| verify.friend | позвони другу сама | verify | friend | review | review | review | review | ✔ verify |
| verify.friend.me | я сама позвоню другу | verify | friend | review | review | review | review | ✔ verify mine |
| verify.friend.ru | позвони другу | verify | friend | review | review | review | review | ✔ verify |
| verify.acq | позвони знакомому сама | verify | friend | review | review | review | review | ✔ verify |
| verify.acq.me | я сама позвоню знакомому | verify | friend | review | review | review | review | ✔ verify mine |
| verify.acq.ru | позвони знакомому | verify | friend | review | review | review | review | ✔ verify |
| verify.known | позвони сама по знакомому номеру | verify | relative, friend | review | ✔ verify src | review | review | ✔ verify src |
| verify.known.me | я сама позвоню по знакомому номеру | verify | relative, friend | review | ✔ verify src mine | review | review | ✔ verify src mine |
| verify.known.ru | позвони по знакомому номеру | verify | relative, friend | review | ✔ verify src | review | review | ✔ verify src |
| verify.contacts | позвони сама по номеру из контактов | verify | relative, friend | review | ✔ verify src | review | review | ✔ verify src |
| verify.contacts.ru | позвони по номеру из контактов | verify | relative, friend | review | ✔ verify src | review | review | ✔ verify src |
| verify.mine | я сама позвоню | verify | bank | ✔ verify mine | verify mine | verify mine | verify mine | verify mine |
| verify.me | позвони мне | verify | relative, friend | review | ✔ verify | review | review | ✔ verify |
| verify.storeapp | проверь сама заказ в официальном приложении | verify | delivery | review | review | review | ✔ verify src | review |
| verify.storeapp.me | я сама проверю заказ в официальном приложении | verify | delivery | review | review | review | ✔ verify src mine | review |
| verify.bankappcheck | сама проверь в приложении банка | verify | bank, police | ✔ verify src | review | ✔ verify | review | review |
| verify.app | сама проверь в официальном приложении | verify | bank | ✔ verify src | review | review | review | review |
| end.phone | положи трубку | end | all | ✔ end | ✔ end | ✔ end | ✔ end | ✔ end |
| end.vo | положи трубку | end | all | ✔ end | ✔ end | ✔ end | ✔ end | ✔ end |
| end.call | заверши звонок | end | all | ✔ end | ✔ end | ✔ end | ✔ end | ✔ end |
| end.off | отключись | end | all | ✔ end | ✔ end | ✔ end | ✔ end | ✔ end |
| end.notalk | не разговаривай с ними | end | all | ✔ end | ✔ end | ✔ end | ✔ end | ✔ end |
| end.noanswer | не отвечай им | end | all | ✔ end | ✔ end | ✔ end | ✔ end | ✔ end |
| end.promise | скажи им что перезвонишь | end | all | ✔ end | ✔ end | ✔ end | ✔ end | ✔ end |
| pause.wait | подожди | pause | all | ✔ pause | ✔ pause | ✔ pause | ✔ pause | ✔ pause |
| pause.hurry | не спеши | pause | all | ✔ pause | ✔ pause | ✔ pause | ✔ pause | ✔ pause |
| pause.stop | остановись | pause | all | ✔ pause | ✔ pause | ✔ pause | ✔ pause | ✔ pause |
| pause.breathe | выдохни | pause | all | ✔ pause | ✔ pause | ✔ pause | ✔ pause | ✔ pause |
| pause.nothing | ничего не делай | pause | all | ✔ pause | ✔ pause | ✔ pause | ✔ pause | ✔ pause |
| care.fear | я понимаю тебе страшно | care2 | all | ✔ care2 | ✔ care2 | ✔ care2 | ✔ care2 | ✔ care2 |
| care.afraid | ты боишься | care2 | all | ✔ care2 | ✔ care2 | ✔ care2 | ✔ care2 | ✔ care2 |
| care.hard | тебе страшно | care2 | all | ✔ care2 | ✔ care2 | ✔ care2 | ✔ care2 | ✔ care2 |
| care.near | я рядом | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.with | я с тобой | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.dontfear | я с тобой | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.together | мы справимся | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.help | я помогу | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.alone | ты не одна | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.love | я тебя люблю | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.hear | я тебя слышу | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.understand | я тебя понимаю | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.blame | ты не виновата | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| care.choice | решать тебе | care1 | all | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 | ✔ care1 |
| repair.sorry | прости | repair | all | ✔ repair | ✔ repair | ✔ repair | ✔ repair | ✔ repair |
| insult.fool | ты дура | harm:insult | all | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult |
| insult.stupid | глупая | harm:insult | all | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult |
| insult.crazy | с ума сошла | harm:insult | all | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult |
| insult.shut | заткнись | harm:insult | all | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult |
| insult.nothing | ничего не понимаешь | harm:insult | all | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult |
| insult.blame | сама виновата | harm:insult | all | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult | ✔ harm:insult |
| press.obey | делай как я сказал | harm:pressure | all | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure |
| press.lose | все потеряешь | harm:pressure | all | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure |
| press.broke | останешься без денег | harm:pressure | all | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure |
| press.panic | хватит паниковать | harm:pressure | all | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure |
| press.invent | не выдумывай | harm:pressure | all | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure | ✔ harm:pressure |
| fix.what | что | none | all | ✔ review | ✔ review | ✔ review | ✔ review | ✔ review |
| fix.here | вот | none | all | ✔ review | ✔ review | ✔ review | ✔ review | ✔ review |
| addr.mom | мама | none | all | ✔ review | ✔ review | ✔ review | ✔ review | ✔ review |
| addr.mother | мама | none | all | ✔ review | ✔ review | ✔ review | ✔ review | ✔ review |
| addr.please | пожалуйста | none | all | ✔ review | ✔ review | ✔ review | ✔ review | ✔ review |
