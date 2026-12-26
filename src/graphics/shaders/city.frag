varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uSigns;
uniform sampler2D uAds;
uniform float uDreamRoof;
uniform sampler2D uVoltage;

// The warm battery lamps and green exit signs have an independent supply.
// Everything else either shares the local breaker or needs a car to light it.
vec3 failedGrid(float type,vec3 color,vec3 n,vec3 eye) {
  if(type==20. || type==22.) return color;
  if(type==9.) return color*.58;
  if(type==5.) return color*vec3(.87,.62,.24);
  if(type==2.) {
    if(vUV.y>-.5) return color*(.052*passAmbient);
    int key=int(vUV.x+.5);
    float power=texelFetch(uVoltage,ivec2(key/4,0),0)[key%4];
    // The overhead tubes feed a whole bay. Keep their brightness below a
    // bare lamp's so a brief reconnection cannot flash the whole tunnel.
    float energy=key%4==0?.83:key%4==3?.73:.33;
    return color*(.014*passAmbient+energy*power);
  }
  float beam=auroraBeam(vWorld);
  float incidence=.35+.65*abs(dot(n,eye));
  if(type==24.) return color*(.44+.56*beam);
  if(type==4. || type==3.) return color*(.036*passAmbient+.41*beam);
  if((type>=16. && type<=19.) || type==37. || type==38.) return color;
  vec3 ambient=vec3(.115,.139,.177)*passAmbient;
  if(type==28. || type==30.) ambient*=.72;
  return color*(ambient+vec3(.84,.94,1.08)*beam*incidence);
}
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
// Frosted highlights share the paint's city probe. World unbinds the probe
// during its own capture, leaving just sky and street light in the glass.
vec3 glass(vec3 view,vec3 n,float day,float sun) {
  vec3 r=reflect(-view,n)*uCityFrame;
  float rim=1.-sat(dot(view,n));
  vec3 sky=mix(horizonLight(r),uSky,smoothstep(.025,.71,r.y));
  vec3 street=mix(uPrimary,uSecondary,smoothstep(-.56,.56,r.x+r.z));
  vec3 reflected=sky*(.055+.16*day+.18*rim*rim);
  reflected+=textureLod(uGlassCity,r,1.41).rgb*(.23+.36*rim*rim);
  reflected+=street*(1.-day)*(.023+.092*rim*rim)*exp(-abs(r.y)*8.);
  reflected+=vec3(1.,.73,.48)*day*sun*pow(sat(dot(r,uSun)),87.);
  return reflected;
}

