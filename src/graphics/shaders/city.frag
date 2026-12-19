varying vec3 vWorld;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uSigns;
uniform sampler2D uAds;
// A staggered, soft scan across the four existing billboard designs. Do
// not animate the track signs, storefronts or directional graphics this way.
vec3 billboard() {
  float tile=floor(4.*vUV.x);
  float stepTime=uTheme==0. && uStudio<.5 ? uTime*.21+tile*.177 : 0.;
  vec2 uv=vec2(fract(vUV.x+.25*floor(stepTime)),vUV.y);
  vec3 current=texture2D(uAds,uv).rgb;
  float phase=fract(stepTime);
  if (phase>.72) {
    vec3 nextAd=texture2D(uAds,vec2(fract(uv.x+.25),uv.y)).rgb;
    float scan=1.18*smoothstep(.72,1.,phase)-.09;
    float mask=.89*vUV.y+.11*fract(4.*vUV.x)-scan;
    current=mix(nextAd,current,smoothstep(-.065,.065,mask))+.18*(1.-smoothstep(.0,.022,abs(mask)));
  }
  return current;
}
vec3 tower(vec3 base,float sun, float dist) {
  vec2 id=floor(vUV*vec2(1.64,1.05));
  vec2 local=fract(vUV*vec2(1.64,1.05));
  float seed=hash21(id);
  float bank=hash21(floor(vUV*vec2(.25,1.)));
  float band=hash21(vec2(floor(vUV.x/5.),.1));
  vec2 size=vec2(.418,.24+band*.118);
  vec2 win=abs(local-.5)-size;
  float dx=sat(.5-max(win.x,win.y)/max(.018,dist*.00081));
  float shade=step(local.y,.64+.19*seed);
  float roll=step(.733,hash21(id+3.7));
  float blind=1.-roll*.51*step(.5,local.y);
  float lamp=step(.85,seed*.82+bank*.49);
  float warm=step(.74,hash21(id+9.16));
  vec3 tint=mix(vec3(.43,.76,1.),vec3(1.,.726,.453),warm);
  float border=step(.086,local.x)*step(.038,local.y);
  vec3 metal=base*(.51+.21*border+.17*band+.16*bank);
  metal+=base*sat(sun)*.48;
  vec3 pane=mix(base*.46,base*1.27,bank);
  pane+=tint*lamp*(.15+seed*.55)*blind*(.57+.43*shade);
  pane+=vec3(.063,.04,.05)*step(.949,bank);
  float frame=1.-(1.-smoothstep(.015,.036,abs(local.x-.5)))*.42*step(0.32,band);
  return mix(metal,pane*frame,dx)*mix(1.,.78,uStudio);
}

void main() {
  if(uReflection>.5 && dot(vWorld,uPlane.xyz)<uPlane.w-.28)discard;
  vec3 eye=cameraPosition-vWorld;
  float dist=length(eye);
  vec3 n=normalize(vNormal);
  if(dot(n,eye)<0.) n=-n;
  float type=floor(vData.a+.5);
  vec3 c=vData.rgb;
  float sun=sat(dot(uSun,n));
  float brightDay=float(uTheme==1. || uTheme==3.);
  if(type==14. || type>=16.) {
    c=trackSurface(type,c,vWorld,n,vUV,dist);
  }else if(type==1.) {
    if(brightDay>.5) sun*=sunVisibility(vWorld);
    c=tower(c,sun,dist);
  }else if(type==2. || type==9.) {
    if(type==9.) c*=.61+.39*smoothstep(.16,.73,sin(uTime*3.2+.015*vWorld.x));
  }else if(type==3. || type==4.) {
    vec3 tex=type==3.?billboard():texture2D(uSigns,vUV).rgb;
    float pixel=mix(.895+.105*sin(vUV.y*1263.),1.,smoothstep(10.,46.,dist));
    float scan=.91+.085*sin(vUV.y*7.+uTime*.8);
    c=tex*c*scan*pixel;
  }else if(type==5.) {
    float pattern=fract(vUV.x-abs(vUV.y-.5)*.64);
    float lit=1.-smoothstep(.103,.16,abs(pattern-.5));
    float a=fract(vUV.x*.089-uTime*.6);
    c=mix(vec3(.046,.058,.105),c*(1.03+.61*smoothstep(.45,.9,a)),lit);
  }else if(type==11.) {
    // Three rotor blades on each of the aerial camera's four motors.
    vec2 q=vUV*2.-1.;
    if(dot(q,q)>1. || cos(atan(q.y,q.x)*3.+uTime*35.)<.43) discard;
  }else {
    vec3 p=vWorld;
    vec2 st=vec2(p.x+p.z,p.y)*.25;
    vec3 noise=texture2D(uNoise,st*.34).rgb;
    float light=sat(dot(n,normalize(vec3(-.38,.79,-.51))));
    float key=sat(.32+light*.5+n.y*.2);
    c*=mix(vec3(.54,.58,.77),vec3(.82,.78,.92),brightDay)*(key*.68+.45);
    c*=.75+.38*noise.r+.12*noise.b;
    c+=vec3(.009,.014,.025)*noise.g;
    if(brightDay>.5) c+=vec3(.08,.04,.031)*sun*sunVisibility(vWorld);
    if(type==6.) {
      float shutter=.72+.28*smoothstep(.07,.14,fract(p.y*4.8));
      c*=shutter;
    }
    if(type==8.) {
      float stripes=step(.5,fract((vUV.x+vUV.y*.41)*1.89));
      c=mix(vec3(.059,.078,.103),c*1.86,stripes);
    }
    if(type==10.) {
      float illumination=.22+.18*cos(6.28318*(fract(vUV.x)-.5));
      c+=mix(uPrimary,uSecondary,vUV.y)*illumination*.59;
    }
  }
  gl_FragColor=vec4(fogged(c,vWorld),1.);
}
