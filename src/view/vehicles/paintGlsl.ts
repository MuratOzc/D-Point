import { AIR_GLSL } from '../env/air.ts';
import { GRAIN_GLSL } from '../gpu/grain.ts';
import { CHAR_GLSL } from './char.ts';
import { SCAR_GLSL } from './scars.ts';
import { SCHEME_GLSL } from './schemeGlsl.ts';
import { SKIN_GLSL } from './skin.ts';
import { surfaceTable } from './surfaces.ts';

export const PAINT_PARS = /* glsl */ `
uniform vec3 cA,cB,cC,cW,cMud,cDust,seed,aoMin,aoInv; uniform vec4 camo,life,engine,stains[6]; uniform vec2 share; uniform vec3 wash;
uniform vec4 charred; uniform float dirt,wear,burnt,thermal,mud,aoOn; uniform mediump sampler3D aoT; uniform mat3 normalMatrix;
varying float vEdge; flat varying float vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec3 vHull; varying vec3 vAo;
flat varying vec3 vRx; flat varying vec3 vRy; flat varying vec3 vRz;
#ifdef INK
uniform sampler2D artMap; varying vec3 vArt;
#endif
${AIR_GLSL}${GRAIN_GLSL}${SKIN_GLSL}${SCAR_GLSL}${CHAR_GLSL}
${surfaceTable()}
${SCHEME_GLSL}
float blob(vec3 p,vec4 at){vec3 d=(p-at.xyz)/max(abs(at.w),1e-3); return exp(-dot(d,d)*1.7);}`;

