#ifdef DREAM_ROAD
uniform vec4 uDreamDeck;
// Start, end, left and right limits. The lights mark the actual allowed
// centre positions, a chassis half-width inboard of the shattered edges.
uniform vec4 uDreamGaps[2];
uniform vec2 uDreamWarning;
uniform vec2 uDreamCeiling;
uniform ivec2 uDreamPads; // broken sign pad, narrow left pad
uniform vec4 uDreamSign;
uniform vec2 uDreamSize;
uniform sampler2D uDreamArt;
varying vec2 vPanel;
float stripe(float d,float radius,float pixel);
float repeatAt(float d,float period);
float dash(float d,float period,float radius,float pixel);

const vec3 clearLane=vec3(.23,1.35,1.08);
const vec3 fault=vec3(1.39,.16,.37);

// Panes meet the parapet at street level. Dark mullions and their narrow
// polished edges break up the reflections. Look past them into shallow
// recessed offices, keeping the centre of the racing line clear.
vec3 facadeGlass(vec3 light,vec2 uv,vec2 px,vec3 eye,float yaw,float width) {
  vec2 size=vec2(width/3.,2.65);
  vec2 cell=uv/size;
  vec2 pane=(fract(cell)-.5)*size;
  vec2 edge=.5*size-abs(pane);
  float frame=max(stripe(edge.x,.047,px.x),stripe(edge.y,.035,px.y));
  float trim=max(stripe(edge.x-.059,.012,px.x),stripe(edge.y-.048,.009,px.y));
  float id=hash21(floor(cell)+vec2(17.,62.));
  vec2 right=vec2(cos(yaw),sin(yaw));
  vec2 ray=vec2(dot(eye.xz,right),dot(eye.xz,vec2(right.y,-right.x)));
  vec2 back=pane-.32*ray/max(.075,eye.y);
  float room=1.-smoothstep(.36,.48,max(abs(back.x)/size.x,abs(back.y)/size.y));
  float outer=smoothstep(2.,width-.74,abs(uv.x));
  vec3 tint=mix(vec3(.14,.48,.82),vec3(.93,.52,.26),step(.81,id));
  vec3 inner=tint*room*step(.65,id)*(.022+.138*outer);
  vec3 panel=light*(.88+.16*id)+vec3(.012,.029,.061)*(.5+outer)+inner;
  return panel*(1.-.77*frame)+vec3(.14,.38,.57)*trim;
}

// Distance from the bisector of the two closest glass fragments. Only
// evaluated near a hole. The fractures stay fixed in track coordinates.
float cracks(vec2 p,vec2 px) {
  vec2 cell=floor(p), best=vec2(5.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 tile=vec2(i,j);
    float seed=hash21(cell+tile);
    vec2 q=tile+.13+.74*vec2(seed,fract(21.91*seed))-fract(p);
    float r=dot(q,q);
    best=vec2(min(best.x,r),min(best.y,max(best.x,r)));
  }
  return stripe(best.y-best.x,.018,max(.003,length(px)));
}

vec3 dreamGuide(vec2 uv,vec2 px,float dist,float brokenPad){
  int i=uv.y<uDreamWarning.y?0:1;
  vec4 gap=uDreamGaps[i];
  float x=uv.x,s=uv.y,start=uDreamWarning[i];
  if(s<start || s>gap.y+8.) return vec3(0.);
  bool split=i==1;
  float mid=split?.5*(gap.z+gap.w):brokenPad;
  float margin=split && x<mid ? gap.z-x : x-gap.w;
  float remaining=gap.x-s;
  float along=max(remaining,s-gap.y);
  float solid=stripe(margin,.128,px.x);
  float shoulder=exp(-sq((margin-.18)*1.46));
  float farGlow=smoothstep(5.,34.,dist);
  vec3 light=clearLane*((.66+.33*farGlow)*solid+.12*shoulder);
  // The long axis of these arrows is deliberately stretched in metres.
  // At racing speed perspective compresses 15 m of road into a few pixels.
  if(remaining>4.){
    vec2 p=vec2(margin-(split?1.34:.29),repeatAt(s-start-11.,35.)*.308);
    vec2 axis=vec2(.81,.59);
    float f=dot(p,axis),w=abs(dot(p,vec2(axis.y,-axis.x)));
    float shaft=max(abs(f+.81)-1.52,w-.37);
    float head=max(.63-f,f+1.88*w-3.37);
    float d=min(shaft,head);
    float aa=max(.014,px.x+.308*px.y);
    float arrow=1.-smoothstep(-.5*aa,.5*aa,d);
    light=mix(light,vec3(.43,1.31,1.1)*(.56+.44*farGlow),arrow);
    // An X marks the abandoned line; the two clear paths each get
    // their own mirrored arrow instead of an ambiguous central chevron.
    if(remaining<112.){
      float c=abs(x-mid),r=abs(repeatAt(remaining-14.,26.))*.32;
      float crossMark=stripe(c-r,.23,px.x+.32*px.y)*stripe(c,1.24,px.x);
      light+=fault*crossMark*(.61+.39*farGlow);
    }
  }
  if(abs(along-1.2)<3. && margin<0.) {
    float bars=dash(x+along*.55,1.28,.35,px.x+.55*px.y);
    float stop=stripe(along-1.52,1.13,px.y);
    light+=fault*(stop*(.14+.6*bars)+stripe(along-3.07,.17,px.y));
  }
  float edge=max(margin,along);
  if(edge<2.12){
    float rim=1.-smoothstep(.0,1.6,edge);
    float fracture=cracks(uv*vec2(1.3,.79),px*vec2(1.3,.79));
    float hatch=dash(s+x*.79,2.1,.42,px.y+px.x*.79);
    float hazard=stripe(edge+.61,.28,max(px.x,px.y*.19));
    float lip=stripe(edge+.99,.077,max(px.x,px.y*.14));
    light+=rim*(vec3(.46,.63,.93)*fracture+vec3(.031,.027,.079));
    light+=fault*(.56*hazard*hatch+.81*lip+.115*rim);
  }
  return light*(1.-smoothstep(gap.y,gap.y+8.,s));
}

