varying vec3 vWorld;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uMirror;
uniform sampler2D uWetLights;
uniform sampler2D uAsphalt;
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
// Resolve the two wet light trails along the viewer's azimuth. The
// projected streaks stay under their respective lamps in a side shot.
float lampImages(vec2 p,vec2 lamps,vec2 dir,float grazing,float height){
  vec2 offset=p-vec2(0.,lamps.y);
  vec2 along=dot(offset,dir)+vec2(-1.,1.)*lamps.x*dir.x;
  vec2 across=dot(offset,vec2(dir.y,-dir.x))+vec2(-1.,1.)*lamps.x*dir.y;
  vec2 beam=across/(.132+.011*grazing);
  vec2 span=(along-height*grazing)/(.648+.637*grazing);
  vec2 shaft=exp(-beam*beam-span*span)*smoothstep(vec2(-.5),vec2(.71),along);
  return shaft.x+shaft.y;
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
  vec3 exterior=uPole.rgb*pools*mix(.128,.05,daylight);
  if(cover==0.) return exterior;
  float bay=repeatAt(s,uStreetLayout.y);
  float lamps=hotspot(vec2(abs(x)-4.18,bay),vec2(4.8,3.75));
  float strips=exp(-sq((uWidth-abs(x)-2.)*.26));
  vec3 tint=uTheme==2.?vec3(1.,.24,.092):uSecondary;
  vec3 interior=vec3(.134,.132,.126)*lamps+vec3(.045,.052,.055)*strips;
  interior+=tint*exp(-sq(bay*.44))*(.031+.047*sq(x/uWidth));
  return mix(exterior,interior,cover);
#endif
}

// Trace a coarse cone to the two staggered rows of luminaires. The dry
// specular lobe is wide down the road but narrow across it. At grazing
// angles more than one pole falls inside the same lobe.
vec3 roadHighlights(vec3 eye,vec3 normal,float cover,float daylight,vec2 slope) {
  vec2 right=vec2(cos(vData.a),sin(vData.a));
  vec2 ray=vec2(dot(-eye.xz,right),dot(-eye.xz,vec2(right.y,-right.x)));
  float rise=max(.072,dot(eye,normal)+.081*slope.y);
  float projection=mix(uPole.a,6.23,cover)/rise;
  vec2 p=vUV+(ray+.128*slope)*projection;
  float spacing=mix(uStreetLayout.x,uStreetLayout.y,cover);
  float crossfall=abs(p.x)-mix(uStreetLayout.z,4.18,cover);
  float along=poleDistance(mod(p.y,uLength),step(p.x,0.)*uStreetLayout.x*.5);
  along=mix(along,abs(repeatAt(p.y,uStreetLayout.y)),cover);
  vec2 radius=vec2(.58+.038*projection,1.91+.29*projection);
  float lobe=hotspot(vec2(crossfall,along),radius);
  vec3 tint=mix(uPole.rgb,vec3(.91,.931,.983),cover);
  float power=uTheme==4.?.207:uTheme==0.?.18:.141;
  return tint*lobe*(power-.066*daylight)*min(1.,spacing/radius.y);
}

// Steel service covers and expansion strips interrupt the aggregate,
// the markings and the mirror image at exactly the same locations.
float serviceCover(vec2 p,vec2 px,inout vec3 albedo,inout float tar) {
  float pixel=length(px);
  float r=length(p);
  float rim=stripe(r-.42,.028,pixel);
  float disc=stripe(r,.395,pixel);
  vec2 rotated=mat2(.8,.6,-.6,.8)*p;
  float knurl=dash(rotated.x,.061,.012,pixel)*dash(rotated.y,.083,.027,pixel);
  float groove=stripe(r-.333,.009,pixel)+stripe(r-.181,.012,pixel);
  float lift=stripe(length(abs(p)-vec2(.298,.09)),.024,pixel);
  albedo=mix(albedo,vec3(.155,.159,.164)*(.78+.53*knurl+.47*groove),disc);
  albedo+=vec3(.14,.142,.141)*(rim+stripe(r-.376,.009,pixel));
  tar*=1.-.86*sat(stripe(r-.398,.016,pixel)+stripe(r-.45,.011,pixel)+lift);
  return sat(disc+rim);
}