export const PAINT_COLOR = /* glsl */ `
int sid=int(vSurf+.5); float tone=vSurf-float(sid); bool painted=sid<2||(sid>12&&sid<16)||sid==22||sid==24||sid==28, glassy=sid==12||(sid>18&&sid<22);
vec3 oN=normalize(vObjN); Skin sk=skinAt(vObj,oN,1.4);
float macro=vn(vObj*1.7+seed)*.6+vn(vObj*.57+seed.zxy)*.4, up=clamp(oN.y,0.,1.), side=1.-abs(oN.y);
#ifdef USE_INSTANCING
up=.25; side=.5;
#endif
float occ=1.;
if(aoOn>.5) occ=smoothstep(.02,.5,texture(aoT,(vAo-aoMin)*aoInv).r);
float cav=1.-occ, low=1.-smoothstep(.3,1.45,vHull.y), haze=1.-smoothstep(.5,2.3,vHull.y), warm=blob(vHull,engine)*life.w;
float rough=roughness, metal=metalness, chip=0., under=0., white=0., ridge=0., paste=0.;
vec3 pc=SC[sid];
if(painted){
  pc=sid==13?cA:scheme(vHull,oN,sk.grunge*2.-1.);
#ifdef INK
  vec4 ink=texture2D(artMap,vArt.xy); if(ink.a<.01&&vArt.z<.5) discard;
  pc=mix(pc,ink.rgb*.95,ink.a);
#endif
  pc*=.93+.3*tone;
  pc=mix(pc,vec3(dot(pc,vec3(.35,.45,.2)))*.55+pc*.62+.012,up*.22*smoothstep(.2,.8,macro*.6+sk.grunge*.4));
  pc*=.84+.3*sk.grunge;
  if(wash.x>0.){
    white=smoothstep(.40,.50,sk.grunge*.34+sk.chip*.2+mix(sk.streak,sk.mud,up)*.26+macro*.3+(wash.x-.78)-.34*vEdge*vEdge-.1*low);
    if(wash.y>0.){
      float trod=up*smoothstep(1.1,1.4,vHull.y)*smoothstep(.36,.62,macro), spray=1.-smoothstep(.7,1.5,vHull.y);
      float keep=wash.x+(macro-.5)*1.1+(sk.grunge-.5)*.5+(mix(sk.streak,sk.mud,up)-.5)*.45-.55*vEdge*vEdge-wash.y*(.5*trod+.62*spray+.7*warm);
      white=smoothstep(.0,.46,keep)*(1.-.85*smoothstep(.60,.72,sk.chip+.12*vEdge));
    }
#ifdef INK
    white*=1.-ink.a;
#endif
    pc=mix(pc,cW*(.78+.26*sk.grunge),white*.94);
  }
  if(sid==14){pc*=.86+.2*sk.chip; rough+=.08;}
  if(sid==22){
    float along=abs(oN.x)>abs(oN.z)?vObj.z:vObj.x, col=along*8.+.5*sk.mud; ridge=vObj.y*44.+.55*sk.grunge+.5*step(.5,fract(col*.5));
    paste=(1.-smoothstep(.2,.65,fwidth(vObj.y*44.)))*side; pc*=1.-.2*paste*(.5+.5*sin(ridge*6.2832+1.4)); pc*=1.-.12*paste*smoothstep(.9,1.,abs(fract(col)*2.-1.)); rough+=.1;
  }
  rough=rough*.68+camo.w*.3+(sk.grunge-.5)*.4+(macro-.5)*.16-tone*.1-sk.scratch*.2+white*.25;
  float e=max(vEdge*vEdge*vEdge,sid==15?.5:0.), k=wear*(.012+e*.72*smoothstep(.26,.6,macro+.22*(sk.grunge-.5))+.11*smoothstep(.56,.76,macro)*(.35+.65*up));
#ifdef INK
  k*=1.-.8*ink.a;
#endif
  chip=smoothstep(1.-k-.02,1.-k+.01,sk.chip); under=smoothstep(1.-k*1.8-.03,1.-k*1.8+.01,sk.chip);
  float rubbed=wear*smoothstep(.54,.84,vEdge*.75+(sk.chip-.5)*.7+(macro-.5)*.7+sk.scratch*.25);
#ifdef INK
  rubbed*=1.-.8*ink.a;
#endif
  chip=max(chip,min(1.,rubbed*1.5)); under=max(under,rubbed*.6);
  pc=mix(pc,pc*1.7+.045,sk.scratch*wear*.75*smoothstep(.36,.64,macro)); pc*=1.+.35*vEdge*vEdge*wear;
  float rst=smoothstep(.45,.75,sk.rust);
  if(sid==24||sid==28){
    float grain=vn(vec3(vObj.x*9.,vObj.y*62.,vObj.z*2.2)+seed), rub=smoothstep(.3,.75,vEdge), bald=wear*(.006+rub*(.045+.27*smoothstep(.42,.74,macro))), fine=skinAt(vObj*2.7+seed,oN,1.4).chip;
    pc*=.95+.08*grain; pc=mix(pc,pc*vec3(.46,.45,.42),wear*1.25*smoothstep(.52,.72,sk.scratch)*smoothstep(.36,.54,macro));
    pc=mix(pc,vec3(.085,.072,.06),.9*smoothstep(.0,.012,fine-(sid==28?.958:.972)+.03*rub));
    chip=smoothstep(1.-bald-.02,1.-bald+.01,sk.chip);
    pc=mix(pc,sid==24?vec3(.30,.195,.085)*(.55+.8*grain):vec3(.07,.055,.045)*(.6+.9*sk.grunge),chip); rough=mix(rough,.88,chip); metal=0.; chip=0.;
  }else{
  pc=mix(pc,vec3(.095,.045,.028)*(.7+.6*sk.grunge),under);
  pc=mix(pc,mix(vec3(.46,.45,.43)*(.7+.5*sk.scratch),vec3(.12,.055,.028),rst),chip);
  rough=mix(rough,.36+.45*rst,chip); metal=mix(metal,.85*(1.-rst),chip);
  }
}else{
  rough=SM[sid].x; metal=SM[sid].y;
  pc*=.72+.5*sk.grunge+.3*tone;
  if(sid==3||sid==7||sid==8){
    float rst=smoothstep(sid==8?.2:sid==7?.42:.6,sid==8?.6:.85,sk.rust*.7+sk.grunge*.35), pol=vEdge*vEdge*(sid==7?.9:.45);
    pc=mix(pc,mix(vec3(.075,.036,.02),vec3(.19,.085,.036),sk.chip),rst*.85);
    pc=mix(pc,vec3(.4,.385,.36),pol*(1.-.5*rst));
    rough=clamp(rough+rst*.4-pol*.22+(sk.grunge-.5)*.2,.2,1.); metal*=1.-rst*.8;
  }else if(sid==4){pc=mix(pc,vec3(.075,.07,.064),.3*sk.grunge+.3*vEdge); rough-=.1*(1.-sk.grunge);}
  else if(sid==5||(sid>15&&sid<19)){pc*=.8+.45*smoothstep(.2,.8,macro); pc=mix(pc,pc*.45,cav*.6); if(sid==18) pc*=mix(vec3(.45,.5,.4),vec3(1.5,1.3,.9),smoothstep(.35,.7,sk.mud));}
  else if(sid==27){float g=vn(vec3(vEdge*30.,(vObj.x+vObj.y+vObj.z)*1.7,2.)+seed)*.6+vn(vec3(vEdge*85.,(vObj.x+vObj.y-vObj.z)*2.6,9.)+seed)*.4; pc*=mix(.5,1.3,g); pc=mix(pc,pc*vec3(.42,.36,.3),smoothstep(.62,.86,sk.grunge*.6+sk.mud*.4)*.7); rough+=.25*(g-.5);}
  else if(sid==6){pc*=mix(.62,1.25,sk.streak); pc=mix(pc,vec3(.05,.036,.022),.5*sk.grunge);}
}
float st=smoothstep(.52,.96,sk.streak)*side*smoothstep(.32,.68,macro)*float(painted);
pc*=1.-.3*st;
pc=mix(pc,pc*.3+vec3(.01,.008,.006),cav*(.3+.45*sk.grunge));
float soot=0., oil=0.;
for(int i=0;i<4;i++){if(stains[i].w>0.) soot=max(soot,blob(vHull,stains[i])*(.5+.9*sk.grunge)*(.62+.5*life.z)); else if(stains[i].w<0.) oil=max(oil,blob(vHull,stains[i])*smoothstep(.35,.65,sk.grunge));}
for(int i=4;i<6;i++) if(stains[i].w>0.) soot=max(soot,blob(vHull,stains[i])*(.95+.5*sk.grunge)*(sid==3?1.-.85*vEdge:1.));
soot=clamp(soot,0.,.94);
pc=mix(pc,pc*.4,oil*.8); rough=mix(rough,.34,oil*.7);
pc=mix(pc,vec3(.014,.0125,.0115),soot); rough=mix(rough,.95,soot); metal*=1.-soot;
float hold=glassy?.12:sid==3?.55:1., dust=clamp(life.y*dirt*1.25*hold*(up*(.12+.8*sk.grunge)*.7+haze*.75*(.3+sk.grunge)+cav*.4+mud*.8+st*.25),0.,.86)*(1.-.75*chip)*(1.-.55*camo.w);
float cake=clamp(life.x*dirt*1.55*hold*(low*low*1.05+mud*1.1)-(sid==7?.45*vEdge:.12*vEdge),0.,.95), lay=sk.mud*.62+sk.grunge*.18+macro*.2;
float splash=cake>.01?smoothstep(.92-cake*1.15,1.12-cake*.75,lay)*.72:0., clod=cake>.01?smoothstep(.84-cake*.52,1.06-cake*.5,lay):0.;
vec3 earth=mix(cMud,cDust,.18+.5*smoothstep(.35,.95,sk.grunge));
pc=mix(pc,earth*(.72+.35*sk.grunge),splash); rough=mix(rough,.94,splash); metal*=1.-splash;
pc=mix(pc,cDust*(.62+.6*sk.grunge),dust); rough=mix(rough,.92,dust*dust*.6+dust*.4); metal*=1.-dust;
pc=mix(pc,mix(earth,cMud,.35)*(.58+.6*sk.mud*sk.mud+.2*sk.rust),clod*.92); rough=mix(rough,.93,clod); metal*=1.-clod;
if(burnt>0.){
  float mott=sk.grunge*.6+sk.chip*.4;
  vec3 bc=mix(vec3(.085,.035,.018),vec3(.235,.100,.043),smoothstep(.2,.8,sk.rust*.55+sk.grunge*.45));
  bc=mix(bc,bc*.42,smoothstep(.45,.9,sk.streak)*side*.8);
  float smut=smoothstep(.30,.74,.22*macro+.46*smoothstep(.5,2.1,vHull.y)+.26*sk.streak*side+.10*up+.85*blob(vHull,engine));
  bc=mix(bc,vec3(.011,.0098,.009)+.016*mott,smut*.94);
  bc=mix(bc,vec3(.21,.20,.185)*(.6+.6*mott),up*up*.42*smoothstep(.38,.82,macro*.5+sk.grunge*.5));
  pc=mix(pc,bc,burnt); rough=mix(rough,.93,burnt); metal*=1.-burnt*.85;
  if(!gl_FrontFacing) pc*=.55;
}
if(charred.w>.5){
  vec2 th=burnThrough(vHull); float age=charred.x, frame=float(sid==27||sid==8), left=th.x-age;
  if(left<0.&&frame<.5&&vHull.y>.3) discard;
  float wood=float(sid==24||sid==6||sid==27||sid==5||sid==9||(sid>15&&sid<19)), since=age-.25-2.3*length((vHull-vec3(0.,.95,-.9))*vec3(1.,.8,1.))-2.4*(sk.grunge-.5), done=smoothstep(-.5,1.1,since)*(vHull.y<.12&&wood>.5&&vHull.z>.6?.8:1.);
  float cell=abs(vn(vObj*vec3(41.,29.,41.)+seed)-.5), crack=smoothstep(.05,.01,cell)*smoothstep(.42,.7,vn(vObj*11.+seed*3.))*wood, ash=smoothstep(.5,.85,macro*.45+sk.grunge*.55)*(.25+.75*up);
  vec3 coal=mix(vec3(.0085,.0078,.0074),vec3(.030,.0275,.026),smoothstep(.3,.8,sk.grunge)*(.4+.6*vEdge))*(1.-.6*crack); coal=mix(coal,vec3(.17,.163,.155)*(.6+.5*sk.mud),ash*.5*smoothstep(12.,45.,age));
  vec3 iron=mix(vec3(.022,.021,.021),vec3(.115,.110,.106),smoothstep(.25,.85,sk.grunge*.5+sk.streak*.3+macro*.2)); iron=mix(iron,vec3(.062,.055,.062),smoothstep(.55,.8,sk.rust)*.5); iron=mix(iron,vec3(.24,.23,.215),ash*.35);
  float flakes=painted&&wood<.5?smoothstep(.62,.74,sk.mud*.55+(1.-low)*-.15+low*.2+macro*.3)*.55:0.;
  pc=mix(pc,mix(mix(iron,pc*.42,flakes),coal,wood),done); rough=mix(rough,.94,done); metal=mix(metal,(1.-wood)*.25,done);
  float lip=frame>.5?smoothstep(.72,.5,th.y)*.3*crack:smoothstep(1.9,.05,left)*step(.0,left)*step(left,900.)+smoothstep(1.015+.05*sk.grunge,1.,th.y)*step(1.,th.y)*smoothstep(8.,18.,age);
  lip*=.35+.65*smoothstep(.3,.62,vn(vObj*vec3(63.,57.,63.)+vec3(0.,airTime*.25,0.)));
  float pulse=.55+.6*vn(vec3(vHull.xy*9.,vHull.z*9.+airTime*1.3)), sweep=smoothstep(.5,.0,abs(since-.1))*wood*.6;
  totalEmissiveRadiance+=vec3(3.3,.5,.05)*(lip*lip*pulse*1.25+sweep*sk.chip+.09*crack*smoothstep(1.3,1.02,th.y)*pulse*smoothstep(6.,14.,age))*charred.y;
  if(!gl_FrontFacing) pc*=.7;
}
Scar sc=scarAt(vHull,normalize(vAo-vHull)); float torn=0.;
if(scarSet.x>.5){
  float old=max(burnt,charred.w)*.75, soft=sid>3&&sid<7||sid>15&&sid<19||sid==23?1.:0.;
  torn=max(sc.soot*.8,max(sc.flake,sc.bare));
  pc=mix(pc,vec3(.0135,.0122,.0113),sc.soot); rough=mix(rough,.95,sc.soot); metal*=1.-sc.soot;
  sc.flake*=1.-soft; sc.bare*=1.-.85*soft;
  pc=mix(pc,vec3(.105,.046,.03)*(.6+.8*sk.grunge),sc.flake*(painted?.9:.5)); rough=mix(rough,.85,sc.flake);
  pc=mix(pc,mix(vec3(.40,.385,.36)*(.55+.7*sk.scratch),vec3(.12,.06,.035),old),sc.bare); rough=mix(rough,mix(.42,.85,old),sc.bare); metal=mix(metal,.75*(1.-old),sc.bare);
  pc*=1.-.97*sc.hole; rough=mix(rough,1.,sc.hole); metal*=1.-sc.hole;
  totalEmissiveRadiance+=scarGlow(sc.heat);
}
diffuseColor.rgb=pc;`;