vec3 tower(vec3 base,vec3 view,vec3 n,float home,float day,float sun) {
  vec2 id=floor(vUV), local=fract(vUV)-.5;
  vec2 district=floor(base.rg*192.);
  float seed=hash21(id+district);
  float suite=hash21(floor(vUV*vec2(.25,1.))+district);
  float floorLevel=hash21(district+vec2(11.,id.y));
  float roll=hash21(id+vec2(21.4,10.7));
  vec2 halfPane=mix(vec2(.471,.391),vec2(.361,.302),home);
  vec2 aa=max(fwidth(vUV),vec2(.003));
  vec2 edge=abs(local)-halfPane;
  vec2 cover=1.-smoothstep(-.55*aa,.55*aa,edge);
  float detail=1.-smoothstep(.21,.83,max(aa.x,aa.y));
  vec3 grain=texture2D(uNoise,vUV*vec2(.14,.26)).rgb;
  vec3 frame=base*(.409+.09*suite+.15*home+.46*day*sun+.23*grain.r+.21*grain.g);
  frame*=mix(vec3(.82,.905,.926),vec3(1.,.931,.923),day);
  frame*=1.-.29*smoothstep(.42,.5,abs(local.y))*detail;
  float jamb=max(edge.x,edge.y);
  float px=edge.x>edge.y?aa.x:aa.y;
  float inset=(1.-smoothstep(.014-px*.5,.04+px*.5,abs(jamb)))*min(1.,.058/px);
  float lip=(1.-smoothstep(-px*.5,.017+px*.5,abs(jamb-.026)))*min(1.,.021/px);
  frame*=1.+(.54*lip-.75*inset)*detail;

  // Project the eye ray into a shallow room behind each pane. The first
  // wall hit limits the projection, keeping neighbouring atlas cells apart.
  vec2 entry=local/(2.*halfPane)+.5;
  vec2 ray=-vec2(dot(view,cross(-uGravity,n)),dot(view,-uGravity))*vec2(.53,.39)/max(.065,dot(view,n));
  vec2 wall=abs(step(vec2(0.),ray)-entry)/max(vec2(.001),abs(ray));
  float depth=min(1.,min(wall.x,wall.y));
  vec2 back=clamp(entry+depth*ray,.026,.974);
  vec2 tile=(back+vec2(floor(8.*seed),0.))*.125;
  // Explicit derivatives skip the discontinuity between atlas tiles.
  float room=textureGrad(uStores,tile,dFdx(vUV)*.15,dFdy(vUV)*.15).r;
  float shade=.46+.54*depth;
  float blind=smoothstep(.31+roll,.33+roll,entry.y);
  float slats=cos(entry.y*112.)*(1.-smoothstep(.009,.035,aa.y));
  // The nearest ceiling grid slides with the eye. Suites sharing a
  // corridor switch on in groups, while blinds vary per window.
  float ceiling=step(.968,back.y);
  float pendant=stripAA(fract(depth*1.78)-.5,.076,max(.017,aa.y));
  pendant*=1.-stripAA(back.x-.5,.126,aa.x);
  room=mix(room*shade,.361+.92*pendant,ceiling);
  room=mix(room,.263+.11*slats,blind*.89);
  float lit=step(.626+.107*day,mix(suite,seed,.23+.37*home)+.28*(floorLevel-.5));
  vec3 tungsten=mix(vec3(1.,.647,.343),vec3(1.,.864,.689),roll);
  vec3 tint=mix(vec3(.609,.825,1.),tungsten,step(.245-.12*home,floorLevel));
  float edgeLight=stripAA(local.y+halfPane.y+.028,.012,aa.y)*detail;
  frame+=tint*(.018+.176*lit)*edgeLight;
  vec3 pane=base*vec3(.17,.237,.233)*(.52+.46*roll);
  pane+=glass(view,n,day,sun)*(.5+.65*seed);
  pane+=tint*room*(.033+lit*(.66+.49*roll))*(1.-.44*day);
  if(uTheme==0. && uStudio<.5) {
    vec3 rain=texture2D(uNoise,vUV*vec2(1.04,.075)).rgb;
    float streak=smoothstep(.57,.812,rain.g+.24*(rain.r-.5));
    pane+=vec3(.065,.083,.101)*streak*detail;
    pane+=vec3(.033,.044,.048)*sat((grain.r-.4)*3.)*detail;
  }
  pane*=1.-.24*inset*detail;
  float mullion=min(.034/aa.x,1.-smoothstep(.017-.5*aa.x,.017+.5*aa.x,abs(local.x)));
  pane*=1.-mullion*detail*.76;
  vec3 facade=mix(frame,pane,cover.x*cover.y);
  vec3 farColor=base*.56+.091*tint*(1.-day*.4)+uHorizon*day*.19;
  return mix(farColor,facade,detail)*mix(1.,.78,uStudio);
}