float expansionPlate(vec2 p,vec2 px,inout vec3 albedo,inout float tar) {
  float plate=stripe(p.y,.197,px.y);
  float tooth=.071-abs(repeatAt(p.x,.338))*.854;
  float seam=stripe(p.y-tooth,.023,px.y+.854*px.x);
  float edge=stripe(abs(p.y)-.183,.012,px.y);
  float r=length(vec2(repeatAt(p.x,.338),abs(p.y)-.129));
  float bolt=stripe(r-.024,.006,length(px));
  albedo=mix(albedo,vec3(.226,.207,.193)+vec3(.231,.213,.187)*(bolt+stripe(p.y-tooth-.031,.006,px.y+px.x)),plate);
  tar*=1.-sat(.89*seam+.59*edge+.61*stripe(r,.017,length(px)));
  return plate;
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
  // Six-metre patches with a second, road-aligned layer for the much
  // longer streaks left by tyres. Close both UV periods around the lap.
  float sections=max(1.,floor(uLength/6.35+.5));
  vec2 aggregateUV=vUV*vec2(.1575,sections/max(1.,uLength));
  vec3 stone=texture2D(uAsphalt,aggregateUV).rgb-.5;
  vec3 scuff=texture2D(uAsphalt,vUV*vec2(.233,blocks/max(1.,uLength))+.429).rgb-.5;
  vec2 facets=stone.rb+.42*scuff.rb;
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
  vec3 albedo=vec3(.099,.106,.122);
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
    vec3 dry=uTheme==1.?vec3(.236,.215,.218):vec3(.235,.229,.258);
    albedo=mix(albedo,dry,daylight);
    if(uTheme==2.) albedo=vec3(.143,.139,.141);
    if(uTheme==4.) {
      // Wind carries powder up to the shoulder line on the high passes.
      // The racing surface and both tunnel interiors stay dry.
      float high=smoothstep(65.,158.,vWorld.y+19.*(a.r-.5))*(1.-cover);
#ifdef POWER_FAILURE
      high=max(high,.66*(1.-cover));
#endif
      float snow=high*(1.-smoothstep(.03,.36,edge-.75*(b.r-.35)-.24*grain));
      albedo=mix(vec3(.094,.104,.123),vec3(.45,.62,.76),snow);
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
    float tracks=exp(-sq(tread*2.43))*(.79+.43*g.g);
    float path=abs(x-bend*(uWidth-3.8)+.43*(g.r-.5))-.86;
    float rubber=exp(-sq(path*2.95))*smoothstep(.21,.84,abs(bend));
    albedo*=1.-(.146+.19*(g.g-.5))*tracks-(.352+.18*(b.g-.5))*rubber;
    // Finer pairs of rubber streaks from off-line overtakes on a bend.
    float arc=x+bend*(uWidth-4.75)+.29*(g.r-.5);
    float slide=exp(-sq((abs(arc)-.88)*8.9))*smoothstep(.19,.79,abs(bend));
    albedo*=1.-slide*.36;
    wet*=1.-.13*tracks-.24*rubber;
    float flecks=smoothstep(.22,.78,b.g+grain*.68);
    wear=(.69+.31*wear)*(.71+.29*flecks)*smoothstep(-.267,-.058,stone.g+.18*facets.x);
    paintColor=mix(vec3(.706,.722,.73),vec3(.887,.876,.848),daylight);
    float chipped=.043*facets.x+.015*facets.y;
    float shoulder=stripe(edge-.96+chipped,.092,px.x)+.51*stripe(edge-.694+chipped,.029,px.x);
    float roadDashes=stripe(lane+chipped,.083,px.x)*dash(s-5.,10.,1.88,px.y)*smoothstep(1.35,1.73,min(s,uLength-s));
    paint=shoulder+roadDashes*.95+.95*gridPaint(px);
    float apex=smoothstep(.39,.69,side*bend)*stripe(edge-1.39,.296,px.x);
    float block=dash(s,3.4,.85,px.y);
    paintColor=mix(paintColor,mix(vec3(.78,.19,.13),vec3(.91,.88,.79),block),apex);
    paint+=apex*.94;
    float studs=stripe(lane,.071,px.x)*dash(s-2.26,10.,.066,px.y)*detail;
    radiation+=vec3(.71,.572,.434)*studs;

    // Weathered resurfacing runs with the road. Expansion joints only
    // cross it at bridge piers, never as a world-aligned tiling grid.
    float seam=ax-laneWidth*.93+(a.r-.5)*.33+(a.g-.5)*.113;
    float seal=stripe(seam,.022,px.x+.009)*smoothstep(.25,.59,g.r);
    tar-=.48*seal*detail;
    if(detail>0. && min(s,uLength-s)>3.){
      float joint=repeatAt(s,uStreetLayout.w);
      if((uTheme==1. || uTheme==3.) && abs(joint)<.61) {
        equipment=expansionPlate(vec2(x,joint),px,albedo,tar);
      } else if(uTheme==0. || uTheme==2.) {
        vec2 lid=vec2(edge-3.4,repeatAt(s-7.15+side*11.21,47.7));
        if(dot(lid,lid)<.49) equipment=serviceCover(lid,px,albedo,tar);
        // Transverse slot drain just outside the roof, independent of
        // the player's tunnel transition and of the current camera.
        if(cover>.14 && cover<.36){
          float offset=(cover-.25)*26.;
          float plate=stripe(offset,.229,px.y);
          float slots=dash(x,.096,.023,px.x)*stripe(offset,.156,px.y);
          albedo=mix(albedo,vec3(.22,.223,.231),plate);
          tar*=1.-.93*slots;
          equipment=max(equipment,plate);
        }
      }
      equipment*=detail;
      paint*=1.-equipment;
    }

    // Shallow longitudinal gutter, recessed steel drain and slotted grate.
    if(uTheme==4. && edge<1.27 && cover<.99 && detail>0.){
      // Broken bits of snow and damp grit scattered ahead of the bank.
      // Limit them to the verge and taper them away beneath the portals.
      vec3 chips=texture2D(uNoise,vUV*.119).rgb;
      float pile=.54+.34*(b.g-.45)+.18*(a.r-.5)+.18*stone.g;
      float lip=edge-pile;
      float lumps=chips.r+.66*chips.g+.37*grain-.49;
      float scatter=smoothstep(.35,.55,lumps-lip*1.63)*(1.-smoothstep(.2,.61,lip));
      float mask=scatter*detail*(1.-cover);
      vec3 powder=vec3(.51,.587,.671)*(.81+.53*stone.g+.39*chips.b+.51*grain);
      albedo=mix(albedo,powder,mask);
      paint*=1.-mask;
      tar*=1.-.48*(1.-mask)*detail*(1.-smoothstep(.0,.33,abs(lip)))*(1.-cover);
    }else if(edge<.85 && detail>0.){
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
    float neon=exp(-max(.0,edge)*.92)*(.65+.61*a.r);
    vec3 rail=barrierTint(step(.0,x));
    float station=max(0.,barrierStation(s)-barrierLength());
    radiation+=rail*neon*exp(-sq(station*1.46))*(.198-.087*daylight);
    float marker=hotspot(vec2(edge-.54,station),vec2(.96,.56));
    radiation+=vec3(.075,.056,.034)*marker*(1.-.64*daylight)*detail;
    radiation+=roadHighlights(eye,normal,cover,daylight,facets)*(.87+.78*stone.g+.39*scuff.g);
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
        vec2 edgeDist=vec2(2.9,5.6)-abs(p);
        float plate=stripe(p.x,2.9,px.x)*stripe(p.y,5.6,px.y);
        paint*=1.-plate;
        radiation*=1.-plate;
        tar=max(tar,plate);
        equipment=max(equipment,plate);
        // Aluminium edges, expansion gaps and a recessed pair of LED
        // strips in each non-slip tread. Integrate sub-pixel perforations.
        float rim=max(stripe(edgeDist.x-.17,.17,px.x),stripe(edgeDist.y-.079,.079,px.y));
        float gap=max(dash(p.x,1.28,.017,px.x),dash(p.y,1.6,.021,px.y));
        float drill=length(vec2(edgeDist.x-.088,repeatAt(p.y,.8)));
        float nut=stripe(drill,.039,length(px))-.77*stripe(drill,.018,length(px));
        float grid=dash(p.y,.104,.014,px.y)*dash(p.x,.071,.02,px.x);
        vec3 alloy=mix(vec3(.082,.103,.125),vec3(.277,.329,.356),rim);
        alloy=alloy*(1.-.64*gap-.28*grid)+.35*nut+.106*facets.y;
        albedo=mix(albedo,alloy,plate);
        float tip=repeatAt(p.y+abs(p.x)*.47,2.4);
        float arrow=stripe(tip,.299,px.y+.47*px.x)-.72*stripe(tip-.116,.051,px.y+.47*px.x);
        arrow*=stripe(p.y,5.41,px.y)*stripe(p.x,2.41,px.x)*(1.-.62*gap-.46*grid);
        float fringe=stripe(edgeDist.x-.241,.044,px.x)*stripe(p.y,5.43,px.y);
        float tick=dash(p.y,.8,.189,px.y)*stripe(edgeDist.x-.418,.058,px.x)*plate;
        float pulse=.906+.215*sin(p.y*1.6-uWeatherTime*9.);
        radiation+=vec3(.094,.857,1.03)*(pulse*arrow+fringe+tick*.66+hotspot(p,vec2(2.85,5.8))*.104);
        radiation+=vec3(.29,.61,.704)*exp(-abs(tip)*5.)*stripe(p.x,2.4,px.x)*plate*.24;
#ifdef POWER_FAILURE
        radiation*=.49;
#endif
        break;
      }
    }
  }
  float markings=sat(paint)*(.31+.68*wear)*tar;
  vec3 diffuse=mix(albedo,paintColor*.91,markings);
  if(studio) {
    diffuse*=tar*(.84+grain*.48+.43*(b.r-.27)+.51*(a.r-.5));
  } else {
    float longWear=.078*(g.r-.5)+.125*(g.g-.5)+.716*scuff.g;
    float grit=1.04*stone.g+.21*facets.x+.122*(b.g-.5);
    // Keep macro mottling quiet. It's the grazingly lit aggregate and
    // rubber deposits that resolve up close, even after mip filtering.
    float pavement=1.+.19*grain+.103*(a.r-.5)+.094*(b.r-.5);
    pavement+=mix(longWear+grit,.52*grit,sat(.53*markings+equipment));
    diffuse*=tar*max(.19,pavement);
  }
  diffuse*=mix(1.,.64,wet*pool);
  float rough=studio?(.16+.7*(1.-pool))*(.5+.5*(1.-eye.y)):.91-.76*wet;
  vec2 slopes=(a.gb-.5)*.019+(b.ga-.5)*.027+(c.ga-.5)*.017;
  vec2 streak=(texture2D(uNoise,vec2(q.x*.135+q.y*.053,q.y*2.3)).ba-.5)*.042;
  vec2 ripple=(slopes+streak*.55)*vec2(.63,1.75)*(.5+rough*1.72);
  if(!studio){
    // Pooled water resolves a steadier image than pebbled, damp asphalt.
    ripple=vec2(.57,1.69)*((a.gr-.5)*.008+(b.ag-.5)*.024+streak*.39)*(.43+rough*1.66);
    ripple+=facets*vec2(.037,.189)*(.66+.87*rough);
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
    if(!studio && uTheme==0. && vData.r>.01){
      // Ripple the broad reflection independently of the concentrated
      // core. Lower frequencies carry most of a long reflection.
      vec3 streak=texture2D(uWetLights,uv+ripple*vec2(.76,.45)).rgb;
      float spread=(4.63+2.13*pool)*vData.r;
      reflection=reflection*(.829+.151*pool)+streak*spread/(1.+.82*max(streak.r,max(streak.g,streak.b)));
    } else if(!studio && size.y>420.){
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
      float atRail=s+ray.y*h/rise;
      float led=1.-smoothstep(.0,.49,max(.0,barrierStation(atRail)-barrierLength()));
      vec3 strip=barrierTint(step(.0,ray.x))*led;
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
  else {
    // Small, bright sources glisten even where dark reflected buildings
    // break up. Preserve the larger mirror panels of the dream circuit.
    float strength=(.049+.088*fresnel+.041*cover+wet*(.51+.28*fresnel));
    float scatter=max(.18,.95+grain*.34+stone.g*1.11+scuff.g*.57);
    reflection*=strength*scatter*(1.-.81*equipment)*(1.-.44*daylight);
    if(uTheme==0.) reflection+=max(vec3(0.),reflection-.285)*wet*.47;
  }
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
      radiation+=uGlow[i].rgb*under*(.27+.46*sat(abs(t.x)))*visible*(1.-.61*daylight);
      float well=hotspot(vec2(dx,dz),vec2(.24,.42));
      float contact=hotspot(vec2(max(0.,dx-axle.y*.7),dz),vec2(.088,.159));
      occlusion*=1.-.98*well*visible;
      tyreShade*=1.-(.33*well+.62*contact)*visible;
    }
    vec4 lamps=uLamps[i];
    vec2 rear=local-lamps.zw;
    float tail=hotspot(rear-vec2(0.,.18),vec2(.49,.81));
    tail+=hotspot(rear-vec2(.05,1.32),vec2(.36,2.17))*.17;
    float tailPower=hovering?.16+.51*uGlow[i].a:.45+.72*uGlow[i].a;
    float spill=studio?1.:(.42-.19*daylight+.36*wet);
    float gloss=wet;
#ifndef POWER_FAILURE
    if(uTheme==4.) gloss=.52*(1.-cover);
    if(uTheme==1. || uTheme==3.) gloss=.27*daylight;
#endif
    if(gloss>.02 && !studio){
      // Project both lamps onto the water using the camera's azimuth.
      // The roughness stretches the image towards the viewer, including
      // when a photo is taken from the side of a drifting car.
      vec2 view=vec2(dot(eye.xz,car.zw),dot(eye.xz,vec2(-car.w,car.z)));
      vec2 dir=view/max(.016,length(view));
      float grazing=length(view)/max(.109,dot(eye,normal));
      vec2 image=t+vec2(5.2,3.8)*ripple;
      float beam=lampImages(image,lamps.zw,dir,grazing,.68);
      float sheen=gloss*max(.11,1.13+1.29*pool+2.91*stone.g);
      tail+=beam*sheen*smoothstep(-.18,.61,dir.y);
      if(dir.y<.0 && wet>.03) {
        float front=lampImages(image,lamps.xy,dir,grazing,.55);
        radiation+=vec3(.536,.719,.93)*front*sheen*smoothstep(.0,.69,-dir.y)*visible;
      }
    }
    radiation+=vec3(1.,.024,.056)*tail*tailPower*visible*spill;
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
      beam=(.64*beam+.46*farLobe)*(1.-daylight*.818);
    }
    float light=beam*smoothstep(-.4,1.22,range);
    vec3 kelvin=studio?vec3(.575,.768,1.):uTheme==2.?vec3(1.,.833,.663):vec3(.753,.864,1.);
    radiation+=kelvin*light*((studio?.38:.269)+.43*markings+.33*grain)*visible;
#endif
  }
#ifdef POWER_FAILURE
  diffuse*=vec3(.112,.147,.197)*passAmbient+vec3(1.37,1.39,1.41)*headlights;
  radiation+=vec3(.097,.138,.174)*headlights*(.9+.48*grain);
#endif
  if(daylight>0.){
    vec3 sunTint=uTheme==1.?vec3(1.,.69,.42):vec3(1.,.83,.94);
    vec3 facet=normalize(normal+vec3(facets.x,0.,facets.y)*.26);
    float glint=pow(sat(dot(reflect(-eye,facet),uSceneSun)),68.);
    float skyLight=sat(dot(normal,uSceneSun)*3.51);
    vec3 indirect=vec3(.615,.681,.79);
    diffuse*=mix(vec3(1.),indirect+sunTint*(.35+.24*skyLight)*direct,daylight);
    diffuse+=sunTint*(glint*.207*daylight*direct)*(.93+grain+.72*(b.g-.5)+1.28*stone.g+scuff.g);
  }
  vec3 color=diffuse*(.54+.46*occlusion)+reflection*occlusion*(1.-.61*markings);
  color+=radiation*(.85+grain*.73+(studio?.0:stone.g+.32*scuff.g))*tar;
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
