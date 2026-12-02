/* ShanhaiWeChatVfxKernel.js v2.0.0 - 0-DOM 0-GC WeChat MiniGame VFX Micro-Kernel */
(function(G){
var M=Math,mn=M.min,mx=M.max,ab=M.abs,pw=M.pow,sn=M.sin,cs=M.cos,F32=Float32Array,F64=Float64Array,U8=Uint8Array,I8=Int8Array;
var OP='globalCompositeOperation',AL='globalAlpha',SOV='source-over',LT='lighter',PB='subpackages/pkg_art_hd/art/',PQ='_png8_pq.png';
var HDP={smoke:PB+'fx_fire_smoke_4x4'+PQ,core:PB+'fx_fire_core_4x4'+PQ,nether:PB+'fx_shanhai_fire_nether_4x4.png',frost:PB+'fx_frost_decal_2x2'+PQ,slash:PB+'fx_slash_arc_4x2'+PQ,lightning:PB+'fx_lightning_beam_1x4'+PQ,loot:PB+'fx_loot_aura_pack'+PQ};
var HK=['smoke','core','nether','frost','slash','lightning','loot'],EX=[['frostImg','frostDecalAtlas',256,256,128,128,2,2,8],['slashImg','slashAtlas',128,128,96,96,4,2,16],['lightningImg','lightningAtlas',512,64,256,32,1,4,32],['lootImg','lootAuraAtlas',256,256,128,128,2,2,64]],_sh=null;
function allocC(w,h){if(typeof wx<'u'&&wx&&wx.createCanvas){try{var c=wx.createCanvas();if(c){c.width=w|0||16;c.height=h|0||16;return c;}}catch(e){}}return null;}
function hash2(ix,iy,s){var n=(M.imul(ix,374761393)+M.imul(iy,668265263)+M.imul(s,1442695041))|0;n=M.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;}
function nTile(u,v,fr,sd){var x=((u%1+1)%1)*fr,y=((v%1+1)%1)*fr,x0=x|0,y0=y|0,fx=x-x0,fy=y-y0;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);var x1=(x0+1)%fr,y1=(y0+1)%fr;x0%=fr;y0%=fr;return(hash2(x0,y0,sd)+(hash2(x1,y0,sd)-hash2(x0,y0,sd))*fx)*(1-fy)+(hash2(x0,y1,sd)+(hash2(x1,y1,sd)-hash2(x0,y1,sd))*fx)*fy;}
function dr(x,m,f,cw,ch,dx,dy,w,h){x.drawImage(m,(f&3)*cw,(f>>2)*ch,cw,ch,dx|0,dy|0,w|0,h|0);}
function cl(v){return v<0?0:v>1?1:v;}
function aF(t,s,n){var k=s.split(',');for(var i=0;i<k.length;i++)t[k[i]]=new F32(n);}
function K(o){
var t=this;o=o||{};t.w=o.width||375;t.h=o.height||812;
var mf=t.maxFlames=o.maxFlames||96,ms=t.maxSparks=o.maxSparks||256,mb=t.maxBolts=o.maxBolts||16,md=t.maxDecals=o.maxDecals||32,ml=t.maxSlashes=o.maxSlashes||16;
t.fCount=t.sCount=t.bCount=t.dCount=t.slCount=0;
aF(t,'fx,fy,fvx,fvy,fSize,fAge,fLife,fSeed',mf);t.fKind=new U8(mf);
aF(t,'sx,sy,svx,svy,sAge,sLife,sSize',ms);t.sKind=new U8(ms);
aF(t,'bAge,bLife',mb);t.bPtsX=new F32(mb*17);t.bPtsY=new F32(mb*17);
aF(t,'dx,dy,dSize,dAge,dLife',md);t.dFrame=new U8(md);
aF(t,'slx,sly,slSize,slRot,slAge,slLife',ml);t.slFlip=new I8(ml);
t._hitStopId=t._hitStopEndMs=t.trauma=t.shakeX=t.shakeY=t.shakeRot=t._clock=t._fSeq=t._flashPtr=t.flashAlpha=0;
t._csF=-1;t._flashTimestamps=new F64(3);t._sceneTag='';t.lumScale=.25;
t.lumCanvas=allocC(mx(16,(t.w*.25)|0),mx(16,(t.h*.25)|0));t.lumCtx=t.lumCanvas&&t.lumCanvas.getContext?t.lumCanvas.getContext('2d'):null;
t.holeSprite=t._bakeRadialGlow(64,'rgba(0,0,0,0.96)','rgba(0,0,0,0.45)');
t.emberSprites=[t._bakeRadialGlow(16,'rgba(255,250,220,1)','rgba(255,160,40,0.5)'),t._bakeRadialGlow(16,'rgba(255,120,25,1)','rgba(180,25,5,0.4)'),t._bakeRadialGlow(16,'rgba(180,235,255,1)','rgba(50,130,255,0.45)')];
t.atlasCellW=t.atlasCellH=48;t.smokeAtlas=t.coreAtlas=t.netherCoreAtlas=t.frostDecalAtlas=t.slashAtlas=t.lightningAtlas=t.lootAuraAtlas=null;
t.hdTier='L0';t.hdMask=t.l0BakeMs=0;t.l0Ready=false;t._hdS={};t._hdR={};t._bakeL0Atlases();
}
var P=K.prototype;
P._bakeRadialGlow=function(sz,c0,c1){var c=allocC(sz,sz);if(!c||!c.getContext)return null;var x=c.getContext('2d');if(!x||!x.createRadialGradient)return c;var r=sz*.5,g=x.createRadialGradient(r,r,0,r,r,r);g.addColorStop(0,c0);g.addColorStop(.45,c1);g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,sz,sz);return c;};
P._bakeL0Atlases=function(){
var t=this;if(t.l0Ready)return true;
var t0=Date.now(),clz=48,sz=192,sc=allocC(sz,sz),cc=allocC(sz,sz),nc=allocC(sz,sz);if(!sc||!cc||!nc)return false;
var sX=sc.getContext('2d'),cX=cc.getContext('2d'),nX=nc.getContext('2d');if(!sX||!cX||!nX||!sX.createImageData)return false;
var sI=sX.createImageData(sz,sz),cI=cX.createImageData(sz,sz),nI=nX.createImageData(sz,sz),sd=sI.data,cd=cI.data,nd=nI.data,f,py,px;
for(f=0;f<16;f++)for(var ph=f/16,gx=(f&3)*clz,gy=(f>>2)*clz,py=0;py<clz;py++){
var yy=py/clz,hU=1-yy,bY=.42*M.log(1+hU/.42),wP=.72*pw(mx(1-hU*.88,0),.62)*mn(1,mx(.18,hU*6.5));
for(px=0;px<clz;px++){
var xx=px/clz,xc=xx*2-1,ds=ab(xc)/mx(wP,.01),sD=ab(xc)/mx(wP*1.32,.01);
var pM=mx(0,1-ds*ds)*cl((1-hU)*2.2),sM=mx(0,1-sD*sD)*cl((1.05-hU*.92)*1.8);
var n1=cl((nTile(xx*.5,bY*.5-ph,4,11)-.5)*1.35+.56),n2=cl((nTile(xx+.31,bY-ph*2,8,23)-.5)*1.35+.56),n3=1-ab(nTile(xx*2+.67,bY*2-ph*4,16,37)*2-1);
var prd=mx(mn(1.5,n1*n2*4*n3*n3)*pM,0),er=mn(1,prd*M.sqrt(prd)),ix=((gy+py)*sz+gx+px)<<2,sa=mn(.88,sM*n1*n2*2);
if(sa>.01){var lt=.35+.65*hU;sd[ix]=((.18*(1-hU)+.07*lt)*255)|0;sd[ix+1]=((.06*(1-hU)+.055*lt)*255)|0;sd[ix+2]=((.04*(1-hU)+.055*lt)*255)|0;sd[ix+3]=(sa*255)|0;}
var tp=mn(1,er*(1.18-.32*hU)),e2=er*255;
cd[ix]=(mn(1,tp*2.15)*e2)|0;cd[ix+1]=(cl((tp-.2)*1.65)*e2)|0;cd[ix+2]=(cl((tp-.64)*2.4)*e2)|0;cd[ix+3]=255;
nd[ix]=(cl((tp-.15)*1.4)*e2)|0;nd[ix+1]=(mn(1,tp*1.65)*e2)|0;nd[ix+2]=(mn(1,tp*2.35)*e2)|0;nd[ix+3]=255;
}}
sX.putImageData(sI,0,0);cX.putImageData(cI,0,0);nX.putImageData(nI,0,0);
t.atlasCellW=t.atlasCellH=clz;t.smokeAtlas=sc;t.coreAtlas=cc;t.netherCoreAtlas=nc;t.l0BakeMs=Date.now()-t0;t.l0Ready=true;return true;
};
K.preuploadMipAtlas=function(im,sW,sH,dW,dH,clz,rw){if(!im)return null;clz=clz||4;rw=rw||4;var c=allocC(dW*clz,dH*rw);if(!c||!c.getContext)return im;var g=c.getContext('2d');if(!g)return im;for(var r=0;r<rw;r++)for(var j=0;j<clz;j++)g.drawImage(im,j*sW,r*sH,sW,sH,j*dW,r*dH,dW,dH);return c;};
K.bakeStatusVariant=function(im,sx,sy,sw,sh,dW,dH,tn){if(!im)return null;var c=allocC(dW,dH);if(!c||!c.getContext)return null;var g=c.getContext('2d');if(!g)return null;try{g.clearRect(0,0,dW,dH);g.drawImage(im,sx,sy,sw,sh,0,0,dW,dH);g[OP]='source-atop';g.fillStyle=tn;g.fillRect(0,0,dW,dH);g[OP]=SOV;return c;}catch(e){return null;}};
P.resize=function(w,h){var t=this,nw=w|0||375,nh=h|0||812;if(nw===t.w&&nh===t.h)return;t.w=nw;t.h=nh;if(t.lumCanvas){t.lumCanvas.width=mx(16,(nw*t.lumScale)|0);t.lumCanvas.height=mx(16,(nh*t.lumScale)|0);}};
P.upgradeHdAtlases=function(sI,cI,nI,sC,cW,cH,ex){var t=this,sc=sC||128,dW=cW||88,dH=cH||104,up=0;if(sI){t.smokeAtlas=K.preuploadMipAtlas(sI,sc,sc,dW,dH,4,4);t.hdMask|=1;up=1;}if(cI){t.coreAtlas=K.preuploadMipAtlas(cI,sc,sc,dW,dH,4,4);t.hdMask|=2;up=1;}if(nI){t.netherCoreAtlas=K.preuploadMipAtlas(nI,sc,sc,dW,dH,4,4);t.hdMask|=4;up=1;}if(up){t.atlasCellW=dW;t.atlasCellH=dH;if((t.hdMask&3)===3)t.hdTier='L1';}if(ex)t.upgradeExtraAtlases(ex);};
P.upgradeExtraAtlases=function(ex){var t=this;if(!ex)return;for(var i=0;i<EX.length;i++){var e=EX[i],im=ex[e[0]];if(im){t[e[1]]=K.preuploadMipAtlas(im,e[2],e[3],e[4],e[5],e[6],e[7]);t.hdMask|=e[8];}}};
P.syncSubpackageHd=function(cn,mkFn){
var t=this,mk=mkFn||function(c){if(typeof wx<'u'&&wx&&wx.createImage){try{return wx.createImage();}catch(e){}}if(c&&c.createImage){try{return c.createImage();}catch(e){}}return null;};
for(var i=0;i<HK.length;i++)(function(k){
var st=t._hdS[k];if(st==='loading'||st==='ready')return;var im=mk(cn);if(!im)return;t._hdS[k]='loading';
im.onload=function(){if((im.naturalWidth||im.width||0)<128||(im.naturalHeight||im.height||0)<128){t._hdS[k]='failed';return;}t._hdS[k]='ready';t._hdR[k]=im;if(k==='smoke'||k==='core'){if(t._hdR.smoke&&t._hdR.core&&(t.hdMask&3)!==3)t.upgradeHdAtlases(t._hdR.smoke,t._hdR.core,t._hdR.nether||null,128,88,104);}else if(k==='nether'){if((t.hdMask&3)===3)t.upgradeHdAtlases(null,null,im,128,88,104);}else{var o={};o[k+'Img']=im;t.upgradeExtraAtlases(o);}};
im.onerror=function(){t._hdS[k]='failed';};im.src=HDP[k];
})(HK[i]);
};
P.triggerHitStop=function(ms,setFn){var t=this,now=Date.now(),tE=now+mn(90,mx(16,ms|0));if(tE<=t._hitStopEndMs)return false;t._hitStopEndMs=tE;var tok=++t._hitStopId;if(setFn)setFn(0);setTimeout(function(){if(t._hitStopId===tok){t._hitStopEndMs=0;if(setFn)setFn(1);}},tE-now);return true;};
P.isHitStopActive=function(){return this._hitStopEndMs>Date.now();};
P.getRemainingHitStopMs=function(){var r=this._hitStopEndMs-Date.now();return r>0?r:0;};
P.addTrauma=function(a){this.trauma=mn(1,this.trauma+(a||0));};
P.triggerImpactFlash=function(pk){var t=this,now=Date.now(),old=t._flashTimestamps[t._flashPtr];if(old>0&&now-old<1000)return false;t._flashTimestamps[t._flashPtr]=now;t._flashPtr=(t._flashPtr+1)%3;t.flashAlpha=mn(.35,pk||.25);return true;};
P.spawnFlame=function(x,y,vx,vy,sz,lf,kd){var t=this,i=t.fCount;if(i>=t.maxFlames)return;t.fCount=i+1;t.fx[i]=x;t.fy[i]=y;t.fvx[i]=vx;t.fvy[i]=vy;t.fSize[i]=sz;t.fAge[i]=0;t.fLife[i]=lf>.02?lf:.35;t.fSeed[i]=(i*.6180339)%1;t.fKind[i]=kd|0;};
P.spawnSpark=function(x,y,vx,vy,sz,lf,kd){var t=this,i=t.sCount;if(i>=t.maxSparks)return;t.sCount=i+1;t.sx[i]=x;t.sy[i]=y;t.svx[i]=vx;t.svy[i]=vy;t.sSize[i]=sz;t.sAge[i]=0;t.sLife[i]=lf>.02?lf:.45;t.sKind[i]=kd|0;};
P.spawnBolt=function(x0,y0,x1,y1,jag,lf){var t=this,b=t.bCount;if(b>=t.maxBolts)return;t.bCount=b+1;t.bAge[b]=0;t.bLife[b]=lf>.02?lf:.32;var bs=b*17,bx=t.bPtsX,by=t.bPtsY;bx[bs]=x0;by[bs]=y0;bx[bs+16]=x1;by[bs+16]=y1;var dx=x1-x0,dy=y1-y0,ln=M.hypot(dx,dy)||1,nx=-dy/ln,ny=dx/ln,st=8,am=ln*(jag||.16);while(st>=1){for(var k=st;k<16;k+=st*2){var r=(hash2(k,st,(x0+y1+b*37)|0)*2-1)*am;bx[bs+k]=.5*(bx[bs+k-st]+bx[bs+k+st])+nx*r;by[bs+k]=.5*(by[bs+k-st]+by[bs+k+st])+ny*r;}am*=.58;st>>=1;}};
P.spawnDecal=function(x,y,sz,lf,fr){var t=this,i=t.dCount;if(i>=t.maxDecals){var o=0,ma=-1;for(var j=0;j<t.maxDecals;j++)if(t.dAge[j]>ma){ma=t.dAge[j];o=j;}i=o;}else t.dCount=i+1;t.dx[i]=x;t.dy[i]=y;t.dSize[i]=sz||96;t.dAge[i]=0;t.dLife[i]=lf>.1?lf:2.8;t.dFrame[i]=fr==null?(i&3):(fr&3);};
P.spawnSlash=function(x,y,sz,rot,lf,fl){var t=this,i=t.slCount;if(i>=t.maxSlashes)return;t.slCount=i+1;t.slx[i]=x;t.sly[i]=y;t.slSize[i]=sz||136;t.slRot[i]=rot||0;t.slAge[i]=0;t.slLife[i]=lf>.04?lf:.24;t.slFlip[i]=fl<0?-1:1;};
P.clearScene=function(tag){var t=this;if(tag&&tag===t._sceneTag)return;if(tag)t._sceneTag=tag;t.fCount=t.sCount=t.bCount=t.dCount=t.slCount=t.flashAlpha=t.trauma=t.shakeX=t.shakeY=t.shakeRot=0;};
P.stepCamera=function(dt){var t=this,d=dt>0&&dt<.12?dt:.016;t._csF=++t._fSeq;t._clock+=d;if(t.trauma>0){t.trauma=mx(0,t.trauma-d*1.85);var sh=t.trauma*t.trauma,ck=t._clock;t.shakeX=sh*14*(sn(ck*43)*.65+cs(ck*71)*.35);t.shakeY=sh*14*(cs(ck*37)*.65+sn(ck*67)*.35);t.shakeRot=sh*.022*sn(ck*53);}else t.shakeX=t.shakeY=t.shakeRot=0;if(t.flashAlpha>0)t.flashAlpha=mx(0,t.flashAlpha-d*3.2);};
P.renderDecals=function(x,dt){
var t=this;if(!x||!t.dCount)return;var d=dt>0&&dt<.12?dt:0,pO=x[OP],pA=x[AL],pS=x.strokeStyle,pF=x.fillStyle,pL=x.lineWidth,i=0,at=t.frostDecalAtlas,dx=t.dx,dy=t.dy,ds=t.dSize,da=t.dAge,dl=t.dLife,df=t.dFrame;x[OP]=SOV;
while(i<t.dCount){var ag=da[i]+d;if(ag>=dl[i]){var l=--t.dCount;dx[i]=dx[l];dy[i]=dy[l];ds[i]=ds[l];da[i]=da[l];dl[i]=dl[l];df[i]=df[l];continue;}da[i]=ag;var u=ag/dl[i],al=u<.12?u/.12:(u>.65?(1-u)/.35:1),sz=ds[i];x[AL]=al*.86;if(at){var fr=df[i]&3,cw=at.width>>1,ch=at.height>>1;x.drawImage(at,(fr&1)*cw,(fr>>1)*ch,cw,ch,(dx[i]-sz*.5)|0,(dy[i]-sz*.36)|0,sz|0,(sz*.72)|0);}else{x.fillStyle='rgba(125,215,255,0.22)';x.strokeStyle='rgba(190,242,255,0.68)';x.lineWidth=1.8;x.beginPath();x.ellipse(dx[i],dy[i],sz*.48,sz*.3,0,0,6.28318);x.fill();x.stroke();}i++;}
x[OP]=pO;x[AL]=pA;x.strokeStyle=pS;x.fillStyle=pF;x.lineWidth=pL;
};
P.renderLootAura=function(x,px,py,ns,sc,al,isSet){
var at=this.lootAuraAtlas;if(!x||!at)return false;var qw=at.width>>1,qh=at.height>>1,s=sc||1,a=al==null?1:al,pO=x[OP],pA=x[AL];x[OP]=LT;
x.save();x.translate(px,py);x.scale(1,.44);x.rotate((ns||0)*1.35);var rS=96*s;x[AL]=a*(isSet?.95:.88);x.drawImage(at,0,0,qw,qh,-rS*.5,-rS*.5,rS,rS);x.restore();
var bW=78*s,bH=310*s;x[AL]=a*.92;x.drawImage(at,qw,0,qw,qh,(px-bW*.5)|0,(py-bH+18*s)|0,bW|0,bH|0);
var iS=(42+6*sn((ns||0)*6))*s;x[AL]=a*.72;x.drawImage(at,0,qh,qw,qh,(px-iS*.5)|0,(py-iS*.5)|0,iS|0,iS|0);
x[OP]=pO;x[AL]=pA;return true;
};
P.renderBrazierFlame=function(x,xy,ns,sc,kd){
var t=this;if(!x||!xy||!xy.length)return;if(!t.l0Ready)t._bakeL0Atlases();
var s=sc||1,k=kd?1:0,tm=ns||t._clock,cw=t.atlasCellW,ch=t.atlasCellH,pO=x[OP],pA=x[AL],pF=x.fillStyle,i,bx,by;
for(i=0;i<xy.length;i+=2){bx=xy[i];by=xy[i+1];x.fillStyle='#241913';x.fillRect(bx-11*s,by,22*s,8*s);x.fillStyle='#c89b50';x.fillRect(bx-13*s,by-1,26*s,2.2);x.fillStyle=k?'#8b30c8':'#d64812';x.fillRect(bx-9*s,by-2,18*s,3);}
if(t.smokeAtlas){x[OP]=SOV;x[AL]=.8;for(i=0;i<xy.length;i+=2)dr(x,t.smokeAtlas,((tm*12+i*3.7)|0)&15,cw,ch,xy[i]-22*s,xy[i+1]-40*s,44*s,56*s);}
var sh=k?(t.netherCoreAtlas||t.coreAtlas):t.coreAtlas;
if(sh){x[OP]=LT;for(i=0;i<xy.length;i+=2){x[AL]=.88;dr(x,sh,((tm*15+i*3.7)|0)&15,cw,ch,xy[i]-19*s,xy[i+1]-34*s,38*s,50*s);x[AL]=.58;dr(x,sh,((tm*21+i*3.7+7)|0)&15,cw,ch,xy[i]-15*s,xy[i+1]-30*s,30*s,43*s);}}
x[OP]=pO;x[AL]=pA;x.fillStyle=pF;
};
P.updateAndRender=function(x,dt,ambDark,heroMode){
var t=this;if(!x)return;var d=dt>0&&dt<.12?dt:.016,cw=t.atlasCellW,ch=t.atlasCellH,pO=x[OP],pA=x[AL],pF=x.fillStyle,pS=x.strokeStyle,pL=x.lineWidth;
if(t._csF!==t._fSeq)t.stepCamera(d);t._csF=-1;
var i=0,l,fx=t.fx,fy=t.fy,fvx=t.fvx,fvy=t.fvy,fS=t.fSize,fA=t.fAge,fL=t.fLife,fSd=t.fSeed,fK=t.fKind;
while(i<t.fCount){var ag=fA[i]+d;if(ag>=fL[i]){l=--t.fCount;fx[i]=fx[l];fy[i]=fy[l];fvx[i]=fvx[l];fvy[i]=fvy[l];fS[i]=fS[l];fA[i]=fA[l];fL[i]=fL[l];fSd[i]=fSd[l];fK[i]=fK[l];continue;}fA[i]=ag;fx[i]+=fvx[i]*d;fy[i]+=fvy[i]*d;i++;}
var sx=t.sx,sy=t.sy,svx=t.svx,svy=t.svy,sS=t.sSize,sA=t.sAge,sL=t.sLife,sK=t.sKind;i=0;
while(i<t.sCount){var sa=sA[i]+d;if(sa>=sL[i]){l=--t.sCount;sx[i]=sx[l];sy[i]=sy[l];svx[i]=svx[l];svy[i]=svy[l];sS[i]=sS[l];sA[i]=sA[l];sL[i]=sL[l];sK[i]=sK[l];continue;}sA[i]=sa;svx[i]+=sn(sa*9.5+i)*18*d;sx[i]+=svx[i]*d;sy[i]+=svy[i]*d;i++;}
var smk=t.smokeAtlas,cor=t.coreAtlas,nth=t.netherCoreAtlas||cor;
if(t.fCount>0&&smk&&cor){
if(heroMode&&t.fCount<=12){
for(i=0;i<t.fCount;i++){var uH=fA[i]/fL[i],szH=fS[i];x[OP]=SOV;x[AL]=(uH<.15?uH/.15:(1-uH)/.85)*.86;dr(x,smk,((fA[i]*20+fSd[i]*16)|0)&15,cw,ch,fx[i]-szH*.56,fy[i]-szH*.7,szH*1.12,szH*1.35);x[OP]=LT;x[AL]=(uH<.12?uH/.12:pw(1-uH,.75))*.82;dr(x,fK[i]===1?nth:cor,((fA[i]*17+fSd[i]*16)|0)&15,cw,ch,fx[i]-szH*.5,fy[i]-szH*.6,szH,szH*1.2);}
x[OP]=LT;
}else{
var ovG=1/(1+.018*mx(0,t.fCount-4));x[OP]=SOV;
for(i=0;i<t.fCount;i++){var u=fA[i]/fL[i],sz=fS[i]*1.18;x[AL]=(u<.15?u/.15:(1-u)/.85)*.86;dr(x,smk,((fA[i]*20+fSd[i]*16)|0)&15,cw,ch,fx[i]-sz*.5,fy[i]-sz*.65,sz,sz*1.22);}
x[OP]=LT;
for(i=0;i<t.fCount;i++){var u2=fA[i]/fL[i],ev2=(u2<.12?u2/.12:pw(1-u2,.75))*ovG,sh=fK[i]===1?nth:cor,sz2=fS[i],szB=sz2*.82;x[AL]=ev2*.78;dr(x,sh,((fA[i]*17+fSd[i]*16)|0)&15,cw,ch,fx[i]-sz2*.5,fy[i]-sz2*.6,sz2,sz2*1.2);x[AL]=ev2*.55;dr(x,sh,((fA[i]*23+fSd[i]*16+7)|0)&15,cw,ch,fx[i]-szB*.46,fy[i]-szB*.56,szB,szB*1.14);}
}}else if(t.sCount>0||t.bCount>0||t.slCount>0)x[OP]=LT;
var emb=t.emberSprites;
for(i=0;i<t.sCount;i++){var su=sA[i]/sL[i],sp=sK[i]===2?emb[2]:(su<.45?emb[0]:emb[1]),szE=sS[i];x[AL]=1-su;if(sp)x.drawImage(sp,(sx[i]-szE*.5)|0,(sy[i]-szE*.5)|0,szE|0,szE|0);else{x.fillStyle=sK[i]===2?'#9ce6ff':'#ffb84d';x.fillRect((sx[i]-szE*.25)|0,(sy[i]-szE*.25)|0,szE*.5,szE*.5);}}
var bx=t.bPtsX,by=t.bPtsY,bAg=t.bAge,bLf=t.bLife,lAt=t.lightningAtlas;i=0;
while(i<t.bCount){var ba=bAg[i]+d;if(ba>=bLf[i]){l=--t.bCount;bAg[i]=bAg[l];bLf[i]=bLf[l];bx.copyWithin(i*17,l*17,l*17+17);by.copyWithin(i*17,l*17,l*17+17);continue;}bAg[i]=ba;var bA=1-ba/bLf[i],bi=i*17;if(lAt){var x0=bx[bi],y0=by[bi],dx=bx[bi+16]-x0,dy=by[bi+16]-y0,ln=M.hypot(dx,dy)||1,stH=lAt.height>>2,sr=((t._clock*28+i)|0)&3;x.save();x.translate(x0,y0);x.rotate(M.atan2(dy,dx));x[AL]=bA*.72;x.drawImage(lAt,0,sr*stH,lAt.width,stH,0,-20,ln,40);x.restore();}x[AL]=bA*.55;x.strokeStyle='#4a88ff';x.lineWidth=6;x.beginPath();x.moveTo(bx[bi],by[bi]);for(var p=1;p<17;p++)x.lineTo(bx[bi+p],by[bi+p]);x.stroke();x[AL]=bA;x.strokeStyle='#f2f8ff';x.lineWidth=1.8;x.stroke();i++;}
var slx=t.slx,sly=t.sly,slS=t.slSize,slR=t.slRot,slA=t.slAge,slL=t.slLife,slF=t.slFlip,sAt=t.slashAtlas;i=0;
while(i<t.slCount){var sla=slA[i]+d;if(sla>=slL[i]){l=--t.slCount;slx[i]=slx[l];sly[i]=sly[l];slS[i]=slS[l];slR[i]=slR[l];slA[i]=slA[l];slL[i]=slL[l];slF[i]=slF[l];continue;}slA[i]=sla;if(sAt){var su2=sla/slL[i],sf=mn(7,(su2*8)|0),sw=sAt.width>>2,sh2=sAt.height>>1,ssz=slS[i];x.save();x.translate(slx[i],sly[i]);x.rotate(slR[i]);if(slF[i]<0)x.scale(-1,1);x[AL]=(1-su2*.65)*.94;x.drawImage(sAt,(sf&3)*sw,(sf>>2)*sh2,sw,sh2,-ssz*.5,-ssz*.5,ssz,ssz);x.restore();}i++;}
if(ambDark&&ambDark>.01&&t.lumCtx&&t.lumCanvas){var lx=t.lumCtx,lw=t.lumCanvas.width,lh=t.lumCanvas.height,sc=t.lumScale;lx[OP]=SOV;lx.clearRect(0,0,lw,lh);lx.fillStyle='rgba(8, 12, 24, 0.68)';lx.fillRect(0,0,lw,lh);lx[OP]='destination-out';if(t.holeSprite){var hr=mn(lw,lh)*.48;lx.drawImage(t.holeSprite,lw*.5-hr,lh*.56-hr,hr*2,hr*2);for(i=0;i<t.fCount;i+=3){var gr=fS[i]*2.8*sc;lx.drawImage(t.holeSprite,fx[i]*sc-gr,fy[i]*sc-gr,gr*2,gr*2);}}x[OP]=SOV;x[AL]=ambDark;x.drawImage(t.lumCanvas,0,0,t.w,t.h);}
if(t.flashAlpha>.005){x[OP]=LT;x[AL]=t.flashAlpha;x.fillStyle='#fff5d6';x.fillRect(0,0,t.w,t.h);}
x[AL]=pA;x[OP]=pO;x.fillStyle=pF;x.strokeStyle=pS;x.lineWidth=pL;
};
P.getStats=function(){var t=this;return{tier:t.hdTier,hdMask:t.hdMask,l0Ready:t.l0Ready,l0BakeMs:t.l0BakeMs,atlasCellW:t.atlasCellW,atlasCellH:t.atlasCellH,fCount:t.fCount,sCount:t.sCount,bCount:t.bCount,dCount:t.dCount,slCount:t.slCount,trauma:t.trauma,hitStopActive:t.isHitStopActive()};};
K.getShared=function(o){if(!_sh)_sh=new K(o);else if(o&&(o.width||o.height))_sh.resize(o.width||_sh.w,o.height||_sh.h);return _sh;};
K.resetSharedForTest=function(){_sh=null;};
G.ShanhaiWeChatVfxKernel=K;
if(typeof module<'u'&&module.exports)module.exports=K;
})(typeof globalThis<'u'?globalThis:this);
