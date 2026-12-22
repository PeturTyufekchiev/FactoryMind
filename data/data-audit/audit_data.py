"""Read-only, reproducible Phase 1 audit. Python standard library only.
Run: python3 scripts/audit_data.py (from the factorymind directory).
"""
import collections
import csv
import datetime as dt
import hashlib
import html
import json
import math
from pathlib import Path
import statistics

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data' / 'original'
OUT = ROOT / 'reports'
OUT.mkdir(exist_ok=True)
metadata = json.loads((RAW / 'zenodo-record.json').read_text())
checksums = {f['key']: f['checksum'] for f in metadata['files']}
report = {'source': 'https://zenodo.org/records/17855209',
          'license': metadata['metadata'].get('license'), 'files': {}}
issues = []

def issue(file, row, code, detail):
    issues.append({'file': file, 'csv_record': row, 'code': code, 'detail': detail})

def date(value):
    return dt.datetime.strptime(value, '%m/%d/%y').date().isoformat()

def ratio(a, b):
    return a / b if b else None

def pct(x):
    return '—' if x is None else f'{x * 100:.3f}%'

for filename, expected in checksums.items():
    payload = (RAW / filename).read_bytes()
    actual = 'md5:' + hashlib.md5(payload).hexdigest()
    if actual != expected:
        raise ValueError(f'Checksum mismatch: {filename}')

