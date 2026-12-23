// Modern shapes: no outlines, few round forms, light and overlap do the work. One 96 grid, one light from above.
const FAMS={wait:["صبر","هنوز نوبتش نشده"],go:["برو","راهش باز است"],work:["کار","زنبورها رویش هستند"],you:["تو","تو باید کاری بکنی"],bad:["خطا","جلو نمی‌رود"],done:["عسل","تمام شده، و خود زنبورها"],queen:["ملکه","ملکه و خانه‌اش، روشن‌ترین زرد"],debt:["علف","کسی نکاشته"]},FK=Object.keys(FAMS);
// Each value: hue, lightness, chroma (OKLCH). `turn` is how far the light end of a gradient moves in hue.
const PALS={
 aurora:{fa:"شفق",say:"زنده و شاد، ولی همه با یک شدت.",turn:26,leaf:[159,0.768,0.163],v:{wait:[269,0.732,0.042],go:[346,0.768,0.163],work:[260,0.609,0.204],you:[63,0.79,0.153],bad:[17,0.64,0.215],done:[89,0.874,0.19],queen:[97,0.915,0.19],debt:[137,0.32,0.07]}},
 ink:{fa:"عسل و جوهر",say:"همه‌چیز آرام؛ فقط عسلی و قرمز صدا دارند.",turn:8,v:{wait:[254,0.807,0.012],go:[262,0.71,0.022],work:[255,0.362,0.039],you:[62,0.75,0.159],bad:[28,0.59,0.22],done:[88,0.883,0.15],queen:[97,0.92,0.15],debt:[264,0.477,0.02]}},
 earth:{fa:"خاک و باغ",say:"رنگ‌های طبیعت، گرم و کم‌شدت.",turn:14,v:{wait:[70,0.884,0.016],go:[163,0.751,0.076],work:[236,0.442,0.085],you:[50,0.713,0.14],bad:[19,0.493,0.132],done:[86,0.899,0.118],queen:[95,0.92,0.12],debt:[140,0.326,0.055]}}};
