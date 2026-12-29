let cv={versions:[],index:0},fitMemo=new Map(),cvUrls=[],unlockSeq=0,lockTimer
const cvDialog=$('cvDialog')
const cvNames=['智能座舱','地图导航','AI 应用 / FDE']
const activeCV=()=>cv.versions[cv.index]
const rules=[
 ['技术方案',/技术方案|解决方案设计|方案设计|方案落地/],['项目交付',/项目交付|商用交付|交付实施|方案交付|落地交付/],['FDE',/\bFDE\b|前线部署工程师|Forward Deployed/i],
 ['OCR',/\bOCR\b|证件识别/i],['接口对接',/接口对接|对接接口|API 集成/],['语音识别',/语音识别|语音合成/],['模型微调',/模型微调|fine.tun(?:ing|e)|LoRA/i],
 ['工具调用',/工具调用|function calling|tool use/i],['多轮对话',/多轮对话|多轮智能体/],['C# 桌面开发',/Windows 应用|WPF|WinForms/i],
 ['Android',/Android|安卓|AOSP|AAOS/i],['Java',/\bJava\b/i],['Kotlin',/Kotlin/i],['C++',/C\+\+/i],['C#',/C#/i],['Python',/Python/i],
 ['智能座舱',/座舱|车机|IVI|Cockpit/i],['仪表',/仪表|\bIPC\b/],['车控',/车控|车设/],['触屏交互',/多屏|手势|触屏/],['地图导航',/地图|路线规划|POI|定位服务/],['语音交互',/语音/],
 ['SystemUI',/SystemUI/i],['Launcher',/Launcher/i],['底层驱动',/底层驱动|安卓驱动|驱动开发/],['BSP',/\bBSP\b/i],['QNX',/QNX/i],['NDK',/NDK/i],['JNI',/JNI/i],['Linux',/Linux/i],['CANoe',/CANoe/i],
 ['车载网络',/以太网|\bCAN\b|车载网络/i],['通信协议',/通信协议|协议设计/],['FOTA / OTA',/\bF?OTA\b|在线升级/i],['AUTOSAR',/AUTOSAR/i],
 ['需求分析',/需求分析|需求管理|需求对接|梳理客户需求|需求分解|分解.{0,8}需求/],['系统架构',/架构设计|系统架构|系统的架构/],['实车验证',/实车验证|实车测试|实车路试/],
 ['软件测试',/软件测试|测试用例|用例设计/],['自动化测试',/自动化测试|测试自动化|测试脚本|Test Automation/i],['集成测试',/集成测试/],['性能测试',/性能测试|性能压测|压力测试/],['硬件测试',/硬件测试|硬件验证|信号质量/],['芯片验证',/芯片验证|UVM|Verilog|DFT/i],
 ['RAG',/\bRAG\b|检索增强/i],['大模型',/大模型|\bLLM\b/i],['智能体开发',/智能体|Agent 开发/i],['推理部署',/模型部署|量化|NPU|推理性能/i],['视觉算法',/视觉算法|计算机视觉|人脸识别算法|图像算法/],['人脸识别',/人脸识别|人脸检测/],['产品经理',/产品经理|Product owner/i],['医药',/医药|眼科/],['英语',/英语|英文/],['日语',/日语|日文/],['本科',/本科/]
]
function fit(j,version=cv.index){
 const cacheId=version+"-"+j.id
 if(!activeCV())return null
 if(fitMemo.has(cacheId))return fitMemo.get(cacheId)
 const jd=[j.title,j.skills,j.desc,j.en].join(' ').replace(/未明确[^。；]*/g,'')
 const lines=cv.versions[version].text.split(/\n+/).filter(s=>s.trim().length>1)
 const hits=[],missing=[],basic=[]
 for(const [name,re] of rules){
  if(!re.test(jd))continue
  const evidence=lines.filter(x=>re.test(x)).sort((x,y)=>(y.length>28)-(x.length>28))[0]
  if(!evidence)missing.push(name)
  else if(/(?:接触过|了解|初步学习|了解过)[^。；]{0,60}/.test(evidence)&&evidence.split(/[。；]/).some(part=>re.test(part)&&/接触过|了解|初步学习/.test(part)))basic.push({name,evidence})
  else hits.push({name,evidence})
 }
 const signal=hits.filter(x=>x.name!=='本科').length
 const f={hits,missing,basic,signal,rank:signal?signal/(signal+missing.length+basic.length+1):0}
 fitMemo.set(cacheId,f)
 return f
}
function marker(j){
 const f=fit(j)
 return !f?'':'<em class="cvchip">'+(f.signal?'简历命中 '+f.signal+' 项':f.missing.length?'简历待补证':'需看原文')+'</em>'
}
function compare(j,full=false){
 if(!j)return ''
 const f=fit(j)
 if(!f)return '<div class="cvbox"><button class="link" onclick="openCV()">解锁我的简历，与此岗位对照</button></div>'
 const words=f.hits.map(x=>'<em class="pill">'+esc(x.name)+'</em>').join(' ')
 const gaps=f.missing.map(x=>'<em class="warn">'+esc(x)+'</em>').join(' ')
 let body='<div class="cvbox"><div class="row"><b>简历对照</b><button class="link" onclick="openCV()">'+(full?'切换版本':'查看简历与证据')+'</button></div><small>'+esc(activeCV().name)+'</small>'
 body+='<p>'+(words?'简历中提及　'+words:'暂未找到相同关键词')+'</p>'
 body+='<p>'+(gaps?'需核实或补充　'+gaps:'未识别出其他关键词，请核实原文。')+'</p>'
 if(f.basic.length)body+='<p>仅提及了解或接触过　'+f.basic.map(x=>'<em>'+esc(x.name)+'</em>').join(' ')+'</p>'
 if(full){
  const groups=new Map()
  for(const h of [...f.hits,...f.basic])groups.set(h.evidence,[...(groups.get(h.evidence)||[]),h.name])
  for(const [line,names] of groups)body+='<blockquote><b>'+esc(names.join(' / '))+'</b><br>'+esc(line)+'</blockquote>'
 }
 return body+'<small>只比对岗位摘要与简历用词。学历单列，年限、熟练度、必备条件和加分项需看原文。命中不代表胜任。</small></div>'
}

async function unlockCV(ev){
 ev.preventDefault()
 const seq=++unlockSeq
 const field=$('passcode'),btn=$('unlockBtn'),msg=$('unlockError')
 if(!window.crypto?.subtle){msg.textContent='请使用系统浏览器，通过 HTTPS 打开网站。';return}
 const pw=new TextEncoder().encode(field.value)
 field.value='';field.disabled=true;btn.disabled=true;btn.textContent='正在解锁…';msg.textContent=''
 try{
  const key0=await crypto.subtle.importKey('raw',pw,'PBKDF2',false,['deriveKey'])
  pw.fill(0)
  const res=await fetch('./cv/locked.bin',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
  if(!res.ok)throw Error()
  const data=new Uint8Array(await res.arrayBuffer())
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:data.slice(0,16),iterations:600000},key0,{name:'AES-GCM',length:256},false,['decrypt'])
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(16,28),additionalData:new TextEncoder().encode('wh-cv-v1')},key,data.slice(28))
  if(seq!==unlockSeq||!cvDialog.open)return
  const pack=JSON.parse(new TextDecoder().decode(bytes))
  if(pack.versions.length!==3)throw Error()
  cv={versions:pack.versions,index:0}
  fitMemo.clear();render();openCV()
  lockTimer=setTimeout(lockCV,10*60*1000)
 }catch(err){
  if(seq!==unlockSeq)return
  msg.textContent=err.name==='OperationError'?'密码错误，请重新输入。':'加载失败，请检查网络后重新尝试。'
  field.disabled=false;btn.disabled=false;btn.textContent='解锁三份简历';field.focus()
 }
}
function clearUrls(){cvUrls.forEach(u=>URL.revokeObjectURL(u));cvUrls=[]}
function lockCV(){
 ++unlockSeq;clearTimeout(lockTimer);clearUrls()
 cv={versions:[],index:0};fitMemo.clear()
 $('cvBody').replaceChildren()
 if(cvDialog.open)cvDialog.close()
 render()
}
cvDialog.addEventListener('close',()=>{if(!cvDialog.open)lockCV()})
window.addEventListener('pagehide',lockCV)
function selectCV(i){if(!activeCV())return;cv.index=i;render();openCV()}
function openCV(){
 const body=$('cvBody'),record=activeCV()
 clearUrls()
 if(!record){
  body.innerHTML='<form id="unlock"><h2>简历访问验证</h2><p>输入密码后可查看三份简历、保存 PDF 并对照岗位要求。关闭窗口或 10 分钟后自动锁定。</p><label for="passcode">访问密码</label><input id="passcode" type="password" autocomplete="off" placeholder="请输入密码" required><div role="alert" id="unlockError"></div><button class="primary" id="unlockBtn">解锁三份简历</button></form>'
  $('unlock').addEventListener('submit',unlockCV)
 }else{
  const j=mode===1?null:results.find(x=>x.id===cur)
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(record.pdf),c=>c.charCodeAt(0))],{type:'application/pdf'}))
  cvUrls.push(url)
  let html='<div class="cvversions">'+cvNames.map((name,i)=>'<button class="'+(i===cv.index?'active':'')+'" onclick="selectCV('+i+')">'+name+(j?'<small style="display:block;color:inherit">命中 '+fit(j,i).signal+' 项</small>':'')+'</button>').join('')+'</div>'
  html+='<h3>'+esc(record.name)+'</h3><div class="channels"><a class="primary" target="_blank" rel="noopener" href="'+url+'">查看 PDF ↗</a><a download="'+['智能座舱Android','车载地图与导航','AI应用开发与解决方案FDE'][cv.index]+'.pdf" href="'+url+'">保存 PDF</a></div>'
  html+='<div class="cvpaper"><img alt="简历预览，点击放大或还原" onclick="this.classList.toggle(&quot;zoom&quot;)" src="data:image/png;base64,'+record.preview+'"></div><small>点按简历可放大或还原，放大后可左右滑动。</small>'
  html+='<details><summary>阅读文字版</summary><div class="cvtext">'+esc(record.text)+'</div></details>'
  if(j)html+='<h3>'+esc(j.k+' · '+j.title)+'</h3><p>'+esc(j.skills+'　'+j.desc)+'</p>'+compare(j,true)
  body.innerHTML=html
 }
 if(!cvDialog.open)cvDialog.showModal()
 cvDialog.scrollTop=0
}
