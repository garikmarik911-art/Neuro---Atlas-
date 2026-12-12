# ТЗ для Claude Code — NEURO ATLAS 2070: Research Intelligence

Версия ТЗ 1 · опирается на состояние приложения v175 (один HTML, React + three, модули `src/inject/NN_*.js`, сборка `src/build.py`, тесты Playwright `tests/*.test.js`, внешний цикл `tools/loop`). Карта «план ↔ код» — `ARCHITECTURE.md`.
Статус-метки: **[есть]** работает и покрыто тестом · **[частично]** · **[нет]** строить по этому ТЗ.

## 0. Принципы (закрепить в NORTH_STAR.md; нарушение = блокирующий дефект)
| # | Принцип | Как проверяется |
|---|---|---|
| P1 | AI предлагает, но не имеет безусловного права изменять. Любое изменение знаний/кода/эталона идёт как *предложение* и применяется только через ворота (Commit Gate) с решением человека или независимого верификатора. | T-GATE-* |
| P2 | Любой эксперимент воспроизводим: фиксируются вход, версия кода, зерно, результат; повтор даёт тот же хеш. | T-REPRO-* |
| P3 | Каждый вывод имеет происхождение: цепочка Наблюдение → Гипотеза → Эксперимент → Расчёт → Проверка → Результат с хешами. Вывод без цепочки не показывается как вывод. | T-PROV-* |
| P4 | Независимая проверка не зависит от решения основного агента: другой код/другие данные/право вето; агент не может отредактировать вердикт. | T-VER-* |
| P5 | Система признаёт неопределённость: у каждого вывода есть уровень достоверности и «чего мы не знаем»; нет значения без единицы, диапазона или метки «условно». | T-UNC-* |

## 1. Три направления
1. **MEDICAL ATLAS** — анатомия: кости, мышцы, нервы, сосуды, суставы, органы, патологии, сценарии. [частично] Цели охвата: 223 кости (уточнить определение: взрослый скелет = 206; 223 требует включить сесамовидные/вариантные — зафиксировать список в `data/anatomy_scope.json`), ≈600 мышц. Сейчас в модели отдельно: 204 кости; мышцы — оценка, пересчитать по реальному счётчику.
2. **DIGITAL HUMAN TWIN** — биомеханика, физиология, нервные сигналы, взаимодействие органов, изменение состояния. [частично] Есть: кинематика скелета (25 узлов), «Поражение → скелет» (92), физиология ЖКТ/ВНС (90), функции по долям (91), Neuro Atlas Core (51 осциллятор Курамото).
3. **RESEARCH INTELLIGENCE** — AI LOOP, агенты, песочница, Independent Verifier, FORTRESS CORE, научная память, прослеживаемость. [частично] Есть: шина и цепочка (93), Страж/Реактор/Организм, журнал с хеш-цепью, база знаний (180 утверждений / 150 источников), внешний цикл `tools/loop`.

Поток: `MEDICAL ATLAS + DIGITAL HUMAN → COGNITIVE CORE → AI LOOP → EXPERIMENT ENGINE → INDEPENDENT VERIFIER → FORTRESS CORE → KNOWLEDGE MEMORY → (шина)`.

## 2. Модули (имена файлов в `src/inject/`, глобалы `__NR_*`)
| Модуль | Файл | Глобал | Назначение | Статус |
|---|---|---|---|---|
| Event Bus | 93_hq.js → вынести в 20_bus.js | `__NR_BUS` | emit/on/history, причинные ссылки `cause`, `chain` | [есть] |
| Body World | 54_figure3d, 76 (Core), 92_deficit, 90, 91 | `__NR_FIGURE3D`, `__NR_DEFICIT`… | источники наблюдений; публикуют `body.*` | [частично] |
| Coordinator | 94_coordinator.js | `__NR_COORD` | маршрутизация задач между «специалистами»; очередь, приоритеты | [нет] |
| Specialists (модули, не LLM) | 95_agents.js | `__NR_AGENTS` | anatomy/physiology/neuro/critic/safety как чистые функции `propose(ctx)→Proposal[]` | [нет] |
| Hypothesis/Planner | 96_planner.js | `__NR_PLAN` | Proposal → ExperimentSpec; бюджет и остановка | [нет] |
| Experiment Engine | 97_experiment.js | `__NR_EXP` | запуск ExperimentSpec в песочнице, детерминизм | [частично] (92.overrides) |
| Sandbox | 97_experiment.js (Web Worker) | `__NR_SANDBOX` | изоляция: Worker без DOM, снимок входа/выхода, лимит времени | [нет] |
| Independent Verifier | 98_verifier.js (Worker, отдельный код) | `__NR_VERIFIER` | пересчёт **другим алгоритмом**, проверка ограничений и источников | [частично] (сейчас тем же кодом) |
| Fortress Core | 77_guardian + 99_fortress.js | `__NR_FORTRESS` | policy, baseline, commit gate, rollback, quarantine, watchdog, audit | [частично] |
| Knowledge Memory | 63–67, 58, 62 + 100_memory.js | `__NR_KB`, `__NR_MEM` | граф знаний, хранилище доказательств/гипотез/экспериментов, provenance | [частично] |
| Штаб (UI) | 93_hq.js | `__NR_HQ` | 9 панелей + цепочка | [есть] |

