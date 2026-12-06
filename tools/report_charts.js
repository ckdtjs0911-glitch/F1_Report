const rows = REPORT_ROWS;
const sessionNames = [...new Set([...(document.body.dataset.sessionView ? [document.body.dataset.sessionLabel] : ['프랙티스 1','프랙티스 2','프랙티스 3','퀄리파잉','레이스']),...rows.map(r=>r.session)])];
const tablist = document.getElementById('session-tabs');
const driverSelect = document.getElementById('chart-driver');
const tooltip = document.getElementById('chart-tooltip');
const metrics = [['time','랩타임','#6deac9'],['s1','섹터 1','#83b7ff'],['s2','섹터 2','#c6a0ff'],['s3','섹터 3','#ffce80']];
let activeSession = sessionNames.find(s => rows.some(r => r.session === s)) || sessionNames[0];
const tyres = {
  HARD: ['H','하드','#ffffff'], MEDIUM: ['M','미디엄','#ffe34d'], SOFT: ['S','소프트','#ff4f5e'],
  INTERMEDIATE: ['I','인터미디어트','#52d983'], WET: ['W','웨트','#58a6ff'],
  UNKNOWN: ['?','미확인','#9aaabd']
};
function tyreInfo(lap){return tyres[lap.tyre] || tyres.UNKNOWN;}
const legend=document.createElement('div');legend.className='tyre-legend';legend.setAttribute('aria-label','사용 타이어 범례');
for(const [code,label,color] of Object.values(tyres)){const badge=document.createElement('span');badge.style.setProperty('--tyre',color);badge.textContent=code+' · '+label;legend.append(badge);}
document.getElementById('chart-summary').after(legend);
function precise(value, key) {
  if (!Number.isFinite(value)) return '기록 없음';
  return key === 'time' ? `${Math.floor(value/60)}:${(value%60).toFixed(3).padStart(6,'0')} (${value.toFixed(3)}초)` : `${value.toFixed(3)}초`;
}
function hideTooltip(){tooltip.hidden=true;}
function showTooltip(event, lap, metric, row) {
  const [key,label] = metric;
  tooltip.replaceChildren();
  const title=document.createElement('strong'); title.textContent=`${row.session} · #${row.number} ${row.name}`;
  const value=document.createElement('div'); value.textContent=`L${lap.lap} · ${label} ${precise(lap[key],key)}`;
  tooltip.append(title,value);
  const [code,compound,tireColor]=tyreInfo(lap);
  const tyre=document.createElement('div');tyre.className='tooltip-tyre';
  const badge=document.createElement('span');badge.style.background=tireColor;badge.className='tyre-swatch';
  tyre.append(badge,document.createTextNode(`타이어 ${code} · ${compound}`));tooltip.append(tyre);
  if(lap.deleted){const note=document.createElement('div');note.textContent='삭제 확인 랩';tooltip.append(note);}
  tooltip.hidden=false;
  const box=event.currentTarget.getBoundingClientRect();
  const pointer=Number.isFinite(event.clientX);
  const px=pointer?event.clientX:box.left+box.width/2, py=pointer?event.clientY:box.top;
  tooltip.style.left=Math.max(8,Math.min(px+14,window.innerWidth-tooltip.offsetWidth-12))+'px';
  tooltip.style.top=Math.max(8,Math.min(py+14,window.innerHeight-tooltip.offsetHeight-12))+'px';
}
function renderChart(svg, row, metric) {
  const [key,label,color]=metric;
  svg.replaceChildren();
  const ns='http://www.w3.org/2000/svg';
  function el(tag,attrs={},text){const n=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(text!==undefined)n.textContent=text;svg.append(n);return n;}
  const points=row ? row.laps.filter(l=>Number.isFinite(l[key])&&l[key]>0) : [];
  if(!points.length){el('text',{x:550,y:150,fill:'#b7c9df','text-anchor':'middle'},`${label} · 데이터 대기 / 기록 없음`);return;}
  const low=Math.floor(Math.min(...points.map(p=>p[key]))-1),high=Math.ceil(Math.max(...points.map(p=>p[key]))+1);
  const max=Math.max(2,...row.laps.map(p=>p.lap)),X=l=>80+(l-1)/(max-1)*975,Y=t=>265-(t-low)/(high-low)*230;
  for(let i=0;i<6;i++){const value=low+(high-low)*i/5,y=Y(value);el('line',{x1:80,x2:1055,y1:y,y2:y,stroke:'#30435d'});el('text',{x:68,y:y+4,fill:'#adbed3','text-anchor':'end','font-size':13},value.toFixed(1)+'s');}
  const step=Math.max(1,Math.ceil(max/12));
  for(let l=1;l<=max;l+=step)el('text',{x:X(l),y:295,fill:'#adbed3','text-anchor':'middle','font-size':13},'L'+l);
  let prev=null;
  for(const p of row.laps){if(!Number.isFinite(p[key])||p[key]<=0){prev=null;continue;}if(prev&&p.lap===prev.lap+1)el('line',{x1:X(prev.lap),x2:X(p.lap),y1:Y(prev[key]),y2:Y(p[key]),stroke:color,'stroke-width':1.6});prev=p;}
  for(const p of points){const hit=el('circle',{cx:X(p.lap),cy:Y(p[key]),r:10,fill:'transparent',tabindex:0,role:'button','aria-label':`L${p.lap} ${label} ${precise(p[key],key)} 타이어 ${tyreInfo(p)[0]} ${tyreInfo(p)[1]}`});
    const dot=el('circle',{cx:X(p.lap),cy:Y(p[key]),r:4.5,fill:tyreInfo(p)[2],stroke:p.deleted?'#ff7474':'#152339','stroke-width':p.deleted?2.5:1,'pointer-events':'none'});
    const title=document.createElementNS(ns,'title');title.textContent=`L${p.lap}: ${precise(p[key],key)} · ${tyreInfo(p)[0]} ${tyreInfo(p)[1]}`;hit.append(title);
    ['pointerenter','pointermove','click','focus'].forEach(type=>hit.addEventListener(type,e=>showTooltip(e,p,metric,row)));
    hit.addEventListener('pointerleave',hideTooltip);hit.addEventListener('blur',hideTooltip);
    hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showTooltip(e,p,metric,row);}if(e.key==='Escape')hideTooltip();});
  }
}
const phaseSelect=document.getElementById('qualifying-phase');
function isQualifying(){return ['퀄리파잉','스프린트 퀄리파잉'].includes(activeSession);}
function phaseLaps(row){const phase=isQualifying()?phaseSelect.value:'all';return phase==='all'?row.laps:row.laps.filter(l=>phase==='unknown'?l.phase==null:l.phase===+phase);}
const qualifyingPayloads = new WeakMap();
let dashboardVersion = 0;