for path in sorted(RAW.glob('*.csv')):
    with path.open(encoding='utf-8-sig', newline='') as stream:
        records = list(csv.reader(stream))
    header, body = records[0], records[1:]
    active = [(i, row) for i, row in enumerate(body, 2) if any(v.strip() for v in row)]
    width = max(map(len, records))
    empty_columns = [i for i in range(width)
                     if not any(i < len(row) and row[i].strip() for row in records)]
    named = [i for i, name in enumerate(header) if name.strip()]
    data = {'bytes': path.stat().st_size,
            'md5': hashlib.md5(path.read_bytes()).hexdigest(),
            'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
            'checksum_verified': True, 'columns': len(header),
            'empty_columns': len(empty_columns),
            'empty_column_indexes_1based': [i + 1 for i in empty_columns],
            'headers': [header[i] for i in named],
            'records': len(active), 'empty_records': len(body) - len(active),
            'missing_values': {}, 'duplicate_records': 0}
    seen = set()
    dates = []
    for number, row in active:
        if len(row) != len(header):
            issue(path.name, number, 'row_width', len(row))
        key = tuple(v.strip() for v in row)
        if key in seen:
            data['duplicate_records'] += 1
            issue(path.name, number, 'duplicate', 'Identical normalized record; preserved')
        seen.add(key)
        for i in named:
            if i >= len(row) or not row[i].strip():
                name = header[i]
                data['missing_values'][name] = data['missing_values'].get(name, 0) + 1
                issue(path.name, number, 'missing', name)
        try:
            dates.append(date(row[0]))
        except ValueError:
            issue(path.name, number, 'invalid_date', row[0])
    data['period'] = [min(dates), max(dates)] if dates else None
    data['distinct_dates'] = len(set(dates))
    data['duplicate_dates'] = len(dates) - len(set(dates))
    if path.name.startswith('OEE'):
        values = []
        deviations = []
        for number, row in active:
            try:
                n = [float(v) for v in row[1:13]]
                if not all(math.isfinite(v) for v in n):
                    raise ValueError('Nonfinite number')
            except ValueError as error:
                issue(path.name, number, 'invalid_number', str(error))
                continue
            values.append(n)
            for index, value in enumerate(n):
                if value < 0 or (index < 4 and value > 1):
                    issue(path.name, number, 'outside_expected_range',
                          {'column': header[index + 1], 'value': value})
            if n[10] > n[11]:
                issue(path.name, number, 'good_exceeds_total', [n[10], n[11]])
            error = abs(n[0] - n[1] * n[2] * n[3])
            deviations.append(error)
            if error > 0.0002:
                issue(path.name, number, 'oee_product_mismatch',
                      {'date': row[0], 'absolute_error': error})
            for label, observed, candidate in [
                ('availability', n[1], ratio(n[4] + n[5], n[6])),
                ('performance', n[2], ratio(n[11], n[7])),
                ('quality', n[3], ratio(n[10], n[11]))]:
                if candidate is not None and abs(observed - candidate) > .0002:
                    issue(path.name, number, label + '_ratio_mismatch',
                          {'reported': observed, 'candidate': candidate})
        sums = [sum(n[i] for n in values) for i in range(12)]
        means = [statistics.mean(n[i] for n in values) for i in range(4)]
        data['metrics'] = {
            'arithmetic_mean': dict(zip(['OEE', 'availability', 'performance', 'quality'], means)),
            'planned_seconds': sums[6], 'operating_seconds': sums[4] + sums[5],
            'good_units': sums[10], 'total_units': sums[11], 'scrap_units': sums[11] - sums[10],
            'planned_stop_seconds_source': sums[8], 'unplanned_stop_seconds_source': sums[9],
            'availability_ratio_of_sums': ratio(sums[4] + sums[5], sums[6]),
            'performance_ratio_of_sums_candidate': ratio(sums[11], sums[7]),
            'quality_ratio_of_sums': ratio(sums[10], sums[11]),
            'planned_time_weighted_reported_oee': ratio(sum(n[0] * n[6] for n in values), sums[6]),
            'good_units_per_planned_hour': ratio(sums[10], sums[6] / 3600),
            'unplanned_stop_minutes_per_planned_hour': ratio(sums[9] / 60, sums[6] / 3600),
            'performance_over_one_count': sum(n[2] > 1 for n in values),
            'oee_product_max_absolute_error': max(deviations),
            'oee_product_mismatch_count_tolerance_0_0002': sum(v > .0002 for v in deviations),
        }
    else:
        by_type = collections.defaultdict(float)
        by_location = collections.defaultdict(float)
        by_cause = collections.defaultdict(float)
        events = []
        timestamp_errors = []
        for number, row in active:
            try:
                duration = float(row[9])
                if not math.isfinite(duration) or duration < 0:
                    raise ValueError('Invalid duration')
                start = dt.datetime.strptime(row[7], '%Y-%m-%d %H:%M')
                end = dt.datetime.strptime(row[8], '%Y-%m-%d %H:%M')
            except ValueError as error:
                issue(path.name, number, 'invalid_event', str(error))
                continue
            if row[5].strip() in ('', '-'):
                issue(path.name, number, 'unknown_location', row[5])
            delta = abs((end - start).total_seconds() / 60 - duration)
            timestamp_errors.append(delta)
            if end < start or delta > 1.01:
                issue(path.name, number, 'duration_timestamp_mismatch',
                      {'recorded_minutes': duration, 'timestamp_minutes': (end-start).total_seconds()/60})
            by_type[row[4]] += duration
            by_location[row[5]] += duration
            by_cause[row[3]] += duration
            events.append((start, end))
        events.sort()
        overlaps = 0
        furthest = None
        for start, end in events:
            if furthest is not None and start < furthest:
                overlaps += 1
            furthest = max(furthest, end) if furthest else end
        data['metrics'] = {
            'event_count_by_type': dict(collections.Counter(row[4] for _, row in active)),
            'event_count_by_group': dict(collections.Counter(row[2] for _, row in active)),
            'sum_event_minutes_by_type': dict(by_type),
            'sum_event_minutes': sum(by_type.values()),
            'mean_event_minutes': ratio(sum(by_type.values()), len(events)),
            'locations_by_event_minutes': sorted(by_location.items(), key=lambda p: -p[1]),
            'causes_by_event_minutes': sorted(by_cause.items(), key=lambda p: -p[1]),
            'timestamp_duration_max_difference_minutes': max(timestamp_errors),
            'overlapping_event_records': overlaps,
        }
    report['files'][path.name] = data