export const PAINT_NORMAL = /* glsl */ `
{
  vec3 b=sid==1?sk.iron*.6:sid==24||sid==28?sk.plate*.16:painted?sk.plate*.6:sid==7||sid==8?sk.iron*1.1:sid==4||sid==6?sk.iron*.35:sid==5||(sid>15&&sid<19)?sk.iron*.5+sk.crust*(sid==18?2.2:.35):vec3(0.);
  if(sid==14) b+=sk.iron*1.5; if(sid==15) b+=sk.iron*.45; if(paste>0.) b.y+=paste*.42*cos(ridge*6.2832);
  if(sid==5||sid==16||sid==17){vec3 q=vObj*1500.; float f=1.-smoothstep(.4,1.6,length(fwidth(q))); if(f>0.) b+=.28*f*vec3(sin(q.x+q.z*.5),sin(q.y),sin(q.z-q.x*.5));}
  b=mix(b+(sk.iron*.5)*chip,sk.crust*1.5,clod)*(glassy?0.:1.)+burnt*sk.crust*.5+charred.w*sk.crust*.9;
  float wetness=airWet*(.3+.7*occ)*(1.-.5*warm), film=wetness*(1.-clod);
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  if(wetness>.003){
    diffuseColor.rgb*=mix(1.,mix(painted?.82:.7,.5,max(dust,clod)),wetness);
    float runs=smoothstep(.35,.75,texture(tSkin,vec3((abs(oN.x)>abs(oN.z)?vObj.z:vObj.x)*1.9,vObj.y*.5+airTime*.21,0.)).a)*side*airRain*float(!painted?0:1);
    roughnessFactor=mix(roughnessFactor,mix(painted?.3-.16*runs:roughnessFactor*.6,.5,max(dust,clod)*.8),film*.92);
    b*=1.-.5*film;
  }
  if(sid==12||sid==19){float g=1.-abs(dot(normal,normalize(vViewPosition))); diffuseColor.rgb=(sid==12?mix(vec3(.008,.024,.027),vec3(.085,.035,.1),g*g):mix(vec3(.05,.021,.009),vec3(.06,.008,.024),g))+.03*dust*cDust; roughnessFactor=.05+.4*dust; metalnessFactor=.4;}
  normal=normalize(normal+mat3(vRx,vRy,vRz)*(b-oN*dot(b,oN))*(1.-.8*sc.bare)*(gl_FrontFacing?1.:-1.)+normalMatrix*sc.tilt*(gl_FrontFacing?1.:-1.));
  if(airCover>.003){
    float lie=smoothstep(.40,.66,wn.y*.86+(sk.grunge-.5)*.3+(sk.mud-.5)*.12+(airCover-1.)*.34)*smoothstep(0.,.25,airCover)*smoothstep(.12,.55,occ)*(1.-smoothstep(.2,.7,warm))*(glassy?.25:1.)*(1.-torn)*(1.-charred.w*(1.-charred.z))*(.2+.8*smoothstep(.55,.78,macro));
#ifdef USE_INSTANCING
    lie*=.35;
#endif
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.74,.80),lie); roughnessFactor=mix(roughnessFactor,.84,lie); metalnessFactor*=1.-lie;
    normal=normalize(mix(normal,nonPerturbedNormal,lie*.7));
  }
}`;
