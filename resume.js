// Match only the current browser's selected text. No network calls.
const cvKey='wh-private-cv-1'
let cv={versions:[],index:0}, cvUrls=[],fitMemo=new Map()
function validPack(o){
 if(!o||!Array.isArray(o.versions)||!o.versions.length||o.versions.length>6)throw Error()
 const versions=o.versions.map(v=>{
  if(typeof v.text!=='string'||!v.text.trim()||v.text.length>40000||typeof v.name!=='string')throw Error()
  if(v.pdf&&(!/^JVBERi0[A-Za-z0-9+/=]+$/.test(v.pdf)||v.pdf.length>2600000))throw Error()
  return {name:v.name.slice(0,85),text:v.text,pdf:v.pdf||''}
 })
 return {versions,index:Number.isInteger(o.index)&&versions[o.index]?o.index:0}
}
try{const raw=localStorage.getItem(cvKey);if(raw)cv=validPack(JSON.parse(raw))}catch{}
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
 if(!f)return '<div class="cvbox"><button class="link" onclick="openCV()">＋ 导入我的简历，与此岗位对照</button></div>'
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
function saveCV(){
 fitMemo.clear()
 try{
  localStorage.removeItem(cvKey)
  if(activeCV())localStorage.setItem(cvKey,JSON.stringify(cv))
 }catch{alert('浏览器空间不足，简历仅本次打开有效。')}
 render()
}
function selectCV(i){cv.index=i;saveCV();openCV()}
function clearCV(){
 if(!confirm('从这个浏览器移除全部简历和随附 PDF？投递记录会保留。'))return
 cv={versions:[],index:0};saveCV();openCV()
}
function openCV(){
 const dialog=$('cvDialog'),record=activeCV(),j=results.find(x=>x.id===cur)
 cvUrls.forEach(u=>URL.revokeObjectURL(u));cvUrls=[]
 let body='<p class="muted">简历仅保存在本机当前浏览器中，不会上传到 GitHub。请使用自己的设备，换设备需重新导入。</p>'
 if(record){
  body+='<div class="cvversions">'+cv.versions.map((v,i)=>'<button onclick="selectCV('+i+')" class="'+(i===cv.index?'active':'')+'">'+esc(v.name)+(j&&mode!==1?'<br><small style="color:inherit">命中 '+fit(j,i).signal+' 项 · 需核实 '+(fit(j,i).missing.length+fit(j,i).basic.length)+' 项</small>':'')+'</button>').join('')+'</div>'
  if(j&&mode!==1)body+='<h3>'+esc(j.k+' · '+j.title)+'</h3><p>'+esc(j.skills+'　'+j.desc)+'</p>'+compare(j,true)
  if(record.pdf){
   const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(record.pdf),x=>x.charCodeAt(0))],{type:'application/pdf'}))
   cvUrls.push(url)
   body+='<div class="channels"><a class="primary" target="_blank" rel="noopener" href="'+url+'">查看投递版 PDF ↗</a><a download="'+esc(record.name.replace(/[\\/:*?"<>|]/g,'_'))+'.pdf" href="'+url+'">保存 PDF</a></div>'
  }
  body+='<h3>简历全文</h3><div class="cvtext">'+esc(record.text)+'</div>'
 }
 body+='<details '+(record?'':'open')+'><summary>'+(record?'更新简历包或更换简历（覆盖原版本）':'导入简历')+'</summary><p>选择私人简历包（JSON）或纯文本（TXT），也可从 PDF 复制文字粘贴。导入后，点开任一岗位查看对照。</p><input type="file" id="cvFile" accept=".json,.txt,application/json,text/plain" onchange="importCV(this)"><textarea id="cvPaste" rows="6" placeholder="粘贴简历正文，可省略个人联系方式"></textarea><button class="primary" onclick="pasteCV()">使用这份文字</button></details>'
 if(record)body+='<button class="link" onclick="clearCV()">清除本机简历</button>'
 $('cvBody').innerHTML=body
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
function applyCV(o){
 try{const next=validPack(o);if(activeCV()&&!confirm('用新简历替换本机原有版本？'))return;cv=next;saveCV();openCV()}catch{alert('无法读取简历，请选择配套 JSON 文件或粘贴文字。')}
}
function pasteCV(){applyCV({versions:[{name:'我的简历',text:$('cvPaste').value.trim()}]})}
async function importCV(input){
 const file=input.files[0];if(!file)return
 if(file.size>3700000){alert('文件过大，请改为粘贴文字。');return}
 try{
  const t=(await file.text()).replace(/^\uFEFF/,'')
  if(/\.txt$/i.test(file.name))applyCV({versions:[{name:'我的简历',text:t}]})
  else applyCV(JSON.parse(t))
 }catch{alert('请导入 JSON 简历包或 TXT 文件。')}
}
$('cvDialog').addEventListener('close',()=>{$('cvBody').replaceChildren();cvUrls.forEach(x=>URL.revokeObjectURL(x));cvUrls=[]})