function bestQualifyingLap(row, phase) {
  return row.laps.reduce((best, lap) => (
    lap.phase === phase && !lap.deleted && !lap.outlap && Number.isFinite(lap.time)
    && lap.time > 0 && (!best || lap.time < best.time) ? lap : best
  ), null);
}

function qualifyingCarPosition(points, time) {
  const next = points.findIndex(([ms]) => ms >= time);
  if (next < 0) return null;
  const [end, x, y] = points[next];
  if (end === time) return [x,y];
  if (!next) return null;
  const [start, previousX, previousY] = points[next-1];
  if (end-start > 2000) return null;
  const fraction = (time-start)/(end-start);
  return [previousX+(x-previousX)*fraction,previousY+(y-previousY)*fraction];
}

async function drawQualifyingMap(canvas, row, lap, version) {
  const payload = document.querySelector('.qualifying-replay .q-payload');
  if (!payload || activeSession !== '퀄리파잉') return;
  try {
    if (!qualifyingPayloads.has(payload)) {
      const bytes = Uint8Array.from(atob(payload.textContent), c => c.charCodeAt(0));
      const decoded = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
      qualifyingPayloads.set(payload, decoded);
    }
    const data = await qualifyingPayloads.get(payload);
    if (version !== dashboardVersion || !data.track?.length) return;
    const timedLap = data.laps.find(item => item[0] === row.number && item[4] === lap.lap);
    const locations = data.drivers.find(item => item.number === row.number)?.locations || [];
    const points = timedLap ? locations.filter(([ms]) => ms >= timedLap[2]*1000 && ms <= (timedLap[2]+timedLap[3])*1000) : [];
    const xs = data.track.map(([x]) => x), ys = data.track.map(([,y]) => y);
    const width = Math.max(...xs)-Math.min(...xs), height = Math.max(...ys)-Math.min(...ys);
    if (!width || !height) return;
    const ctx = canvas.getContext('2d');
    const scale = Math.min(290/width, 134/height);
    const x0 = (320-width*scale)/2-Math.min(...xs)*scale;
    const y0 = (164-height*scale)/2+Math.max(...ys)*scale;
    function trace(path, color, timed) {
      ctx.beginPath();
      path.forEach((point, i) => {
        const [x,y] = timed ? point.slice(1) : point;
        const continuous = i && (!timed || point[0]-path[i-1][0] <= 2000);
        ctx[continuous ? 'lineTo' : 'moveTo'](x0+x*scale,y0-y*scale);
      });
      ctx.strokeStyle=color;
      ctx.lineWidth=timed ? 3 : 5;
      ctx.lineJoin='round';
      ctx.stroke();
    }
    canvas.hidden = false;
    const note = canvas.previousElementSibling;
    note.textContent = '서킷 참고선 · 선택한 랩의 위치 기록 없음';
    trace(data.track,'#465a72',false);
    if (points.length < 2) return;

    const controls = document.createElement('div');
    controls.className = 'qualifying-map-controls';
    const button = document.createElement('button');
    button.type = 'button';
    const seek = document.createElement('input');
    seek.type = 'range';
    seek.min = 0;
    seek.step = 'any';
    seek.setAttribute('aria-label','선택한 랩의 재생 위치');
    const clock = document.createElement('span');
    controls.append(button,seek,clock);
    canvas.after(controls);

    const start = timedLap[2]*1000, duration = timedLap[3]*1000;
    seek.max = duration;
    let frame = 0, elapsed = 0, last = null, playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    note.textContent = '청록색 선은 주행 경로, 밝은 점은 차량 위치입니다. 4배속 재생';
    function paint() {
      ctx.clearRect(0,0,canvas.width,canvas.height);
      trace(data.track,'#465a72',false);
      trace(points,'#429988',true);
      const position = qualifyingCarPosition(points,start+elapsed);
      if (position) {
        const [x,y] = position;
        ctx.beginPath();
        ctx.arc(x0+x*scale,y0-y*scale,5,0,Math.PI*2);
        ctx.fillStyle='#81ffe3';
        ctx.fill();
      }
      seek.value = elapsed;
      clock.textContent = (elapsed/1000).toFixed(1)+'초';
    }
    function tick(now) {
      if (!playing || version !== dashboardVersion) return;
      if (last !== null) elapsed = Math.min(duration,elapsed+(now-last)*4);
      last = now;
      paint();
      if (elapsed < duration) frame = requestAnimationFrame(tick);
      else {
        playing = false;
        button.textContent = '다시 재생';
      }
    }
    button.textContent = playing ? '일시정지' : '재생';
    button.addEventListener('click',()=>{
      playing = !playing;
      last = null;
      if (playing && elapsed >= duration) elapsed = 0;
      button.textContent = playing ? '일시정지' : '재생';
      cancelAnimationFrame(frame);
      if (playing) frame = requestAnimationFrame(tick);
    });
    seek.addEventListener('input',()=>{
      elapsed = Number(seek.value);
      last = null;
      if (!playing) button.textContent = elapsed >= duration ? '다시 재생' : '재생';
      paint();
    });
    paint();
    if (playing) frame = requestAnimationFrame(tick);
  } catch {
    // The recorded times remain usable if a browser cannot decode the replay.
  }
}

