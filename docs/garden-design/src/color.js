// Colour engine. Every colour is computed in OKLCH; the palettes that use it are in modern.js.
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
