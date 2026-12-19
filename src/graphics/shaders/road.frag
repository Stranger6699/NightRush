varying vec3 vWorld;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uMirror;
uniform mat4 uMirrorVP;
uniform float uWidth;
uniform float uLength;
uniform float uReflected;
uniform vec4 uCars[6];
uniform vec4 uGlow[6];
uniform vec4 uMotion[6];
uniform vec4 uAxles[6];
uniform vec4 uLamps[6];
uniform vec4 uPads[7];
uniform int uCount;
float line(float value,float center,float halfW) {
  float aa=clamp(fwidth(value)*.61,.001,.4);
  return 1.-smoothstep(halfW-aa,halfW+aa,abs(value-center));
}
float hotspot(vec2 p,vec2 radius) {
  vec2 q=p/radius;
  return exp(-dot(q,q));
}
void main(){
  vec3 eye=normalize(cameraPosition-vWorld);
  float dist=length(cameraPosition-vWorld);
  vec2 q=vWorld.xz;
  vec4 a=texture2D(uNoise,q*.03125);
  vec4 b=texture2D(uNoise,q*.256);
  vec4 c=texture2D(uNoise,q*1.35);
  vec4 g=texture2D(uNoise,q*6.4);
  float grain=(c.b-.5)*.49+(c.g-.49)*.55+(g.a-.5)*.39+(b.a-.5)*.075;
  float patches=sat((a.r-.4)*1.3+(b.r-.39)*.8+(b.g-.43)*.21+.13);
  float pool=smoothstep(.25,.625,patches+grain*.064);
  float night=vData.r;
  float wet=mix(.10,.93,night)*mix(.69,1.,pool);
  float rough=(.16+.7*(1.-pool))*(.5+.5*(1.-eye.y));
  float fresnel=pow(1.-sat(eye.y),3.);
  vec3 albedo=mix(vec3(.071,.078,.138),vec3(.229,.196,.264),float(uTheme==1.));
  albedo=mix(albedo,vec3(.168,.128,.209),float(uTheme==3.));
  float x=vUV.x, s=vUV.y, ax=abs(x);
  float edge=uWidth-ax;
  vec2 seams=abs(fract((q+vec2(.19,1.07))*.16667)-.5)*6.;
  float joint=min(seams.x,seams.y);
  float cut=line(joint,.0,.014)*.75+line(joint,.026,.008)*.25;
  float tar=1.-cut*(1.-smoothstep(10.,32.,dist));
  float wear=smoothstep(.28,.59,b.r+c.g*.31+grain*.56);
  float paint=0.;
  vec3 paintColor=vec3(.66,.7,.81);
  vec3 radiation=vec3(0.);
  if(uStudio>.5){
    float strip=line(x,-3.71,.078)+line(x,-4.12,.032)+line(x,4.14,.087)+line(s,-3.58,.067)*step(ax,3.72);
    if(abs(x-4.86)<.62) strip+=step(.65,fract((x+s)*.81));
    paint=strip*.51;
    paintColor=vec3(.94,.73,.26);
    paint+=line(x,2.98,.049)*step(abs(s+1.81),5.41)*.8;
    albedo*=.64;
  }else{
    float lane=mod(ax+uWidth*.237,uWidth*.474)-uWidth*.237;
    float dash=1.-smoothstep(1.82,2.,abs(mod(s+3.,10.)-5.));
    paint=line(lane,.0,.087)*dash*.85;
    paint+=line(edge,.825,.102)+line(edge,.479,.042);
    float skid=exp(-sq((abs(lane)-.96)*1.65));
    albedo*=1.-skid*(.17+.25*b.g);
    float ticks=line(edge,1.512,.38)*step(.9,fract(s/5.));
    paint+=ticks*.46;
    if(s<2. || s>uLength-2.){
      float start=s>2. ? s-uLength:s;
      float flag=mod(floor((x+.32)*1.62)+floor((start+.62)*1.62),2.);
      paint+=line(start,0.,.62)*flag + line(abs(start),.775,.041);
    }
    if(s>3. && s<41.) {
      float side=x>0. ? 1. : -1.;
      float row=mod(s + (side<0.? 6.3:0.) - 2.7,12.6)-6.3;
      float boxX=abs(ax-3.15);
      paint+=.74*max(line(row,2.55,.063)*step(boxX,1.58),line(boxX,1.52,.065)*step(abs(row-1.73),.82));
      paint+=line(row,-2.41,.032)*step(boxX,.62);
    }
    float neon=exp(-max(.0,edge)*.47)*(.58+.52*a.r);
    vec3 rail=mix(uPrimary,uSecondary,step(.0,x));
    radiation+=rail*neon*(.16+.08*cos(s*.34));
    radiation+=rail*hotspot(vec2(edge-.75,mod(s+9.,18.)-9.),vec2(1.5,2.9))*.24;
    radiation+=rail*line(edge,.251,.023)*.9;
    for(int i=0;i<7;i++){
      vec2 p=vec2(x-uPads[i].y,s-uPads[i].x);
      if(abs(p.y)<9. && abs(p.x)<4.8) {
        float fy=abs(mod(p.y+abs(p.x)*.47+1.2,2.4)-1.2);
        float arrow=line(fy,0.,.46)*step(abs(p.y),5.8)*step(abs(p.x),2.5);
        float fringe=line(abs(p.x),2.69,.066)*step(abs(p.y),6.);
        radiation+=vec3(.04,.94,1.24)*((1.06+.27*sin(p.y*1.6-uTime*9.))*arrow+fringe+hotspot(p,vec2(2.6,5.))*.27);
      }
    }
  }
  float markings=sat(paint)*(.31+.68*wear)*tar;
  vec3 diffuse=mix(albedo,paintColor*.91,markings);
  diffuse*=tar*(.84+grain*.48+.43*(b.r-.27)+.51*(a.r-.5));
  diffuse*=mix(1.,.64,wet*pool);
  vec4 mirror=uMirrorVP*vec4(vWorld,1.);
  vec2 uv=mirror.xy/mirror.w*.5+.5;
  vec2 slopes=(a.gb-.5)*.019+(b.ga-.5)*.027+(c.ga-.5)*.017;
  vec2 streak=(texture2D(uNoise,vec2(q.x*.135+q.y*.053,q.y*2.3)).ba-.5)*.042;
  vec2 ripple=(slopes+streak*.55)*vec2(.63,1.75)*(.5+rough*1.72);
  vec3 reflection=vec3(.0);
  if(uReflected>.0 && mirror.w>.0) {
    vec2 st=clamp(uv+ripple,vec2(.002),vec2(.998));
    float stretch=.003+rough*.014;
    reflection=texture2D(uMirror,st).rgb*.48;
    reflection+=texture2D(uMirror,st+vec2(.001,stretch)).rgb*.27;
    reflection+=texture2D(uMirror,st-vec2(.001,stretch)).rgb*.25;
    reflection*=smoothstep(.0,.06,min(uv.x,1.-uv.x))*smoothstep(.0,.12,min(uv.y,1.-uv.y));
  } else {
    reflection=mix(uSky,uHorizon,fresnel);
    if(night>.0 && uStudio<.5) {
      // Intersect a rippled ray with the rail and staggered overhead lamps
      // in road coordinates. Reuse the asphalt samples, no mirror texture.
      vec2 ray=vec2(dot(-eye.xz,vData.gb)+ripple.x,dot(-eye.xz,vec2(vData.b,-vData.g)));
      float rise=max(.02,eye.y+ripple.y*.82);
      float h=(uWidth+.26-sign(ray.x)*x)*rise/max(.01,abs(ray.x));
      float rail=1.-smoothstep(.022,.37+rough*.23,abs(h-.656));
      vec2 lamp=vUV+ray*(8.2/rise);
      float period=vData.a;
      float along=mod(lamp.y+step(0.,lamp.x)*period*.5,period)-period*.5;
      float glow=hotspot(vec2(abs(lamp.x)-uWidth+1.32,along),vec2(1.68,3.5));
      vec3 strip=mix(uPrimary,uSecondary,step(.0,ray.x));
      reflection+=(strip*.79*rail+vec3(.55,.79,1.)*glow)*night*(.38+.69*pool);
    }
  }
  reflection*=mix(.25,.81,wet)*(.72+.26*fresnel)*(.78+grain*.61);
  float occlusion=1.;
  float tyreShade=1.;
  for(int i=0;i<6;i++) {
    if(i>=uCount) break;
    vec4 car=uCars[i];vec2 delta=q-car.xy;
    float visible=uMotion[i].y;
    if(dot(delta,delta)>970. || visible<=.0)continue;
    vec2 t=vec2(dot(delta,car.zw),dot(delta,vec2(-car.w,car.z)));
    vec2 local=vec2(abs(t.x),t.y);
    vec2 shadow=max(abs(t)-vec2(.83,1.908),vec2(0.));
    float shade=hotspot(shadow,vec2(.62,.86));
    occlusion*=1.-shade*.95*visible;
    float under=hotspot(max(abs(t)-vec2(.74,1.86),vec2(.0)),vec2(.76,.79));
    radiation+=uGlow[i].rgb*under*(.27+.46*sat(abs(t.x)))*visible;
    vec4 axle=uAxles[i];
    float dz=min(abs(local.y-axle.z),abs(local.y-axle.w));
    float dx=abs(local.x-axle.x);
    float well=hotspot(vec2(dx,dz),vec2(.24,.42));
    float contact=hotspot(vec2(max(0.,dx-axle.y*.7),dz),vec2(.088,.159));
    occlusion*=1.-.98*well*visible;
    tyreShade*=1.-(.33*well+.62*contact)*visible;
    vec4 lamps=uLamps[i];
    vec2 rear=local-lamps.zw;
    float tail=hotspot(rear-vec2(0.,.18),vec2(.57,1.04));
    tail+=hotspot(rear-vec2(.05,1.56),vec2(.46,2.9))*.27;
    radiation+=vec3(1.,.024,.072)*tail*(.45+.72*uGlow[i].a)*visible;
    radiation+=vec3(.14,.65,1.)*hotspot(local-uMotion[i].zw-vec2(0.,.71),vec2(.62,2.54))*uMotion[i].x*.67*visible;
    float z=-local.y;
    float beam=hotspot(vec2(local.x-lamps.x,z+lamps.y-2.76),vec2(.94+max(.0,z)*.22,6.2));
    float spill=smoothstep(-.4,1.22,z+lamps.y);
    float light=beam*spill;
    radiation+=vec3(.575,.768,1.)*light*(.38+.49*markings+.42*grain)*visible;
  }
  vec3 color=diffuse*(.54+.46*occlusion)+reflection*occlusion*(1.-.61*markings);
  color+=radiation*(.85+grain*.73)*tar;
  color*=.31+.69*occlusion;
  color*=tyreShade;
  if(uStudio>.5){
    float glitter=pow(sat((c.a+g.a)*.5+.18*(b.b-.5)),10.);
    color+=vec3(.095,.113,.21)*glitter*(1.-smoothstep(3.,25.,dist));
  }
  gl_FragColor=vec4(fogged(color,vWorld),1.);
}
