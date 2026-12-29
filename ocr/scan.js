// 소견서 사진을 이 기기 안에서 읽는다. 사진은 어디에도 보내거나 저장하지 않는다.
// 1) 사진 전체에서 "이름", "연락처" 같은 칸 이름을 찾고 2) 양식을 반듯하게 편 뒤 3) 칸마다 따로 읽는다.
import './tesseract.min.js';
const here=new URL('.',import.meta.url).href;
// 양식의 칸 이름 위치 (왼쪽 끝, 세로 가운데). 칸 사이 간격은 실제 소견서에서 잰 비율이다
const AT={이름:[100,500],기수:[100,570],연락처:[100,640],구분:[100,780],출석등급:[100,850],학교:[100,920],성별:[870,500],생년월일:[870,570],교구:[870,640],그룹:[870,710],직분:[870,780],전공:[870,920],교적:[87,419],소견:[89,1008],현재상태:[104,1096],다음년도:[105,1213],전체소견:[705,1083],작성자:[97,2159],그룹장:[492,2241]};
const solve=(A,b)=>{const n=b.length;A=A.map((r,i)=>[...r,b[i]]);for(let i=0;i<n;i++){let p=i;for(let j=i;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;[A[i],A[p]]=[A[p],A[i]];for(let j=0;j<n;j++)if(j!==i){const f=A[j][i]/A[i][i];for(let k=i;k<=n;k++)A[j][k]-=f*A[i][k]}}return A.map((r,i)=>r[n]/r[i])};
// 양식 좌표 -> 사진 좌표. persp 가 아니면 기울기만 맞춘다
function fit(m,persp){
 const n=persp?8:6,M=[...Array(n)].map(()=>Array(n).fill(0)),v=Array(n).fill(0);
 for(const {f,p} of m){const [x,y]=f.map(a=>a/1e3),[X,Y]=p.map(a=>a/1e3);for(const [r,t] of [[[x,y,1,0,0,0,-x*X,-y*X],X],[[0,0,0,x,y,1,-x*Y,-y*Y],Y]])for(let a=0;a<n;a++){v[a]+=r[a]*t;for(let b=0;b<n;b++)M[a][b]+=r[a]*r[b]}}
 for(let i=0;i<n;i++)M[i][i]+=1e-7;
 return [...solve(M,v),0,0].slice(0,8);
}
const go=(h,x,y)=>{x/=1e3;y/=1e3;const d=h[6]*x+h[7]*y+1;return [1e3*(h[0]*x+h[1]*y+h[2])/d,1e3*(h[3]*x+h[4]*y+h[5])/d]};
const like=(a,b)=>{const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let q=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,q+(a[i-1]!==b[j-1]));q=t}}return 1-d[b.length]/Math.max(a.length,b.length)};
function locate(lines,W){
 const c=[];
 // '연 락 처'처럼 띄어 읽힌 칸 이름도 이어서 찾는다
 for(const {words:w} of lines)for(let i=0;i<w.length;i++)for(let j=i,t='';j<w.length&&j<i+4;j++){t+=w[j].text.replace(/[^가-힣]/g,'');if(t)for(const k in AT)if(k.length<3?t===k:like(t,k)>=.66)c.push({k,f:AT[k],p:[w[i].bbox.x0,(w[i].bbox.y0+w[i].bbox.y1)/2]})}
 const err=(h,m)=>{const q=go(h,...m.f);return Math.hypot(q[0]-m.p[0],q[1]-m.p[1])};
 const keep=(h,lim)=>{const best={};for(const m of c){const e=err(h,m);if(e<lim&&(!best[m.k]||e<best[m.k].e))best[m.k]={...m,e}}return Object.values(best)};
 let top=[];
 for(const a of c)for(const b of c){ // 두 칸으로 크기와 기울기를 어림잡고, 가장 많은 칸이 맞는 짝을 고른다
  const fx=b.f[0]-a.f[0],fy=b.f[1]-a.f[1],px=b.p[0]-a.p[0],py=b.p[1]-a.p[1],n=fx*fx+fy*fy;if(n<9e4)continue;
  const s=(px*fx+py*fy)/n,r=(py*fx-px*fy)/n;if(s*1700<W*.4||s*1700>W*2||Math.abs(r/s)>.35)continue;
  const m=keep([s,-r,(a.p[0]-s*a.f[0]+r*a.f[1])/1e3,r,s,(a.p[1]-r*a.f[0]-s*a.f[1])/1e3,0,0],W*.05);if(m.length>top.length)top=m;
 }
 if(top.length<6)return null;
 for(const [persp,lim] of [[0,.035],[1,.02],[1,.012],[1,.012]]){const m=keep(fit(top,persp&&top.length>=8),W*lim);if(m.length>=6)top=m}
 const right=top.filter(m=>m.f[0]>600).length,low=top.filter(m=>m.f[1]>1000).length;
 if(right<2||low<2)return null;
 // 종이가 휜 만큼은 가까운 칸 이름이 어긋난 정도로 고친다
 const h=fit(top,top.length>=8),off=top.map(m=>{const q=go(h,...m.f);return [m.f[0],m.f[1],m.p[0]-q[0],m.p[1]-q[1]]});
 return (x,y)=>{const q=go(h,x,y);let n=1/9e4,a=0,b=0;for(const [u,v,dx,dy] of off){const w=1/((x-u)**2+(y-v)**2+900);n+=w;a+=w*dx;b+=w*dy}return [q[0]+a/n,q[1]+b/n]};
}
// 그림자와 종이 색을 지워 흰 바탕에 검은 글씨로 만든다
function clean(g,w,h){
 const T=64,cw=Math.ceil(w/T),ch=Math.ceil(h/T),bg=new Float32Array(cw*ch);
 for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){const a=[];for(let y=j*T;y<Math.min(h,j*T+T);y+=4)for(let x=i*T;x<Math.min(w,i*T+T);x+=4)a.push(g[y*w+x]);a.sort((p,q)=>p-q);bg[j*cw+i]=a[a.length*.75|0]||1}
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),im=x.createImageData(w,h);
 for(let y=0;y<h;y++){const v=Math.min(ch-1,Math.max(0,y/T-.5)),j=v|0,b=v-j,J=Math.min(ch-1,j+1);for(let q=0;q<w;q++){const u=Math.min(cw-1,Math.max(0,q/T-.5)),i=u|0,a=u-i,I=Math.min(cw-1,i+1);
  const B=(bg[j*cw+i]*(1-a)+bg[j*cw+I]*a)*(1-b)+(bg[J*cw+i]*(1-a)+bg[J*cw+I]*a)*b,o=Math.max(0,Math.min(255,(g[y*w+q]/B-.45)*510)),k=(y*w+q)*4;im.data[k]=im.data[k+1]=im.data[k+2]=o;im.data[k+3]=255}}
 x.putImageData(im,0,0);return c;
}
function flat(src,h,[x0,y0,x1,y1],S=1.5){
 const w=Math.round((x1-x0)*S),H=Math.round((y1-y0)*S),g=new Float32Array(w*H);
 for(let y=0;y<H;y++)for(let x=0;x<w;x++){let [u,v]=h(x0+x/S,y0+y/S);u=Math.max(0,Math.min(src.w-2,u));v=Math.max(0,Math.min(src.h-2,v));const i=u|0,j=v|0,a=u-i,b=v-j,k=j*src.w+i,d=src.g;g[y*w+x]=(d[k]*(1-a)+d[k+1]*a)*(1-b)+(d[k+src.w]*(1-a)+d[k+src.w+1]*a)*b}
 return clean(g,w,H);
}
// 칸 가운데 글자만 남기고 위아래 칸 선은 버린다. 비었거나 줄표(—)뿐이면 null
function trim(c){
 const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;
 let m=255;for(let y=h*.28|0;y<h*.72;y++)for(let x=0;x<w;x++)m=Math.min(m,d[(y*w+x)*4]);if(m>170)return null;
 const T=Math.max(120,m+(255-m)*.55),row=[...Array(h)].map((_,y)=>{let n=0;for(let x=0;x<w;x++)if(d[(y*w+x)*4]<T)n++;return n>1});
 let a=-1,b=-1;for(let y=h*.28|0;y<h*.72;y++)if(row[y]){if(a<0)a=y;b=y}if(a<0)return null;
 const near=(y,s)=>{for(let k=1;k<4;k++)if(row[y+s*k])return y+s*k;return -1};for(let n;a>0&&(n=near(a,-1))>=0;)a=n;for(let n;b<h-1&&(n=near(b,1))>=0;)b=n;
 if(b-a<15)return null;
 let l=w,r=0;for(let y=a;y<=b;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4]<T){if(x<l)l=x;if(x>r)r=x}
 const P=18,o=document.createElement('canvas');o.width=r-l+1+P*2;o.height=b-a+1+P*2;const x=o.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,o.width,o.height);x.drawImage(c,l,a,r-l+1,b-a+1,P,P,r-l+1,b-a+1);return o;
}
// 소견 칸의 옅은 양옆 테두리를 지운다: 줄마다 진한 글자가 시작하고 끝나는 곳 바깥은 하얗게
function edge(c){
 const w=c.width,h=c.height,x=c.getContext('2d'),d=x.getImageData(0,0,w,h).data,B=24,m=75;x.fillStyle='#fff';
 for(let y=0;y<h;y+=B){const ink=q=>{let n=0;for(let j=y;j<Math.min(h,y+B);j++)if(d[(j*w+q)*4]<90)n++;return n>2};let l=0,r=w-1;while(l<m&&!ink(l))l++;while(r>w-m&&!ink(r))r--;x.fillRect(0,y,Math.max(0,l-5),B);x.fillRect(r+6,y,w,B)}
 return c;
}
// 종이에서 줄이 바뀐 곳을 이어 붙인다. 낱말 가운데서 바뀐 줄은 붙이고, 토씨나 어미로 끝난 줄은 띄운다
function join(lines){
 const right=Math.max(...lines.map(l=>l.x1)),gap=lines.slice(1).map((l,i)=>l.y-lines[i].y).sort((a,b)=>a-b)[(lines.length-1)>>1]||1;let o='';
 lines.forEach((l,i)=>{const n=lines[i+1];o+=l.t;if(!n)return;
  if(n.y-l.y>gap*1.6)o+='\n\n';else if(l.x1<right-90)o+='\n';
  else if(/[.!?,)]$/.test(l.t)||/(^|\s)(및|것|더|잘|그)$/.test(l.t)||/[가-힣](이|는|은|며|히|에|로|어|려|고|면|서|한|할|된|을|를|도|게|지|의|과|와|던)$/.test(l.t)&&!/^(에는|에도|에서|을 |를 |은 |는 |니다|습니다)/.test(n.t))o+=' '});
 return o;
}
// 글자 하나를 보기 가운데서 고른다 (한 글자짜리 칸은 글자 읽기가 자주 놓친다)
function pick(c,set){
 if(!c)return '';
 const N=24,shape=c=>{const t=trim(c);if(!t)return null;const o=document.createElement('canvas');o.width=o.height=N;const x=o.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,N,N);const w=t.width-36,h=t.height-36,k=N/Math.max(w,h);x.drawImage(t,18,18,w,h,(N-w*k)/2,(N-h*k)/2,w*k,h*k);const d=x.getImageData(0,0,N,N).data,v=[...Array(N*N)].map((_,i)=>255-d[i*4]),m=v.reduce((a,b)=>a+b)/v.length,q=v.map(a=>a-m),n=Math.hypot(...q);return q.map(a=>a/n)};
 const a=shape(c);if(!a)return '';let best=['',.6];
 for(const ch of set){const o=document.createElement('canvas');o.width=o.height=120;const x=o.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,120,120);x.fillStyle='#000';x.font='64px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(ch,60,60);const b=shape(o),r=b?a.reduce((t,z,i)=>t+z*b[i],0):0;if(r>best[1])best=[ch,r]}
 return best[0];
}
export async function scan(file,step=()=>{}){
 step('사진을 여는 중');
 const url=URL.createObjectURL(file),img=new Image();try{await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url})}catch{throw Error('사진을 열지 못했어요. 다른 사진으로 해 주세요.')}finally{URL.revokeObjectURL(url)}
 const k=Math.min(1,3000/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height).data,src={w:c.width,h:c.height,g:new Uint8Array(c.width*c.height)};
 for(let i=0;i<src.g.length;i++)src.g[i]=(d[i*4]*77+d[i*4+1]*150+d[i*4+2]*29)>>8;c.width=c.height=0;
 step('글자 읽기를 준비하는 중 (처음 한 번은 조금 걸려요)');
 const w=await Tesseract.createWorker('kor',1,{workerPath:here+'worker.min.js',corePath:here,langPath:here,workerBlobURL:false,cacheMethod:'none'});
 try{
  step('양식을 찾는 중');
  const z=Math.min(1,1500/Math.min(src.w,src.h)),all={w:src.w,h:src.h,g:src.g},one=flatAll(all,z);
  await w.setParameters({tessedit_pageseg_mode:'11'});
  const r=await w.recognize(one,{},{text:false,blocks:true}),rows=(r.data.blocks||[]).flatMap(b=>b.paragraphs).flatMap(p=>p.lines);
  const at=locate(rows,one.width);if(!at)throw Error('소견서 양식을 찾지 못했어요. 종이가 사진에 꽉 차게, 바로 위에서 다시 찍어 주세요.');
  const h=(x,y)=>at(x,y).map(a=>a/z); // 줄인 사진 좌표를 원래 크기로
  const cell=async(box,only='',mode='7')=>{await w.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:only});if(mode==='6')return (await w.recognize(edge(flat(src,h,box)),{},{text:true,blocks:true})).data;let o={text:'',confidence:-1};for(const z of [1.5,2.2]){const c=trim(flat(src,h,box,z));if(!c)break;const d=(await w.recognize(c,{},{text:true})).data,all=[...(o.all||[]),d.text];if(d.confidence>o.confidence)o=d;o.all=all}return o};
  const L=r=>[300,r-26,840,r+25],R=r=>[1070,r-26,1600,r+25],tidy=s=>{s=s.replace(/\s+/g,' ').replace(/^[^가-힣A-Za-z0-9(]+|[^가-힣A-Za-z0-9)!?.]+$/g,'').trim();return /[가-힣A-Za-z0-9]/.test(s)?s:''};
  const text=async(...a)=>tidy((await cell(...a)).text),num='0123456789-';
  step('칸을 읽는 중');
  // 숫자는 틀리면 곤란하므로, 두 번 읽어 서로 다르면 비워 둔다
  const sure=(o,fn)=>{const a=[...new Set((o.all||[]).map(fn).filter(Boolean))];return a.length===1?a[0]:''};
  const v={};
  const title=rows.map(l=>/소\s*견\s*서[^가-힣]+([가-힣\s]{2,8})/.exec(l.words.map(a=>a.text).join(' '))?.[1].replace(/\s/g,'')).find(t=>t?.length>1&&t.length<5);
  v.name=title||(await text(L(500))).replace(/\s/g,'');
  v.gi=sure(await cell(L(570)),t=>{const q=/\d{2}/.exec(t);return q&&q[0]+'기'});
  v.phone=sure(await cell(L(640),num),t=>{const p=/01\d-?\d{3,4}-?\d{4}/.exec(t.replace(/[^\d-]/g,''));return p&&p[0].replace(/\D/g,'').replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3')});
  const n=async b=>/\d+/.exec((await cell(b)).text)?.[0]||'',team=await n(L(710)),area=await n(R(640)),group=await n(R(710));
  v.team=[area&&area+'교구',team&&team+'팀',group&&group+'그룹'].filter(Boolean).join(' ');
  v.worship=(await text(L(780))).replace(/\s/g,'');v.worship=['토요예배','주일예배','래사랑','군지체'].find(t=>like(v.worship,t)>.6)||v.worship;v.grade=pick(flat(src,h,L(850)),'ABCDEF');
  v.gender=pick(flat(src,h,R(500)),'남여');
  v.birth=sure(await cell(R(570),num),t=>{const b=/(\d{4})-?(\d\d)-?(\d\d)/.exec(t.replace(/[^\d-]/g,''));return b&&b.slice(1).join('-')});
  v.role=await text(R(780));v.plt=/수료/.test(await text(R(850)))?'수료':'';
  v.job=[await text(L(920)),await text(R(920))].filter(Boolean).join(' ');
  v.now=await text([90,1120,660,1174]);v.plan=await text([90,1238,660,1292]);
  const foot=(await cell([440,2194,1260,2292],'','6')).text,who=/장[^가-힣\d]*([가-힣]\s?[가-힣]\s?[가-힣]{0,2})/.exec(foot)?.[1],wp=/01\d\D{0,3}\d{4}\D{0,3}\d{4}/.exec(foot)?.[0].replace(/\D/g,'').replace(/^(\d{3})(\d{4})(\d{4})$/,'$1-$2-$3')||'';
  v.prev=who?`${who.replace(/\s/g,'')} 그룹장${v.team?` (${v.team})`:''}${wp?' '+wp:''}`:wp;
  step('소견을 읽는 중');
  const o=await cell([692,1114,1648,2084],'','6');
  const ls=(o.blocks||[]).flatMap(q=>q.paragraphs).flatMap(p=>p.lines).map(l=>{const q=l.words.filter(a=>/[가-힣A-Za-z0-9]/.test(a.text)||a.confidence>60);return {t:(l.text||'').replace(/^[^가-힣A-Za-z0-9("'“]+|[|ㅣ_、。\s]+$/g,'').trim(),x1:q.length?q.at(-1).bbox.x1:0,y:(l.bbox.y0+l.bbox.y1)/2,c:l.confidence}}).filter(l=>/[가-힣]/.test(l.t)&&l.c>35);
  v.opinion=ls.length?join(ls):'';
  return v;
 }finally{w.terminate()}
}
function flatAll(s,z){const w=Math.round(s.w*z),h=Math.round(s.h*z),g=new Float32Array(w*h),n=Math.max(1,Math.round(1/z));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=Math.min(s.w-n,x/z|0),v=Math.min(s.h-n,y/z|0);let t=0;for(let j=0;j<n;j++)for(let i=0;i<n;i++)t+=s.g[(v+j)*s.w+u+i];g[y*w+x]=t/n/n}return clean(g,w,h)}
