varying vec2 vUv;
flat varying vec3 vTear;
uniform sampler2D uView;
uniform float uTime;
#ifdef VERGE
uniform float uDay;
varying vec3 vRay;
varying vec4 vAxis;
#else
uniform float uOpacity;
uniform float uApproach;
uniform float uScreenView;
varying vec4 vClip;
uniform vec4 uCrop;
#endif

float hash(float x) {
  x=fract(x*.1031);
  x*=x+33.33;
  return fract(x*(x+x));
}
// Fixed knots keep the outline sharp while a wave opens adjacent facets.
// All motion follows the race clock, including replay and reduced motion.
float crack(float p) {
  float cell=floor(p);
  return mix(hash(cell),hash(cell+1.),fract(p))-.5;
}
float line(float d,float w,float px) {
  return 1.-smoothstep(max(0.,w-px),w+px,abs(d));
}
float rupture(float p,float seed) {
  float i=floor(p);
  vec2 k=vec2(i,i+1.);
  vec2 pulse=.5+.5*cos(k*1.31+seed-uTime*5.25);
  vec2 power=vec2(hash(seed+i),hash(seed+i+1.));
  vec2 lift=pulse*pulse*(.21+.79*power);
  return mix(lift.x,lift.y,fract(p));
}

#ifdef HAIRLINE
// Narrow satellite faults. Forks break away from the same spine and
// taper separately. No render target or texture sample is needed here.
void main() {
  float seed=vTear.x;
  float y=vUv.y;
  float signX=hash(seed+8.)<.5?-1.:1.;
  float x=(vUv.x-.5)*signX;
  float reach=1.-abs(y*2.-1.);
  float center=(y-.5)*(.21+.41*hash(seed))+.23*crack(seed+y*6.)+.076*crack(seed+y*19.);
  float d=x-center;
  float lift=rupture(y*8.,seed);
  float width=reach*(.012+.044*hash(seed+6.)+.066*lift);
  float edge=abs(d)-width;
  float px=clamp(fwidth(edge)*.58,.001,.055);
  float core=line(edge,.006,px);
  float t=clamp((y-.28-.18*hash(seed+4.))/.37,0.,1.);
  float fork=d+.23*t+.077*t*crack(y*13.+seed);
  float front=.62+.38*sin(uTime*3.9+seed);
  float spur=line(fork,.009*(1.-t),px)+.73*line(fork-.42*(t-.48),.006,px)*smoothstep(.46,.54,t);
  spur*=smoothstep(0.,.15,t)*(1.-smoothstep(front-.24,front,t));
  float glow=exp(-abs(edge)*31.)+.32*exp(-abs(edge)*12.);
  float bright=pow(.5+.5*cos(y*11.+seed-uTime*5.25),4.);
  float fade=smoothstep(.02,.32,reach)*vTear.z*(.58+.22*uDay+.15*bright);
  vec3 tint=mix(vec3(.028,.89,1.46),vec3(.64,.15,1.28),smoothstep(.18,.86,y+.19*crack(seed)));
  vec3 col=tint*(glow*(.46+.26*lift)+.95*spur+.26*core)+vec3(.84,1.,1.18)*core*(.68+.5*bright);
  float alpha=(1.-smoothstep(-px,px,edge))*.86+uDay*glow*.08;
  gl_FragColor=vec4(col,min(1.,alpha))*fade;
}
#else
// Each short stretch of rim fractures independently. A fork runs ahead
// of the glass as it separates, then fades from the root to the tips.
float forks(float q,float distance,float life,float key,float px) {
  float t=distance/(.082+.071*key);
  float f=q-.27-.42*t-.25*crack(key*71.+t*4.);
  float cut=line(f*.1,.0027,px);
  cut+=.78*line((f+.87*(t-.42))*.1,.0021,px)*smoothstep(.4,.47,t);
  float head=smoothstep(.02,.35,life);
  float tail=smoothstep(.5,1.,life);
  return cut*smoothstep(tail-.15,tail,t)*(1.-smoothstep(head-.2,head,t))*smoothstep(0.,.08,life);
}

