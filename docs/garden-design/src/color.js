// Colour engine. Every colour of a direction is computed from four choices: base hue, harmony rule, vividness, day or night.
const RULES={comp:{fa:"مکمل",say:"رنگ دوم درست روبه‌روی رنگ پایه است. بیشترین تضاد.",at:[0,180]},split:{fa:"مکمل شکسته",say:"دو رنگ در دو طرفِ رنگ روبه‌رو. تضاد زیاد، ولی نرم‌تر.",at:[0,210,150]},analog:{fa:"همسایه",say:"رنگ‌های کنار هم، با یک نقطه از روبه‌رو. آرام‌ترین.",at:[0,38,180]},triad:{fa:"سه‌تایی",say:"سه رنگ با فاصلهٔ برابر. شادترین.",at:[0,120,240]}};
const lin2s=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055,s2lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const rawLin=(L,C,H)=>{const a=C*Math.cos(H*Math.PI/180),b=C*Math.sin(H*Math.PI/180),l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;return[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s]};
const okIn=r=>r.every(v=>v>=-.0005&&v<=1.0005);
// Keeps lightness and hue; lowers vividness only as far as the screen needs.
const lch=(L,C,H)=>{let r=rawLin(L,C,H);if(!okIn(r)){let a=0,b=C;for(let i=0;i<14;i++){const m=(a+b)/2;okIn(rawLin(L,m,H))?a=m:b=m}r=rawLin(L,a,H)}return"#"+r.map(v=>Math.round(255*Math.max(0,Math.min(1,lin2s(Math.max(0,v))))).toString(16).padStart(2,"0")).join("")};
const hexLin=h=>[1,3,5].map(i=>s2lin(parseInt(h.slice(i,i+2),16)/255));
const lum=h=>{const[r,g,b]=hexLin(h);return .2126*r+.7152*g+.0722*b};
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const CVD={normal:[[1,0,0],[0,1,0],[0,0,1]],deutan:[[.367322,.860646,-.227968],[.280085,.672501,.047413],[-.01182,.04294,.968881]],protan:[[.152286,1.052583,-.204868],[.114503,.786281,.099216],[-.003882,-.048116,1.051998]]};
const labOf=c=>{const[r,g,b]=c.map(x=>Math.max(0,Math.min(1,x))),l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]};
const gap=(a,b,kind)=>{const f=h=>labOf(CVD[kind].map(r=>{const c=hexLin(h);return r[0]*c[0]+r[1]*c[1]+r[2]*c[2]}));const x=f(a),y=f(b);return 100*Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])};
// A meaning keeps its own hue (green is good, red is trouble) and leans a little toward the base, so all belong together.
const lean=(h,base,most=14)=>{const d=((base-h+540)%360)-180;return(h+Math.sign(d)*Math.min(Math.abs(d)*.2,most)+360)%360};
// hue, lightness, vividness. The lightness steps are what keeps them apart for a colour-blind reader.
const STATES={ready:[150,.82,.125],progress:[261,.62,.171],review:[315,.41,.155],info:[103,.95,.12],yours:[48,.72,.14],stuck:[18,.56,.16],debt:[112,.30,.058],done:[78,.81,.169]};
function palette(p,dark){
 const H=p.h,k=p.v,at=RULES[p.rule].at.map(x=>(H+x)%360),h2=at[1],h3=at[2]??at[1];
 const c={dark,at,field:lch(p.fl,.17*k,H),two:lch(dark?.72:.46,.15*k,h2),three:lch(dark?.76:.62,.17*k,h3)};
 const nh=p.rule==="comp"?h2:H;
 Object.assign(c,dark?{bg:lch(.19,.018,nh),sur:lch(.24,.02,nh),sunk:lch(.29,.022,nh),line:lch(.38,.022,nh),ink:lch(.96,.012,nh),muted:lch(.76,.02,nh)}:{bg:lch(.975,.008,nh),sur:"#ffffff",sunk:lch(.945,.012,nh),line:lch(.88,.014,nh),ink:lch(.23,.035,nh),muted:lch(.47,.03,nh)});
 c.pri=p.fl>.7?(dark?c.field:lch(.38,.12*k,h2)):lch(dark?.74:.46,.13*k,H);
 c.onpri=contrast(c.pri,"#ffffff")>=4.5?"#ffffff":lch(.2,.03,nh);
 c.onfield=contrast(c.field,"#ffffff")>=4.5?"#ffffff":lch(.2,.05,nh);
 c.hot=lch(.86,.165*k,lean(86,H,10));c.honey=lch(.80,.165*k,lean(76,H,10));c.honeyD=lch(.63,.14*k,lean(62,H,10));
 c.pen=dark?lch(.17,.03,nh):lch(.24,.05,nh);c.wing=lch(dark?.9:.97,.02,h2);
 const g=lean(132,H,26);c.leaf=lch(dark?.6:.58,.13*k,g);c.leafD=lch(dark?.46:.43,.1*k,g);
 c.sky=dark?lch(.27,.045,250):lch(.93,.035,lean(230,H,20));c.sun=dark?lch(.93,.03,95):c.hot;
 c.far=dark?lch(.32,.05,g):lch(.88,.07*k,g);c.near=dark?lch(.37,.06,g):lch(.82,.095*k,g);c.grass=dark?lch(.41,.065,g):lch(.87,.085*k,g);c.soil=dark?lch(.30,.03,lean(60,H)):lch(.74,.055,lean(70,H));
 c.good=lch(dark?.78:.48,.13,lean(152,H,6));c.warn=lch(dark?.82:.52,.13,lean(66,H,6));c.bad=lch(dark?.72:.50,.18,lean(26,H,4));
 c.st={};for(const s in STATES){const[h,L,C]=STATES[s];c.st[s]={fill:lch(L,C*k,lean(h,H,8)),edge:lch(L<.4?L+.2:Math.max(.2,L-.24),C*(L<.4?1.6:.8)*k,lean(h,H,8)),lite:lch(Math.min(.97,L+.12),C*.6*k,lean(h,H,8))}}
 return c}
// The checks shown on the page: words, buttons, and how far apart the state colours sit.
function audit(p){const o=[];for(const d of[false,true]){const c=palette(p,d);o.push({dark:d,text:contrast(c.ink,c.bg),muted:contrast(c.muted,c.sur),button:contrast(c.pri,c.onpri),shape:Math.max(contrast(c.pen,c.grass),contrast(c.ink,c.grass))})}
 const c=palette(p,false),K=Object.keys(c.st),near={};for(const kind in CVD){let m=[999];for(let i=0;i<K.length;i++)for(let j=i+1;j<K.length;j++){const g=gap(c.st[K[i]].fill,c.st[K[j]].fill,kind);if(g<m[0])m=[g,K[i],K[j]]}near[kind]=m}return{modes:o,near}}
