varying vec3 vWorld;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uMirror;
uniform samplerCube uCity;
uniform mat4 uMirrorVP;
uniform float uWidth;
uniform float uLength;
uniform float uReflected;
uniform float uRoadRain;
uniform vec4 uPole;
// Pole spacing, tunnel bay length, lamp offset from centre, bridge span (m).
uniform vec4 uStreetLayout;
uniform float uMarkerSpacing;
uniform vec4 uCars[6];
uniform vec4 uGlow[6];
uniform vec4 uLeftJet[6],uRightJet[6]; // posed nozzle XYZ and lateral slope
uniform vec4 uBody[6]; // visibility, sweep, pressure at the nose and tail
uniform vec4 uWind[6]; // half length and span, crossflow slope, signed jet power
uniform vec3 uBoostTint[6];
uniform vec4 uAxles[6];
uniform vec4 uLamps[6];
uniform vec4 uShadows[6];
uniform vec2 uPads[PAD_COUNT];
uniform int uCount;
#ifdef POWER_FAILURE
uniform sampler2D uVoltage;
#endif

float line(float value,float center,float halfW) {
  float aa=clamp(fwidth(value)*.61,.001,.4);
  return 1.-smoothstep(halfW-aa,halfW+aa,abs(value-center));
}
float hotspot(vec2 p,vec2 radius) {
  vec2 q=p/radius;
  return exp(-dot(q,q));
}
vec2 jetFootprint(vec2 p,vec4 outlet){
  vec2 d=p-outlet.xz;
  d.x-=max(0.,d.y)*outlet.w;
  return d;
}
vec2 jetLight(vec2 p,vec4 outlet,float reach){
  vec2 d=jetFootprint(p,outlet);
  return vec2(hotspot(d-vec2(0.,.49*reach),vec2(.38+.31*outlet.y,.43+reach)),
              hotspot(d-vec2(0.,.28*reach),vec2(.13+.23*outlet.y,.34+.31*reach)));
}
// Sample a strip using the unwrapped pixel footprint in metres. Even a
// stripe narrower than a pixel contributes only its actual coverage.
float stripe(float d,float radius,float pixel){
  return min(sat(.5+(radius-abs(d))/pixel),2.*radius/pixel);
}
float repeatAt(float d,float period){
  return mod(d+.5*period,period)-.5*period;
}
float dash(float d,float period,float radius,float pixel){
  float band=stripe(repeatAt(d,period),radius,pixel);
  return mix(band,2.*radius/period,smoothstep(.25,.85,pixel/period));
}
float gridPaint(vec2 px){
  float x=vUV.x;
  float s=vUV.y;
  float start=min(s,uLength-s);
  float paint=0.;
  if(start<3.){
    float row=dash(s>.5*uLength?s-uLength+.31:s+.31,1.24,.31,px.y);
    float column=dash(x,1.24,.31,px.x);
    paint=stripe(start,.62,px.y)*mix(column,1.-column,row)+stripe(start-.775,.041,px.y);
  }else if(s>=5. && s<=38.){
    // The five rival boxes match Race's 6.3 m stagger. The player starts
    // on the finish stripe, with no phantom box to the left.
    float first=x<0.?15.3:9.;
    float slot=clamp(floor((s-first)/12.6+.5),0.,x<0.?1.:2.);
    float y=s-first-slot*12.6;
    float dx=abs(abs(x)-3.15);
    float front=stripe(y-2.55,.069,px.y)*stripe(dx,1.59,px.x);
    float sides=stripe(dx-1.52,.069,px.x)*stripe(y-1.76,.84,px.y);
    float rear=stripe(y+2.46,.048,px.y)*stripe(dx,.73,px.x);
    paint=max(front,sides)+rear;
  }
  return paint;
}