const STYLES={soft:["نرم","فرم توپر با نور ملایم از بالا. در اندازهٔ کوچک خواناترین."],glass:["شیشه","گلبرگ‌های نیمه‌شفاف که روی هم می‌افتند. چشم‌گیرترین."],flat:["تخت","دو تن از یک رنگ با فاصلهٔ خالی بین گلبرگ‌ها. ساده‌ترین."]};
const OPT={form:{seed:"بذر",bud:"غنچه",half:"نیمه‌باز",full:"باز",double:"پُرپَر",twin:"دوقلو",droop:"خمیده",grass:"علف",cell:"خانهٔ عسل"},petal:{kite:"قطره",hex:"گرد",blade:"باریک",block:"قلبی"},sign:{none:"هیچ",crown:"تاج",play:"شروع",dots:"سه نقطه",eye:"چشم",ask:"پرسش",bang:"هشدار",tick:"تیک",hand:"دست",glass:"ساعت شنی",cross:"ضربدر",cut:"شکستن",lock:"قفل",back:"برگشت",slice:"تکه",ruler:"خط‌کش",three:"عدد"},extra:{none:"هیچ",gap:"جای خالی",bar:"مانع",fall:"گلبرگ افتاده",ring:"حلقه"},frame:{flat:"مربع نرم",hex:"دایره",dia:"شش‌ضلعی",free:"بدون قاب"},tool:{none:"هیچ",crown:"تاج",lens:"ذره‌بین",flag:"پرچم",ruler:"خط‌کش",board:"تخته"},wing:{open:"باز",thin:"باریک",fold:"بسته"}};
const S=(g,fa,say,fam,o)=>({g,fa,say,fam,form:"full",petal:"hex",n:5,sign:"none",extra:"none",frame:"flat",tool:"none",wing:"open",k:1,ok:"",note:"",...o});
const SHAPES={
 stuck:S("task","گیر کرده","خودش جلو نمی‌رود","bad",{form:"droop",sign:"bang",extra:"fall"}),
 yours:S("task","منتظر تأیید تو","تأیید تو را می‌خواهد","you",{form:"double",petal:"kite",n:8,sign:"bang"}),
 approved:S("task","تأییدشده، منتظر ادغام","تأیید کردی؛ ادغام مانده","go",{n:8,sign:"tick"}),
 info:S("task","نیازمند اطلاعات","برای شروع مبهم است؛ جواب تو را می‌خواهد","you",{sign:"ask",extra:"gap"}),
 split:S("task","نیازمند شکستن","بزرگ است؛ تکه‌ها را باید قبول کنی","you",{form:"twin",sign:"cut"}),
 review:S("task","در بازبینی","بازبین دارد نگاه می‌کند","work",{sign:"eye"}),
 progress:S("task","در حال انجام","یک زنبور دارد می‌سازد","work",{form:"half",sign:"dots"}),
 ready:S("task","آماده","می‌تواند شروع شود","go",{form:"bud",sign:"play"}),
 waiting:S("task","در انتظار ماشین","کامپیوترش خاموش یا دور از دسترس است","wait",{form:"bud",sign:"glass"}),
 blocked:S("task","مسدود","ملکه نتوانست جلو ببردش","bad",{form:"half",sign:"cross",extra:"bar"}),
 backlog:S("task","در انتظار ملکه","ملکه هنوز سراغش نرفته","wait",{form:"seed",sign:"crown"}),
 debt:S("task","بدهی فنی","بعداً باید درست شود","debt",{form:"grass"}),
 hand:S("task","دستی، منتظر توست","این تسک را خودت انجام می‌دهی","you",{petal:"block",sign:"hand"}),
 done:S("task","انجام‌شده","در شانهٔ عسل می‌نشیند","done",{form:"cell",sign:"tick"}),
 small:S("size","کوچک","تسک کوچک","work",{form:"half",k:.72}),medium:S("size","متوسط","تسک متوسط","work",{form:"half"}),large:S("size","بزرگ","تسک بزرگ","work",{form:"half",k:1.4}),
 m_door:S("mark","برگرداندنش سخت است","بعد از انجام، راه برگشت آسانی ندارد","wait",{sign:"lock"}),m_back:S("mark","برگشت از بازبینی","بازبین آن را پس فرستاده","work",{sign:"back"}),m_slice:S("mark","تکه‌ای از یک تسک شکسته","از یک تسک بزرگ‌تر جدا شده","work",{sign:"slice"}),m_unsized:S("mark","اندازه‌گیری نشده","هنوز معلوم نیست چقدر بزرگ است","wait",{sign:"ruler"}),m_ask:S("mark","سؤال‌های باز برای تو","عدد، تعداد سؤال‌هاست","you",{sign:"three"}),m_yours:S("mark","منتظر تصمیم توست","بدون تو جلو نمی‌رود","you",{sign:"bang"}),
 b_queen:S("bee","ملکه","تصمیم می‌گیرد چه کاری شروع شود","queen",{tool:"crown"}),b_worker:S("bee","زنبور کارگر","تسک را می‌سازد","done",{}),b_reviewer:S("bee","زنبور بازبین","تسک را بازبینی می‌کند","go",{tool:"lens"}),b_scout:S("bee","زنبور پیشاهنگ","نسخهٔ زنده را نگاه می‌کند","work",{tool:"flag",wing:"thin"}),b_splitter:S("bee","زنبور اندازه‌گیر","اندازه می‌گیرد و می‌شکند","debt",{tool:"ruler"}),b_inspector:S("bee","بازرس، زنبور بازرسی","کل پروژه را بررسی می‌کند","bad",{tool:"board"}),
 hive_on:S("hive","کندو، ملکه بیدار است","ملکه روی خانه‌اش ایستاده و تصمیم می‌گیرد","queen",{}),hive_off:S("hive","کندو، ملکه خواب است","ملکه روی خانه‌اش خوابیده؛ چیزی شروع نمی‌شود","queen",{wing:"fold"}),
 bed:S("bed","سقف توکن پر شد","تا فردا کار تازه‌ای در این پروژه شروع نمی‌شود","bad",{sign:"bang"})};
