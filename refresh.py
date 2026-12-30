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
import requests,time,concurrent.futures as cf
from bs4 import BeautifulSoup as BS
synurl='https://careers.synopsys.com/location/wuhan-jobs/44408/1814991-1806949-1791247/4'
def syn(html):
 rows=[]
 for a in BS(html,'html.parser').select('a[href^="/job/wuhan/"]'):
  text=a.get_text(' ',strip=True)
  m=re.search(r'Posted: (\d+)/(\d+)/(\d+)',text)
  date=f'{m[3]}-{int(m[1]):02}-{int(m[2]):02}' if m else ''
  rows.append((text.split(' Wuhan,')[0],a['href'].split('/')[-1],'https://careers.synopsys.com'+a['href'],date))
 return rows
def direction(t):
 return [name for name,pat in [('产品经理','产品经理|产品负责人|product manager|product owner'),('智能座舱','座舱|车机|cockpit|IVI|车载娱乐'),('Android','Android|安卓|AOSP|AAOS'),('测试','测试|验证|verification|validation|\\btest(ing)?\\b|DFT|QA engineer'),('AI 开发','大模型|算法|机器学习|人工智能|深度学习|智能体|AI开发|AI应用|ai engineer|artificial intelligence|machine learning|LLM|计算机视觉|AI算法|AI研发'),('相关机会','软件|software|system development|system engineer|云开发')] if re.search(pat,t,re.I)]
feeds={'法雷奥':'valeo.wd3/valeo_jobs','博格华纳':'borgwarner.wd5/BorgWarner_Careers','安波福':'aptiv.wd5/Aptiv_Careers'}
def source(j):
 h=urlsplit(j['url']).hostname
 return next((v for s,v in [('liepin.com','猎聘'),('linkedin.com','领英'),('zhipin.com','BOSS 直聘'),('zhaopin.com','智联招聘'),('51job.com','前程无忧')] if h.endswith('.'+s)),'企业官网')
def group(j):return j['k'] if source(j)=='企业官网' else source(j)
def fetch(u,payload=None):
 r=requests.get(u,timeout=(15,48)) if payload is None else requests.post(u,json=payload,timeout=(15,48))
 r.raise_for_status()
 return r
def new(k,code,title,url,date='',loc='武汉'):
 tags=direction(title)
 if not tags:return
 return dict(k=k,id=code,title=title,tag=tags[0],extra=' '.join(tags[1:]),url=url,loc=loc,skills='官网新增',date=date,desc='从企业武汉招聘列表发现，详细职责和用工要求请查看原始公告。',reason='')
def wd(k):
 host,site=feeds[k].split('/');origin='https://'+host+'.myworkdayjobs.com'
 url=origin+'/wday/cxs/'+host.split('.')[0]+'/'+site+'/jobs'
 data=[];offset=0
 while True:
  j=fetch(url,dict(appliedFacets={},limit=20,offset=offset,searchText='Wuhan')).json()
  rows=j['jobPostings']
  if not rows:raise ValueError('未取得完整列表')
  if not offset:total=j['total']
  data.extend(rows);offset+=len(rows)
  if offset>=total:break
  if offset>=160:raise ValueError('列表超过分页上限')
  time.sleep(4)
 if len({x['externalPath'] for x in data})!=total:raise ValueError('分页数据变化')
 result=[]
 for r in data:
  path=r['externalPath'];loc=r['locationsText']
  if not re.search('wuhan|武汉',loc,re.I) and not re.search('^/job/[^/]*wuhan',path,re.I):continue
  if not re.fullmatch(r'/job/[^?#]+',path):continue
  code=r['bulletFields'][0] if r['bulletFields'] else path.split('_')[-1]
  x=new(k,code,r['title'],origin+'/en-US/'+site+path,loc='武汉' if 'Locations' not in loc else '武汉 / 多地')
  if x:result.append(x)
 return result,total
def get_syn():
 rows=syn(fetch(synurl).content)
 if not rows:raise ValueError('未读到武汉职位')
 return [x for t,i,u,d in rows if (x:=new('新思科技','syn'+i,t,u,d))],len(rows)
def error(e):
 if isinstance(e,requests.HTTPError):return 'HTTP '+str(e.response.status_code)
 if isinstance(e,requests.RequestException):return '网络异常 '+type(e).__name__
 return str(e)[:60] if type(e)==ValueError else type(e).__name__
def merge(state,k,pack):
 records=state['records'];last=state['last']
 if isinstance(pack,Exception):
  state['reports'][k]='未完成 · '+error(pack)+'，保留原记录'
  return
 rows,n=pack;seen=set();added=0
 urls={r['url']:r['id'] for r in records.values()}
 for x in rows:
  uid=urls.get(x['url'],x['id'])
  if not re.fullmatch('[a-zA-Z0-9_-]+',uid):continue
  if uid in records and group(records[uid])!=k:continue
  if uid not in records:
   records[uid]=dict(x,found=day);added+=1
  r=records[uid];seen.add(uid)
  r.update(seen=day,miss=0,closed=False,url=x['url'])
  if 'salary' in x:r.update(salary=x['salary'],skills=x['skills'])
  r.pop('missing',None)
 if k in feeds:
  for uid,r in records.items():
   if group(r)==k and uid not in seen and r.get('missing')!=day:
    r['miss']=r.get('miss',0)+1;r['missing']=day;r['closed']=r['miss']>=2
 last[k]=day
 state['reports'][k]=f'已读取 {n} · 匹配 {len(seen)} · 新增 {added}'

if __name__=='__main__':
 state=json.loads(Path('data.json').read_text(encoding='utf8'))
 ops={k:(lambda k=k:wd(k)) for k in feeds}
 ops['新思科技']=get_syn
 with cf.ThreadPoolExecutor(4) as pool:
  futures={pool.submit(fn):k for k,fn in ops.items()}
  for t in cf.as_completed(futures):
   k=futures[t]
   merge(state,k,t.exception() or t.result())
   print(k,state['reports'][k])
 if not any(state['reports'][k].startswith('已读取') for k in ops):
  print('::warning::No official feed available, retaining previous listings')
 state['run']=dt.datetime.now(zone).strftime('%Y-%m-%d %H:%M')
 Path('data.json').write_text(json.dumps(state,ensure_ascii=False,indent=1,sort_keys=True),encoding='utf8')
