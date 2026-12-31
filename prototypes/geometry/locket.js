(()=>{
'use strict';
// A leaf is a 205-by-187 plane rotating about a vertical hinge. The backing is
// fixed to the hinge. Orthographic projection keeps the pencil contours intact.
const get=id=>document.getElementById(id), pose=get('pose'),back=get('backleaf'), lid=get('frontleaf'), left=get('leftinside'), edge=get('leafEdge'),hinge=get('hinge'),btn=get('pendant'),ins=get('inscription');
const clamp=(a,x,b)=>Math.max(a,Math.min(x,b));
const ease=t=>t*t*(3-2*t);
const sx=4,offset=5.2,cy=92;
// Trace the actual heart rather than approximating it as a rectangle. A thin
// extrusion turns edge-on at 90 degrees; the back of the lid is a new face,
// not an unflipped copy of its engraving.
const NS='http://www.w3.org/2000/svg',path=get('heart'),L=path.getTotalLength(),N=68;
const ring=Array.from({length:N},(_,i)=>path.getPointAtLength(i*L/N));
const minU=Math.min(...ring.map(p=>p.x-sx)),maxU=Math.max(...ring.map(p=>p.x-sx));
const walls=ring.map(()=>{const p=document.createElementNS(NS,'path');p.setAttribute('stroke-linejoin','round');p.setAttribute('stroke-width','.35');edge.appendChild(p);return p});
function extrusion(c,sine){
 for(let i=0;i<N;i++){
  const p=ring[i],q=ring[(i+1)%N],dx=q.x-p.x,dy=q.y-p.y,ri=(p.x-sx)*c,rj=(q.x-sx)*c;
  const shade=Math.max(0,Math.min(1,.48+.42*dy/(Math.hypot(dx,dy)||1)-.06*Math.sin(i*.65)));
  const fill='rgb('+[106+108*shade,66+98*shade,36+50*shade].map(Math.round).join(',')+')';
  const e=walls[i],th=offset*sine; e.setAttribute('fill',fill);e.setAttribute('stroke',fill);
  e.setAttribute('d',`M${ri.toFixed(2)} ${p.y.toFixed(2)}L${rj.toFixed(2)} ${q.y.toFixed(2)}l${(-th).toFixed(2)} 0L${(ri-th).toFixed(2)} ${p.y.toFixed(2)}Z`);
 }
}
let phase=0, goal=0,frame=0, start=0, from=0;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
function draw(t){
 const theta=Math.PI*t, c=Math.cos(theta), sine=Math.sin(theta);
 // Thickness is a short normal-axis extrusion. Center the union of the
 // two projected footprints, not the center of the stationary back leaf.
 const lo=Math.min(minU,minU*c-offset*sine,maxU*c-offset*sine),hi=Math.max(maxU,minU*c,maxU*c);
 const center=(lo+hi)/2;
 const fit=374/(hi-lo),cap=1.43;const scale=(cap+fit-Math.hypot(cap-fit,.065))*.5;
 pose.setAttribute('transform',`scale(${scale}) translate(${-center} ${-cy})`);
 back.setAttribute('transform',`translate(${-sx} 0)`);
 const xf=-c*sx-offset*sine;
 const matrix=`matrix(${c} 0 0 1 ${xf} 0)`;
 lid.setAttribute('transform',matrix);lid.setAttribute('visibility',c>0?'visible':'hidden');
 left.setAttribute('transform',`matrix(${-c} 0 0 1 ${-c*sx+208*c} 0)`);
 left.setAttribute('visibility',c<=0?'visible':'hidden');
 // Draw the side wall with a rounded, gold-ink extrusion at the silhouette.
 extrusion(c,sine);
 hinge.setAttribute('transform',`translate(${-sx} 0)`);hinge.setAttribute('opacity',Math.min(1,.25+1.1*sine+Math.max(0,-c)));
 ins.style.opacity=ease(clamp(0,(t-.75)/.25,1));
 ins.setAttribute('aria-hidden',t<.98?'true':'false');
 btn.dataset.phase=t.toFixed(3);
}
function step(now){const distance=Math.abs(goal-from);const t=clamp(0,(now-start)/(1950*distance||1),1);phase=from+(goal-from)*ease(t);draw(phase);if(t<1)frame=requestAnimationFrame(step);else frame=0;}
function toggle(){document.body.classList.add('touched');goal=1-goal;btn.setAttribute('aria-pressed',String(!!goal));btn.setAttribute('aria-describedby',goal?'open-description':'closed-description');btn.setAttribute('aria-label',goal?'Close the golden locket':'Open the golden locket');if(frame)cancelAnimationFrame(frame);if(reduce.matches){phase=goal;draw(phase);return;}from=phase;start=performance.now();frame=requestAnimationFrame(step);}
btn.addEventListener('click',toggle);
const photo=get('photo'),img=new Image();img.onload=()=>{photo.setAttribute('href',img.src);photo.setAttribute('visibility','visible');get('placeholder').setAttribute('display','none');};
// The private publishing pipeline supplies this sanitized JPEG outside Git.
img.src='../../assets/portrait.jpg';
draw(0);
})();