report['issue_counts'] = dict(collections.Counter(i['code'] for i in issues))
(OUT / 'data-quality.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
(OUT / 'flagged-records.json').write_text(json.dumps(issues, ensure_ascii=False, indent=2) + '\n')

def table(headers, rows):
    return '<table><thead><tr>' + ''.join('<th>'+html.escape(str(v))+'</th>' for v in headers) + '</tr></thead><tbody>' + ''.join('<tr>'+''.join('<td>'+html.escape(str(v))+'</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table>'

parts = ['''<!doctype html><html lang="bg"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FactoryMind — проверка на данните</title><style>body{font:16px/1.65 system-ui;max-width:1100px;margin:40px auto;padding:0 24px;color:#17243b;background:#f5f7fb}h1,h2{line-height:1.2}h2{margin-top:42px}table{border-collapse:collapse;width:100%;background:white;display:block;overflow:auto}td,th{padding:10px;border:1px solid #d2dbe8;text-align:left}th{background:#e4edf4}pre{background:#102035;color:#dcecf6;padding:24px;overflow:auto}a{color:#006580}li{margin:8px 0}.tag{color:#006580}article{background:white;border-left:4px solid #0891b2;padding:12px 20px;margin:20px 0}</style>
<h1>FactoryMind · Етап 1</h1><p class="tag">Проверка на оригиналните данни · 24 ноември 2026</p>
<p>Изходната работна папка беше празна: няма съществуваща реализация за преглед. Изтеглени са четирите оригинални CSV файла, README и метаданните на Zenodo. Приложението предстои да бъде разработено.</p>
<h2>Произход и лиценз</h2><p>Panos Ntoas, версия 1.0, DOI <a href="https://doi.org/10.5281/zenodo.17855209">10.5281/zenodo.17855209</a>. Лицензът CC BY 4.0 е потвърден едновременно в оригиналния README и API метаданните. При разпространение посочваме автор, източник, <a href="https://creativecommons.org/licenses/by/4.0/">лиценз</a> и направените преобразувания. Оригиналите остават непроменени; нормализираните производни трябва да са отделни.</p>
<p>MD5 на всеки от петте източникови файла съвпада с публикуваната контролна сума. В JSON отчета има и SHA-256 за CSV файловете. Данните се четат като UTF-8 с поддръжка на BOM, разделител запетая и CSV кавички.</p>
<h2>Структура и покритие</h2>''']
parts.append(table(['Файл', 'Записи', 'Празни редове', 'Колони / празни', 'Период', 'Дубликати'], [
    [name, d['records'], d['empty_records'], f"{d['columns']} / {d['empty_columns']}", ' — '.join(d['period']), d['duplicate_records']]
    for name, d in report['files'].items()]))
parts.append('<h2>Проверени показатели</h2><p>Средната стойност е аритметична средна на записаните смени. Претегленият OEE по планирано време е отделен показател: Σ(OEEᵢ × plannedTimeᵢ) / ΣplannedTimeᵢ. Не го представяме като независимо възстановен физически OEE.</p>')
oee = [(name, d['metrics']) for name, d in report['files'].items() if name.startswith('OEE')]
parts.append(table(['Файл', 'Среден OEE', 'Претеглен записан OEE', 'Добри / общо бройки', 'Добри / планиран час', 'Качество Σgood/Σtotal', 'Performance > 100%'], [
    [name, pct(m['arithmetic_mean']['OEE']), pct(m['planned_time_weighted_reported_oee']), f"{int(m['good_units']):,} / {int(m['total_units']):,}", f"{m['good_units_per_planned_hour']:.2f}", pct(m['quality_ratio_of_sums']), m['performance_over_one_count']] for name, m in oee]))
parts.append('<p>Брак = общо − добри бройки. Availability кандидат = Σ(good production seconds + slow production seconds) / Σplanned seconds. Performance кандидат = Σtotal quantity / Σideal quantity. Това са отношения на суми с различни тегла; произведението им не се обявява автоматично за точен общ OEE.</p>')
for name, d in report['files'].items():
    if name.startswith('Downtime'):
        m = d['metrics']
        parts.append('<h3>'+html.escape(name)+'</h3>')
        parts.append(table(['Класификация', 'Събития', 'Сбор минути'], [[k, m['event_count_by_type'][k], f'{v:.2f}'] for k,v in m['sum_event_minutes_by_type'].items()]))
        parts.append(f"<p>Средно времетраене на събитие: {m['mean_event_minutes']:.3f} минути. Застъпващи се записи по времеви отметки: {m['overlapping_event_records']}. Сборът на събитията не е автоматично уникален престой на линията.</p>")
        parts.append(table(['Местоположение', 'Сбор минути — първи 5'], [[k, f'{v:.2f}'] for k,v in m['locations_by_event_minutes'][:5]]))
parts.append('''<h2>Несъответствия и решения за имплементацията</h2>
<ul><li>Действителните заглавия се различават между периодите и от README. Парсерът ще използва явна карта на допустимите имена, а не позиции или приблизително съвпадение. Точните заглавия са описани по-долу и в JSON.</li>
<li>Датите са M/D/YY, а не буквално описаният формат с четирицифрена година. Ще се преобразуват явно към ISO; без зависимост от езиковите настройки на браузъра.</li>
<li>Празните редове и колони се пропускат само в производното представяне и се броят в отчета. Празно поле не се превръща в нула. „-“ за местоположение означава неизвестна машина; бележките на операторите остават в оригинал.</li>
<li>README нарича idealProductionQuantity време в секунди, но имената и проверката total/ideal подкрепят тълкуване като количество. Единицата остава методологична неяснота; необходима е проверка при автора преди твърдение за независимо възстановен OEE.</li>
<li>Производителност над 100% се запазва и показва с предупреждение. За OEE ≈ A×P×Q се използва абсолютен толеранс 0.0002 (0.02 процентни пункта), достатъчен за четирицифрено закръгляне на компонентите. По-големите разлики се отчитат, без корекция на източника.</li>
<li>Има три категории престой: непланиран, планиран включен в OEE и планиран изключен от OEE. Те се пазят отделно. Не изваждаме механично всички планирани спирания от plannedTime — семантиката на знаменателя трябва да бъде потвърдена.</li>
<li>Времевите отметки са с точност минута, докато продължителностите могат да са дробни. Разлика до 1.01 минути е допуск за тази точност; по-големите разлики се маркират. Не се реконструират секунди.</li>
<li>Периодите са с различна дължина и продуктов състав. Сравнението използва добри бройки на планиран час и минути непланиран престой на планиран час. Наблюдавана промяна не доказва причинен ефект от Lean Six Sigma.</li>
<li>MTTR изисква потвърждение кои FAILURE събития представляват ремонти. MTBF изисква съответстваща експозиция по машина и пълна история на отказите. До тогава показваме средна продължителност на събитие, без да я наричаме MTTR.</li>
<li>Шестте визуални етапа са опростен модел. Източникът не дава достатъчно индивидуални капацитети, буфери, времена за сушене и изпичане. Те ще са обозначени като допускания. Машината с най-много престой не е доказано тясно място по капацитет.</li></ul>''')
parts.append('<h3>Брой маркирания по правило</h3>'+table(['Правило', 'Брой'], sorted(report['issue_counts'].items())))
parts.append('<p>Точните записи и стойности са в <a href="flagged-records.json">flagged-records.json</a>; машинночетимият отчет е <a href="data-quality.json">data-quality.json</a>. Маркиранията не означават автоматично отхвърлени записи.</p>')
for name,d in report['files'].items():
    parts.append('<details><summary>'+html.escape(name)+' — реални заглавия и липсващи стойности</summary><pre>'+html.escape(json.dumps({'headers':d['headers'],'missing':d['missing_values']},ensure_ascii=False,indent=2))+'</pre></details>')
parts.append('''<h2>Предложена структура на приложението</h2><pre>factorymind/
  src/
    app/                 # маршрути, layout, конфигурация
    components/          # общи UI компоненти и графики
    features/
      auth/ overview/ analytics/ simulator/
      diagnostics/ scenarios/ finance/ data-manager/ methodology/
    domain/
      data/              # схеми, явни aliases, нормализация, качество
      analytics/         # чисти функции за KPI и групиране
      simulation/        # състояния, часовник, потоци, seeded RNG
      optimization/      # ограничено търсене и обяснение
      finance/           # входни допускания и формули
    lib/supabase/        # клиент и типове; без service role ключ
    locales/bg/          # български текстове
  public/data/           # проверени производни за публичен исторически преглед
  data/original/         # непроменени CSV, README, метаданни
  scripts/               # възпроизводим одит и подготовка на данни
  supabase/migrations/   # таблици, ограничения, индекси, RLS
  tests/unit/            # домейн логика
  tests/e2e/             # основни потребителски потоци
  tests/database/        # реални проверки на RLS с два потребителя
  docs/                  # архитектура, методология, наръчник, помощ от AI
  reports/               # качество на данни и резултати от проверки
  .env.example           # само имена и примерни стойности
  README.md
  vercel.json</pre>
<h2>Приоритети до 29 ноември</h2><p>Планът е работна цел, а не обещание за готовност. Няма имплементирани страници, симулатор или удостоверяване на този етап.</p>
<ol><li><strong>24 ноември — Етап 1:</strong> източници, контролни суми, схеми, проверки, методологични ограничения. Изпълнено от този скрипт; окончателната семантика на спорните полета остава отворена.</li>
<li><strong>P0 · 24–25 ноември:</strong> React + strict TypeScript + Vite + Tailwind; български интерфейс, responsive навигация, домейн типове, парсер с явни aliases, тестове на липси, празни редове, диапазони и формули.</li>
<li><strong>P0 · 25 ноември:</strong> Supabase миграции за всички 11 таблици; Auth, роли, RLS, неизменяеми импорти, ownership на сценариите. Роля се променя само от защитена сървърна операция. Проверки на забранен достъп през API, включително самоповишаване на роля.</li>
<li><strong>P0 · 25–26 ноември:</strong> Overview, исторически графики, филтри, сравнения, Pareto и диагностика. Всички числа се изчисляват от заредените данни; известните разминавания се показват.</li>
<li><strong>P0 · 26–27 ноември:</strong> независим симулатор с фиксирана стъпка, цели бройки и дробен остатък на обработката, крайни буфери, blocking/starvation, откази и ремонти. Тестовете доказват повторяемост, нулев капацитет и баланс вход = добри + брак + незавършено производство.</li>
<li><strong>P0 · 27 ноември:</strong> SVG визуализация, старт/пауза/reset, отделен часовник, избор на машина и инцидент; Scenario Lab с еднакво начално състояние и seed за честно сравнение.</li>
<li><strong>P0 · 28 ноември:</strong> Data Manager, методология, Playwright потоци, build, Vercel, реални RLS проверки и два демо акаунта. Отчет за преминали и непроведени проверки.</li>
<li><strong>P0 · 29 ноември:</strong> резерв за поправки, ръководство, демонстрационни сценарии, архитектура, дневник и описана AI помощ.</li>
<li><strong>P1 само след P0:</strong> финансови формули с въведени допускания; ограничено изброяване на допустими сценарии с обяснение на класацията; английски език. P2 остава извън първоначалния обхват.</li></ol>
<h2>Липсващи предпоставки</h2><p>Няма предоставен Supabase проект, URL или публичен publishable/anon ключ; няма установена Vercel конфигурация. Миграциите и интеграцията могат да се подготвят предварително. Реални акаунти, облачни RLS тестове и онлайн публикуване не могат да се обявят за завършени преди конфигуриране и проверка. Сървърните тайни не се поставят във VITE_* променливи или в чата.</p>
<h2>Повторение на проверката</h2><pre>cd outputs/factorymind
python3 scripts/audit_data.py</pre><p>Скриптът използва само стандартната Python библиотека, не изисква мрежа след изтеглянето и не записва в data/original. При различна контролна сума прекратява. Редовете в flagged-records.json са логически CSV записи, като заглавието е запис 1. Самият отчет не е тест на бъдещото приложение.</p>
<p>Дневник: 24.11.2026 — Codex извърши изтегляне, одит и подготовка на плана по предоставената спецификация. Първоначалният проект е разработен като идея с помощта на ChatGPT; кодът на приложението предстои.</p></html>''')
(OUT / 'phase-1.html').write_text('\n'.join(parts))
print(json.dumps({'files': {k: {'records': v['records'], 'missing': v['missing_values']} for k,v in report['files'].items()}, 'issues': report['issue_counts']}, ensure_ascii=False, indent=2))
print('All five source checksums verified. Reports generated.')
