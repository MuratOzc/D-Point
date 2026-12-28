import { DEPTH_GLSL } from '../../gpu/depth.ts';

/** The clouds of this frame laid over those of the frames before. */
export const RESOLVE = /* glsl */ `
varying vec2 vUv;uniform sampler2D cur,info,hist;uniform vec2 px;uniform vec4 proj;uniform mat4 camWorld,prevVP;uniform vec3 eye;uniform vec2 drift;uniform float keep;
bool bare(vec4 c,vec4 i){return c.a>.995&&i.g<59.;}
void main(){
  vec4 c=texture2D(cur,vUv),m=c,q=c*c,lo=c,hi=c;
  if(bare(c,texture2D(info,vUv))){gl_FragColor=c;return;}
  float n=1.,dn=texture2D(info,vUv).r;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){if(x==0&&y==0)continue;
    vec2 u=vUv+vec2(x,y)*px;vec4 s=texture2D(cur,u),i=texture2D(info,u);if(bare(s,i))continue;m+=s;q+=s*s;n+=1.;dn=min(dn,i.r);}
  m/=n;q=sqrt(max(q/n-m*m,0.));
  vec3 v=vec3((vUv*2.-1.)*proj.xy,-1.);
  vec3 w=eye+normalize(mat3(camWorld)*v)*dn*1000.;w.xz-=drift;
  vec4 h=prevVP*vec4(w,1.);vec2 u=h.xy/h.w*.5+.5;
  float ok=keep*step(0.,h.w)*step(abs(u.x-.5),.5)*step(abs(u.y-.5),.5);
  vec4 o=clamp(texture2D(hist,u),m-q*1.6-.004,m+q*1.6+.004);
  gl_FragColor=mix(mix(c,m,.35),o,ok);
}`;
/** The same where only one pixel in four was marched: the others stay as they were, or come from the marched ones beside them at the same distance. */
export const RESOLVE_SHARED = /* glsl */ `${DEPTH_GLSL}
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
in vec2 vUv;uniform sampler2D cur,info,hist,was;uniform highp sampler2D depthTex;uniform vec4 proj,turn;uniform vec2 full;uniform mat4 camWorld,prevVP;uniform vec3 eye;uniform vec2 drift;uniform float keep,texScale;
void main(){
  vec2 p=floor(gl_FragCoord.xy);ivec2 b=ivec2(floor((p-turn.xy)*.5+.5)),top=textureSize(cur,0)-1;
  float z=texelFetch(depthTex,ivec2(min((p+.5)*texScale,full-1.)),0).r,lz=hdSky(z,proj.zw)?60.:min(hdEyeZ(z,proj.zw)*.001,60.);
  vec4 m=vec4(0),q=m,c=m,any=m;float n=0.,w=0.,dn=60.,da=60.,wa=0.,own=0.;vec4 mine=vec4(0,0,0,1);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec2 at=clamp(b+ivec2(x,y),ivec2(0),top);vec4 s=texelFetch(cur,at,0);vec2 i=texelFetch(info,at,0).rg,d=vec2(at)*2.+turn.xy-p;
    float k=exp(-dot(d,d)*.4);
    if(dot(d,d)<.25){own=1.;mine=s;dn=min(dn,i.r);}
    any+=s*k;wa+=k;da=min(da,i.r);
    if(abs(i.g-lz)>.2*max(lz,.01))continue;
    c+=s*k;w+=k;
    if(s.a>.995&&i.g<59.)continue;
    m+=s;q+=s*s;n+=1.;dn=min(dn,i.r);
  }
  if(w<=0.){if(lz<59.&&lz<da){c=vec4(0,0,0,1);w=1.;}else{c=any;w=wa;dn=da;}}
  c/=w;
  o1=vec4(dn,lz,0,1);
  if(own>0.)c=mine;
  if(n<1.||(own>0.&&c.a>.995&&lz<59.)){o0=c;return;}
  m/=n;q=sqrt(max(q/n-m*m,0.));
  vec3 v=vec3((vUv*2.-1.)*proj.xy,-1.),e=eye+normalize(mat3(camWorld)*v)*dn*1000.;e.xz-=drift;
  vec4 h=prevVP*vec4(e,1.);vec2 u=h.xy/h.w*.5+.5;
  float ok=keep*step(0.,h.w)*step(abs(u.x-.5),.5)*step(abs(u.y-.5),.5);
  if(ok>0.&&abs(texture(was,u).g-lz)>.3*lz)ok=0.;
  vec4 o=clamp(texture(hist,u),m-q*1.6-.004,m+q*1.6+.004);
  o0=mix(own>0.?mix(c,m,.12):c,o,ok*mix(1.,.66,own));
}`;
