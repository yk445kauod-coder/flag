
(()=>{const $=id=>document.getElementById(id);
const T=[["Undertow",214],["سجائر متنوعة",248],["سناكس ومقرمشات",197],["مشروبات غازية",231],["سلع بقالة جافة",265],["بطوطة للسجائر والسناكس",189],["Driftwood",242],["كل احتياجاتك في مكان واحد",305]];let ti=0,pos=0,iv=null;const f=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
function draw(){$('tn').textContent=T[ti][0];$('dt').textContent=f(T[ti][1]);$('ct').textContent=f(pos);$('pb').style.width=pos/T[ti][1]*100+'%';
$('tl').innerHTML=T.map((t,i)=>`<li><button type="button" data-i="${i}" aria-current="${i===ti}"><span class="n">${i+1}</span><span>${t[0]}</span><span class="n">${f(t[1])}</span></button></li>`).join('')}
function play(on){clearInterval(iv);iv=null;$('pl').classList.toggle('playing',on);$('pp').textContent=on?'⏸':'▶';$('pp').setAttribute('aria-label',on?'Pause':'Play');$('pp').setAttribute('aria-pressed',on);
if(on)iv=setInterval(()=>{pos+=1;if(pos>=T[ti][1]){ti=(ti+1)%T.length;pos=0}draw()},250)}
$('pp').onclick=()=>play(!iv);$('nx').onclick=()=>{ti=(ti+1)%T.length;pos=0;draw()};$('pv').onclick=()=>{ti=(ti+T.length-1)%T.length;pos=0;draw()};
$('tl').onclick=e=>{const b=e.target.closest('button');if(!b)return;ti=+b.dataset.i;pos=0;draw();play(true)};draw();
const G=[["2026-10-17","Brighton","سجائر وتبغ","UK","few"],["2026-10-19","London","سناكس ومقرمشات","UK","sold"],["2026-10-21","Manchester","بضائع البقالة الجافة","UK",""],["2026-10-24","Glasgow","مشروبات متنوعة","UK",""],["2026-11-02","Amsterdam","خدمة سريعة ومميزة","Europe",""],["2026-11-04","Berlin","منتجات أصلية","Europe","few"],["2026-11-06","Paris","أسعار تنافسية","Europe",""],["2026-11-18","بطوطة","بازار وخدمات","مصر","sold"],["2026-11-20","Toronto","تواصل معنا","مصر",""],["2026-11-23","Chicago","خدمة العملاء","مصر",""]];
function gigs(r){$('gigs').innerHTML=G.filter(g=>r==='all'||g[3]===r).map(g=>{const d=new Date(g[0]);return`<div class="gig"><span class="d">${d.getDate()} ${d.toLocaleDateString('en-GB',{month:'short'})}<small>${d.toLocaleDateString('en-GB',{weekday:'long'})}</small></span><div><h3>${g[1]}</h3><p>${g[2]}</p></div><p class="v">${g[3]}</p>${g[4]==='sold'?'<span class="so">متوفر الآن</span>':`<a href="#tour" class="${g[4]}">${g[4]==='few'?'اطلب عبر واتساب':'Tickets'}</a>`}</div>`}).join('')}
$('flt').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('flt').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));gigs(b.dataset.r)};gigs('all');
const M=[["اتصل بنا على","+201207593158",28,"#FF7A3D","vinyl"],["سجائر متنوعة","أجود الأنواع المحلية والمستوردة",25,"#FFD9C7","tee"],["سناكس ومقرمشات","تسلية خفيفة لكل الأوقات",45,"#53298F","tee"],["بقالة جافة","كل احتياجات البيت الأساسية",14,"#FFE9A8","bag"]];
const art=(c,t)=>t==='vinyl'?`<svg width="70%" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#1A0A30"/><circle cx="50" cy="50" r="18" fill="${c}"/><circle cx="50" cy="50" r="3" fill="#1A0A30"/></svg>`:t==='bag'?`<svg width="60%" viewBox="0 0 100 100" aria-hidden="true"><path d="M20 35h60l-6 55H26z" fill="#3D1C6B"/><path d="M36 35c0-16 28-16 28 0" stroke="#3D1C6B" stroke-width="5" fill="none"/></svg>`:`<svg width="70%" viewBox="0 0 100 100" aria-hidden="true"><path d="M30 18 12 30l8 16 10-4v44h40V42l10 4 8-16-18-12c-4 8-26 8-30 0z" fill="#3D1C6B"/><path d="M34 60c6-6 10-6 16 0s10 6 16 0" stroke="#FF7A3D" stroke-width="4" fill="none"/></svg>`;
let bag=[];$('mr').innerHTML=M.map((m,i)=>`<article class="it"><div class="art" style="background:${m[3]}">${art(m[3],m[4])}</div><h3>${m[0]}</h3><p>${m[1]}</p><div class="ft"><b>£${m[2]}</b><button type="button" data-i="${i}">تواصل معنا</button></div></article>`).join('');
$('mr').onclick=e=>{const b=e.target.closest('button');if(!b)return;bag.push(+b.dataset.i);const t=bag.reduce((a,i)=>a+M[i][2],0);$('bagc').textContent='Bag: '+bag.length;$('bt').textContent=`${bag.length} item${bag.length>1?'s':''} in your bag, £${t}`;$('bm').classList.add('on');b.textContent='تم الإرسال ✓';setTimeout(()=>b.textContent='اتصل الآن',1200)};
$('lf').onsubmit=e=>{e.preventDefault();$('lm').classList.add('on')};
})();
;

(()=>{const b=document.querySelector('.burger'),m=document.getElementById('menu'),y=document.getElementById('yr');
if(b&&m){b.addEventListener('click',()=>{const o=m.classList.toggle('open');b.setAttribute('aria-expanded',o)});
m.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{m.classList.remove('open');b.setAttribute('aria-expanded',false)}))}
if(y)y.textContent=new Date().getFullYear()})();
;