function drawQualifyingDashboard(row, phase) {
  const panel = document.getElementById('qualifying-dashboard');
  if (!panel) return;
  const version = ++dashboardVersion;
  panel.hidden = !isQualifying();
  panel.replaceChildren();
  if (!isQualifying()) return;
  const add = (parent, tag, text, className) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    parent.append(el);
    return el;
  };
  const heading = add(panel,'h3','선수별 예선 랩 비교');
  if (![1,2,3].includes(phase)) {
    add(panel,'p','Q1·Q2·Q3 중 하나를 선택하면 선수의 최고 유효 랩을 같은 단계에서 가장 빠른 다른 선수의 랩과 비교할 수 있습니다.');
    return;
  }
  const lap = row && bestQualifyingLap(row,phase);
  if (!lap) {
    add(panel,'p','이 선수의 선택한 단계에 비교할 유효 랩 기록이 없습니다.');
    return;
  }
  const leader = rows.filter(r=>r.session===activeSession && r.number!==row.number)
    .map(r=>({row:r,lap:bestQualifyingLap(r,phase)}))
    .filter(r=>r.lap).sort((a,b)=>a.lap.time-b.lap.time)[0];
  const diff = value => (Math.abs(value)<0.0005?'0.000':(value>0?'+':'')+value.toFixed(3))+'초';
  heading.textContent = `Q${phase} · ${row.name} · L${lap.lap}`;
  const comparison = leader ? `${leader.row.name} 대비 ${diff(lap.time-leader.lap.time)}` : '같은 단계 비교 기록 없음';
  add(panel,'p',`최고 유효 랩 ${precise(lap.time,'time')} · ${comparison}`);
  const grid = add(panel,'div',null,'qualifying-dashboard-grid');
  const speed = add(grid,'div',null,'qualifying-dashboard-card');
  add(speed,'h4','속도 측정 지점');
  const speedValues = lap.speeds || [];
  const measures = add(speed,'dl',null,'qualifying-dashboard-speeds');
  ['중간 지점 1','중간 지점 2','스피드 트랩'].forEach((label,i)=>{
    add(measures,'dt',label);
    add(measures,'dd',Number.isFinite(speedValues[i])&&speedValues[i]>0?`${speedValues[i]} km/h`:'기록 없음');
  });
  const map = add(grid,'div',null,'qualifying-dashboard-card');
  add(map,'h4','서킷 위치');
  add(map,'p','이 랩의 위치 자료를 표시할 수 없습니다.');
  const canvas = add(map,'canvas');
  canvas.width=320; canvas.height=164; canvas.hidden=true;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','선택한 선수의 실제 랩 주행 경로');
  drawQualifyingMap(canvas,row,lap,version);
  const sectors = add(panel,'div',null,'qualifying-dashboard-sectors');
  for (const [key,label] of metrics.slice(1)) {
    const card = add(sectors,'div',null,'qualifying-dashboard-card');
    add(card,'h4',label);
    const value = lap[key], reference = leader?.lap[key];
    add(card,'strong',precise(value,key));
    add(card,'p',Number.isFinite(value)&&Number.isFinite(reference)?`비교 선수 대비 ${diff(value-reference)}`:'비교 기록 없음');
  }
}

