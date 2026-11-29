
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const dayNames=['周日','周一','周二','周三','周四','周五','周六'];
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`, todayKey=()=>iso(new Date());
const DEFAULT_PRODUCTS=[
{name:'优色林清痘净颜精华',cat:'2%水杨酸+淡印活性',stock:2,role:'当前酸类主力',repurchase:'否',group:'acid',priority:1},
{name:'理肤泉三酸精华',cat:'复合酸',stock:1,role:'封存候补',repurchase:'否',group:'acid',priority:2},
{name:'理肤泉B5霜',cat:'修护',stock:1,role:'急救/保湿',repurchase:'可选',group:'repair'},
{name:'科颜萃B5精华',cat:'修护保湿',stock:1,role:'日常修护',repurchase:'可选',group:'repair'},
{name:'DR.WU焕肤抛光修护精粹乳',cat:'修护乳',stock:1,role:'日常保湿',repurchase:'否',group:'repair'},
{name:'DR.WU美白淡斑焕肤精粹水',cat:'提亮型精粹水',stock:1,role:'辅助提亮',repurchase:'否',group:'bright'},
{name:'DR.WU透光美白赋活面霜',cat:'提亮面霜',stock:1,role:'保湿+提亮',repurchase:'否',group:'bright'},
{name:'阿达帕林',cat:'维A类控痘',stock:1,role:'长期核心',repurchase:'是',group:'retinoid'},
{name:'12%烟酰胺+2%α熊果苷+1%传明酸精华',cat:'高浓度提亮',stock:1,role:'库存消耗',repurchase:'否',group:'bright'}
];
const SKIN_GROUPS={azelaic:'壬二酸',retinoid:'维A类（阿达帕林等）',acid:'去角质酸（AHA/BHA等）',benzoyl:'过氧化苯甲酰',bright:'提亮类',repair:'保湿修护',cleanser:'洁面',sunscreen:'防晒',other:'其他 / 未分类'};
const SKIN_DAYS=['周一','周二','周三','周四','周五','周六','周日'];
function inferSkinGroup(p){
 const t=[p.name,p.cat].join(' ');
 if(/壬二酸|azelaic/i.test(t))return 'azelaic';
 if(/阿达帕林|adapalene|维A酸|视黄醇|retinol|tretinoin|retinoid|维A类/i.test(t))return 'retinoid';
 if(/过氧化苯甲酰|benzoyl peroxide/i.test(t))return 'benzoyl';
 if(/水杨酸|果酸|三酸|复合酸|去角质|salicylic|glycolic|AHA|BHA/i.test(t))return 'acid';
 if(/防晒|sunscreen|SPF/i.test(t))return 'sunscreen';
 if(/洁面|洗面奶|cleanser/i.test(t))return 'cleanser';
 if(/提亮|淡斑|美白|烟酰胺|熊果苷|传明酸/i.test(t))return 'bright';
 if(/修护|保湿|B5|神经酰胺/i.test(t))return 'repair';
 return 'other';
}
function defaultSkinFrequency(g){return ({azelaic:2,retinoid:2,acid:1,benzoyl:1,bright:0,repair:7,cleanser:7,sunscreen:7,other:0})[g]??0}
function normalizeSkin(){
 if(!Array.isArray(state.products))state.products=[];
 state.skinSettings??={};state.skinSettings.maxNights??=3;state.skinSettings.pregnancyAvoidRetinoid??=false;
 state.products=state.products.filter(p=>p&&typeof p==='object');
 state.products.forEach((p,i)=>{
  const inferred=inferSkinGroup(p);
  if(!Object.prototype.hasOwnProperty.call(SKIN_GROUPS,p.group)||p.group==='other'&&p.skinConfigured!==true)p.group=inferred;
  if(p.enabled===undefined)p.enabled=p.group!=='other'&&p.group!=='bright';
  if(p.frequency===undefined)p.frequency=defaultSkinFrequency(p.group);
  if(p.priority===undefined)p.priority=p.group==='azelaic'?1:p.group==='retinoid'?2:p.group==='acid'?10:5;
  p.stock=Math.max(0,Number(p.stock)||0);
  p.frequency=Math.max(0,Math.min(7,Math.round(Number(p.frequency)||0)));
  p.priority=Math.max(1,Math.min(99,Math.round(Number(p.priority)||5)));
 });
}
function skinEligible(p){return p.stock>0&&p.enabled===true&&p.frequency>0&&!(state.skinSettings.pregnancyAvoidRetinoid&&p.group==='retinoid')}
function skinSorted(){normalizeSkin();return state.products.filter(skinEligible).sort((a,b)=>a.priority-b.priority)}
function skinSchedule(){
 const all=skinSorted(), slots=Array(7).fill(null);
 const aza=all.some(p=>p.group==='azelaic');
 const active=all.filter(p=>['azelaic','retinoid','acid','benzoyl','bright'].includes(p.group)&&(!aza||p.group!=='acid'||p.allowWithAzelaic===true));
 const cap=Math.max(0,Math.min(5,Number(state.skinSettings.maxNights)||0));
 const used=new Map();
 // Alternate products in rounds; choose nonadjacent nights first, never stack.
 const order=[0,3,5,1,4,2,6];
 for(let round=0;round<7&&slots.filter(Boolean).length<cap;round++){
  for(const p of active){
   if((used.get(p)||0)>=p.frequency||slots.filter(Boolean).length>=cap)continue;
   const open=order.find(i=>!slots[i]&&!slots[(i+6)%7]&&!slots[(i+1)%7]);
   const i=open===undefined?order.find(i=>!slots[i]):open;
   if(i===undefined)continue;
   slots[i]=p;used.set(p,(used.get(p)||0)+1);
  }
 }
 return {slots,all,active,used,aza};
}
function safeSkinText(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])}
function skinRoutine(day){
 const {slots,all}=skinSchedule(), m=state.mode, phase=healthPhase(), idx=SKIN_DAYS.indexOf(day), p=slots[idx];
 const repair=all.find(p=>p.group==='repair'),cleanser=all.find(p=>p.group==='cleanser');
 const base=(cleanser?cleanser.name:'温和洁面')+' → '+(repair?repair.name:'基础保湿（如有）');
 const recovery=m==='recovery'||m==='travel'||((m==='pms'||phase.key==='pre'||phase.key==='menstrual')&&p&&['acid','benzoyl','bright'].includes(p.group));
 if(recovery||!p)return ['纯修护',base,recovery?'按状态减量，不补用活性':'休息夜 · 白天防晒',null];
 const rule=p.group==='retinoid'?'干燥皮肤薄涂；备孕/怀孕避免使用':p.group==='azelaic'?'先低频薄涂；颈部刺激时暂停':p.group==='acid'?'仅单一去角质产品；不叠加其他活性':'仅使用一种计划活性；刺激时暂停';
 return [p.name,(cleanser?cleanser.name:'温和洁面')+' → '+p.name+' → '+(repair?repair.name:'基础保湿（如有）'),rule,p];
}
function modeAdjustedSkin(day){return skinRoutine(day)}
const EX={
'周一':['下肢力量','45–60 分钟','深蹲 + 臀桥 15 分钟'],
'周二':['快走 / 散步','30 分钟','饭后走 10 分钟'],
'周三':['上肢 + 核心','45–60 分钟','15 分钟简化训练'],
'周四':['恢复 / 步行','20–40 分钟','饭后走 10 分钟'],
'周五':['全身力量','45 分钟','15 分钟全身'],
'周六':['喜欢的运动','30–60 分钟','轻松走路'],
'周日':['休息','—','散步即可']
};
const MODES={
normal:{name:'普通模式',cls:'',title:'按正常节奏生活。',sub:'不追求满分，保持基本盘。'},
travel:{name:'出差模式',cls:'travel',title:'Travel Minimum',sub:'蛋白质早餐 · 饭后走路 · 15分钟训练 · 基础护肤 · 英语10分钟'},
pms:{name:'PMS 模式',cls:'pms',title:'PMS：降低摩擦，不降低照顾',sub:'允许食欲和能量波动；运动可降级，优先睡眠与规律进食。'},
recovery:{name:'恢复模式',cls:'recovery',title:'恢复模式：先把屏障和精力拉回来',sub:'护肤纯修护 · 运动只散步 · 睡眠优先 · 不补作业。'}
};
function load(){
 try{return JSON.parse(localStorage.getItem('jasmineOS'))||null}catch{return null}
}
let state=load()||{
 version:3, mode:'normal', products:DEFAULT_PRODUCTS, logs:{}, weeklyNotes:{},
 cycle:{lastPeriod:'',length:30}, settings:{bedTime:'00:00',reminderTime:'21:30'}
};
if(!state || typeof state!=='object' || Array.isArray(state))state={};
if(!Array.isArray(state.products))state.products=DEFAULT_PRODUCTS;
state.mode=Object.prototype.hasOwnProperty.call(MODES,state.mode)?state.mode:'normal';
state.logs=state.logs&&typeof state.logs==='object'?state.logs:{};
state.weeklyNotes=state.weeklyNotes&&typeof state.weeklyNotes==='object'?state.weeklyNotes:{};
state.cycle=state.cycle&&typeof state.cycle==='object'?state.cycle:{lastPeriod:'',length:30};
state.settings=state.settings&&typeof state.settings==='object'?state.settings:{bedTime:'00:00',reminderTime:'21:30'};
function save(){try{localStorage.setItem('jasmineOS',JSON.stringify(state))}catch(e){toast('本机存储不可用，请导出备份');}}
function log(){
 const k=todayKey();
 if(!state.logs[k]) state.logs[k]={
  skincare:false,diet:false,exercise:false,study:false,sleep:false,review:false,
  dietItems:{protein:false,veg:false,walk:false,sweets:false},emotionFood:'无',
  studyItems:{input:false,output:false},sleepHours:null,pms:[]
 };
 const l=state.logs[k];l.dietItems??={protein:false,veg:false,walk:false,sweets:false};l.studyItems??={input:false,output:false};if(!Array.isArray(l.pms))l.pms=[];
 return l;
}
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1800)}
function modeAdjustedExercise(day){
 const b=[...EX[day]];
 if(state.mode==='travel') return ['出差最低训练','15 分钟', '深蹲 + 臀桥 + 俯卧撑/墙推 + 平板'];
 if(state.mode==='pms') return [b[0]+'（可降级）',b[1],'散步 10–20 分钟也算完成'];
 if(state.mode==='recovery') return ['恢复活动','10–30 分钟','轻松散步即可'];
 const phase=healthPhase();
 if(phase.key==='pre' || phase.key==='menstrual') return [b[0]+'（按体感）',b[1],'不适时散步、拉伸或休息'];
 return b;
}
function renderHeader(){
 const d=new Date();$('#dateLabel').textContent=`${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 · ${dayNames[d.getDay()]}`;
 $('#modeButton').textContent=MODES[state.mode].name;
}
function renderMode(){
 const m=MODES[state.mode];
 $('#modeBanner').innerHTML=state.mode==='normal'?'':`<div class="banner ${m.cls}"><strong>${m.title}</strong><div class="sub">${m.sub}</div></div>`;
 $('#heroSub').textContent=m.sub;
 $$('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===state.mode));
}
function renderToday(){
 const l=log(), tasks=[
 ['skincare','护肤','完成今晚计划；不叠加互斥活性'],
 ['diet','饮食','蛋白质 + 蔬菜 + 饭后走路'],
 ['exercise','运动','正式版或最低版本'],
 ['study','英语','输入或输出至少 10 分钟'],
 ['sleep','睡眠','给自己 ≥ 7 小时睡眠机会'],
 ['review','30秒复盘','今天有一件事做得不错就够了']
 ];
 const box=$('#coreTasks');box.innerHTML='';
 tasks.forEach(([k,t,s])=>{const e=document.createElement('label');e.className='task';e.innerHTML=`<input type=checkbox data-core="${k}" ${l[k]?'checked':''}><div class=task-main><div class=title>${t}</div><div class=sub>${s}</div></div>`;box.appendChild(e)});
 $$('[data-core]').forEach(i=>i.onchange=()=>{l[i.dataset.core]=i.checked;save();renderToday()});
 const done=tasks.filter(([k])=>l[k]).length,pct=Math.round(done/tasks.length*100);
 $('#doneCount').textContent=`${done} / ${tasks.length}`;$('#ringText').textContent=pct+'%';$('#ring').style.background=`conic-gradient(var(--sage) ${pct}%,#E7E3DD ${pct}%)`;
 const day=dayNames[new Date().getDay()], s=modeAdjustedSkin(day);
 $('#tonightSkin').innerHTML=`<h3>${day} · ${safeSkinText(s[0])}</h3><p>${safeSkinText(s[1])}</p><span class=badge>${safeSkinText(s[2])}</span>`;
 const e=modeAdjustedExercise(day);$('#todayExercise').innerHTML=`<h3>${e[0]}</h3><p>${e[1]}</p><span class=badge>最低版：${e[2]}</span>`;
 renderMetrics(7,'#weekMetrics');
}
function renderMetrics(days,target){
 const keys=[['skincare','护肤'],['diet','饮食'],['exercise','运动'],['study','英语']];
 const today=new Date(), rows=Object.entries(state.logs).filter(([d])=>{const diff=(today-new Date(d))/86400000;return diff>=0&&diff<days});
 const el=$(target);el.innerHTML='';
 keys.forEach(([k,name])=>{const p=rows.length?Math.round(rows.filter(([,v])=>v[k]).length/rows.length*100):0;el.insertAdjacentHTML('beforeend',`<div class="metric card"><span>${name}</span><strong>${p}%</strong></div>`)});
}
function renderSkin(){
 normalizeSkin();
 const day=dayNames[new Date().getDay()], box=$('#skinWeek'), plan=skinSchedule();
 box.innerHTML='';
 const sun=plan.all.find(p=>p.group==='sunscreen');
 $('#skinPlanSummary').textContent='晨间：温和洁面 / 保湿 / '+(sun?sun.name:'广谱防晒 SPF30+（如有）')+'。晚间最多 '+state.skinSettings.maxNights+' 个活性夜；计划为保守上限，按耐受调整。';
 SKIN_DAYS.forEach(d=>{
  const a=modeAdjustedSkin(d);
  box.insertAdjacentHTML('beforeend',`<div class="row ${d===day?'today':''}"><div style="width:46px;font-weight:800">${d}</div><div><div class="title">${safeSkinText(a[0])}</div><div class="sub">${safeSkinText(a[1])}</div><span class="badge">${safeSkinText(a[2])}</span></div></div>`);
 });
 const notes=plan.all.filter(p=>['azelaic','retinoid','acid','benzoyl','bright'].includes(p.group)).map(p=>p.name+'：'+(SKIN_DAYS.filter(d=>modeAdjustedSkin(d)[3]===p).length)+' / '+p.frequency+'次');
 $('#skinPlanCounts').textContent=(notes.length?notes.join('；'):'目前没有启用的活性产品。')+(plan.aza?' 壬二酸启用时，默认不安排去角质酸；如确有需要，可在产品编辑中手动允许分日使用。':'');
 $('#skinMaxNights').value=state.skinSettings.maxNights;
 $('#skinPregnancy').checked=!!state.skinSettings.pregnancyAvoidRetinoid;
 $('#inventoryNotice').textContent='产品库实时生成周计划：库存为0或暂停使用的产品不会被安排。新产品请确认分类、频率和优先级；频率为上限而非强制任务。';
 const pbox=$('#productList'), empty=$('#skinEmptyList');pbox.replaceChildren();empty.replaceChildren();
 const list=state.products.map((p,i)=>({p,i}));
 function draw({p,i},target){
  const card=document.createElement('div');card.className='product';
  const head=document.createElement('div');head.className='product-head';
  const info=document.createElement('div'),name=document.createElement('div'),meta=document.createElement('small');
  name.className='title';name.textContent=p.name||'未命名产品';meta.textContent=(SKIN_GROUPS[p.group]||'其他')+' · '+(p.role||'未设置');info.append(name,meta);head.append(info);
  const stock=document.createElement('div');stock.className='stock';
  const make=(label,fn,cls='secondary')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=fn;return b};
  const n=document.createElement('strong');n.textContent=p.stock.toFixed(1);
  function adjust(delta){p.stock=Math.max(0,p.stock+delta);save();renderAll();if(!p.stock)toast('已归入空瓶档案')}
  stock.append(make('−',()=>adjust(-.5)),n,make('＋',()=>adjust(.5)));head.append(stock);card.append(head);
  const status=document.createElement('p');status.className='sub';status.textContent=(p.stock===0?'空瓶':p.enabled?'启用':'暂停')+' · '+p.frequency+'次/周上限 · 优先级 '+p.priority+' · 回购：'+(p.repurchase||'待决定')+(p.skinNotes?' · '+p.skinNotes:'');card.append(status);
  const actions=document.createElement('div');actions.className='mode-grid';
  actions.append(make('编辑',()=>openSkinEditor(i)),make(p.enabled?'暂停使用':'启用使用',()=>{p.enabled=!p.enabled;save();renderAll()}),make('删除',()=>{if(confirm('删除此产品？历史每日记录不会被删除。')){state.products.splice(i,1);save();renderAll()}},'ghost'));
  card.append(actions);target.append(card);
 }
 for(const item of list.filter(x=>x.p.stock>0))draw(item,pbox);
 for(const item of list.filter(x=>x.p.stock===0))draw(item,empty);
 if(!pbox.children.length)pbox.textContent='暂无在库产品。';
 if(!empty.children.length)empty.textContent='暂无空瓶。';
 $('#skinRepurchase').textContent=list.filter(x=>x.p.stock===0&&x.p.repurchase==='是').map(x=>x.p.name).join('、')||'暂无待回购产品。';
}
let skinEditIndex=null;
function openSkinEditor(i=null){
 normalizeSkin();skinEditIndex=i;const p=i===null?{}:state.products[i];
 $('#productForm h3').textContent=i===null?'添加产品':'编辑产品';
 $('#pName').value=p.name||'';$('#pCategory').value=p.cat||'';$('#pStock').value=p.stock??1;$('#pRole').value=p.role||'';
 $('#pRepurchase').value=p.repurchase||'待决定';$('#pGroup').value=p.group||'other';$('#pFrequency').value=p.frequency??0;$('#pPriority').value=p.priority??5;$('#pEnabled').checked=p.enabled??true;$('#pAllowAcid').checked=!!p.allowWithAzelaic;$('#pSkinNotes').value=p.skinNotes||'';
 $('#productDialog').showModal();
}
function installSkinControls(){
 $('#skinPlanPane').insertAdjacentHTML('afterbegin','<div class="card soft"><h3>动态护肤计划</h3><p id="skinPlanSummary"></p><p id="skinPlanCounts" class="smalltext muted"></p><label>每周活性夜上限<select id="skinMaxNights"><option value="0">0 · 纯修护</option><option value="1">1</option><option value="2">2</option><option value="3">3 · 默认</option><option value="4">4</option><option value="5">5</option></select></label><label class="checkline"><input type="checkbox" id="skinPregnancy">备孕 / 怀孕：从计划排除维A类</label><p class="muted smalltext">不自动增加剂量或频率；初次使用活性成分从低频开始。经前敏感时优先修护；药物方案遵医嘱。</p></div>');
 $('#addProduct').insertAdjacentHTML('afterend','<details class="card" style="margin-top:14px"><summary>空瓶档案</summary><div id="skinEmptyList" class="stack" style="margin-top:12px"></div></details><div class="card soft"><h3>待回购清单</h3><p id="skinRepurchase"></p></div>');
 $('#pCategory').parentElement.insertAdjacentHTML('afterend','<label>成分分类<select id="pGroup">'+Object.entries(SKIN_GROUPS).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><button id="pInfer" type="button" class="secondary full">根据名称识别分类</button><div class="mode-grid"><label>每周使用上限<input id="pFrequency" type="number" min="0" max="7" step="1"></label><label>优先级（1最高）<input id="pPriority" type="number" min="1" max="99" step="1"></label></div><label class="checkline"><input id="pEnabled" type="checkbox">加入计划</label><label class="checkline"><input id="pAllowAcid" type="checkbox">去角质酸：允许与壬二酸分日使用（耐受后再选）</label><label>耐受度 / 使用效果<textarea id="pSkinNotes" rows="2" placeholder="浓度、刺激、效果等"></textarea></label>');
 $('#pInfer').onclick=()=>{const g=inferSkinGroup({name:$('#pName').value,cat:$('#pCategory').value});$('#pGroup').value=g;$('#pFrequency').value=defaultSkinFrequency(g);$('#pPriority').value=g==='azelaic'?1:g==='retinoid'?2:5};
 $('#pGroup').onchange=()=>{$('#pFrequency').value=defaultSkinFrequency($('#pGroup').value)};
 $('#skinMaxNights').onchange=()=>{state.skinSettings.maxNights=Number($('#skinMaxNights').value);save();renderAll()};
 $('#skinPregnancy').onchange=()=>{state.skinSettings.pregnancyAvoidRetinoid=$('#skinPregnancy').checked;save();renderAll()};
 $('#skinRulesPane').innerHTML='<div class="card"><h3>动态互斥规则</h3><p>每晚最多一种活性；不叠加维A类、去角质酸、壬二酸或过氧化苯甲酰。默认最多3个活性夜，不强行达到产品频率上限。</p><p>壬二酸优先于去角质酸；后者默认暂停排程，可手动允许分日使用。备孕及怀孕避免维A类，其他成分按医生建议。</p><p>经前 / 经期时自动跳过去角质酸、过氧化苯甲酰和提亮活性夜；刺激或脱皮时手动切换恢复模式。颈部避免强刺激、刮痧和揉搓。每日防晒。</p><p class="muted">计划是生活管理建议，不代替皮肤科治疗；产品是否兼容还取决于实际配方、浓度和耐受度。</p></div>';
}
function renderDiet(){
 const l=log(),items=[['protein','每餐优先蛋白质'],['veg','至少两餐有蔬菜/纤维'],['walk','至少一次饭后走 10–15 分钟'],['sweets','甜食尽量不空腹单独吃']];
 const b=$('#dietItems');b.innerHTML='';items.forEach(([k,t])=>b.insertAdjacentHTML('beforeend',`<label class=checkline><input type=checkbox data-diet="${k}" ${l.dietItems[k]?'checked':''}><span>${t}</span></label>`));
 $$('[data-diet]').forEach(i=>i.onchange=()=>{l.dietItems[i.dataset.diet]=i.checked;l.diet=Object.values(l.dietItems).filter(Boolean).length>=3;save();renderToday()});
 const vals=['无','轻微','明显'];$('#emotionFoodChips').innerHTML=vals.map(v=>`<button class="chip ${l.emotionFood===v?'active':''}" data-emotion="${v}">${v}</button>`).join('');
 $$('[data-emotion]').forEach(b=>b.onclick=()=>{l.emotionFood=b.dataset.emotion;save();renderDiet()});
}
function renderExercise(){
 const day=dayNames[new Date().getDay()], e=modeAdjustedExercise(day), l=log();
 $('#exerciseCard').innerHTML=`<div class=eyebrow>${day}</div><h2>${e[0]}</h2><p>${e[1]}</p><button id=fullExercise class="primary full">${l.exercise?'已完成 ✓':'完成正式版'}</button>`;
 $('#minimumExercise').textContent=e[2];
 $('#fullExercise').onclick=()=>{l.exercise=!l.exercise;save();renderAll()};
 $('#minExerciseDone').textContent=l.exercise?'已完成 ✓':'完成最低版本';
 $('#minExerciseDone').onclick=()=>{l.exercise=true;save();renderAll();toast('最低版本也算完成')};
}
function renderStudy(){
 const l=log();$$('.study-btn').forEach(b=>{const k=b.dataset.study;b.textContent=l.studyItems[k]?'已完成 ✓':'标记完成';b.classList.toggle('primary',l.studyItems[k]);b.onclick=()=>{l.studyItems[k]=!l.studyItems[k];l.study=Object.values(l.studyItems).some(Boolean);save();renderAll()}});
}
function renderCycle(){
 $('#lastPeriodDate').value=state.cycle.lastPeriod||'';$('#cycleLength').value=state.cycle.length||30;
 const l=log(),vals=['无','食欲↑','水肿','情绪波动','疲劳','痛经'];
 $('#pmsChips').innerHTML=vals.map(v=>`<button class="chip ${l.pms.includes(v)?'active':''}" data-pms="${v}">${v}</button>`).join('');
 $$('[data-pms]').forEach(b=>b.onclick=()=>{const v=b.dataset.pms;l.pms=l.pms.includes(v)?l.pms.filter(x=>x!==v):[...l.pms,v];save();renderCycle()});
 if(state.cycle.lastPeriod){
   const last=new Date(state.cycle.lastPeriod),len=Number(state.cycle.length||30),next=new Date(last);next.setDate(last.getDate()+len);
   const diff=Math.ceil((next-new Date(todayKey()))/86400000);
   $('#cycleEstimateTitle').textContent='粗略周期提示';
   $('#cycleEstimateText').textContent=diff>=0?`按 ${len} 天周期估算，距离下一次月经约 ${diff} 天。`:`估算日期已过 ${Math.abs(diff)} 天；如果周期持续明显延迟，可记录后再评估。`;
 }
}
function renderSleep(){
 const l=log();$('#sleepHours').value=l.sleepHours??'';$('#bedTime').value=state.settings.bedTime||'00:00';
}
function renderReview(){renderMetrics(30,'#monthMetrics');const ws=weekStartKey();$('#weeklyNote').value=state.weeklyNotes[ws]||''}
function weekStartKey(){const d=new Date(),x=d.getDay()===0?6:d.getDay()-1;d.setDate(d.getDate()-x);return iso(d)}
function renderSettings(){
 $('#reminderTime').value=state.settings.reminderTime||'21:30';$$('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===state.mode));
}
function renderAll(){ensureHealth();normalizeSkin();renderHeader();renderMode();renderToday();renderSkin();renderDiet();renderExercise();renderStudy();renderCycle();renderSleep();renderReview();renderSettings();renderHealth()}

// Cycle-aware health: all entries remain in the existing local backup.
function ensureHealth(){
 state.health??={};state.health.entries??={};state.health.goal??={};state.health.periods??=[];state.health.medical??={};
 state.cycle??={lastPeriod:'',length:30};state.logs??={};
}
const dateIndex=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?Date.parse(s+'T00:00:00Z')/86400000:NaN;
function healthPhase(){
 const last=state.cycle?.lastPeriod, len=Number(state.cycle?.length||30), d=dateIndex(todayKey())-dateIndex(last)+1;
 const unknown={key:'unknown',name:'周期待记录',day:null,remaining:null,advice:'记录最近一次月经第一天；饮食和运动先保持正常。'};
 if(!Number.isFinite(d)||d<1||d>len)return unknown;
 const remaining=len-d+1, bleed=Number(state.cycle?.bleedDays||5), ov=len-14;
 if(d<=bleed)return {key:'menstrual',name:'月经期（估计）',day:d,remaining,advice:'正常进食，按疼痛和精力调整活动；热敷或休息，不强求减重。'};
 if(remaining<=7)return {key:'pre',name:'经前7天（估计）',day:d,remaining,advice:'减少高盐加工食品，正常饮水、保证睡眠；体重上涨可能是水分，不追加节食。'};
 if(d<ov-1)return {key:'follicular',name:'卵泡期（估计）',day:d,remaining,advice:'按体感规律力量训练、饭后散步；可记录经后体重基准。'};
 if(d<=ov+1)return {key:'ovulation',name:'排卵期（估计）',day:d,remaining,advice:'均衡饮食，保持训练节奏；日期估算不能确认排卵。'};
 return {key:'luteal',name:'黄体期（估计）',day:d,remaining,advice:'规律进食、少盐、充足睡眠；食欲或疲劳增加时灵活调整。'};
}
function installHealth(){
 ensureHealth();
 $('#cycle .section-head span').textContent='健康管理 · 周期感知';
 $('#saveCycle').insertAdjacentHTML('beforebegin','<label>通常经期持续（天，仅用于估算）<input id="healthBleed" type="number" min="2" max="10" value="5"></label>');
 $('#cycle').insertAdjacentHTML('beforeend',`<div class="card">
 <div class="eyebrow">HEALTH & BODY</div><h3>生活化减脂 · 长期目标</h3>
 <p class="muted smalltext">目标可选，不设强制截止日期；优先维持规律月经、精力及身体舒适度。</p>
 <div class="mode-grid"><label>目标下限（斤）<input id="healthGoalMin" type="number" min="60" max="500" step="0.1" placeholder="选填"></label><label>目标上限（斤）<input id="healthGoalMax" type="number" min="60" max="500" step="0.1" placeholder="选填"></label></div>
 <button id="healthSaveGoal" class="secondary full">保存目标 / 清空目标</button>
 <div id="healthStats" style="margin-top:12px"></div>
 </div>
 <div class="card"><h3>每日健康记录</h3><p class="muted smalltext">可按实际日期补记；称重可选，症状按体感记录。</p>
 <label>日期<input id="healthDate" type="date"></label>
 <div class="mode-grid"><label>晨起体重（斤）<input id="healthWeight" type="number" min="60" max="500" step="0.1" placeholder="选填"></label><label>腰围（cm）<input id="healthWaist" type="number" min="35" max="200" step="0.1" placeholder="选填"></label></div>
 <label>脸部 / 眼皮水肿<select id="healthEdema"><option value="">未记录</option><option value="0">无</option><option value="1">轻微</option><option value="2">明显</option><option value="3">严重</option></select></label>
 <label>下颌 / 颈部痘痘<select id="healthAcne"><option value="">未记录</option><option value="0">无</option><option value="1">白头 / 少量</option><option value="2">红肿 / 深层硬痛</option><option value="3">多发 / 持续疼痛</option></select></label>
 <label>痛经 / 疼痛（0–10）<input id="healthPain" type="number" min="0" max="10" step="1" placeholder="选填"></label>
 <label>身体状态 / 理疗 / 饮食备注<textarea id="healthNote" rows="2" placeholder="选填"></textarea></label>
 <button id="healthSaveDay" class="primary full">保存健康记录</button></div>
 <div class="card"><h3>体重与症状趋势</h3><div id="healthTrend"></div><p class="muted smalltext">七日均值按有记录的日期计算；经后基准用已记录月经开始后的第6–10天，至少一次称重即可显示样本数。优先比较相近周期阶段，不把短期波动当作脂肪变化。</p><div id="healthHistory" class="stack"></div></div>
 <div class="card soft"><h3>生活方式基本盘</h3><p>正常吃饭：½ 蔬菜 + ¼ 蛋白质 + ¼ 主食；优先全谷、少盐加工食物，饭后散步 10–15 分钟。按耐受每周力量训练 2–3 次、有氧累计约150分钟；睡眠7–9小时。</p><p>颈部有炎性痘痘时避免刮痧、强按摩或直接艾灸。护肤持续、温和；刺激时暂停活性。不要自行服用利尿剂。</p></div>
 <div class="card"><h3>健康复查 · 私人档案</h3><p class="muted smalltext">仅本机保存；由医生确定检查及解释结果。经后仍肿、尿量减少需就医；突发呼吸困难、唇舌肿胀需急诊。</p>
 <label>复查日期<input id="healthExamDate" type="date"></label><label>报告摘要及医生建议<textarea id="healthExamNotes" rows="5" placeholder="例如空腹血糖、HbA1c、血脂、尿常规、肾功能、电解质、甲状腺功能；按报告原单位填写"></textarea></label>
 <button id="healthSaveExam" class="secondary full">保存复查档案</button><div id="healthExamHistory" class="stack" style="margin-top:12px"></div></div>
 <div class="note">记录只存在此浏览器。导出 JSON 可备份全部模块，请妥善保管。不要将包含健康记录的备份上传公开仓库。</div>`);
 $('#today #modeBanner').insertAdjacentHTML('afterend','<div class="card soft"><div class="section-head" style="margin:0 0 8px"><h3>周期 · 健康</h3><button class="link" data-goto="cycle">查看 / 记录</button></div><p id="healthToday" style="margin:0"></p></div>');
 $('#diet .section-head').insertAdjacentHTML('afterend','<div class="card soft"><h3>今日周期饮食建议</h3><p id="healthDietAdvice"></p><button class="link" data-goto="cycle">健康目标与记录</button></div>');
 $('.bottom-nav').insertAdjacentHTML('beforeend','<button class="nav" data-target="cycle" style="padding-left:5px;padding-right:5px">健康</button>');
 $('.bottom-nav').style.flexWrap='wrap';
 $('#settings .section-head').insertAdjacentHTML('afterend','<div class="card"><h3>更多记录</h3><div class="mode-grid"><button class="secondary" id="openSleep">睡眠</button><button class="secondary" id="openReview">周/月复盘</button></div></div>');
 function openExtra(id){$$('.nav').forEach(x=>x.classList.toggle('active',x.dataset.target==='settings'));$$('.screen').forEach(x=>x.classList.toggle('active',x.id===id));scrollTo({top:0,behavior:'smooth'})}
 $('#openSleep').onclick=()=>openExtra('sleep');$('#openReview').onclick=()=>openExtra('review');
 $('#healthDate').value=todayKey();$('#healthDate').max=todayKey();$('#healthExamDate').max=todayKey();
 $('#healthDate').onchange=renderHealthEntry;
 $('#healthSaveGoal').onclick=()=>{
 const a=$('#healthGoalMin'),b=$('#healthGoalMax');
 if(!a.value&&!b.value){state.health.goal={};}else if(!a.value||!b.value||!a.checkValidity()||!b.checkValidity()||+a.value>+b.value)return toast('请填写有效的目标范围');
 else state.health.goal={min:+a.value,max:+b.value};
 save();renderHealth();toast('目标已保存');
 };
 $('#healthSaveDay').onclick=()=>{
 const date=$('#healthDate').value;
 if(!date||date>todayKey()||!$('#healthDate').checkValidity())return toast('请选择有效日期');
 for(const id of ['healthWeight','healthWaist','healthPain'])if(!$('#'+id).checkValidity())return toast('请检查数值范围');
 const val=id=>$('#'+id).value===''?null:Number($('#'+id).value);
 const row={weight:val('healthWeight'),waist:val('healthWaist'),edema:val('healthEdema'),acne:val('healthAcne'),pain:val('healthPain'),note:$('#healthNote').value.trim()};
 if(Object.values(row).every(x=>x===null||x===''))delete state.health.entries[date];else state.health.entries[date]=row;
 save();renderHealth();toast('健康记录已保存');
 };
 $('#healthSaveExam').onclick=()=>{
 const date=$('#healthExamDate').value;
 if(!date||date>todayKey())return toast('请选择有效复查日期');
 const note=$('#healthExamNotes').value.trim();if(note)state.health.medical[date]=note;else delete state.health.medical[date];
 save();renderHealth();toast('复查档案已保存');
 };
 $('#healthExamDate').onchange=()=>{$('#healthExamNotes').value=state.health.medical[$('#healthExamDate').value]||''};
 const match=location.hash.match(/^#health-goal=(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/);
 if(match){const a=+match[1],b=+match[2];if(a>=60&&b<=500&&a<=b&&!state.health.goal.min){state.health.goal={min:a,max:b};save()}history.replaceState(null,'',location.pathname+location.search+'#health')}
}
function renderHealthEntry(){
 const e=state.health.entries[$('#healthDate').value]||{};
 for(const [id,k] of [['healthWeight','weight'],['healthWaist','waist'],['healthEdema','edema'],['healthAcne','acne'],['healthPain','pain'],['healthNote','note']])$('#'+id).value=e[k]??'';
}
function renderHealth(){
 const p=healthPhase(), goal=state.health.goal;
 $('#healthBleed').value=state.cycle.bleedDays||5;
 $('#cycleEstimateTitle').textContent=p.name;
 $('#cycleEstimateText').textContent=(p.day?'周期第 '+p.day+' 天 · 预计距下次月经 '+p.remaining+' 天。':'')+p.advice+' 此估算不用于避孕或诊断。';
 $('#healthToday').textContent=p.name+' · '+p.advice;
 $('#healthDietAdvice').textContent=p.advice;
 $('#healthGoalMin').value=goal.min??'';$('#healthGoalMax').value=goal.max??'';
 renderHealthEntry();
 const rows=Object.entries(state.health.entries).sort(([a],[b])=>a.localeCompare(b)), weights=rows.filter(([,e])=>typeof e.weight==='number'&&Number.isFinite(e.weight));
 const recent=weights.filter(([d])=>{const gap=dateIndex(todayKey())-dateIndex(d);return gap>=0&&gap<=6});
 const mean=xs=>xs.length?(xs.reduce((sum,[,e])=>sum+e.weight,0)/xs.length).toFixed(1)+' 斤（'+xs.length+'次）':'暂无记录';
 const periods=[...new Set([...state.health.periods,state.cycle.lastPeriod].filter(Boolean))].sort();
 const baselines=periods.map(d=>[d,weights.filter(([x])=>{const n=dateIndex(x)-dateIndex(d);return n>=5&&n<=9})]).filter(([,xs])=>xs.length).slice(-3);
 $('#healthStats').textContent=(goal.min?'目标范围 '+goal.min+'–'+goal.max+' 斤；':'未设目标；')+'近7日平均：'+mean(recent);
 const trend=$('#healthTrend');trend.replaceChildren();
 const txt=document.createElement('p');txt.textContent='经后基准：'+(baselines.length?baselines.map(([d,x])=>d+'：'+mean(x)).join('；'):'记录月经及经后体重后显示');trend.append(txt);
 const samples=weights.slice(-30);
 if(samples.length>1){
 const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 320 115');svg.setAttribute('width','100%');svg.setAttribute('role','img');svg.setAttribute('aria-label','最近体重记录折线');
 const vals=samples.map(([,e])=>e.weight), lo=Math.min(...vals)-.5,hi=Math.max(...vals)+.5, x0=dateIndex(samples[0][0]),span=Math.max(1,dateIndex(samples.at(-1)[0])-x0);
 const xy=([d,e])=>[15+(dateIndex(d)-x0)/span*290,95-(e.weight-lo)/(hi-lo)*75];
 const line=document.createElementNS(ns,'polyline');line.setAttribute('points',samples.map(a=>xy(a).join(',')).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke','#758F7C');line.setAttribute('stroke-width','2');svg.append(line);
 for(const a of samples){const c=document.createElementNS(ns,'circle'),[x,y]=xy(a);c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r','2.5');c.setAttribute('fill','#758F7C');svg.append(c)}
 trend.append(svg);
 }
 const historyBox=$('#healthHistory');historyBox.replaceChildren();
 const names=['无','轻微','明显','严重'], acne=['无','白头/少量','红肿/硬痛','多发/持续疼痛'];
 for(const [d,e] of rows.slice(-14).reverse()){
 const b=document.createElement('button');b.className='secondary full';b.style.textAlign='left';b.textContent=[d,e.weight!=null?e.weight+'斤':null,e.waist!=null?'腰围 '+e.waist+'cm':null,e.edema!=null?'水肿 '+names[e.edema]:null,e.acne!=null?'痘痘 '+acne[e.acne]:null,e.pain!=null?'疼痛 '+e.pain+'/10':null].filter(Boolean).join(' · ');b.onclick=()=>{$('#healthDate').value=d;renderHealthEntry();$('#healthDate').scrollIntoView({behavior:'smooth',block:'center'})};historyBox.append(b);
 }
 if(!rows.length)historyBox.textContent='暂无健康记录。';
 const med=$('#healthExamHistory');med.replaceChildren();for(const d of Object.keys(state.health.medical).sort().reverse()){
 const b=document.createElement('button');b.className='secondary full';b.textContent=d+' · 查看 / 编辑复查';b.onclick=()=>{$('#healthExamDate').value=d;$('#healthExamNotes').value=state.health.medical[d]};med.append(b);
 }
}
function navigate(target){
 const screen=document.getElementById(target);if(!screen)return;
 $$('.nav').forEach(b=>b.classList.toggle('active',b.dataset.target===target));
 $$('.screen').forEach(x=>x.classList.toggle('active',x===screen));
 window.scrollTo({top:0,behavior:'smooth'});
}
document.addEventListener('click',e=>{
 const nav=e.target.closest('.nav[data-target]');if(nav){navigate(nav.dataset.target);return}
 const go=e.target.closest('[data-goto]');if(go)navigate(go.dataset.goto);
});
installHealth();
installSkinControls();
$$('[data-skin-tab]').forEach(b=>b.onclick=()=>{$$('[data-skin-tab]').forEach(x=>x.classList.remove('active'));b.classList.add('active');['plan','inventory','rules'].forEach(t=>$(`#skin${t[0].toUpperCase()+t.slice(1)}Pane`).classList.toggle('hidden',b.dataset.skinTab!==t))});
$('#modeButton').onclick=()=>$('#modeDialog').showModal();$('#closeMode').onclick=()=>$('#modeDialog').close();
$$('[data-dialog-mode]').forEach(b=>b.onclick=()=>{state.mode=b.dataset.dialogMode;save();$('#modeDialog').close();renderAll()});
$$('[data-mode]').forEach(b=>b.onclick=()=>{state.mode=b.dataset.mode;save();renderAll();toast(`已切换：${MODES[state.mode].name}`)});
$('#saveCycle').onclick=()=>{ensureHealth();const date=$('#lastPeriodDate').value,len=$('#cycleLength'),bleed=$('#healthBleed');if((date&&date>todayKey())||!len.checkValidity()||!bleed.checkValidity())return toast('请检查周期日期及天数');state.health.periods=[...new Set([...state.health.periods,state.cycle.lastPeriod,date].filter(Boolean))].sort();state.cycle.lastPeriod=date;state.cycle.length=Number(len.value||30);state.cycle.bleedDays=Number(bleed.value||5);save();renderAll();toast('周期设置已保存')};
$('#saveSleep').onclick=()=>{const l=log();l.sleepHours=Number($('#sleepHours').value||0)||null;l.sleep=(l.sleepHours||0)>=7;state.settings.bedTime=$('#bedTime').value;save();renderAll();toast('睡眠已保存')};
$('#saveWeekly').onclick=()=>{state.weeklyNotes[weekStartKey()]=$('#weeklyNote').value;save();toast('本周复盘已保存')};
$('#addProduct').onclick=()=>openSkinEditor();$('#cancelProduct').onclick=()=>$('#productDialog').close();
$('#productForm').onsubmit=e=>{
 e.preventDefault();if(!e.target.reportValidity())return;
 const name=$('#pName').value.trim();if(!name)return toast('请填写产品名');
 let group=$('#pGroup').value, frequency=Number($('#pFrequency').value), priority=Number($('#pPriority').value);
 if(group==='other'){const guessed=inferSkinGroup({name,cat:$('#pCategory').value});if(guessed!=='other'){group=guessed;frequency=defaultSkinFrequency(group);if(group==='azelaic')priority=1}}
 const p={name,cat:$('#pCategory').value.trim()||'未分类',stock:Number($('#pStock').value||0),role:$('#pRole').value.trim()||'库存',repurchase:$('#pRepurchase').value,group,frequency,priority,enabled:$('#pEnabled').checked,allowWithAzelaic:$('#pAllowAcid').checked,skinNotes:$('#pSkinNotes').value.trim(),skinConfigured:true};
 if(skinEditIndex===null)state.products.push(p);else state.products[skinEditIndex]={...state.products[skinEditIndex],...p};
 save();$('#productDialog').close();renderAll();toast('产品已保存，计划已更新');
};
$('#enableNotifications').onclick=async()=>{if(!('Notification'in window))return toast('当前浏览器不支持通知');const p=await Notification.requestPermission();toast(p==='granted'?'已允许通知':'未获得通知权限')};
$('#reminderTime').onchange=()=>{state.settings.reminderTime=$('#reminderTime').value;save()};
setInterval(()=>{if(!('Notification' in window)||Notification.permission!=='granted')return;const d=new Date(),t=state.settings.reminderTime;if(!t)return;const now=`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;const key=`notify-${todayKey()}-${t}`;if(now===t&&!sessionStorage.getItem(key)){new Notification('Jasmine OS',{body:'30秒回顾：护肤、运动、英语、睡眠准备。'});sessionStorage.setItem(key,'1')}},30000);
$('#exportData').onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`Jasmine_OS_backup_${todayKey()}.json`;a.click();URL.revokeObjectURL(a.href)};
$('#importData').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{state=JSON.parse(r.result);save();renderAll();toast('备份已导入')}catch{alert('备份文件无法读取')}};r.readAsText(f)};
if('serviceWorker'in navigator&&!/\/repair-\d+\.html$/.test(location.pathname))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
renderAll();

if(location.hash==='#health')navigate('cycle');
var bootLabel=document.getElementById('buildStatus');if(bootLabel)bootLabel.textContent='v4.3 · 已加载';