const GROUPS={task:"تسک‌ها",size:"اندازه‌ی گل",mark:"نشانه‌های زیر گل",bee:"زنبورها",bed:"پروژه‌ها",hive:"کندو"};
const sat=(x,a,b)=>Math.min(b,Math.max(a,x)),hue=v=>lch(v[1],v[2],v[0]);
// Page colours come from one base hue: neutrals carry a trace of it, the brand colour is its clean form.
const base=(p,D)=>{const h=p.h,n=(L,C)=>lch(L,C,h);return D?{D,bg:n(.165,.008),card:n(.215,.010),sunk:n(.265,.012),line:n(.33,.012),ink:n(.965,.006),mut:n(.76,.012),brand:n(.84,.155),on:n(.20,.03),ground:n(.27,.022),sky:n(.235,.018)}:{D,bg:n(.977,.006),card:"#ffffff",sunk:n(.955,.009),line:n(.905,.010),ink:n(.215,.018),mut:n(.49,.018),brand:n(.84,.160),on:n(.22,.04),ground:n(.915,.035),sky:n(.965,.018)}};
const famV=(p,f)=>p.fam?.[p.pal]?.[f]||PALS[p.pal].v[f];
function coat(f,b,p){let[h,L,C]=famV(p,f);const t=PALS[p.pal].turn,D=b.D;if(D&&L<.56)L+=.12;const up=h>=70&&h<110?4/t:h>=0&&h<70?1:-1;
 return{main:lch(L,C,h),lite:lch(sat(L+(1-L)*.42,0,.955),C*.72,h+t*up),low:lch(L*.88,C,h-t*.5*up),half:D?lch(L*.80,C*.66,h):lch(sat(L+(1-L)*.46,0,.93),C*.52,h),deep:lch(sat(L-.30,.33,.44),sat(C*.72,.02,.12),h),tint:D?lch(.29,sat(C*.32,.006,.05),h):lch(.955,sat(C*.22,.004,.032),h),mist:D?lch(.40,sat(C*.4,.01,.07),h):lch(.90,sat(C*.4,.008,.06),h),ink:b.ink,card:b.card,D}}