function draw(){hideTooltip();const row=rows.find(r=>r.session===activeSession&&r.number===+driverSelect.value);
  const heading=document.querySelector('#chart-time').closest('.chart-card').querySelector('h3');
  let title=heading.querySelector('.lap-count-title');
  if(!title){title=document.createElement('span');title.className='lap-count-title';heading.firstChild.replaceWith(title);}
  const completed=row&&Number.isInteger(row.completed)?row.completed:null;
  const count=completed ?? row?.records;
  title.textContent=(activeSession.startsWith('프랙티스')||isQualifying())&&row?`랩타임(총 ${count}랩${completed===null?' · 기록 기준':''})`:'랩타임';

  const selectedPhase=isQualifying()?phaseSelect.value:'all';
  const filtered=row?{...row,laps:phaseLaps(row)}:null;
  if(isQualifying()&&selectedPhase!=='all'){title.textContent=`랩타임(총 ${filtered?.laps.length||0}랩) · `+(selectedPhase==='unknown'?'미구분':'Q'+selectedPhase);title.title='선택한 단계로 구분된 관측 랩 수입니다.';}else{title.removeAttribute('title');}
  const official=document.getElementById('qualifying-record');official.hidden=!isQualifying();
  if(isQualifying()){const record=row&&['1','2','3'].includes(selectedPhase)?row.q[+selectedPhase-1]:null;official.textContent=['1','2','3'].includes(selectedPhase)?`Q${selectedPhase} 공식 기록: ${Number.isFinite(record)&&record>0?precise(record,'time'):'기록 없음 / 미제공'} · 차트는 단계 시작 메시지와 랩 시작 시각 기준이며, 구분 불가능한 랩은 미구분입니다.`:'Q1·Q2·Q3를 선택하면 해당 단계 공식 기록과 랩·섹터 차트를 표시합니다. 미구분 랩은 임의 배정하지 않습니다.';}
  drawQualifyingDashboard(row,Number(selectedPhase));
  metrics.forEach(metric=>renderChart(document.getElementById('chart-'+metric[0]),filtered,metric));
  document.getElementById('chart-summary').textContent=row?`${activeSession} · #${row.number} ${row.name} · ${filtered.laps.length}개 랩 기록`:`${activeSession} · 수집된 세션 데이터가 없습니다.`;
}
function updateDriverOptions(){
  const previous=driverSelect.value;
  const sessionRows=rows.filter(r=>r.session===activeSession);
  const query=document.getElementById('chart-search')?.value||'';
  const matched=sessionRows.filter(r=>matchesSearch(r.name+' '+r.team,query)&&( !isQualifying()||phaseSelect.value==='all'||phaseLaps(r).length||(['1','2','3'].includes(phaseSelect.value)&&r.q[+phaseSelect.value-1]!=null)));
  driverSelect.replaceChildren();
  for(const r of matched){const o=document.createElement('option');o.value=r.number;o.textContent=`${r.position != null ? "P"+r.position : "P—"} #${r.number} ${r.name} - ${r.team}`;driverSelect.append(o);}
  if([...driverSelect.options].some(o=>o.value===previous))driverSelect.value=previous;
  driverSelect.disabled=!matched.length;
  const status=document.getElementById('chart-search-status');
  if(status)status.textContent=sessionRows.length?`전체 ${sessionRows.length}명 중 ${matched.length}명`:'세션 데이터 대기';
  draw();
  if(sessionRows.length&&!matched.length)document.getElementById('chart-summary').textContent=`${activeSession} · 검색 결과가 없습니다. 선수 이름이나 팀명을 확인해 주세요.`;
}
function selectSession(name){activeSession=name;
  document.getElementById('qualifying-phase-control').hidden=!isQualifying();
  document.querySelectorAll('#session-tabs button').forEach(b=>{b.setAttribute('aria-selected',String(b.textContent===name));b.tabIndex=b.textContent===name?0:-1;});
  updateDriverOptions();
}