vec3 viewThrough(vec2 portal, vec2 prism) {
  vec2 uv=portal+prism;
#ifndef VERGE
  uv=uScreenView>.5 ? vClip.xy/vClip.w*.5+.5+prism : (uv-uCrop.xy)*uCrop.zw;
#endif
  return texture2D(uView,clamp(uv,vec2(.002),vec2(.998))).rgb;
}

#ifdef VERGE
float centerline(float y,float seed,float tilt) {
  return (y-.5)*tilt+.16*crack(seed+y*6.);
}
float radius(float reach) {
  return reach*(.43-.16*reach);
}
#else
float jamb(float y,float branch) {
  return 1.04-.31*y+.29*crack(branch+y*8.);
}
float crown(float x,float seed) {
  return .63-.21*abs(x)+.204*crack(x*3.4+seed)+.097*crack(x*1.4+seed);
}
#endif

void main() {
  float seed=vTear.x;
  float y=vUv.y;
#ifdef VERGE
  float x=vUv.x-.5;
  float tilt=(.15+.46*hash(seed))*(hash(seed+39.)<.5?-1.:1.);
  float axis=centerline(y,seed,tilt)+.047*crack(y*19.+seed);
  float reach=1.-abs(2.*y-1.);
  float branch=seed+step(axis,x)*71.;
  float path=y;
  float lift=rupture(path*10.,branch);
  float width=radius(reach)+.058*lift*smoothstep(.04,.37,reach);
  float chip=.084*crack(branch+y*9.)+.026*crack(branch+y*31.);
  float d=max(abs(x-axis)-width-chip,.045-reach);
  float fade=vTear.z*smoothstep(0.,.22,reach)*(1.-smoothstep(.455,.5,abs(x)));
  vec3 forward=normalize(vAxis.xyz);
  vec3 right=normalize(cross(forward,vec3(0.,1.,0.)));
  vec3 up=cross(right,forward);
  vec2 sight=vec2(dot(vRay,right), dot(vRay,up))/max(.32,dot(vRay,forward));
  float zoom=clamp(length(vAxis.xyz)/vAxis.w,.58,1.85);
  // Sample a 4:3 landscape in eye space regardless of the tear's tilt,
  // aspect ratio or curvature. A tower stays vertical on a distant bend.
  vec2 portal=vec2(.5+vTear.y*.18,.51)+atan(sight*zoom)*vec2(.72,.96);
  float scale=1.;
  float burst=0.;
#else
  float x=(vUv.x-.5)*3.12;
  float branch=seed+step(0.,x)*71.;
  // With a frozen clock only the projection expands to meet the eye.
  float burst=uTime>0.?uApproach:0.;
  float opening=.16*uApproach;
  float wallLift=rupture(y*10.,branch)*smoothstep(.015,.11,y);
  float roofLift=rupture(x*5.,seed);
  float wall=jamb(y,branch)+.079*crack(branch+y*31.)+wallLift*(.102+.13*burst);
  float roof=crown(x,seed)+.081*crack(x*13.+seed)+.057*roofLift;
  float side=(abs(x)-wall)*.49;
  float top=y-roof;
  float d=max(side,top)-opening;
  bool overhead=top>side;
  float path=overhead?x*.5:y;
  float lift=overhead?roofLift:wallLift;
  if(overhead) branch=seed;
  float fade=uOpacity;
  vec2 portal=vUv;
  float scale=1.39;
#endif
  float px=clamp(fwidth(d)*.63,.00056,.026);
  // The driving line stays optically clear right through the crossing.
  if(d<-.13*scale) {
    gl_FragColor=vec4(viewThrough(portal,vec2(0.)),1.)*fade;
    return;
  }
  if(d>.2*scale) discard;
  float size=scale*(.76+.33*lift+.12*burst);
  float cut=1.-smoothstep(-px,px,d);
  float edge=abs(d);
  float light=exp(-edge*52./size);
  float halo=exp(-edge*17./size)*smoothstep(-.13,-.08,d/scale)*(1.-smoothstep(.15,.2,d/scale));
  float core=line(d,.0031*scale,px);
  float cell=floor(path*10.);
  float q=fract(path*10.);
  float id=hash(12.4*cell+branch);
  float key=hash(cell*7.73+branch+22.);
  float life=fract(uTime*(.61+.28*id)+hash(cell*4.57+branch+13.));
  // Sample the rim at a fixed hinge so a peeling fragment remains a
  // rigid sliver of the other world even as the rim breaks up under it.
  float hinge=(cell+.5)*.1;
#ifdef VERGE
  float offset=(x-centerline(hinge,seed,tilt))*sign(x-axis)-radius(1.-abs(2.*hinge-1.));
#else
  float offset=(overhead?y-crown(2.*hinge,seed):(abs(x)-jamb(hinge,branch))*.49)-opening;
#endif
  float split=forks(q,mix(d,offset,.33)/scale,life,id,px/scale)*smoothstep(-.005,.009,d);
  float peel=smoothstep(.06,.93,life);
  float gap=offset/scale-.01-(.051+.072*id+.055*burst)*peel;
  float tiltAngle=(key-.5)*3.74+(peel-.5)*(id-.5)*4.5;
  float c=cos(tiltAngle),s=sin(tiltAngle);
  vec2 p=mat2(c,s,-s,c)*vec2((q-.5)*.096,gap);
  float extent=.53+.51*id;
  float shape=max(-p.y-.017*extent+.28*p.x,abs(p.x-.23*p.y)*1.53+.65*p.y-.028*extent);
  float piece=smoothstep(.05,.2,life)*(1.-smoothstep(.68,1.,life));
  piece*=1.-smoothstep(.41,.5,abs(q-.5));
  piece*=smoothstep(-.13,-.075,d/scale)*(1.-smoothstep(.12,.195,d/scale));
  float aa=clamp(px*.6,.0008,.012);
  float shard=piece*(1.-smoothstep(-aa,aa,shape));
  float facet=piece*line(shape,.0016,aa);
  // The piece bends the view just before it breaks away. Each hinge
  // meets its neighbours at the lip, keeping this inner cut continuous.
  float pivot=.26+.48*key;
  float fold=min(q/pivot,(1.-q)/(1.-pivot));
  float seam=d/scale+fold*(.019+.02*id+.026*lift);
  float tension=.34+.66*smoothstep(.0,.32,life)*(1.-smoothstep(.35,.87,life));
  float bevel=smoothstep(-aa,aa,seam)*cut*tension;
  float fissure=line(seam,.0016,aa)*tension;
  float glint=pow(.5+.5*cos(path*15.-uTime*5.25+branch),5.);
  float pulse=.69+.31*glint;
  vec3 ice=vec3(.053,1.2,1.93);
  vec3 violet=vec3(.77,.21,1.88);
  float hue=smoothstep(.03,.85,y+.27*x+.12*sin((path+seed)*7.+uTime*.77));
  vec3 tint=mix(ice,violet,hue);
#ifdef VERGE
  tint*=.83+.27*uDay;
#endif
  vec2 prism=vec2(.031*sign(x),-.016)*light;
  vec2 refraction=vec2(id-.5,key-.5);
  prism+=.127*bevel*refraction+shard*((.5-portal)*(.13+.26*peel)+refraction*.19);
  vec3 scene=viewThrough(portal,prism);
  float coverage=max(cut-.25*bevel,.91*shard);
  vec3 colour=scene*coverage;
  colour+=tint*((.39*light+.103*halo)*pulse+.78*split+.16*shard+.55*facet+.4*fissure+.15*bevel);
  colour+=vec3(.95,1.24,1.32)*core*(.83+glint*.88);
  colour+=tint*core*.24;
#ifdef VERGE
  coverage=max(coverage,.36*uDay*halo);
#endif
  gl_FragColor=vec4(colour,coverage)*fade;
}
#endif