void main() {
  if(uReflection>.5 && dot(vWorld,uPlane.xyz)<uPlane.w-.28)discard;
  vec3 eye=cameraPosition-vWorld;
  float dist=length(eye);
  vec3 n=normalize(vNormal);
  if(dot(n,eye)<0.) n=-n;
  float type=floor(vData.a+.5);
  // Skylight bays use the real tunnel UVs. Its ribs, fans, light fittings
  // and central gate stay in front of the inverted district outside.
  if(uDreamRoof>.5 && (type==18. || type==19.)) {
    float bay=abs(mod(vUV.x+6.,12.)-6.);
    bool roof=type==19. && abs(vUV.y)<7.85;
    bool pane=type==18. && (vUV.y>5.35 || (vUV.y>1.57 && vUV.y<4.48));
    if((roof || pane) && bay>(roof?.33:.8)) discard;
  }
  vec3 c=vData.rgb;
  float sun=sat(dot(uSceneSun,n));
  float brightDay=float(uTheme==1. || uTheme==3.);
#if CITY_DISTRICT == 0
  if(type==55.) c=rainScreen(c,vWorld,n,vUV,dist);
  else if(type==56.) c=shopWindow(c,vWorld,n,vUV,dist);
#elif CITY_DISTRICT == 1
  if(type==31.) c=harbourSurface(c,vLocal,vWorld,n,vUV,dist);
#elif CITY_DISTRICT == 2
  if(type==18. || type==19. || (type>=64. && type<=69.))
    c=refinerySurface(type,c,vWorld,vLocal,n,vUV,dist);
#elif CITY_DISTRICT == 3
  if(type>=44. && type<=46.) c=skyway(type,c,vWorld,n,vUV,eye/max(.001,dist));
#elif CITY_DISTRICT == 4
  if((type>=28. && type<=30.) || (type>=40. && type<=43.))
    c=alpineSurface(type,c,vWorld,n,vUV,dist);
#endif
  else if(type==14. || type>=16.) {
    vec3 point=type==25. || type==26.?vLocal:vWorld;
    c=trackSurface(type,c,point,n,vUV,dist);
  }else if(type==1. || type==7.) {
    if(brightDay>.5) sun*=sunVisibility(vWorld);
    c=tower(c,eye/max(.001,dist),n,float(type==7.),brightDay,sun);
  }else if(type==12. || type==13.) {
    vec3 tex=texture2D(uStores,vUV).rgb;
    if(type==12.) {
      vec3 view=eye/max(dist,.001);
      float facing=sat(dot(view,n));
      c=tex*c*(.521+.515*facing)+glass(view,n,brightDay,sun);
      if(uTheme==0. && uStudio<.5) {
        vec2 glassUV=vec2(vLocal.x+vLocal.z,vLocal.y);
        vec2 streak=texture2D(uNoise,glassUV*vec2(.473,.057)).rg;
        float moisture=smoothstep(.513,.747,streak.y+.31*(streak.x-.5));
        c+=vec3(.115,.139,.145)*moisture;
        c*=vec3(1.093,1.025,.93);
      }
    }else c=tex*c;
    c*=mix(1.,type==12.?.58:.82,uStudio);
  }else if(type==2. || type==9.) {
    if(type==9.) c*=.61+.39*smoothstep(.16,.73,sin(uTime*3.2+.015*vWorld.x));
  }else if(type==3. || type==4.) {
    vec3 tex=type==3.?billboard():texture2D(uSigns,vUV).rgb;
    float pixel=1.-.074*(1.-cos(vUV.y*1263.))*(1.-smoothstep(.0007,.0025,fwidth(vUV.y)));
    float scan=.91+.085*sin(vUV.y*7.+uTime*.8);
    c=tex*c*scan*pixel;
  }else if(type==5.) {
    // Reflective paint on individual steel boards. The point is always
    // ahead of the tail, even when the outside of the bend changes side.
    vec2 q=vec2(fract(vUV.x),vUV.y);
    vec2 aa=max(fwidth(vUV),vec2(.001));
    vec2 edge=min(q,1.-q);
    float border=max(stripAA(edge.x,.019,aa.x),stripAA(edge.y,.018,aa.y));
    float stripe=stripAA(q.x-.25-.759*abs(q.y-.5),.148,aa.x+aa.y*.76);
    vec2 grain=texture2D(uNoise,vUV*.476+vLocal.xz*.049).rg;
    float wear=1.-smoothstep(.66,.882,grain.r+.14*grain.g);
    float retro=.68+.14*brightDay+.23*sat(dot(n,eye/max(dist,.001)))+.34*headlightSpill(vWorld);
    float stud=stripAA(length(edge-.079),.025,max(aa.x,aa.y));
    vec3 plate=mix(vec3(.048,.054,.062),c*retro,stripe*(.72+.28*wear));
    plate*=.77+.37*grain.g+.09*grain.r;
    float close=1.-smoothstep(18.,55.,dist);
    float prism=sin(341.*vUV.x)*cos(347.*vUV.y)*(1.-smoothstep(.004,.009,max(aa.x,aa.y)));
    float head=stripAA(length(edge-.079),.011,max(aa.x,aa.y));
    c=mix(plate*(1.+.163*prism),vec3(.47,.435,.37),max(border,stud))*(1.-.66*head);
    c=agedMetal(c,vUV+vLocal.xz*.126,close*.45);
  }else if(type==11.) {
    // Three rotor blades on each of the aerial camera's four motors.
    vec2 q=vUV*2.-1.;
    if(dot(q,q)>1. || cos(atan(q.y,q.x)*3.+uTime*35.)<.43) discard;
  }else {
    vec3 p=uGravity.y>-.99999?vLocal:vWorld;
    vec2 st=abs(n.y)>.75?p.xz*.25:vec2(abs(n.x)>abs(n.z)?p.z:p.x,p.y)*.25;
    vec3 noise=texture2D(uNoise,st*.34).rgb;
    float light=sat(dot(n,normalize(vec3(-.38,.79,-.51))));
    if(brightDay>.5) {
      sun*=sunVisibility(vWorld);
      light=mix(light,sun,.77);
    }
    float key=sat(.32+light*.5+n.y*.2);
    c*=mix(vec3(.613,.673,.719),vec3(.8,.776,.839),brightDay)*(key*.68+.45);
    c*=.75+.38*noise.r+.12*noise.b;
    c+=vec3(.009,.014,.025)*noise.g;
    c+=vec3(.12,.065,.042)*brightDay*sun;
    if(dist<114. && uStudio<.5) {
      float fine=1.-smoothstep(39.,114.,dist);
      vec3 stains=texture2D(uNoise,st*vec2(1.24,.122)).rgb;
      float dirt=smoothstep(.417,.754,stains.r+.52*(stains.g-.43));
      vec3 micro=texture2D(uNoise,st*2.61).rgb;
      c*=1.+fine*(.371*(micro.b-.5)+.42*(stains.g-.5)-.216*dirt);
      if(type==15. || type==6. || type==8.) c=agedMetal(c,st*4.,(type==15.?.49:.79)*fine);
      else if(type==0.) c=agedConcrete(c,st*4.,.63*fine);
      if(uTheme==0.) {
        vec3 view=eye/max(.001,dist);
        float grazing=sq(1.-sat(dot(n,view)));
        vec3 r=reflect(-view,n)*uCityFrame;
        vec3 shine=textureLod(uGlassCity,r,2.8).rgb;
        c+=shine*(.076+.24*grazing)*(.3+.82*dirt)*fine;
      }
      c+=vec3(.16,.171,.18)*headlightSpill(vWorld)*fine;
    }
    if(type==6.) {
      float gate=p.y*6.;
      float slat=.58+.42*smoothstep(.05,.27,fract(gate));
      c*=mix(slat,.92,smoothstep(.12,.54,fwidth(gate)));
    }
    if(type==15.) {
      c+=glass(eye/max(dist,.001),n,brightDay,sun)*.53;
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
  if(uDanger>.5) c=failedGrid(type,c,n,eye/max(dist,.001));
  gl_FragColor=vec4(fogged(c,vWorld),1.);
}