// On the broken lap the image lingers on the split glass, after the
// physical reflection has slid beneath the car. Its text is upside down,
// crossed out by the warning and interrupted at the edge of each panel.
vec3 fracturedEcho(vec2 p,vec2 ripple,vec2 px){
  vec2 tile=vec2(p.x*.61,p.y*.29);
  float seed=hash21(floor(tile));
  vec2 st=p/vec2(10.64,-19.)+.5+ripple*1.37+vec2(seed-.5,fract(seed*12.)-.5)*.023;
  float edge=max(abs(st.x-.5),abs(st.y-.5));
  if(edge>.5) return vec3(0.);
  vec2 seam=abs(fract(tile)-.5);
  float panel=1.-stripe(max(seam.x,seam.y)-.5,.01,max(.003,.46*px.x));
  float alpha=(.32+.23*seed)*panel*(1.-smoothstep(.44,.5,edge));
  return textureLod(uDreamArt,st,2.15).rgb*vec3(.72,.93,1.13)*alpha;
}

// A reflection on lap two anticipates the upside-down stretch on lap three.
// Trace the upcoming tunnel ribs, or the open light arches over Ember Bay.
vec3 submergedLights(vec3 reflected,vec2 uv,vec3 eye,float yaw,float spacing,float width) {
  vec2 right=vec2(cos(yaw),sin(yaw));
  vec2 ray=-vec2(dot(eye.xz,right),dot(eye.xz,vec2(right.y,-right.x)));
  float rise=max(.018,eye.y);
  float halfSpan=width-.8;
  float side=max(.0,halfSpan-sign(ray.x)*uv.x);
  bool bay=uTheme==1.;
  float reach=min((bay?9.8:8.2)/rise,min(side/max(.001,abs(ray.x)),(side+5.7)/(abs(ray.x)+rise)));
  float x=abs(uv.x+reach*ray.x);
  float h=rise*reach;
  float s=uv.y+reach*ray.y;
  float rib=dash(s,bay?2.*spacing:spacing,.28,max(.001,fwidth(s)));
  float rail=exp(-sq((h-3.34)*3.5));
  float leds=exp(-sq((x-4.2)*.63))*smoothstep(7.,8.,h);
  float vignette=smoothstep(0.,30.,uv.y-uDreamCeiling.x)*smoothstep(0.,40.,uDreamCeiling.y-uv.y);
  vignette*=1.-smoothstep(halfSpan-.8,halfSpan,abs(uv.x));
  vec3 arch=uTheme==0.?vec3(.64,.2,.61):uPrimary*.73;
  vec3 trim=uTheme==0.?vec3(.12,.36,.57):uSecondary*.59;
  vec3 lights=arch*rib*(.53+.71*leds)+trim*(rail+.39*leds);
  return mix(reflected,.59*reflected+lights,vignette);
}

// Low quality and rear mirrors have no planar reflection target. Reproject
// the same offline artwork onto its actual plane instead of a generic glow.
vec3 dreamMirror(vec3 point,vec3 ray,vec2 ripple) {
  vec2 right=uDreamSign.zw;
  vec2 axis=vec2(-right.y,right.x);
  float across=dot(ray.xz,axis);
  if(abs(across)<.005) return vec3(0.);
  float t=dot(uDreamSign.xy-point.xz,axis)/across;
  if(t<=0.) return vec3(0.);
  vec3 hit=point+t*ray;
  vec2 st=vec2(dot(hit.xz-uDreamSign.xy,right),hit.y-uDreamSize.x)/vec2(4.*uDreamSize.y,uDreamSize.y)+.5;
  st+=ripple*1.8;
  if(max(abs(st.x-.5),abs(st.y-.5))>.5) return vec3(0.);
  return textureLod(uDreamArt,st,1.3+min(3.,t*.031)).rgb*vec3(.87,1.13,1.39);
}
#endif
