"""Deterministic SYNTHETIC fixtures. No real company measurements are used.
Run from any directory: python3 scripts/generate_verde_demo.py
"""
import csv
import datetime as dt
import hashlib
import io
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'data' / 'verde-pack'
OUT.mkdir(parents=True, exist_ok=True)
SEED = 20261125
OEE = ['shiftDate','OEE','Availability','Performance','Quality','Sumof goodProductionTimeSec','Sum of slowProductionTimeSec','Sumof plannedTime','Sumof idealProductionQuantity','Sum of plannedStopsTimeSec','Sum of unplannedStopsTimeSec','Sum of goodQty','Sum of totalQty','DataOrigin','FactoryId']
STOP = ['Date','Productcode','StopGroup','Stop','StopType','StopLocation','ExtraText','StopStartTime','StopEndTime','StopDuration(min)','DataOrigin','FactoryId']
stages = [
 ('rolls','Подаване на хартия',25,45,160,4,'generic'),
 ('cutting','Щанцоване',22,35,120,5,'cutter'),
 ('printing','Печат',20,30,140,6,'generic'),
 ('folding','Сгъване',19,30,130,4,'robot'),
 ('inspection','Контрол на опаковки',18,25,150,4,'tester'),
 ('packaging','Пакетиране',22,0,180,3,'packaging'),
]
files = []
for phase in ['before','after']:
    rng = random.Random(SEED + (phase == 'after'))
    start = dt.date(2026,9 if phase=='before' else 10,1)
    days=[]
    while len(days)<20:
        if start.weekday()<5: days.append(start)
        start += dt.timedelta(days=1)
    shifts,events=[],[]
    for index,day in enumerate(days):
        included = 20 if phase=='before' else 15
        durations = [rng.randint(15,28),rng.randint(12,24)] if phase=='before' else [rng.randint(7,15),rng.randint(5,12)]
        operating = (480-included-sum(durations))*60
        ideal = operating/60*18
        total = int(ideal*rng.uniform(.82,.91) if phase=='before' else ideal*rng.uniform(.93,.97))
        good = int(total*rng.uniform(.962,.982) if phase=='before' else total*rng.uniform(.986,.996))
        availability,performance,quality=operating/28800,total/ideal,good/total
        good_seconds=int(operating*performance)
        date=f'{day.month}/{day.day}/{str(day.year)[2:]}'
        shifts.append([date,round(availability*performance*quality,8),round(availability,8),round(performance,8),round(quality,8),good_seconds,operating-good_seconds,28800,ideal,(included+30)*60,sum(durations)*60,good,total,'synthetic','verde-pack'])
        def event(hour,minute,duration,group,cause,stop_type,location):
            begin=dt.datetime.combine(day,dt.time(hour,minute));end=begin+dt.timedelta(minutes=duration)
            events.append([date,'VERDE-PAPER-DEMO',group,cause,stop_type,location,'SYNTHETIC DEMO — not a real VerdePack measurement',begin.strftime('%Y-%m-%d %H:%M'),end.strftime('%Y-%m-%d %H:%M'),duration,'synthetic','verde-pack'])
        event(7,30,30,'OPERATIONAL','Няма планирана продукция','Planned - Not included in OEE','Линия за опаковки')
        event(10,0,included,'SETUPS-CHANGEOVERS','Настройка на щанцоващия модул','Planned - Included in OEE','Щанцоване')
        event(11,15,durations[0],'FAILURE','Прекъсване на контролна станция','Unplanned','Контрол на опаковки' if index%3 else 'Печат')
        event(14,0,durations[1],'MATERIALS','Изчакване на хартия','Unplanned','Щанцоване' if index%2 else 'Подаване на хартия')
    for kind,header,rows in [('OEE',OEE,shifts),('Downtime',STOP,events)]:
        name=f'VerdePack_{kind}_SYNTHETIC_{phase}.csv'
        stream=io.StringIO(newline='');writer=csv.writer(stream,lineterminator='\r\n');writer.writerow(header);writer.writerows(rows)
        payload=stream.getvalue().encode('utf-8-sig');(OUT/name).write_bytes(payload)
        files.append({'name':name,'records':len(rows),'sha256':hashlib.sha256(payload).hexdigest()})

profile={
 'schemaVersion':1,'id':'verde-pack','name':'VerdePack','lineName':'Линия за хартиени опаковки','sector':'Хартиени и картонени опаковки','product':'Хартиени опаковки','productVisual':'part',
 'source':{'kind':'synthetic','label':'Синтетични демонстрационни данни','attribution':'Генерирани за FactoryMind. Не са измервания на VerdePack, Bosch или друг производител.','license':'CC0-1.0 — synthetic demo fixtures'},
 'datasets':{phase:{'label':'Базов демо период' if phase=='before' else 'Хипотетично подобрение','oee':f'/data/verde-pack/VerdePack_OEE_SYNTHETIC_{phase}.csv','downtime':f'/data/verde-pack/VerdePack_Downtime_SYNTHETIC_{phase}.csv'} for phase in ['before','after']},
 'baseline':{'durationMinutes':60,'scrapRate':.025,'seed':42,'factoryId':'verde-pack','machines':[dict(zip(['id','name','rate','buffer','mtbfMinutes','repairMinutes','visual'],s)) for s in stages]},
 'assumptions':'Учебен модел за подаване, щанцоване, печат, сгъване, контрол и пакетиране на хартиени опаковки. Етапите, капацитетите, буферите и времетраенията са допускания. Не описват потвърден процес на VerdePack или Bosch. Данните не калибрират автоматично симулатора.'
}
profile_text=json.dumps(profile,ensure_ascii=False,indent=2)+'\n'
(OUT/'factory.verde-pack.json').write_text(profile_text)
(ROOT/'src'/'generated').mkdir(exist_ok=True)
(ROOT/'src'/'generated'/'factory.verde-pack.json').write_text(profile_text)
(OUT/'manifest.json').write_text(json.dumps({'dataOrigin':'synthetic','seed':SEED,'generator':'scripts/generate_verde_demo.py','generatorVersion':1,'files':files},ensure_ascii=False,indent=2)+'\n')
(OUT/'README.txt').write_text('VERDEPACK · PAPER PACKAGING DEMO\n\nALL CSV RECORDS ARE SYNTHETIC. These are illustrative FactoryMind fixtures, not measurements from VerdePack or Bosch.\n\n40 synthetic shifts (20 per period) and 160 synthetic events (80 per period). The dates, losses, quantities and improvements are generated assumptions. Each CSV row carries DataOrigin=synthetic and FactoryId=verde-pack.\n\nFactory profile: factory.verde-pack.json. Its stage names, capacities and SVG visual types configure the app. The CSV schemas are compatible with the FactoryMind OEE and downtime importers. CSV durations are minutes; shift time fields are seconds; quantities are individual pieces. OEE factors are fractions.\n\nReproduce with Python standard library: python3 scripts/generate_verde_demo.py\nSynthetic fixtures are released under CC0-1.0. The real Zenodo datasets elsewhere retain their original CC BY 4.0 attribution.\n')
print('Generated 4 labelled synthetic CSV files, profile, manifest and README.')