// Keep both staggered rows continuous where the last, partial span wraps.
float poleDistance(float s,float first){
  float spacing=uStreetLayout.x;
  float last=first+spacing*floor((uLength-first-.01)/spacing);
  float nearest=clamp(s-repeatAt(s-first,spacing),first,last);
  return min(abs(s-nearest),uLength-max(last-s,s-first));
}
#ifdef POWER_FAILURE
// Resolve the physical pole, including the short last span of this closed
// lap. The two staggered rows share R while G/B carry the two tunnel banks.
float poweredPole(float s,float first){
  float spacing=uStreetLayout.x;
  float last=first+spacing*floor((uLength-first-.01)/spacing);
  float nearest=clamp(s-repeatAt(s-first,spacing),first,last);
  if(uLength+s-last<abs(s-nearest)) nearest=last;
  if(uLength+first-s<abs(s-nearest)) nearest=first;
  return texelFetch(uVoltage,ivec2(int(nearest*2./spacing+.5),0),0).r;
}
#endif
vec3 streetLight(float cover,float daylight){
  float x=vUV.x,s=vUV.y;
  float left=poleDistance(s,uStreetLayout.x*.5);
  float right=poleDistance(s,0.);
  vec2 size=uPole.a*vec2(.85,1.04);
#ifdef POWER_FAILURE
  float pool=hotspot(vec2(x+uStreetLayout.z,left),size)*poweredPole(s,uStreetLayout.x*.5);
  pool+=hotspot(vec2(x-uStreetLayout.z,right),size)*poweredPole(s,0.);
  if(cover<=.0) return uPole.rgb*.19*pool;
  float bay=repeatAt(s,uStreetLayout.y);
  vec2 voltage=texelFetch(uVoltage,ivec2(int((s-bay)/uStreetLayout.y+.5),0),0).gb;
  float tubes=hotspot(vec2(x+4.18,bay),vec2(4.8,3.75))*voltage.x;
  tubes+=hotspot(vec2(x-4.18,bay),vec2(4.8,3.75))*voltage.y;
  return mix(uPole.rgb*.19*pool,vec3(.079,.135,.167)*tubes,cover);
#else
  float pools=hotspot(vec2(x+uStreetLayout.z,left),size)+hotspot(vec2(x-uStreetLayout.z,right),size);
  vec3 exterior=uPole.rgb*pools*mix(.13,.052,daylight);
  float bay=repeatAt(s,uStreetLayout.y);
  float lamps=hotspot(vec2(abs(x)-4.18,bay),vec2(4.8,3.75));
  float strips=exp(-sq((uWidth-abs(x)-2.)*.26));
  vec3 tint=uTheme==0.?uSecondary:uPrimary;
  vec3 interior=(vec3(.043,.042,.057)+tint*.085)*lamps+vec3(.036,.055,.069)*strips;
  return mix(exterior,interior,cover);
#endif
}

// A swept box has two more sides perpendicular to the sun's ground ray.
// Separate lower body and roof silhouettes preserve the foreshortening of
// a low sports car without drawing six more models into a depth target.
float sweptBox(vec2 p,vec2 halfSize,vec2 ray,vec2 across,float height,float span){
  vec2 d=p-ray*height;
  vec2 edges=abs(d)-halfSize-abs(ray)*span;
  float bevel=abs(dot(across,d))-dot(abs(across),halfSize);
  return max(max(edges.x,edges.y),bevel);
}
float carShadow(vec2 p,vec4 shape,float dist,bool hovering){
  float invLen=1./max(.01,dot(shape.xy,shape.xy));
  vec2 axis=vec2(-shape.y,shape.x)*sqrt(invLen);
  float taper=smoothstep(.64,shape.w,dot(p,shape.xy)*invLen);
  vec2 base=vec2(hovering?.51:.94,shape.z-.14);
  vec2 roofSize=mix(base,hovering?vec2(.255,.47):vec2(.71,1.07),taper);
  float body=sweptBox(p,base,shape.xy,axis,hovering?.625:.44,hovering?.28:.32);
  float roof=sweptBox(p-vec2(0.,.16*taper),roofSize,shape.xy,axis,(shape.w+.72)*.5,(shape.w-.72)*.5);
  float penumbra=.124+.071*taper+min(.36,dist*.004);
  return 1.-smoothstep(-penumbra,penumbra,min(body,roof));
}