const leafOf=(p,b)=>{const g=PALS[p.pal].leaf||PALS[p.pal].v.go,D=b.D;return p.pal==="ink"?{a:lch(D?.62:.66,.018,262),b:lch(D?.48:.52,.022,262)}:{a:lch(D?.66:.72,g[2]*.72,g[0]-12),b:lch(D?.50:.56,g[2]*.72,g[0]-4)}};
const near=p=>{let m=[999];for(const D of[false,true]){const b=base(p,D),T=FK.map(f=>coat(f,b,p).main);for(const kind of["deutan","protan"])for(let i=0;i<FK.length;i++)for(let j=i+1;j<FK.length;j++){const g=gap(T[i],T[j],kind);if(g<m[0])m=[g,FK[i],FK[j]]}}return m};
let UID=0;
const grad=(id,a,b,o=1,o2=o)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}" stop-opacity="${o}"/><stop offset="1" stop-color="${b}" stop-opacity="${o2}"/></linearGradient>`;
// Signs: one 24 grid, one stroke, round ends.
const SG={crown:["","M4.500 17.500V8.500l4 3.300L12 6.200l3.500 5.600 4-3.300v9z"],play:["","M8.500 6v12l10-6z"],dots:["M5.500 12h.01M12 12h.01M18.500 12h.01",0,4.4],eye:["M2.800 12S6.200 6 12 6s9.200 6 9.200 6-3.400 6-9.200 6-9.200-6-9.200-6zM12 12h.01",0,2.6],ask:["M15.800 9.200a3.800 3.800 0 1 0-5.500 3.400c1.300.7 1.700 1.400 1.700 2.400M12 19h.01",0,2.8],bang:["M12 5v8.500M12 18.800h.01",0,3.4],tick:["M5.500 12.600l4.300 4.200 8.700-9.300",0,3.2],hand:["M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.500V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.800 0-4.500-.9-6-2.300l-3.600-3.600a2 2 0 0 1 2.800-2.900L7 15",0,2.4],glass:["M6 3.500h12M6 20.500h12M8 3.500v3.700L12 12l4-4.800V3.500M8 20.500v-3.700L12 12l4 4.800v3.700",0,2.5],cross:["M7 7l10 10M17 7L7 17",0,3.2],cut:["M8.500 7l-5 5 5 5M15.500 7l5 5-5 5",0,3],lock:["M8 11V8a4 4 0 0 1 8 0v3","M6.500 11.500h11v7.500h-11z"],back:["M9 14.500L4 9.500l5-5M4.500 9.500H15a5 5 0 0 1 0 10h-3.500",0,2.8],slice:["M11 4a8.500 8.500 0 1 0 9 9h-9zM15.500 3.800a8.500 8.500 0 0 1 4.700 4.700h-4.700z",0,2.4],ruler:["M3 8h18v8H3zM7.500 8v3.200M12 8v4M16.500 8v3.200",0,2.3],lens:["M10.500 4.500a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5",0,2.8],flag:["M6 21V4","M6 5c4-2 7 2 12 0v8.500c-5 2-8-2-12 0z"],board:["M6 5.500h12v15H6zM9.500 3.500h5M9.500 11.500h5M9.500 15.500h3",0,2.4]};
const sign=(s,x,y,z,col)=>{if(s==="none"||!s)return"";if(s==="three")return`<text x="${x}" y="${y+z*.33}" text-anchor="middle" font-family="Vazirmatn,sans-serif" font-weight="800" font-size="${z*.96}" fill="${col}">۳</text>`;const[d,f,w=2.6]=SG[s];return`<g transform="translate(${(x-z/2).toFixed(1)} ${(y-z/2).toFixed(1)}) scale(${(z/24).toFixed(3)})" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d?`<path d="${d}"/>`:""}${f?`<path d="${f}" fill="${col}" stroke-width="2"/>`:""}</g>`};
const rhex=(x,y,r,q,turn=-90)=>{const P=[0,1,2,3,4,5].map(i=>{const a=(i*60+turn)*Math.PI/180;return[x+r*Math.cos(a),y+r*Math.sin(a)]}),m=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],f=v=>v.map(n=>n.toFixed(1)).join(" ");return P.map((c,i)=>{const s=m(c,P[(i+5)%6],q),e=m(c,P[(i+1)%6],q);return`${i?"L":"M"}${f(s)}Q${f(c)} ${f(e)}`}).join("")+"z"};
const PETAL={hex:"M0-3C-8-3-13-9.500-13-17A13 13 0 0 1 13-17C13-9.500 8-3 0-3z",kite:"M0-2C-8-8-12-17-8.500-26-6.500-32 6.500-32 8.500-26 12-17 8-8 0-2z",blade:"M-6-8V-26A6 6 0 0 1 6-26V-8A6 6 0 0 1-6-8z",block:"M0-3C-17-10-19-29-8.500-30.500-3.500-31-.5-28 0-25.500 .5-28 3.500-31 8.500-30.500 19-29 17-10 0-3z"};
const LEAF="M0 0C0-12 9-19 22-19 22-7 13 0 0 0z";
// `ink(paths)` draws one form in the chosen style: soft and glass fill it, line lays a stroke over a shifted stain.
function pen(st,q,p,b){const id="m"+ ++UID,L=leafOf(p,b),flat=st==="flat";
 const defs=st==="glass"?grad(id+"a",q.main,q.low,q.D?.86:.62,.94)+grad(id+"b",q.lite,q.main,q.D?.9:.75,q.D?.72:.6):grad(id+"a",q.lite,q.main)+grad(id+"b",q.main,q.low);
 return{id,defs:`<defs>${defs}${grad(id+"l",L.a,L.b)}</defs>`,
 fill:(d,two)=>flat?`<path d="${d}" fill="${two?q.half:q.main}"/>`:`<path d="${d}" fill="url(#${id}${two?"b":"a"})"/>`,
 stem:d=>`<path d="${d}" fill="none" stroke="${L.b}" stroke-width="4.600" stroke-linecap="round"/>`,
 leaf:(x,y,s,k=1)=>`<g transform="translate(${x} ${y}) scale(${s*k} ${k})"><path d="${LEAF}" fill="${flat?L.b:`url(#${id}l)`}" ${st==="glass"?'opacity=".88"':""}/></g>`,
 heart:(x,y,r,s)=>s==="none"?`<circle cx="${x}" cy="${y}" r="${r*.5}" fill="${st==="glass"?"#ffffff":q.deep}"/>`:`<circle cx="${x}" cy="${y}" r="${r}" fill="${st==="glass"?"#ffffff":q.deep}"/>`+sign(s,x,y,r*1.36,st==="glass"?q.deep:"#ffffff")}}
const onFill=q=>contrast(q.main,"#ffffff")>=2.9?"#ffffff":q.deep;
const set=(k,list)=>list.map(([t,d,two])=>`<g transform="${t}">${k.fill(d,two)}</g>`).join("");
function task(sp,q,p,b){const st=p.style,k=pen(st,q,p,b),D=PETAL[sp.petal],N=sp.n,t=sat(5.4/N,.62,1.08)*(st==="flat"?.80:1),on=onFill(q);let g="";
 const ring=(x,y,z,turn=0,two=null)=>{const l=[];for(let i=0;i<N;i++){if(sp.extra==="gap"&&i===1&&!turn)continue;l.push([`translate(${x} ${y}) rotate(${(turn+i*360/N).toFixed(1)}) scale(${(z*t).toFixed(3)} ${z})`,D,two??(st==="soft"&&i%2===1)])}return set(k,l)};
 const ghost=(x,y,z)=>sp.extra==="gap"?`<g transform="translate(${x} ${y}) rotate(${360/N}) scale(${(z*t*.92).toFixed(3)} ${z*.92})"><path d="${D}" fill="none" stroke="${q.main}" stroke-width="2.600" stroke-dasharray=".1 5" stroke-linecap="round"/></g>`:"";
 const tulip=(x,y,z,a)=>set(k,[[`translate(${x} ${y}) rotate(${-a}) scale(${z*1.05} ${z*1.2})`,PETAL.kite,true],[`translate(${x} ${y}) rotate(${a}) scale(${z*1.05} ${z*1.2})`,PETAL.kite,true],[`translate(${x} ${y}) scale(${z*1.12} ${z*1.26})`,PETAL.kite,false]]);
 const stem=k.stem("M48 50C48 66 47 76 48 90")+k.leaf(48,86,1,.92)+k.leaf(48,80,-1,.7);
 if(sp.form==="seed")g=k.leaf(48,47,1,.86)+k.leaf(48,47,-1,.86)+k.stem("M48 56V46")+set(k,[["translate(48 70)","M0-19C13-19 20-10 20 1 20 13 11 19 0 19-11 19-20 13-20 1-20-10-13-19 0-19z",false]])+sign(sp.sign,48,71,22,on);
 else if(sp.form==="bud")g=stem+set(k,[["translate(48 54) rotate(-13) scale(1.5 1.52)",PETAL.kite,true],["translate(48 54) rotate(13) scale(1.5 1.52)",PETAL.kite,false]])+sign(sp.sign,48,31,21,on);
 else if(sp.form==="half")g=stem+tulip(48,54,1.18,sp.petal==="blade"?52:40)+(sp.sign==="none"?"":k.heart(48,44,12.500,sp.sign));
 else if(sp.form==="full")g=stem+ghost(48,37,1.06)+ring(48,37,1.06)+k.heart(48,37,12,sp.sign);
 else if(sp.form==="double")g=stem+ring(48,37,1.12,180/N,true)+ring(48,37,.86,0,false)+k.heart(48,37,12.500,sp.sign);
 else if(sp.form==="twin")g=k.stem("M48 90C48 72 27 74 27 54M48 90C48 72 69 74 69 54")+[27,69].map((x,i)=>set(k,[[`translate(${x} 57) rotate(-13) scale(1.12 1.2)`,PETAL.kite,true],[`translate(${x} 57) rotate(13) scale(1.12 1.2)`,PETAL.kite,false]])).join("")+sign(sp.sign,48,26,22,q.D?q.lite:q.deep);
 else if(sp.form==="droop")g=k.stem("M36 90C30 58 32 18 50 16 62 15 66 24 66 34")+k.leaf(35,82,-1,.86)+`<g transform="rotate(180 66 32)">${tulip(66,32,1,38)}</g>`+k.heart(66,42,11.500,sp.sign);
 else if(sp.form==="grass")g=set(k,[["","M40 90C38 66 30 50 16 40 20 62 26 78 32 90z",true],["","M56 90C58 66 66 50 80 40 76 62 70 78 64 90z",true],["","M36 90C36 62 38 38 34 16 48 34 52 64 50 90z",false],["","M50 90C50 66 54 44 62 26 66 48 64 72 60 90z",false]]);
 else g=set(k,[["",rhex(48,48,46,.03,0),false]])+sign(sp.sign,48,48,44,q.deep); // the exact cell of a beehive: regular, flat side up
 if(sp.extra==="bar")g+=`<rect x="16" y="66" width="64" height="15" rx="7.500" fill="${q.deep}"/><path d="M27 73.500H69" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-dasharray="7 10.300"/>`;
 if(sp.extra==="fall")g+=set(k,[["translate(62 90) rotate(-78) scale(.62)",PETAL.kite,false]]);
 if(sp.extra==="ring")g=`<circle cx="48" cy="46" r="43" fill="none" stroke="${q.main}" stroke-width="2.600" stroke-dasharray=".1 7" stroke-linecap="round"/>`+g;
 return k.defs+(sp.k===1?g:`<g transform="translate(48 90) scale(${sp.k}) translate(-48 -90)">${g}</g>`)}
const box=(fr,r)=>fr==="hex"?`M48 ${48-r}A${r} ${r} 0 1 1 48 ${48+r}A${r} ${r} 0 1 1 48 ${48-r}z`:fr==="dia"?rhex(48,48,r*1.12,.24):`M48 ${48-r}C${48+r*.86} ${48-r} ${48+r} ${48-r*.86} ${48+r} 48C${48+r} ${48+r*.86} ${48+r*.86} ${48+r} 48 ${48+r}C${48-r*.86} ${48+r} ${48-r} ${48+r*.86} ${48-r} 48C${48-r} ${48-r*.86} ${48-r*.86} ${48-r} 48 ${48-r}z`;
function badge(sp,q,p,b){const st=p.style,k=pen(st,q,p,b),free=sp.frame==="free";return k.defs+(free?"":set(k,[["",box(sp.frame,34),false]]))+sign(sp.sign,48,48,free?56:38,free?(q.D?q.lite:q.deep):onFill(q))}
function bee(sp,q,p,b){const st=p.style,k=pen(st,q,p,b),c="c"+k.id,D=q.D,K=D?lch(.17,.02,p.h):lch(.25,.03,p.h),body="M16 58C16 45 30 37 48 37 66 37 78 46 78 58 78 70 66 78 48 78 32 78 16 71 16 58z",T=sp.tool,cr=T==="crown";
 const W={open:[[37,40,-30,1],[55,38,10,.9]],thin:[[34,42,-46,.94],[56,38,26,.94]],fold:[[34,43,-62,1]]}[sp.wing],wd="M0 0C-15-9-15-37 0-37 15-37 15-9 0 0z",wa=D?"#ffffff":lch(.93,.03,235),wb=D?lch(.8,.03,235):lch(.80,.05,240);
 const wings=W.map(([x,y,r,s],i)=>`<g transform="translate(${x} ${y}) rotate(${cr?r-8:r}) scale(${s})"><path d="${wd}" fill="${st==="flat"?i?wa:wb:`url(#${c}w)`}"/></g>`).join("");
 const f=cr||T==="none"?"":`<circle cx="76" cy="76" r="18" fill="${b.card}"/><circle cx="76" cy="76" r="15" fill="${D?q.half:K}"/>`+sign(T,76,76,19,"#ffffff");
 return k.defs+`<defs><clipPath id="${c}"><path d="${body}"/></clipPath>${grad(c+"w",wa,wb,st==="glass"?.75:.95,st==="glass"?.5:.95)}</defs><g transform="rotate(-9 48 56)">${wings}${k.fill(body,false)}<g clip-path="url(#${c})"><path d="M31 34C36 48 36 66 31 82M47 34C52 48 52 66 47 82" fill="none" stroke="${K}" stroke-width="7.500"/></g>${sp.shut?`<path d="M61 54q5 5 10 0" fill="none" stroke="${K}" stroke-width="3.200" stroke-linecap="round"/>`:`<circle cx="66" cy="54" r="3.400" fill="${K}"/>`}${cr?`<g transform="rotate(20 70 31)">${sign("crown",70,31,25,lch(D?.80:.68,.17,48))}</g>`:`<path d="M62 38C63 31 67 27 73 27M70 42C73 36 78 34 83 35" fill="none" stroke="${D?q.lite:K}" stroke-width="3" stroke-linecap="round"/>`}</g>${f}`}
// The queen's home: a stacked golden hive. Awake she stands on
// it with open wings; asleep she lies on it, wings and eye shut, the door dark and z's over her.
function hive(sp,q,p,b){const st=p.style,k=pen(st,q,p,b),D=q.D,off=sp.wing==="fold",edge=D?lch(.42,.09,66):lch(.55,.115,64),dark=D?lch(.17,.03,60):lch(.27,.05,60),w=[28,46,58,64,64];
 const bands=w.map((x,i)=>`<rect x="${48-x/2}" y="${(34+i*11.4).toFixed(1)}" width="${x}" height="13" rx="6.500" fill="${st==="flat"?(i%2?q.main:q.half):`url(#${k.id}a)`}" stroke="${edge}" stroke-width="1.700"/>`).join("");
 const z=off?`<g fill="none" stroke="${b.ink}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"><path d="M70 19h7l-7 8h7M81 6h9l-9 10h9"/></g>`:"";
 return k.defs+`<g>${bands}<path d="M38.500 92.600V83a9.500 9.500 0 0 1 19 0v9.600z" fill="${dark}"/>${off?"":`<path d="M42 92.600V84a6 6 0 0 1 12 0v8.600z" fill="${lch(.80,.15,78)}" opacity=".55"/>`}</g><g transform="translate(47 36.500) scale(${off?.5:.54}) translate(-48 -77)">${bee({...specOf("b_queen",p),wing:sp.wing,shut:off},coat(specOf("b_queen",p).fam,b,p),p,b)}</g>`+z}
function bed(sp,q,p,b){const st=p.style,k=pen(st,q,p,b);return k.defs+`<rect x="6" y="36" width="84" height="46" rx="16" fill="${q.tint}"/><rect x="17" y="64" width="62" height="7" rx="3.500" fill="${q.main}"/>`+(sp.sign==="none"?"":set(k,[["translate(48 36) scale(.5) translate(-48 -48)",box("flat",34),false]])+sign(sp.sign,48,36,20,onFill(q)))}
const specOf=(id,p)=>p.sh?.[id]||SHAPES[id],VB={size:"-20 -44 136 136",hive:"-2 -5 100 100"};
const inner=(id,b,p,sp=specOf(id,p))=>{const q=coat(sp.fam,b,p);return(sp.g==="bee"?bee:sp.g==="mark"?badge:sp.g==="bed"?bed:sp.g==="hive"?hive:task)(sp,q,p,b)};
const tile=(id,b,p,sp,at="")=>{const s=sp||specOf(id,p);return`<svg viewBox="${VB[s.g]||"0 0 96 96"}" aria-hidden="true" ${at}>${inner(id,b,p,s)}</svg>`};
// The logo: one cell of the honeycomb, honey rim, dark warm inside, so the golden bee stands clear of its ground
// colour. One drawing for day and night.
const logoIn=p=>{const b=base(p,true),q=coat("done",b,p),id="g"+ ++UID;return`<defs>${grad(id+"a",q.lite,q.main)}${grad(id+"b",lch(.36,.05,70),lch(.24,.035,66))}</defs><path d="${rhex(48,48,47,.10,0)}" fill="url(#${id}a)"/><path d="${rhex(48,48,40.500,.09,0)}" fill="url(#${id}b)"/><g transform="translate(48 48) scale(.68) translate(-49 -51)">${bee(specOf("b_worker",p),q,p,b)}</g>`};
const logoSvg=(p,at="")=>`<svg viewBox="0 6 96 84" aria-hidden="true" ${at}>${logoIn(p)}</svg>`;
