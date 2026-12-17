# GENESIS SKILL BANK v1.0 — библиотека переносимых компетенций

Создано сессией «GENESIS CROSS-ENGINE TRANSFER v1.0» (2026-12-17). Это **предложение** (`proposals/`), а не правка Нейроатласа: по `MAIN_CHAT_LOCK.md` код приложения меняет только главный чат.

## Что внутри
| Папка | Содержание |
|---|---|
| `extracted/` | Дословные вырезки из оригиналов (Engine из `index.html`, шина 93_hq и ИИ-шлюз 02_ai из `BrainTripleView_v193.html`). Не редактируются. |
| `adapters/skill_interface.mjs` | Стандартный интерфейс компонента v1: `{id, version, kind, origin{repo,commit,path,sha256}, license, deps, io, run()}` |
| `adapters/na_math_improved.mjs` | Кандидаты-улучшения с той же сигнатурой: `louvain` v2, `lzc` v2, `fft` v2 (отклонён замером) |
| `tests/` | Независимая сверка с numpy/scipy/networkx, контрактные тесты, тесты шлюза в песочнице vm |
| `bench/` | Замеры скорости/памяти, оригинал против улучшения, FORTRESS и durable из MASTER AI core |
| `bank/registry.json` | Реестр: происхождение, проверки, замеры, сравнения, совместимые движки, решение FORTRESS |
| `bank/dashboard/*.csv` | Те же данные для импорта в Airtable |

## Воспроизвести
```bash
node tests/na_engine_dump.mjs && python3 -I tests/verify_na_engine.py reports/na_engine_dump.json reports/na_engine_verification.json
node --expose-gc bench/compare.mjs && python3 -I tests/verify_improved.py reports/compare_dump.json reports/compare_results.json
FORTRESS_CORE=<путь>/core node --test tests/contract.test.mjs tests/fortress_admission.test.mjs   # <путь> — распакованный MASTER-AI-UNIFIED-CORE-RESILIENCE-v1.zip
node bench/master_core_bench.mjs <path>/MASTER-AI-UNIFIED-CORE-RESILIENCE-v1/core reports/master_core_bench.json
node bank/build_registry.mjs && python3 bank/export_dashboard_data.py
```
Пути в `bank/build_registry.mjs` указывают на рабочую папку сессии (`/home/claude/...`); поправьте под себя.

## Предложения главному чату Нейроатласа (не применены)
1. **Louvain: на экране завышена модулярность Q.** В `Engine.louvain` (index.html) пропущен член нулевой модели при i=j, Q завышена ровно на Σk²/(2m)² (в среднем +0.023 на 30 графах; сверено с networkx до 1e-15). `louvain` v2: точная Q Ньюмана + фаза агрегации; истинная Q 0.85 → 0.98 от лучшего Louvain networkx, лучше в 30 из 30 графов, цена: медиана 0.20 → 0.49 мс (прогон сравнения) и 0.37 → 0.48 мс (прогон проверки), прирост кучи 462 → 1451 КБ (~+1 МБ, один раз на граф).
2. **LZc невоспроизводима.** `Engine.lzc` нормирует по одному перемешиванию через `Math.random`, поэтому один и тот же вход даёт разные значения (sd 0.011–0.013 на 50 вызовах в двух прогонах), и это ломает журнал воспроизведения. v2: перемешивание с сидом; sd = 0; при reps=8 разброс в 2.2–2.5 раза меньше (0.0113 и 0.0132 против 0.0052), время ×4 (при reps=1 цена как у оригинала).
3. FFT оставлен как есть: таблица поворотов точнее (1e-16 против 1e-12), но медленнее на 8–20 %. Обоснования менять нет.

## Статус
Все 31 запись: VERIFIED · HOLD. Гейт FORTRESS (Ed25519 из MASTER AI core) без подписи владельца отвечает HOLD. В рабочую инфраструктуру ничего не перенесено.
