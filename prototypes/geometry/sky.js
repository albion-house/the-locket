'use strict';
// A fixed drawing, never an animated particle system. The seed is part of the
// composition so a star stays in the same place when the handset resizes.
(()=>{
const sky=document.querySelector('#sky');
const rand=(seed)=>()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296};
const palette=[[30,44,125],[28,49,144],[36,61,165],[35,61,167],[35,50,139],[37,46,126]];
let sz='';
function draw(){
 const b=sky.getBoundingClientRect(), d=Math.min(1.65,window.devicePixelRatio||1), w=Math.round(b.width*d),h=Math.round(b.height*d);if(!w||!h||sz===w+':'+h)return;sz=w+':'+h;sky.width=w;sky.height=h;const c=sky.getContext('2d',{alpha:false}),r=rand(183062);const px=c.createImageData(w,h);
 // Paper tooth, local pigment pressure, and blended pools of cobalt.
 for(let y=0;y<h;y++){const Y=y/h,j=Math.min(4,Math.floor(Y*5)),f=Y*5-j;
  for(let x=0;x<w;x++){const X=x/w,k=(y*w+x)*4;const edge=1-0.38*Math.min(1,Math.pow(Math.abs(X-.49)*1.8,2)+Math.pow(Math.abs(Y-.45)*1.35,2));const curl=6*Math.sin(5*X+3*Y)+2.7*Math.cos(19*X-7*Y)+1.7*Math.cos(31*(X*.7+Y));const grit=r(),noise=(grit-.52)*21+(grit>.985?15:0);for(let a=0;a<3;a++){const v=palette[j][a]*(1-f)+palette[j+1][a]*f;px.data[k+a]=v*edge+curl+noise*(a===2?1.15:1)}px.data[k+3]=255;}}
 c.putImageData(px,0,0);const lighter=['#7386d4','#5b70c2','#a298ca','#5a93ca','#403a8a','#8398d0'],darker=['#211952','#2f245c','#152653','#232755'];
 c.lineCap='round';
 for(let i=0;i<w*h/13;i++){const x=r()*w,y=r()*h,L=(1+Math.pow(r(),2)*8)*d,K=(.35+r()*.23+Math.sin(x/w*10+y/h*5)*.11);c.strokeStyle=(i%3===0?darker:lighter)[Math.floor(r()*(i%3===0?darker.length:lighter.length))];c.globalAlpha=.07+r()*.12;c.lineWidth=(.23+r()*.65)*d;c.beginPath();c.moveTo(x,y);c.lineTo(x+L,y-L*K+.28*r()*d);c.stroke()}
 c.globalAlpha=1;c.scale(d,d);
 const W=w/d,H=h/d;
 const pts=[[.10,.09,2.6],[.34,.12,1.6],[.57,.06,1.1],[.84,.10,1.2],[.24,.21,2.8],[.44,.26,1.3],[.09,.32,2.3],[.9,.31,2.8],[.83,.23,1.5],[.90,.45,1.0],[.07,.59,1.5],[.92,.67,2],[.13,.76,2.2],[.34,.70,1.2],[.69,.77,2.9],[.86,.85,1.4],[.49,.88,1.8],[.25,.92,2.9],[.62,.96,1.1],[.52,.20,.9],[.26,.63,1.15],[.74,.61,1],[.03,.87,1.2],[.91,.96,1.3],[.08,.18,1.4],[.46,.05,.9],[.65,.34,1.1]];
 const scale=Math.min(W/390,1.2);
 for(let i=0;i<pts.length;i++){let [x,y,size]=pts[i];x*=W;y*=H;const s=size*scale*(size>2?1.65:1);c.save();c.translate(x,y);c.rotate((r()-.5)*.5);c.fillStyle=size>2?'#edc676':'#dac69b';c.strokeStyle='#a98b67';c.lineWidth=.45*scale;c.beginPath();for(let n=0;n<10;n++){const a=n*Math.PI/5-Math.PI/2,rr=s*(n%2?.40:.85+r()*.3);let X=Math.cos(a)*rr,Y=Math.sin(a)*rr;if(n===0)c.moveTo(X,Y);else c.lineTo(X,Y)}c.closePath();c.fill();if(size>2)c.stroke();c.fillStyle='#fff0b2';c.beginPath();c.arc(-s*.16,-s*.26,Math.max(.22,s*.16),0,2*Math.PI);c.fill();c.restore()}
 // Baked pencil moon: an incised crescent with color laid along its contour,
 // then granular short strokes clipped to the outline, not a glow/filter.
 const R=22*scale;c.save();c.translate(.73*W,.153*H);c.rotate(-.27);
 const moon=new Path2D();moon.moveTo(3*scale,-R);moon.bezierCurveTo(-R*.73,-R*.98,-R*1.13,-R*.37,-R*.94,R*.28);moon.bezierCurveTo(-R*.61,R*1.08,R*.23,R*1.21,R*.84,R*.45);moon.bezierCurveTo(R*.07,R*.75,-R*.49,R*.20,-R*.39,-R*.38);moon.bezierCurveTo(-R*.32,-R*.70,-R*.17,-R*.89,3*scale,-R);moon.closePath();
 c.fillStyle='#efc164';c.fill(moon);c.strokeStyle='#ba884e';c.lineWidth=.8*scale;c.stroke(moon);c.clip(moon);const cres=['#ffe5a0','#fdd073','#f1aa48','#d79744','#fcdb83','#ffe8ae'];for(let i=0;i<1450;i++){const x=(r()-.5)*2.3*R,y=(r()-.5)*2.4*R;c.globalAlpha=.2+r()*.55;c.lineWidth=(.15+r()*.55)*scale;c.strokeStyle=cres[Math.floor(r()*cres.length)];c.beginPath();c.moveTo(x,y);c.lineTo(x+(1+r()*3)*scale,y-(.45+r()*1.9)*scale);c.stroke()}c.restore();
}
let timer=0;draw();window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(draw,70)});
})();