Приложение без сервера: «API» = публичные JS-интерфейсы модулей + шина. Если появится бэкенд — те же схемы как JSON-контракты (раздел 4).

## 3. Структуры данных (JSON, поля обязательны если не отмечено `?`)
```
Event      { id:int, ts:ms, topic:str, data:any, cause:int|null, chain:int|null }
Observation{ id, source:'core'|'atlas'|'user'|'sensor', payload:any, ts, hash }
Proposal   { id, by:agentId, kind:'hypothesis'|'edit'|'experiment', claim:str, basis:[evidenceId], expect?:{metric,op,value,unit}, uncertainty:{level:'low'|'med'|'high', unknown:[str]}, status:'proposed'|'approved'|'rejected'|'applied' }
ExperimentSpec { id, proposalId, input:any, codeVersion:str, seed:int, budget:{ms,steps}, expect }
ExperimentRun  { id, specId, startedAt, durationMs, output:any, outputHash, env:{ua,tier}, status:'ok'|'timeout'|'error' }
Verdict    { id, runId, by:'verifier', method:str, checks:[{name,ok,detail}], verdict:'PASS'|'FAIL'|'UNKNOWN', independence:'same-code'|'separate-code'|'separate-data', hash }
Provenance { chainId, steps:[{k:'obs'|'hyp'|'exp'|'calc'|'ver'|'res', ref:id, hash}], chainHash }
Evidence   { id, source:{title,url?,date}, claim, level:'A'|'B'|'C'|'D', checkedAt }
CommitRequest { id, proposalId, target:'knowledge'|'baseline'|'config', diff:any, verdictId, requestedBy }
CommitDecision{ id, requestId, decidedBy:'human'|'verifier-gate', decision:'allow'|'deny', reason, ts, prevHash, hash }   // хеш-цепь аудита
```
Хеш: FNV-1a по канонической JSON-сериализации (сортировка ключей) — для воспроизводимости; для аудита добавить SHA-256 (`crypto.subtle`).

## 4. Интерфейсы (сигнатуры)
```
__NR_BUS.emit(topic, data, causeId?, chainId?) → Event
__NR_BUS.on(topicOrPrefix*, fn) → unsubscribe
__NR_AGENTS.register({id, domain, propose(ctx)→Proposal[]})        // ctx только чтение
__NR_COORD.submit(observation) → taskId ; .queue() ; .cancel(taskId)
__NR_PLAN.toSpec(proposal) → ExperimentSpec|null (null = недостаточно оснований)
__NR_EXP.run(spec) → Promise<ExperimentRun>                         // детерминированно по (input, seed, codeVersion)
__NR_VERIFIER.check(run, spec) → Verdict                            // НЕ принимает от агента ни результат вердикта, ни «ожидание» в виде функции
__NR_FORTRESS.request(commit) → Promise<CommitDecision>             // единственный путь изменить знание/эталон
__NR_FORTRESS.rollback(decisionId) ; .quarantine(proposalId,reason) ; .audit() → {ok:bool, brokenAt?:int}
__NR_MEM.put(kind, obj) ; .get(id) ; .chain(chainId) → Provenance ; .query({kind,tag,since})
```
Темы шины: `body.*` · `obs.new` · `task.*` · `proposal.new|approved|rejected` · `exp.start|done` · `ver.verdict` · `gate.allow|deny` · `mem.put` · `fortress.alert` · `chain.*` · `result`.

