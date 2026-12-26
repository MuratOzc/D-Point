/** Colours of a paint at a place on the vehicle, all of them fields in space, so that nothing stretches or breaks at a joint. Needs `vn` and `tGrain`. */
export const SCHEME_GLSL = /* glsl */ `
float camoField(vec3 q){return vn(q)*.7+vn(q*2.03+5.)*.3;}
float knot(vec3 i){return texelFetch(tGrain,ivec3(mod(i,32.)),0).r;}
struct Facet{vec3 i,j,k;vec4 w;};
Facet facetAt(vec3 q){
  vec3 s=q+(q.x+q.y+q.z)/3., i=floor(s), f=s-i, g=step(f.yzx,f.xyz), l=1.-g;
  float a=max(f.x,max(f.y,f.z)), c=min(f.x,min(f.y,f.z)), b=f.x+f.y+f.z-a-c;
  return Facet(i,i+min(g,l.zxy),i+max(g,l.zxy),vec4(1.-a,a-b,b-c,c));
}
float facets(vec3 q){Facet t=facetAt(q); return dot(t.w,vec4(knot(t.i),knot(t.j),knot(t.k),knot(t.i+1.)));}
vec3 layers(float a,float b,float s){return mix(mix(cA,cB,smoothstep(share.x-s,share.x+s,a)),cC,smoothstep(share.y-s,share.y+s,b));}
vec3 scheme(vec3 p,vec3 n,float fray){
  if(camo.x<.5) return cA;
  if(camo.x<2.5){
    vec3 q=p*camo.y*vec3(.95,1.1,.8)+seed;
    q+=(vec3(vn(q*.8+11.),vn(q*.8+23.),vn(q*.8+37.))-.5)*1.3;
    float s=camo.z, a=camoField(q)+fray*s*.7, b=camoField(q*.93+vec3(19.,5.,41.))-fray*s*.7;
    if(camo.x<1.5){a=-abs(a-.5); b=-abs(b-.5);}
    return mix(mix(cA,cB,smoothstep(share.x-s,share.x+s,a)),cC,smoothstep(share.y-s,share.y+s,b));
  }
#ifdef USE_INSTANCING
  return cA;
#else
  vec3 q=p*camo.y+seed; float px=length(fwidth(p))*camo.y;
  if(camo.x<3.5){
    float t=dot(q,vec3(.42,.62,.66))+(camoField(q*.6)-.5)*2.4, wide=mix(-.04,.17,smoothstep(.2,.5,vn(q*.8+17.))), s=camo.z+px;
    return mix(cB,cA,smoothstep(wide-s,wide+s,abs(fract(t)-.5)));
  }
  if(camo.x<4.5) return layers(facets(q),facets(q*.87+vec3(19.,5.,41.)),camo.z+px*.5);
  if(camo.x<5.5){
    vec3 a=abs(n), at=a.x>a.y&&a.x>a.z?vec3(2.,5.,5.):a.y>a.z?vec3(5.,2.,5.):vec3(5.,5.,2.);
    q=mix((floor(q*at)+.5)/at,q,smoothstep(.35,.8,px*5.));
    float r=(knot(floor(q*at))-.5)*.26*(1.-smoothstep(.35,.8,px*5.));
    return layers(camoField(q)+r,camoField(q*.93+vec3(19.,5.,41.))-r,.004+px);
  }
  Facet t=facetAt(q);
  vec3 v=t.w.x>=max(t.w.y,max(t.w.z,t.w.w))?t.i:t.w.y>=max(t.w.z,t.w.w)?t.j:t.w.z>=t.w.w?t.k:t.i+1.;
  vec3 d=vec3(knot(v),knot(v+7.),knot(v+13.)); d=normalize((.4+.6*abs(d*2.-1.))*(step(.5,vec3(knot(v+3.),knot(v+9.),knot(v+17.)))*2.-1.));
  float e=.01+px*3.;
  return mix(cB,cA,smoothstep(.25-e,.25+e,abs(fract(dot(q,d)*2.6)-.5)));
#endif
}`;
