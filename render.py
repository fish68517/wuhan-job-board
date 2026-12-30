import json,re,datetime as dt
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo
try:
    zone=ZoneInfo('Asia/Shanghai')
except KeyError:
    zone=dt.timezone(dt.timedelta(hours=8))
today=dt.datetime.now(zone).date()
day=str(today)
def source(j):
 h=urlsplit(j['url']).hostname
 return next((v for s,v in [('liepin.com','猎聘'),('linkedin.com','领英'),('zhipin.com','BOSS 直聘'),('zhaopin.com','智联招聘'),('51job.com','前程无忧')] if h.endswith('.'+s)),'企业官网')
def view(state):
 rows=[]
 for r in state['records'].values():
  x=dict(r,source=source(r));age=(today-dt.date.fromisoformat(x['seen'])).days
  if r.get('closed'):x['reason']='连续两次不同日期的完整招聘列表中未见，已归档。'
  elif r.get('miss'):x['reason']='最近完整列表中暂未找到，需复核。'
  elif age>=7 and not r['reason']:x['reason']='超过 7 天未重新确认，请核实在招状态。'
  x['status']='已归档' if r.get('closed') else '待核实' if x['reason'] else '平台在列' if x['source']!='企业官网' else '官网在列'
  rows.append(x)
 rows.sort(key=lambda j:(j['status']=='已归档',j['tag']=='相关机会',j['status']=='待核实',j['tag']=='测试',bool(j.get('agency')),j['id']!='REQ2026069588'))
 return rows
def grouped(rows):
 data=[];groups={}
 for j in rows:
  key=(j['k'],j['title'].lower().replace('lpddr phy ip verification engineer','lpddr phy ip 验证工程师'),j['loc'],j['status'])
  if key not in groups or j['k']!='新思科技':
   groups[key]=dict(j,others=[]);data.append(groups[key])
  else:groups[key]['others'].append([j['id'],j['url']])
 return data

state=json.loads(Path('data.json').read_text(encoding='utf8'))
config=json.loads(Path('companies.json').read_text(encoding='utf8'))
rows=grouped(view(state))
assert rows and all(re.fullmatch('[a-zA-Z0-9_-]+',j['id']) and j['url'].startswith('https://') and j['k'] in config['co'] for j in rows)
payload=dict(**config,jobs=rows,day=state['run'],reports=state['reports'],last=state['last'])
html=Path('template.html').read_text(encoding='utf8').replace('__CV_SCRIPT__',Path('resume.js').read_text(encoding='utf8')).replace('__DATA__',json.dumps(payload,ensure_ascii=False).replace('<',r'\u003c'))
d=Path('dist')
d.mkdir(exist_ok=True)
(d/'cv').mkdir(exist_ok=True)
vault=Path('cv/locked.bin').read_bytes()
assert len(vault)>10000
(d/'cv/locked.bin').write_bytes(vault)
for old in ['cockpit.pdf','maps.pdf','ai-fde.pdf','profiles.json']:
 (d/'cv'/old).unlink(missing_ok=True)
assert not list(d.rglob('*.pdf'))
(d/'index.html').write_text(html,encoding='utf8')
(d/'version.json').write_text(json.dumps({'version':state['run']}),encoding='utf8')
print(len(rows),'job groups')