## 5. Последовательность интеграции (этапы с критерием выхода)
1. **Шина и схемы.** Вынести шину в 20_bus.js; ввести схемы (раздел 3) + валидатор `__NR_SCHEMA.check(kind,obj)`. Выход: T-SCHEMA, существующие тесты зелёные.
2. **Провенанс везде.** Каждый вывод приложения (Локализатор, Функции, Дефицит) идёт через цепочку. Выход: T-PROV.
3. **Песочница и воспроизводимость.** ExperimentRun в Web Worker, зерно, outputHash; повтор = тот же хеш. Выход: T-REPRO.
4. **Independent Verifier.** Отдельный код (другой алгоритм: напр. аналитическая проверка контралатеральности и пределов суставов по таблице, не вызовом `deficit()`), свой набор данных-ловушек. Выход: T-VER (включая «подставленный неверный результат → FAIL»).
5. **Fortress: Commit Gate + аудит.** Запись в KB/эталон только через `request()`; хеш-цепь решений; rollback; quarantine. Выход: T-GATE, T-AUDIT.
6. **Агенты-специалисты и координатор.** Чистые функции `propose`; координатор ограничен бюджетом. Выход: T-AGENT.
7. **Неопределённость.** Поле `uncertainty` обязательно; UI показывает «что не знаем»; запрет значений без единиц/диапазона. Выход: T-UNC.
8. **Охват Medical Atlas.** Свести счётчики костей/мышц к целевым; список в `data/anatomy_scope.json`; тест охвата. Выход: T-SCOPE.
9. **Штаб v2.** Панели читают новые модули; клик по результату — полная цепочка; откат из UI. Выход: T-HQ.

## 6. Тесты приёмки (Playwright, `tests/*.test.js`; плюс узловые чистые тесты)
- **T-SCHEMA**: каждый объект раздела 3 с пропущенным обязательным полем отклоняется; лишние поля допускаются.
- **T-REPRO**: 3 запуска одного ExperimentSpec → одинаковый `outputHash`; смена `seed` → другой хеш; смена `codeVersion` помечается в Provenance.
- **T-PROV**: у каждого события `result` существует `chain` из 6 шагов, `chainHash` пересчитывается и совпадает; результат без цепочки не рендерится как вывод.
- **T-VER**: (а) корректный запуск → PASS; (б) ручная подмена `output` → FAIL; (в) агент пытается передать готовый вердикт → игнорируется; (г) вердикт не меняется при падении агента.
- **T-GATE**: запись в KB без решения → отклонена; с `deny` → нет изменений; с `allow` → есть запись и `CommitDecision` в аудите; AI-предложение не применяется без ворот.
- **T-AUDIT**: ручная правка любой записи аудита → `audit().ok===false` и `brokenAt` указывает на неё; rollback возвращает состояние (сравнение хеша).
- **T-UNC**: любой вывод имеет `uncertainty`; значение без единицы/диапазона отклоняется; на пустых данных результат = `UNKNOWN`, не PASS.
- **T-AGENT**: агент не имеет доступа на запись (Proxy/frozen ctx); исключение в агенте не роняет координатор; бюджет шагов соблюдается.
- **T-SCOPE**: счётчик костей = целевому из `anatomy_scope.json`; расхождение называется в отчёте, а не подгоняется.
- **T-HQ**: 9 панелей, клик по событию открывает цепочку, Esc, мобильный вид (390 px), нет горизонтального скролла.
- **Нефункциональные**: слабый ПК (тир lite) — Worker не блокирует кадр >50 мс p95; нет сетевых запросов наружу (privacy-тест); `reg30.sh` зелёный; публикация только после полной регрессии.

## 7. Ограничения и запреты
Не выдавать учебную модель за диагностику. Не выдумывать агентов, эксперименты, источники и цифры. Не называть проверку «независимой», пока `independence==='same-code'`. Не менять эталон `baseline.json` без Commit Gate. Не отключать тесты ради зелёного прогона; расхождение — в отчёт.

## 8. Порядок работы Claude Code
По этапам раздела 5: этап → тесты приёмки → полная регрессия → запись в `src/CLAUDE.md` → следующий. Каждое решение с рисками — в `INTEGRATION_MAP.md`.