for(const name of sessionNames){const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.textContent=name;b.setAttribute('aria-controls','chart-panel');b.addEventListener('click',()=>selectSession(name));b.addEventListener('keydown',e=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();let i=sessionNames.indexOf(activeSession);const n=sessionNames.length;i=e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowRight'?1:n-1))%n;selectSession(sessionNames[i]);tablist.children[i].focus();});tablist.append(b);}
const teamAliases = {
  '맥라렌':'mclaren', '멕라렌':'mclaren', '맥클라렌':'mclaren',
  '페라리':'ferrari', '메르세데스':'mercedes', '벤츠':'mercedes', '메르':'mercedes',
  '레드불':'red bull', '레드 불':'red bull', '레이싱불스':'racing bulls', '레이싱 불스':'racing bulls',
  '애스턴마틴':'aston martin', '애스턴 마틴':'aston martin', '아스톤마틴':'aston martin', '애스':'aston martin',
  '알핀':'alpine', '알파인':'alpine', '윌리엄스':'williams',
  '하스':'haas', '아우디':'audi', '자우버':'sauber', '캐딜락':'cadillac', '카딜락':'cadillac'
};
const driverAliases = {
  '랜도 노리스':'lando norris', '란도 노리스':'lando norris', '노리스':'norris', '랜도':'lando',
  '막스 베르스타펜':'max verstappen', '막스 베르스태펀':'max verstappen', '베르스타펜':'verstappen', '베르스태펀':'verstappen', '막스':'max',
  '가브리엘 보톨레토':'gabriel bortoleto', '보톨레토':'bortoleto', '보르톨레토':'bortoleto',
  '아이작 하자르':'isack hadjar', '아이작 하자':'isack hadjar', '이삭 하자르':'isack hadjar', '하자르':'hadjar', '하자':'hadjar', '아이작':'isack',
  '피에르 가슬리':'pierre gasly', '가슬리':'gasly', '가스리':'gasly',
  '세르히오 페레스':'sergio perez', '페레스':'perez',
  '키미 안토넬리':'kimi antonelli', '키미 안토렐리':'kimi antonelli', '안토넬리':'antonelli', '안토렐리':'antonelli', '키미':'kimi',
  '페르난도 알론소':'fernando alonso', '알론소':'alonso',
  '샤를 르클레르':'charles leclerc', '찰스 르클레르':'charles leclerc', '르클레르':'leclerc',
  '랜스 스트롤':'lance stroll', '스트롤':'stroll',
  '알렉산더 알본':'alexander albon', '알렉스 알본':'alexander albon', '알본':'albon',
  '니코 휠켄베르크':'nico hulkenberg', '휠켄베르크':'hulkenberg', '훌켄베르크':'hulkenberg',
  '리암 로슨':'liam lawson', '로슨':'lawson',
  '아비드 린드블라드':'arvid lindblad', '아르비드 린드블라드':'arvid lindblad', '린드블라드':'lindblad',
  '프랑코 콜라핀토':'franco colapinto', '콜라핀토':'colapinto',
  '루이스 해밀턴':'lewis hamilton', '해밀턴':'hamilton',
  '하파엘 카마라':'rafael camara', '라파엘 카마라':'rafael camara', '카마라':'camara',
  '카를로스 사인츠':'carlos sainz', '카를로스 사인스':'carlos sainz', '사인츠':'sainz', '사인스':'sainz',
  '조지 러셀':'george russell', '러셀':'russell',
  '발테리 보타스':'valtteri bottas', '보타스':'bottas',
  '오스카 피아스트리':'oscar piastri', '피아스트리':'piastri',
  '올리버 베어먼':'oliver bearman', '베어먼':'bearman', '베어만':'bearman',
  '료 히라카와':'ryo hirakawa', '히라카와':'hirakawa'
};
function searchKey(value){
  let text=value.normalize('NFKC').trim().toLowerCase();
  for(const [alias,team] of Object.entries({...teamAliases,...driverAliases}).sort((a,b)=>b[0].length-a[0].length)){text=text.split(alias).join(team);if(alias.includes(' '))text=text.split(alias.replace(/\s+/g,'')).join(team);}
  return text.replace(/\s+/g,'');
}
function matchesSearch(value,query){
  const raw=query.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,'');
  const haystack=searchKey(value);
  if(!raw)return true;
  const teamMatches=Object.entries(teamAliases).filter(([alias])=>alias.replace(/\s+/g,'').startsWith(raw));
  // Short Korean team prefixes take priority over ambiguous driver initials.
  if(/^[가-힣]{1,2}$/.test(raw)&&teamMatches.length)return teamMatches.some(([,team])=>haystack.includes(searchKey(team)));
  if(haystack.includes(searchKey(query)))return true;
  return Object.entries({...teamAliases,...driverAliases}).some(([alias,name])=>alias.replace(/\s+/g,'').startsWith(raw)&&haystack.includes(searchKey(name)));
}
const pagers=[...document.querySelectorAll('.result-table')].map((container,index)=>{
  const all=[...container.querySelectorAll('tbody tr[data-search]')];
  const nav=document.createElement('nav');nav.className='table-pagination';nav.setAttribute('aria-label',`결과표 ${index+1} 페이지`);container.after(nav);
  let page=0;
  function render(reset=false){if(reset)page=0;const query=document.getElementById('search')?.value||'';const filtered=all.filter(r=>matchesSearch(r.dataset.search,query));const count=Math.max(1,Math.ceil(filtered.length/10));page=Math.min(page,count-1);all.forEach(r=>r.hidden=true);filtered.slice(page*10,(page+1)*10).forEach(r=>r.hidden=false);nav.replaceChildren();
    function button(label,target,disabled=false){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;b.addEventListener('click',()=>{page=target;render();});nav.append(b);return b;}
    button('이전',page-1,page===0);
    for(let i=0;i<count;i++){const start=i*10+1,end=Math.min((i+1)*10,filtered.length);const b=button(filtered.length?`${start}–${end}`:'0명',i,!filtered.length);if(i===page)b.setAttribute('aria-current','page');}
    button('다음',page+1,page===count-1);
    const status=document.createElement('span');status.setAttribute('aria-live','polite');status.textContent=filtered.length?`전체 ${filtered.length}명 중 ${page*10+1}–${Math.min((page+1)*10,filtered.length)}명`:'검색 결과 없음';nav.append(status);
  }
  render();return ()=>render(true);
});
const pitSearch=document.getElementById('pit-search'),pitDriver=document.getElementById('pit-driver');
const pitPanels=[...document.querySelectorAll('[data-pit-driver]')].sort((a,b)=>+a.dataset.pitPosition-+b.dataset.pitPosition);
function applyPitFilter(){
  const query=pitSearch?.value||'',globalQuery=document.getElementById('search')?.value||'',selected=pitDriver?.value||'all';
  pitPanels.forEach(panel=>panel.hidden=!(matchesSearch(panel.dataset.search,query)&&matchesSearch(panel.dataset.search,globalQuery)&&(selected==='all'||panel.dataset.pitDriver===selected)));
  document.querySelectorAll('[data-pit-team]').forEach(team=>team.hidden=![...team.querySelectorAll('[data-pit-driver]')].some(panel=>!panel.hidden));
  const status=document.getElementById('pit-search-status');if(status){const visible=pitPanels.filter(panel=>!panel.hidden).length;status.textContent=visible?`전체 ${pitPanels.length}명 중 ${visible}명`:'검색 결과 없음';}
}
function filterPitPanels(){
  if(!pitDriver)return;
  const previous=pitDriver.value,query=pitSearch?.value||'',globalQuery=document.getElementById('search')?.value||'';
  const matched=pitPanels.filter(panel=>matchesSearch(panel.dataset.search,query)&&matchesSearch(panel.dataset.search,globalQuery));
  pitDriver.replaceChildren();const all=document.createElement('option');all.value='all';all.textContent='전체 선수';pitDriver.append(all);
  for(const panel of matched){const o=document.createElement('option');o.value=panel.dataset.pitDriver;o.textContent=panel.dataset.pitLabel;pitDriver.append(o);}
  if([...pitDriver.options].some(o=>o.value===previous))pitDriver.value=previous;
  pitDriver.disabled=!matched.length;applyPitFilter();
}
if(pitSearch)pitSearch.oninput=filterPitPanels;if(pitDriver)pitDriver.onchange=applyPitFilter;filterPitPanels();
const search=document.getElementById('search');if(search)search.oninput=()=>{pagers.forEach(reset=>reset());filterPitPanels();};

const chartSearch=document.getElementById('chart-search');if(chartSearch)chartSearch.oninput=updateDriverOptions;
phaseSelect.onchange=updateDriverOptions;
driverSelect.onchange=draw;window.addEventListener('wheel',hideTooltip,{passive:true});window.addEventListener('touchmove',hideTooltip,{passive:true});window.addEventListener('resize',hideTooltip);document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTooltip();});selectSession(activeSession);

// srcdoc inherits the archive URL; handle fragment links within this document.
document.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href^="#"]');
  if(!link)return;
  const id=link.getAttribute('href').slice(1);
  let target;
  try{target=document.getElementById(decodeURIComponent(id));}catch{return;}
  if(!target)return;
  event.preventDefault();
  target.scrollIntoView({block:'start',behavior:'instant'});
  if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
});