void main(){
  vec3 eye=normalize(cameraPosition-vWorld);
  float dist=length(cameraPosition-vWorld);
  vec3 normal=normalize(vNormal);
  vec2 q=vWorld.xz;
  vec2 px=max(fwidth(vUV),vec2(.0001));
  vec4 a=texture2D(uNoise,q*.03125);
  vec4 b=texture2D(uNoise,q*.256);
  vec4 c=texture2D(uNoise,q*1.35);
  bool studio=uStudio>.5;
  // Fit a whole number of long asphalt sections around each closed lap.
  float blocks=max(1.,floor(uLength/78.+.5));
  vec4 g=texture2D(uNoise,studio?q*6.4:vUV*vec2(.24,blocks/max(uLength,1.)));
  float grain=(b.b-.5)*.64+(b.g-.5)*.57+(c.g-.5)*.63+(c.a-.5)*.42;
  if(studio) grain=(c.b-.5)*.49+(c.g-.49)*.55+(g.a-.5)*.39+(b.a-.5)*.075;
  // Keep the two puddle layers in sync with tireWater() and wheel spray.
  float patches=sat((a.r-.4)*1.3+(b.r-.39)*.8+(b.g-.43)*.21+.13);
  float pool=smoothstep(.25,.625,patches+grain*.064);
  float cover=studio?0.:vData.g;
  float daylight=float(uTheme==1. || uTheme==3.)*(1.-cover);
  float wet=vData.r*(.43+.52*pool);
  float fresnel=pow(1.-sat(dot(eye,normal)),3.);
  float x=vUV.x,s=vUV.y,ax=abs(x);
#ifdef DREAM_ROAD
  float lap=uDreamDeck.x;
  float glazing=lap>2.5?vPanel.y:lap>1.5?vPanel.x:0.;
  vec2 signPad=uPads[uDreamPads.x].xy;
  float signDist=s-signPad.x;
  // The sign reflects in the run-up; the gap itself is empty geometry.
  float polish=smoothstep(-144.,-70.,signDist)*(1.-smoothstep(-12.,22.,signDist));
  polish*=lap>2.5?.93:lap>.5?.51:0.;
  if(lap>1.5 && lap<2.5)
    polish+=.71*smoothstep(-10.,20.,s-uDreamCeiling.x)*smoothstep(-10.,20.,uDreamCeiling.y-s);
  wet=mix(wet,1.,max(polish,.69*glazing));
#endif
  float edge=uWidth-ax;
  vec3 albedo=vec3(.094,.105,.15);
  float tar=1.;
  float equipment=0.;
  float wear=smoothstep(.28,.59,b.r+c.g*.31+grain*.56);
  float paint=0.;
  vec3 paintColor=vec3(.66,.7,.81);
  vec3 radiation=vec3(0.);
  if(studio){
    // The showroom's polished concrete has square joints and parking lines.
    vec2 seams=abs(fract((q+vec2(.19,1.07))*.16667)-.5)*6.;
    float joint=min(seams.x,seams.y);
    float cut=line(joint,.0,.014)*.75+line(joint,.026,.008)*.25;
    tar=1.-cut*(1.-smoothstep(10.,32.,dist));
    float strip=line(x,-3.71,.078)+line(x,-4.12,.032)+line(x,4.14,.087)+line(s,-3.58,.067)*step(ax,3.72);
    if(abs(x-4.86)<.62) strip+=step(.65,fract((x+s)*.81));
    paint=strip*.51;
    paintColor=vec3(.94,.73,.26);
    paint+=line(x,2.98,.049)*step(abs(s+1.81),5.41)*.8;
    albedo=vec3(.071,.078,.138)*.64;
    wet=.93*mix(.69,1.,pool);
  }else{
    vec3 dry=uTheme==1.?vec3(.263,.238,.248):vec3(.218,.193,.248);
    albedo=mix(albedo,dry,daylight);
    if(uTheme==4.) {
      // Wind carries powder up to the shoulder line on the high passes.
      // The racing surface and both tunnel interiors stay dry.
      float high=smoothstep(65.,158.,vWorld.y+19.*(a.r-.5))*(1.-cover);
#ifdef POWER_FAILURE
      high=max(high,.66*(1.-cover));
#endif
      float snow=high*(1.-smoothstep(.03,.36,edge-.75*(b.r-.35)-.24*grain));
      albedo=mix(vec3(.087,.115,.156),vec3(.45,.62,.76),snow);
      albedo+=high*vec3(.015,.018,.024);
    }
    float laneWidth=(uWidth-.94)*.5;
    float lane=min(ax,abs(ax-laneWidth));
    float bend=vData.b;
    float side=x<0.?-1.:1.;
    float detail=1.-smoothstep(16.,56.,dist);

    // Broad tracks in each traffic lane and a narrower, sweeping pair
    // where cars repeatedly brake and clip the inside of a bend.
    float tread=abs(abs(ax-laneWidth)-.5*laneWidth)-.89;
    float tracks=exp(-sq(tread*2.43))*(.77+.46*g.g);
    float path=abs(x-bend*(uWidth-3.8)+.43*(g.r-.5))-.86;
    float rubber=exp(-sq(path*2.95))*smoothstep(.21,.84,abs(bend));
    albedo*=1.-(.18+.23*(g.g-.5))*tracks-(.29+.16*(b.g-.5))*rubber;
    wet*=1.-.13*tracks-.24*rubber;
    float flecks=smoothstep(.22,.78,b.g+grain*.68);
    wear*=.74+.26*flecks;
    paintColor=vec3(.77,.79,.815);
    float shoulder=stripe(edge-.96,.096,px.x)+.73*stripe(edge-.694,.037,px.x);
    float roadDashes=stripe(lane,.083,px.x)*dash(s-5.,10.,1.88,px.y)*smoothstep(1.35,1.73,min(s,uLength-s));
    paint=shoulder+roadDashes*.95+.95*gridPaint(px);
    float apex=smoothstep(.39,.69,side*bend)*stripe(edge-1.39,.296,px.x);
    float block=dash(s,3.4,.85,px.y);
    paintColor=mix(paintColor,mix(vec3(.78,.19,.13),vec3(.91,.88,.79),block),apex);
    paint+=apex*.94;
    float studs=stripe(lane,.071,px.x)*dash(s-2.26,10.,.066,px.y)*detail;
    radiation+=vec3(.79,.83,.89)*studs;

    // Weathered resurfacing runs with the road. Expansion joints only
    // cross it at bridge piers, never as a world-aligned tiling grid.
    float seam=ax-laneWidth*.93+(a.r-.5)*.33+(a.g-.5)*.113;
    float seal=stripe(seam,.022,px.x+.009)*smoothstep(.25,.59,g.r);
    tar-=.48*seal*detail;
    if(uTheme!=0. && s>3. && uLength-s>3.){
      float joint=abs(repeatAt(s,uStreetLayout.w));
      float plate=stripe(joint,.136,px.y)*detail;
      albedo=mix(albedo,vec3(.19,.193,.217),plate);
      tar-=detail*(.74*stripe(joint,.031,px.y)+.4*stripe(joint-.118,.013,px.y));
      equipment=plate;
    }

    // Shallow longitudinal gutter, recessed steel drain and slotted grate.
    if(edge<.85 && detail>0.){
      float gutter=stripe(edge-.319,.283,px.x)*detail;
      albedo=mix(albedo,vec3(.167,.161,.187),gutter*.67);
      tar-=.37*stripe(edge-.604,.015,px.x)*detail;
      float dz=repeatAt(s+side*4.7,18.);
      float frame=stripe(edge-.328,.233,px.x)*stripe(dz,.72,px.y)*detail;
      float slots=dash(dz,.104,.033,px.y)*stripe(abs(edge-.328)-.11,.076,px.x)*stripe(dz,.674,px.y);
      albedo=mix(albedo,vec3(.25,.267,.29)*(1.-.91*slots),frame);
      tar-=frame*.83*slots;
      equipment=max(equipment,frame);
    }
    tar=max(.065,tar);
#ifdef POWER_FAILURE
    paint+=studs;
    float markerDist=abs(repeatAt(s,2.*uMarkerSpacing));
    float marker=hotspot(vec2(edge-.27,markerDist),vec2(1.36,1.47));
    radiation=vec3(.181,.078,.018)*marker;
#else
    float neon=exp(-max(.0,edge)*.61)*(.58+.52*a.r);
    vec3 rail=mix(uPrimary,uSecondary,step(.0,x));
    radiation+=rail*neon*.246;
    // The LED strip runs continuously. Only the small amber markers above
    // each pair of road sections cast a local pool on the shoulder.
    float markerDist=min(abs(repeatAt(s,uMarkerSpacing)),uLength-s);
    float marker=hotspot(vec2(edge-.54,markerDist),vec2(.91,.88));
    radiation+=vec3(.084,.068,.042)*marker*(1.-.62*daylight)*detail;
#endif
    tar*=.68+.32*smoothstep(.0,.29,edge);
    radiation+=streetLight(cover,daylight);
    // Pads are ordered along the lap. Even on long routes only one can
    // overlap this fragment, and no subsequent pad can appear behind it.
    for(int i=0;i<PAD_COUNT;i++){
      vec2 p=vUV-uPads[i].yx;
      if(p.y < -9.) break;
      if(abs(p.y)<9. && abs(p.x)<4.8) {
#ifdef DREAM_ROAD
        if(lap>2.5 && (i==uDreamPads.x || (i==uDreamPads.y && x>uDreamGaps[1].z))) continue;
#endif
        float plate=stripe(p.x,2.9,px.x)*stripe(p.y,5.6,px.y);
        paint*=1.-plate;
        radiation*=1.-plate;
        tar=max(tar,plate);
        equipment=max(equipment,plate);
        albedo=mix(albedo,vec3(.038,.064,.09),plate);
        float arrow=dash(p.y+abs(p.x)*.47,2.4,.385,px.y+.47*px.x)*stripe(p.y,5.6,px.y)*stripe(p.x,2.5,px.x);
        float fringe=stripe(abs(p.x)-2.84,.066,px.x)*stripe(p.y,5.6,px.y);
        float tick=dash(p.y,.8,.24,px.y)*stripe(abs(p.x)-2.635,.067,px.x)*plate;
        radiation+=vec3(.04,.9,1.24)*((1.+.27*sin(p.y*1.6-uWeatherTime*9.))*arrow+fringe+tick*.52+hotspot(p,vec2(2.6,5.))*.125);
#ifdef POWER_FAILURE
        radiation*=.49;
#endif
        break;
      }
    }
  }
  float markings=sat(paint)*(.31+.68*wear)*tar;
  vec3 diffuse=mix(albedo,paintColor*.91,markings);
  diffuse*=tar*(.84+grain*.48+.43*(b.r-.27)+.51*(a.r-.5));
  diffuse*=mix(1.,.64,wet*pool);
  if(!studio) diffuse*=.88+.23*g.r+.31*grain+.10*(g.g-.5);
  float rough=studio?(.16+.7*(1.-pool))*(.5+.5*(1.-eye.y)):.91-.76*wet;
  vec2 slopes=(a.gb-.5)*.019+(b.ga-.5)*.027+(c.ga-.5)*.017;
  vec2 streak=(texture2D(uNoise,vec2(q.x*.135+q.y*.053,q.y*2.3)).ba-.5)*.042;
  vec2 ripple=(slopes+streak*.55)*vec2(.63,1.75)*(.5+rough*1.72);
  if(!studio){
    // Pooled water resolves a steadier image than pebbled, damp asphalt.
    ripple=vec2(.54,1.69)*((a.gr-.5)*.009+(b.ag-.5)*.022+streak*.31)*(.29+rough*1.52);
    if(uRoadRain>.001 && dist<14. && pool>.01 && wet>0.){
      vec2 cell=q*1.73;
      float seed=hash21(floor(cell));
      float age=fract(seed+uWeatherTime*(.92+.76*seed));
      vec2 p=fract(cell)-.5+(vec2(seed,fract(seed*13.4))-.5)*.39;
      float ring=length(p)-age*.278;
      float wave=exp(-sq(ring/.032))*(1.-age)*uRoadRain*vData.r*pool*(1.-smoothstep(7.,14.,dist));
      ripple+=p*(wave*.119);
      radiation+=vec3(.069,.086,.119)*wave;
    }
  }
#ifdef DREAM_ROAD
  ripple*=1.-.73*polish;
#endif
  vec3 reflection=vec3(.0);
  vec4 mirror=uMirrorVP*vec4(vWorld,1.);
  if(uReflected>.0 && mirror.w>.0) {
    vec2 uv=mirror.xy/mirror.w*.5+.5;
    vec2 st=clamp(uv+ripple,vec2(.002),vec2(.998));
    // Keep adjacent filter taps within about two mirror texels. A fixed
    // UV spread splits a single LED rail into several lines at high DPI.
    vec2 size=vec2(textureSize(uMirror,0));
    vec2 offset=studio?vec2(.001,.003+rough*.014):vec2(.23,1.)*(1.22+.79*rough)/size;
    vec3 weights=studio?vec3(.48,.27,.25):vec3(.39,.305,.305);
    reflection=texture2D(uMirror,st).rgb*weights.x;
    reflection+=texture2D(uMirror,st+offset).rgb*weights.y;
    reflection+=texture2D(uMirror,st-offset).rgb*weights.z;
    if(!studio && size.y>420.){
      reflection*=.78;
      reflection+=texture2D(uMirror,st+2.*offset).rgb*.11;
      reflection+=texture2D(uMirror,st-2.*offset).rgb*.11;
    }
    reflection*=smoothstep(.0,.06,min(uv.x,1.-uv.x))*smoothstep(.0,.12,min(uv.y,1.-uv.y));
  } else {
    reflection=mix(mix(uSky,uHorizon,fresnel),vec3(.18,.13,.19),cover);
    if(wet>.0 && !studio) {
      // Intersect a rippled ray with the guardrail and lamps in road
      // coordinates for low quality and nonrecursive rear mirrors.
      vec2 right=vec2(cos(vData.a),sin(vData.a));
      vec2 ray=vec2(dot(-eye.xz,right)+ripple.x,dot(-eye.xz,vec2(right.y,-right.x)));
      float rise=max(.02,eye.y+ripple.y*.82);
      float h=(uWidth+.26-sign(ray.x)*x)*rise/max(.01,abs(ray.x));
      float rail=1.-smoothstep(.022,.37+rough*.23,abs(h-.656));
      vec2 lamp=vUV+ray*(uPole.a/rise);
      float along=poleDistance(mod(lamp.y,uLength),step(lamp.x,0.)*uStreetLayout.x*.5);
      float glow=hotspot(vec2(abs(lamp.x)-uStreetLayout.z,along),vec2(1.68,3.5));
      vec3 strip=mix(uPrimary,uSecondary,step(.0,ray.x));
      // Reproject the car's existing cubemap onto a pair of storefronts
      // running parallel to the road. Fade each block before it repeats.
      float wall=uWidth+5.8;
      float k=(wall-sign(ray.x)*x)/max(.1,abs(ray.x+3.2*ripple.x));
      float block=uLength/blocks;
      float alongWall=repeatAt(s+ray.y*k+12.*sign(ray.x),block);
      float fade=smoothstep(.13,.39,abs(ray.x))*(1.-smoothstep(.37,.5,abs(alongWall)/block));
      vec3 sampleRay=vec3(wall*sign(ray.x),rise*k-1.,-alongWall);
#ifdef DREAM_ROAD
      sampleRay=transpose(uCityFrame)*sampleRay;
#endif
      vec3 probe=textureLod(uCity,sampleRay,1.82+rough*2.45).rgb;
      reflection=mix(reflection,min(probe,vec3(.68)),.78*fade);
      reflection+=(strip*.79*rail+uPole.rgb*glow)*(.38+.69*pool);
#ifdef DREAM_ROAD
      if(lap>.5 && abs(signDist)<105.) {
        float reach=1.-smoothstep(65.,105.,abs(signDist));
        reflection+=dreamMirror(vWorld,reflect(-eye,normal),ripple)*reach*(lap>2.5?.46:.74);
      }
#endif
    }
  }
#ifdef POWER_FAILURE
  vec3 iceReflection=reflection;
  reflection*=uReflected>.0?.31:.31*passAmbient;
  float headlights=0.;
#endif
  if(studio) reflection*=mix(.25,.81,wet)*(.72+.26*fresnel)*(.78+grain*.61);
  else reflection*=(.073+.101*fresnel+.067*cover+wet*(.42+.28*fresnel))*(.91+grain*.67)*(1.-.81*equipment)*(1.-.51*daylight);
#ifdef DREAM_ROAD
  // On banked approaches the eye can be below an uphill section. The
  // reflection only depends on the eye's height above that local surface.
  vec3 glassEye=vec3(eye.x,dot(eye,normal),eye.z);
  if(glazing>.001 && dist<66.) {
    float mixGlass=glazing*(1.-smoothstep(26.,66.,dist))*(1.-equipment);
    reflection=mix(reflection,facadeGlass(reflection,vUV,px,glassEye,vData.a,uWidth),mixGlass);
  }
  float echo=s-uDreamGaps[0].x+16.;
  if(lap>2.5 && abs(echo)<11.)
    reflection+=fracturedEcho(vec2(x-signPad.y,echo),ripple,px);
  if(lap>1.5 && lap<2.5 && s>uDreamCeiling.x && s<uDreamCeiling.y)
    reflection=submergedLights(reflection,vUV,glassEye,vData.a,uStreetLayout.y,uWidth);
#endif
  float occlusion=1.;
  float tyreShade=1.;
  float direct=daylight>0.?sunVisibility(vWorld):0.;
#ifdef DREAM_ROAD
  direct*=smoothstep(.0,.08,dot(normal,uSceneSun));
#endif
  for(int i=0;i<6;i++) {
    if(i>=uCount) break;
    vec4 car=uCars[i];vec2 delta=q-car.xy;
    float visible=uBody[i].x;
#ifdef POWER_FAILURE
    if(dot(delta,delta)>(i==0?6500.:1850.) || visible<=.0)continue;
#else
    if(dot(delta,delta)>970. || visible<=.0)continue;
#endif
    vec2 t=vec2(dot(delta,car.zw),dot(delta,vec2(-car.w,car.z)));
    vec4 axle=uAxles[i];
    bool hovering=axle.y==0.;
    if(daylight>0.) direct*=1.-visible*carShadow(t,uShadows[i],dist,hovering);
    vec2 local=vec2(abs(t.x),t.y);
    float dz=min(abs(local.y-axle.z),abs(local.y-axle.w));
    float dx=abs(local.x-axle.x);
    if(hovering) {
      // Broad penumbra in the air gap. The bright pools under the thrusters
      // replace the four black tyre contacts, even on an inverted road.
      float shade=hotspot(max(abs(t)-vec2(.19,1.06),vec2(0.)),vec2(.58,.8));
      occlusion*=1.-.68*shade*visible;
      float lift=hotspot(vec2(dx,dz),vec2(.44,.58));
      float wash=hotspot(vec2(dx,dz),vec2(.85,1.13));
      radiation+=uGlow[i].rgb*(.64*lift+.26*wash)*visible*(1.-.34*daylight);
    }else{
      vec2 shadow=max(abs(t)-vec2(.83,1.908),vec2(0.));
      float shade=hotspot(shadow,vec2(.62,.86));
      occlusion*=1.-shade*.95*visible;
      float under=hotspot(max(abs(t)-vec2(.74,1.86),vec2(.0)),vec2(.76,.79));
      radiation+=uGlow[i].rgb*under*(.27+.46*sat(abs(t.x)))*visible*(1.-.34*daylight);
      float well=hotspot(vec2(dx,dz),vec2(.24,.42));
      float contact=hotspot(vec2(max(0.,dx-axle.y*.7),dz),vec2(.088,.159));
      occlusion*=1.-.98*well*visible;
      tyreShade*=1.-(.33*well+.62*contact)*visible;
    }
    vec4 lamps=uLamps[i];
    vec2 rear=local-lamps.zw;
    float tail=hotspot(rear-vec2(0.,.18),vec2(.57,1.04));
    tail+=hotspot(rear-vec2(.05,1.56),vec2(.46,2.9))*.27;
    float tailPower=hovering?.16+.51*uGlow[i].a:.45+.72*uGlow[i].a;
    radiation+=vec3(1.,.024,.072)*tail*tailPower*visible*(1.-.46*daylight);
    vec4 wind=uWind[i];
    if(uBody[i].z+uBody[i].w>.005 && abs(local.y)<5. && local.x<3.5){
      // Follow the low side rails and the advancing front, keeping the
      // centre of the floor clear for the driver's underglow colour.
      float back=smoothstep(wind.x-.2,wind.x+2.8,local.y);
      float lane=wind.y+.18+.47*back;
      float sweep=local.y-uBody[i].y+.21;
      float pulse=exp(-sq(sweep*1.8))*(1.-smoothstep(1.29,3.6,uBody[i].y));
      float center=windOffset(t.y,wind.xy,wind.z);
      vec2 rail=vec2(abs(t.x-center)-lane,local.y-.86);
      float tint=hotspot(rail,vec2(.41+.24*back,2.14));
      vec3 beam=uBoostTint[i];
      float pressure=mix(uBody[i].z,uBody[i].w,smoothstep(-2.85,4.75,local.y));
      radiation+=beam*(.147+.3*pulse)*tint*pressure*visible*(1.-.38*daylight);
    }
    if(wind.w!=0. && local.y>0. && local.y<10. && local.x<5.){
      // FX are excluded from the planar mirror. Project the glowing gas
      // onto the ground from its actual mounting height, then break that
      // narrow reflection up with the same puddles as the rest of the road.
      float power=abs(wind.w);
      bool shift=wind.w<0.;
      float reach=shift?.32:.34+.92*power;
      vec4 port=uLeftJet[i], starboard=uRightJet[i];
      vec2 poolLight=max(jetLight(t,port,reach),jetLight(t,starboard,reach));
      vec3 light=shift?vec3(1.32,.29,.042):mix(vec3(.052,.29,.89),uBoostTint[i],.69);
      vec3 hot=shift?vec3(1.34,.58,.14):mix(vec3(.19,.87,1.29),uBoostTint[i],.46);
      vec3 spill=light*poolLight.x*(.32-.12*daylight)+hot*poolLight.y*.22;
      if(wet>.01){
        vec2 toEye=vec2(dot(eye.xz,car.zw),dot(eye.xz,vec2(-car.w,car.z)))/max(.18,dot(eye,normal));
        vec2 image=t+ripple*vec2(5.,7.);
        vec2 radius=vec2(.084+.11*rough,.23+.61*reach);
        vec2 peak=vec2(0.,.53*reach);
        float echo=max(hotspot(jetFootprint(image-toEye*port.y,port)-peak,radius),
                       hotspot(jetFootprint(image-toEye*starboard.y,starboard)-peak,radius));
        spill+=hot*echo*wet*(.24+.43*pool+.28*grain);
      }
      radiation+=spill*power*visible*(1.-.26*wet);
    }
    float z=-local.y;
    float range=z+lamps.y;
#ifdef POWER_FAILURE
    float beam=auroraCone(local.x,range,lamps.x)*visible;
    if(i>0) beam*=.52*(1.-smoothstep(17.,39.,range));
    headlights+=beam*(1.-min(.87,.68*headlights));
#else
    float beam=hotspot(vec2(local.x-lamps.x,range-2.76),vec2(.94+max(.0,z)*.22,6.2));
    if(!studio){
      float farLobe=hotspot(vec2(local.x-lamps.x,range-9.),vec2(1.46+max(0.,range)*.17,8.61));
      beam=(.64*beam+.46*farLobe)*(1.-daylight*.61);
    }
    float light=beam*smoothstep(-.4,1.22,range);
    radiation+=vec3(.575,.768,1.)*light*(.38+.49*markings+.42*grain)*visible;
#endif
  }
#ifdef POWER_FAILURE
  diffuse*=vec3(.112,.147,.197)*passAmbient+vec3(1.37,1.39,1.41)*headlights;
  radiation+=vec3(.097,.138,.174)*headlights*(.9+.48*grain);
#endif
  if(daylight>0.){
    vec3 sunTint=uTheme==1.?vec3(1.,.69,.42):vec3(1.,.83,.94);
    float glint=pow(sat(dot(reflect(-eye,normal),uSceneSun)),57.);
    float skyLight=sat(dot(normal,uSceneSun)*3.51);
    vec3 indirect=vec3(.615,.681,.79);
    diffuse*=mix(vec3(1.),indirect+sunTint*(.35+.24*skyLight)*direct,daylight);
    diffuse+=sunTint*(glint*.153*daylight*direct)*(.93+grain+.6*(b.g-.5));
  }
  vec3 color=diffuse*(.54+.46*occlusion)+reflection*occlusion*(1.-.61*markings);
  color+=radiation*(.85+grain*.73)*tar;
#ifdef DREAM_ROAD
  if(lap>2.5) {
    vec3 guide=dreamGuide(vUV,px,dist,signPad.y);
    color=color*(1.-.69*sat(guide.g+guide.r))+guide*(.92+grain*.21);
  }
#endif
#ifdef POWER_FAILURE
  color=auroraIce(color,vWorld,vUV,headlights,iceReflection);
#endif
  color*=.31+.69*occlusion;
  color*=tyreShade;
  if(studio){
    float glitter=pow(sat((c.a+g.a)*.5+.18*(b.b-.5)),10.);
    color+=vec3(.095,.113,.21)*glitter*(1.-smoothstep(3.,25.,dist));
  }
  gl_FragColor=vec4(fogged(color,vWorld),1.);
}
