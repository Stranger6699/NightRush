varying vec2 vUv;
uniform sampler2D uScreen;
uniform sampler2D uHalo;
uniform sampler2D uGlow;
uniform sampler2D uSoft;
uniform vec2 uPixel;
uniform float uTime;
uniform float uBoost;
uniform vec3 uBoostTint;
uniform float uIgnition;
uniform vec2 uFocus;
uniform float uHit;
uniform float uSpeed;
uniform float uBlur;
uniform float uBloom;
uniform float uAA;
uniform float uExposure;
uniform float uRiftGlow;
uniform float uMist;
uniform float uFade;
uniform float uCockpit;
uniform float uDay;
uniform float uTrack;
uniform highp sampler2D uDepth;
uniform sampler2D uAmbient;
uniform vec2 uClip;

// Resolve the half-size contact buffer with a depth-aware filter. The
// depth of the full-size pixel keeps wheel wells separate from the road.
float contactShade(vec2 uv){
  if(uClip.x==0.) return 1.;
  float depth=uClip.x/(1.-uClip.y*textureLod(uDepth,uv,0.).r);
  if(depth>138. || depth<1.21) return 1.;
  float key=log2(depth)*.125;
  vec2 grid=uv/(2.*uPixel)+.25;
  vec2 centre=floor(grid)+.5;
  vec2 delta=centre-grid;
  float shadow=0.,total=.064;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
    vec2 shift=vec2(float(x),float(y));
    vec2 tap=textureLod(uAmbient,(centre+shift)*2.*uPixel,0.).rg;
    vec2 d=shift+delta;
    float weight=max(.0,1.-.233*dot(d,d))*(1.-smoothstep(.002,.011,abs(tap.g-key)));
    shadow+=weight*tap.r;
    total+=weight;
  }
  return 1.-shadow/total;
}

float luma(vec3 c){return dot(c,vec3(.263,.63,.107));}
vec3 sampleScreen(vec2 uv){return texture2D(uScreen,uv).rgb;}
float grain(vec2 st){
  vec3 p=fract(vec3(st.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
vec3 smoothEdges(vec2 uv,vec3 rgb){
  float tl=luma(sampleScreen(uv+vec2(-1.,-1.)*uPixel)),tr=luma(sampleScreen(uv+vec2(1.,-1.)*uPixel));
  float bl=luma(sampleScreen(uv+vec2(-1.,1.)*uPixel)),br=luma(sampleScreen(uv+uPixel));
  float mn=min(min(tl,tr),min(bl,br)),mx=max(max(tl,tr),max(bl,br));
  if(mx-mn<.185)return rgb;
  vec2 axis=vec2((bl+br)-(tl+tr),(tl+bl)-(tr+br));
  axis=clamp(axis/(min(abs(axis.x),abs(axis.y))+max((bl+br+tl+tr)*.045,.04)),vec2(-4.),vec2(4.))*uPixel;
  vec3 a=.5*(sampleScreen(uv-axis*.2)+sampleScreen(uv+axis*.2));
  vec3 b=.5*a+.25*(sampleScreen(uv-axis*.47)+sampleScreen(uv+axis*.47));
  float v=luma(b);
  return mix(rgb,(v<mn||v>mx)?a:b,.73);
}
void main(){
  vec2 uv=vUv;
  vec2 dir=uv-.5;
  float fall=dot(dir,dir)*2.;
  float radius=length(dir);
  vec4 scene=texture2D(uScreen,uv);
  vec3 color=scene.rgb;
  if(uAA>.5) color=smoothEdges(uv,color);
  float ambient=contactShade(uv);
  color*=mix(ambient,1.,smoothstep(.46,.92,max(color.r,max(color.g,color.b))));
  // Interior (0) and the player's bodywork (.5) move with the camera.
  float moving=smoothstep(.52,.92,scene.a);
  float glass=uCockpit>.5 ? moving : 1.;
  vec2 path=uv-uFocus;
  // The shell packs its optical thickness above opaque alpha. Only
  // refract the scenery behind it, never the body, dash or HUD. On an
  // 8-bit target alpha clamps at 1 and the translucent colour remains.
  if(uBlur>.01 && scene.a>1.012){
    float air=smoothstep(1.01,1.31,scene.a);
    vec2 bend=vec2(path.x*.032,path.y*.013)*air;
    color=mix(color,sampleScreen(uv-bend),air*.53);
  }
  float rush=uSpeed*.29+uBoost;
  if(uBlur>.01 && rush>.035 && moving>.01 && radius>.15) {
    vec2 d=path*(.027+.067*uBoost+.043*uIgnition)*smoothstep(.15,.63,radius);
    vec3 blur=vec3(0.);
    for(int i=1;i<=6;i++) blur+=sampleScreen(uv-d*float(i)*.1667);
    color=mix(color,blur*.1667,min(.77,rush)*uBlur*smoothstep(.15,.55,radius)*moving);
  }
  vec2 aberration=path*(.001+uHit*.021+uBoost*.005+.004*uIgnition)*fall*moving;
  color.rb=mix(color.rb,vec2(sampleScreen(uv-aberration).r,sampleScreen(uv+aberration).b),.42);
  vec3 soft=vec3(0.);
  if(uBloom>.0) {
    vec3 halo=texture2D(uHalo,uv).rgb;
    vec3 glow=texture2D(uGlow,uv).rgb;
    soft=texture2D(uSoft,uv).rgb;
    color+=(halo*.36+glow*.44+soft*.46)*uBloom;
  }
  vec3 fringe=uBoostTint*.153+vec3(.002,.018,.052);
  color+=fringe*(uBoost+.56*uIgnition)*fall*moving;
  color+=vec3(.68,.036,.041)*uHit*fall*glass;
  if(uMist>.001) {
    float density=.04+.095*smoothstep(.12,.52,radius);
    color=mix(color, vec3(.60,.73,.89)+soft*.32, uMist*glass*density);
  }
  // The two sides of the aperture cast different light on the lens. Keep
  // the centre, mirrors and instrument cluster clear throughout the pass.
  if(uRiftGlow>.001) {
    float weight=uRiftGlow*smoothstep(.18,.66,radius)*glass;
    vec3 rim=mix(vec3(.043,.49,.98),vec3(.65,.18,.98),uv.x);
    color=mix(color,rim,.107*weight)+rim*.062*weight;
  }
  color*=mix(1.,uExposure,glass);
  float track=step(-.5,uTrack);
  color*=1.024-mix(.286,.171+.032*(1.-uDay),track)*fall;
  // Preserve saturated LEDs but compress the shoulder softly.
  color=max(vec3(.0),(color-.063)*1.085+.055);
  float satLevel=uTrack==3.?.851:uTrack==1.?.916:uTrack==4.?.91:.922;
  color=mix(vec3(luma(color)),color,mix(1.065,satLevel,track*glass));
  color=min(color,vec3(.78))+.22*(1.-exp(-max(vec3(.0),color-.78)*4.24));
  color+=mix(vec3(.006,.007,.017),vec3(.006,.008,.011),track);
  color+=(grain(gl_FragCoord.xy+fract(uTime)*9.)-.5)*.014;
  vec3 night=vec3(.013,.028,.081)+vec3(.017,.036,.082)*(1.-smoothstep(.0,.59,radius));
  gl_FragColor=vec4(mix(color,night,uFade),1.);
}
