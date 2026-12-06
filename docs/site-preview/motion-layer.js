(function(){
if(window.__ml)return;window.__ml=1;
var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;var t=document.getElementById(a.getAttribute('href').slice(1));if(t){e.preventDefault();e.stopPropagation();t.scrollIntoView({behavior:RM?'auto':'smooth'})}},true);
function start(){
/* dock */
var items=[['thesis','Thesis'],['umap-interrogated','Demo'],['pipeline','Method'],['whatwedo','What we do'],['founders','Team'],['portal','Portal'],['contact','Book']];
if(innerWidth<600)items=items.filter(function(i){return ['thesis','umap-interrogated','founders','contact'].indexOf(i[0])>-1});
var d=document.createElement('nav');d.id='ml-dock';d.setAttribute('aria-label','Sections');
items.forEach(function(i){if(!document.getElementById(i[0]))return;var a=document.createElement('a');a.href='#'+i[0];a.textContent=i[1];a.dataset.t=i[0];a.onclick=function(e){e.preventDefault();document.getElementById(i[0]).scrollIntoView({behavior:RM?'auto':'smooth'})};d.appendChild(a)});
document.body.appendChild(d);
d.addEventListener('pointermove',function(e){[].forEach.call(d.children,function(a){var r=a.getBoundingClientRect(),k=Math.max(0,1-Math.abs(e.clientX-(r.left+r.width/2))/110);a.style.transform='translateY('+(-5*k)+'px) scale('+(1+.16*k)+')'})});
d.addEventListener('pointerleave',function(){[].forEach.call(d.children,function(a){a.style.transform=''})});
function upd(){var y=scrollY+innerHeight*.4,cur=null;items.forEach(function(i){var e=document.getElementById(i[0]);if(e&&e.getBoundingClientRect().top+scrollY<=y)cur=i[0]});
[].forEach.call(d.children,function(a){a.classList.toggle('act',a.dataset.t===cur)});d.classList.toggle('on',scrollY>innerHeight*.5)}
addEventListener('scroll',upd,{passive:true});upd();
/* scramble: text nodes, settles fast */
var G='!<>-_/[]{}=+*^?#ACGT01';
function scr(el,ms){if(RM||el.__s)return;el.__s=1;var tn=[],w=document.createTreeWalker(el,4),n;while(n=w.nextNode())if(n.nodeValue.trim())tn.push([n,n.nodeValue]);
var t0=performance.now();(function f(t){var p=Math.min(1,(t-t0)/ms);tn.forEach(function(x){var s=x[1],o='';for(var i=0;i<s.length;i++){var c=s[i];o+=(c===' '||i<s.length*p)?c:G[Math.random()*G.length|0]}x[0].nodeValue=o});
if(p<1)requestAnimationFrame(f);else tn.forEach(function(x){x[0].nodeValue=x[1]})})(t0)}
/* reveal */
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;io.unobserve(e.target);var t=e.target;
if(t.classList.contains('ml-hide')){t.classList.add('ml-in');t.classList.remove('ml-hide')}
if(t.dataset.scr)scr(t,420)})},{threshold:.25});
[].forEach.call(document.querySelectorAll('section h2'),function(h){h.dataset.scr=1;io.observe(h)});
var bk=document.querySelector('section[aria-label="Backing"] p');if(bk){bk.dataset.scr=1;io.observe(bk)}
[].forEach.call(document.querySelectorAll('section > div > p:first-child, section h2 + p'),function(p){if(RM||p.getBoundingClientRect().top<innerHeight)return;p.classList.add('ml-hide');io.observe(p)});
/* thesis word roll */
var em=document.querySelector('#thesis em');if(em&&!RM){var words=['interrogate it.','query it.','reanalyze it.','interrogate it.'],txt=em.textContent;
var box=document.createElement('span');box.className='ml-roll';var in_=document.createElement('span');box.appendChild(in_);
words.forEach(function(wd){var s=document.createElement('span');s.textContent=wd;in_.appendChild(s)});
var ws=[];em.textContent='';em.appendChild(box);
requestAnimationFrame(function(){ws=[].map.call(in_.children,function(s){return s.getBoundingClientRect().width});box.style.width=ws[0]+'px'});
var k=0,run=false;new IntersectionObserver(function(es,o){if(!es[0].isIntersecting||run)return;run=true;var h=box.getBoundingClientRect().height;
var iv=setInterval(function(){k++;in_.style.transform='translateY('+(-k*100/words.length)+'%)';box.style.width=ws[k]+'px';if(k>=words.length-1)clearInterval(iv)},1500)}).observe(em)}
}
if(document.readyState==='complete')setTimeout(start,1200);else addEventListener('load',function(){setTimeout(start,1200)});
})();
