// Latitude/longitude and sun heading match the cloud dome. A rougher pane
// sees the same sky with a broader footprint. The probe contains the
// towers opposite the glass and is unbound during its own capture.
vec3 glassDaylight(vec3 r,float lod) {
  vec2 sun=normalize(uSun.xz);
  float heading=atan(r.z*sun.x-r.x*sun.y,dot(r.xz,sun)+.000001)/(2.*PI);
  float latitude=asin(clamp(r.y,0.,1.))*(2./PI);
  vec2 pitch=latitude*mix(vec2(.0705,.135)/max(.02,asin(uSun.y)),vec2(1.),smoothstep(.1,1.,latitude));
  vec3 high=textureLod(uClouds,vec2(.6011+heading,pitch.x),lod).rgb;
  float low=textureLod(uClouds,vec2(.7009+heading,pitch.y),lod).g;
  float cloud=smoothstep(.33,.76,mix(high.r,low,.64));
  vec3 dome=mix(vec3(.36,.372,.53),vec3(.971,.798,.821),cloud);
  dome+=(high.b-.5)*vec3(.19,-.09,-.33);
  return mix(horizonLight(r),dome,smoothstep(.012,.083,r.y));
}

// Figures and the handrail are set behind the structural glass, so a
// passing camera sees the columns slide over the occupants of the bridge.
float galleryFigures(vec2 p,vec2 px) {
  float slot=floor(p.x*.25);
  float seed=hash21(vec2(slot,6.1));
  float x=4.*(fract(p.x*.25)-.5)+1.47*(seed-.5);
  float y=p.y*(.94+.14*seed);
  float head=stripAA(length(vec2(x*.3,y-.286)),.022,px.y);
  float coat=stripAA(x-.02,.11,px.x)*stripAA(y-.204,.065,px.y);
  float legs=stripAA(abs(x)-.062,.032,px.x)*stripAA(y-.083,.067,px.y);
  return step(.42,seed)*max(head,max(coat,legs));
}

// One panel per UV cell with continuous floor numbers around corners.
// The upper range of V is the cladding family defined in skyline.ts.
vec3 skywayGlass(vec3 base,vec3 n,vec2 uv,vec3 eye,float direct,bool gallery) {
  vec2 px=max(fwidth(uv),vec2(.00035));
  vec2 cell=floor(uv),q=fract(uv);
  vec2 edge=min(q,1.-q);
  float panel=hash21(cell);
  float office=hash21(floor(uv*vec2(.25,1.)));
  float floorTint=hash21(vec2(0.,cell.y));
  float style=floor(uv.y/256.);
  float masonry=float(style==1.);
  float fine=1.-smoothstep(.22,.83,max(px.x,px.y));

  // The rolled city and its probe share a horizon. Each insulated glass
  // unit reflects a slightly different piece of the warm dawn sky.
  vec3 up=-uGravity,side=cross(up,n);
  // Sealed units bow slightly under pressure and lean independently. The
  // changes are most visible where a reflected edge crosses a vertical joint.
  vec2 tilt=vec2(office-.5,panel-.5)*vec2(.013,.026);
  tilt+=(q-.5)*(.012+.014*panel);
  vec3 mirror=normalize(n+(side*tilt.x+up*tilt.y)*fine);
  vec3 r=reflect(-eye,mirror)*uCityFrame;
  float facing=sat(dot(eye,n));
  float rim=sq(1.-facing);
  float roughness=1.-fine+.67*masonry+.39*panel;
  vec3 city=textureLod(uGlassCity,r,.39+1.38*roughness).rgb;
  vec3 sky=glassDaylight(r,1.38+1.82*roughness);
  float peach=pow(sat(dot(normalize(r.xz+vec2(.0001)),normalize(uSun.xz))),7.);
  vec3 window=base*(.087+.128*panel)+city*(.285+.23*rim)+sky*(.104+.27*rim);
  if(style==2.) window*=vec3(.73,1.,.93);
  if(style==3.) window*=vec3(1.08,.96,.88);
  if(style==4.) window+=.18*(city-.31);
  window*=1.-.45*masonry;
  window*=vec3(.78,.857,1.)*(.82+.16*floorTint+.23*panel);
  window+=vec3(1.,.45,.25)*(.056*direct+peach*exp(-abs(r.y-uSun.y)*3.1)*(.066+.49*direct));
  window+=direct*vec3(1.16,.655,.264)*pow(sat(dot(r,uSun)),197.);

  // Project a continuous ceiling and work surface across adjacent windows.
  // A view from street level reveals the soffit instead of the floor.
  vec2 slope=-vec2(dot(eye,side),dot(eye,up))/max(.065,facing);
  vec2 ray=slope*vec2(2.05,.88);
  float depth=min(1.,abs(step(.0,ray.y)-q.y)/max(.001,abs(ray.y)));
  vec2 back=vec2(uv.x,q.y)+ray*depth;
  float ceiling=step(.999,back.y);
  float tube=stripAA(abs(fract(depth*2.)-.5),.093,max(px.y,.014));
  tube*=smoothstep(.031,.12,abs(fract(back.x*.53)-.5));
  float desk=stripAA(back.y-.306,.022,px.y);
  float divider=stripAA(fract(back.x*.5)-.5,.022,px.x);
  float ledge=stripAA(q.y-.258,.012,px.y);
  float drop=.11+.89*hash21(vec2(floor(uv.x*.5),cell.y)+15.7);
  float blind=smoothstep(drop-.016,drop+.016,q.y)*step(.49,panel);
  float slats=.51+.49*cos(163.3628*q.y)*(1.-smoothstep(.014,.041,px.y));
  float lit=step(.816-.04*masonry,office+.144*(floorTint-.5)+.118*(panel-.5));
  vec3 warm=mix(vec3(.86,.794,.705),vec3(1.,.64,.273),smoothstep(.12,.68,floorTint));
  vec2 span=vec2(.0625,.125);
  vec2 cellUV=vec2(fract(back.x*.5),back.y);
  float room=hash21(vec2(floor(back.x*.5),cell.y)+vec2(11.2,3.4));
  vec2 tile=(clamp(cellUV,.028,.972)+vec2(floor(8.*room),0.))*.125;
  float furniture=textureGrad(uStores,tile,dFdx(uv)*span,dFdy(uv)*span).r;
  float interior=mix(furniture,.23+.93*tube,ceiling)-.087*desk-.24*divider;
  interior=mix(interior,.18+.16*slats,blind);
  if(gallery) {
    vec3 beyond=-eye*uCityFrame;
    vec3 through=mix(textureLod(uGlassCity,beyond,1.6).rgb,horizonLight(beyond),.44);
    vec2 hall=vec2(uv.x,q.y)+slope*vec2(1.5,.43);
    float rear=stripAA(fract(hall.x)-.5,.033,px.x);
    float rail=stripAA(fract(uv.x*1.6)-.5,.028,px.x*1.6)*step(q.y,.259);
    float passer=galleryFigures(hall,px)*float(cell.y==0.);
    window=window*.58+through*(.47-.17*rear);
    window+=vec3(1.,.73,.429)*(.041+.28*interior+.61*tube*ceiling-.23*ledge-.19*rail);
    window*=1.-.77*passer;
  } else {
    float power=(.54+.39*panel)*(1.-.48*rim);
    window*=1.-.28*lit;
    window+=warm*(.021+.039*panel+lit*power)*interior;
    window+=vec3(.056,.052,.057)*blind*(.46+slats);
  }
  vec3 frame=base*(.34+.43*direct)+vec3(.033,.041,.064);
  float jamb=stripAA(edge.x,.027,px.x);
  float cap=stripAA(edge.y,.014,px.y);
  float sill=stripAA(q.y-.069,.051,px.y);
  float lip=stripAA(q.x-.034,.008,px.x);
  window=mix(window,frame*.55,max(cap,jamb)*.96);
  window=mix(window,frame,sill*(gallery?.37:.68));
  window+=vec3(.19,.128,.091)*lip*(.49+direct);
  if(style==1.) {
    float pier=stripAA(mod(uv.x+2.,4.)-2.,.22,px.x);
    float lintel=stripAA(q.y-.119,.122,px.y);
    float drip=stripAA(q.y-.237,.021,px.y);
    vec3 cladding=base*vec3(.58,.58,.64)*(.84+.17*panel+.14*direct);
    window=mix(window,cladding*(1.-.6*drip),masonry*max(pier,lintel));
  } else if(style==2. || style==5.) {
    // Recessed ribbons of glass beneath projecting metal sunshades.
    float width=style==2.?.075:.126;
    float spandrel=stripAA(q.y-width,width,px.y);
    float underside=stripAA(q.y-.943,.057,px.y);
    float edgeLight=stripAA(q.y-2.*width,.017,px.y);
    window*=1.-.55*underside;
    window=mix(window,frame*.89+.073*sky,spandrel);
    window+=vec3(.138,.137,.16)*edgeLight*(.95+direct);
  } else if(style==3. || style==4.) {
    float spacing=style==3.?2.:3.;
    float div=mod(uv.x+.5*spacing,spacing)-.5*spacing;
    float rib=stripAA(div,.082,px.x);
    float glint=stripAA(div-.059,.019,px.x);
    window=mix(window,frame*.66,rib);
    window+=vec3(.259,.219,.173)*glint*(.77+direct);
  }
  return mix(.38*base+.13*city+.14*sky+.081*warm,window,fine);
}

// Negative heights are in metres below the viaduct's edge.
vec3 skywayConcrete(vec3 tint,vec2 uv,float direct) {
  vec2 px=max(fwidth(uv),vec2(.001));
  vec2 joint=abs(mod(uv+vec2(1.2,1.85),vec2(2.4,3.7))-vec2(1.2,1.85));
  float groove=max(stripAA(joint.x,.013,px.x),stripAA(joint.y,.023,px.y));
  float tie=stripAA(length(joint-vec2(.215,.28)),.052,max(px.x,px.y));
  float stains=texture2D(uNoise,uv*vec2(.43,.015)).r;
  vec2 grit=texture2D(uNoise,uv*vec2(.104,.037)).rg;
  float lip=1.-smoothstep(2.65,4.17,-uv.y);
  float runoff=smoothstep(.49,.73,stains+.13*(grit.r-.5));
  vec3 cement=tint*vec3(.62,.62,.71)*(.55+.31*grit.r+.22*grit.g+.25*stains-.39*groove-.38*tie);
  cement*=1.-lip*.27-runoff*.19;
  return agedConcrete(cement,uv,.76)+vec3(.23,.13,.077)*direct;
}

// Ring side plates, internal light trays and outer skins use the same
// angular stations. The seams line up on the radiused returns as well.
vec3 skywaySteel(vec3 tint,vec3 n,vec2 uv,vec3 eye,float direct) {
  vec2 px=max(fwidth(uv),vec2(.001));
  vec2 iron=texture2D(uNoise,uv*vec2(.104,.037)).rg;
  float v=uv.y;
  float joint=abs(fract(uv.x+.5)-.5);
  float seam=stripAA(joint,.011,px.x);
  float lane=v>=4.?v-4.:v>=2.?v-2.:v;
  float edge=min(lane,1.-lane);
  float flange=stripAA(edge,.035,px.y);
  float bolt=stripAA(length(vec2(joint-.03,(edge-.09)*.38)),.013,max(px.x,px.y*.38));
  vec3 r=reflect(-eye,n)*uCityFrame;
  vec3 probe=textureLod(uGlassCity,r,3.2).rgb;
  float glint=pow(sat(dot(r,uSun)),41.);
  vec3 steel=vec3(.24,.241,.302)*(.77+.34*iron.r+.21*iron.g)+.23*probe;
  steel=agedMetal(steel,uv*vec2(2.82,v>=2.?1.73:.94),.48);
  steel+=vec3(.26,.153,.087)*direct*(1.+2.44*glint);
  float dirt=stripAA(joint,.043,px.x)*smoothstep(.39,.7,iron.r);
  steel*=max(.12,1.-.58*seam-.51*bolt-.32*flange-.26*dirt);
  float slot=v>=2.?joint-.5:lane-.213;
  float aa=v>=2.?px.x:px.y;
  float width=v>=2.?.055:.125;
  float limit=v>=4.?0.:v>=2.?smoothstep(.062,.12,edge):1.-stripAA(joint,.018,px.x);
  float gasket=stripAA(slot,width+.038,aa);
  float glass=stripAA(slot,width,aa);
  float aperture=v>=2.?1.:.42+.58*smoothstep(.21,.85,dot(eye,n));
  vec3 emission=tint*(1.02+.18*iron.g)*aperture;
  steel*=1.-.58*gasket*limit;
  return steel+emission*limit*(.86*glass+.28*exp(-abs(slot)*8.));
}

// One pivot plate per truss joint. The fasteners disappear before the
// diagonal beam becomes a pixel wide at a distance.
vec3 skywayJoint(vec3 tint,vec2 uv,float direct) {
  vec2 off=uv-vec2(.5,6.5);
  float px=max(.003,length(fwidth(off)));
  float radius=length(off);
  float rim=stripAA(radius-.44,.026,px);
  float head=length(abs(off)-.193);
  float bolt=stripAA(head,.099,px);
  float bevel=stripAA(head-.071,.012,px);
  return tint*(.64-.56*rim-.51*bolt+.91*bevel+.15*(1.-off.y)+.32*direct);
}

// The tiny traffic below the course is projected onto its own road surface
// in metres. Weather time also freezes when reduced motion is selected.
vec3 lowerTraffic(vec3 base,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.017));
  vec3 color=base*.74;
  float along=uv.x,across=uv.y+8.,phase=0.;
  if(uv.y<-720.) {
    vec2 p=uv+vec2(0.,2048.);
    vec2 road=mod(p+36.,72.)-36.;
    bool horizontal=abs(road.y)<abs(road.x);
    along=horizontal?p.x:p.y;
    across=horizontal?road.y:road.x;
    phase=48.*hash21(vec2(round((horizontal?p.y:p.x)/72.),horizontal?1.:.0));
    if(!horizontal) px=px.yx;
    float margin=stripAA(across,7.9,px.y);
    float lot=hash21(floor(p/72.));
    float grove=texture2D(uNoise,p*.027).r;
    float sidewalk=stripAA(abs(across)-9.,1.1,px.y);
    vec3 garden=vec3(.087,.146,.123)*(.47+grove*1.03+.18*lot);
    color=mix(garden+.141*sidewalk,color,margin);
    float crossing=stripAA(max(abs(road.x),abs(road.y))-9.48,1.29,px.x);
    float stripes=stripAA(fract(across)-.5,.27,px.y);
    color+=.34*crossing*stripes*margin;
    across*=.52;
    px.y*=.52;
  }
  float verge=stripAA(abs(across)-3.55,.16,px.y);
  float lane=stripAA(across,.117,px.y)*stripAA(mod(along,8.)-4.,2.,px.x);
  color+=vec3(.22,.207,.176)*(lane+verge);
  float traffic=along-sign(across)*uWeatherTime*9.5+sign(across)*13.+phase;
  float d=mod(traffic+24.,48.)-24.,side=abs(across)-1.87;
  float body=stripAA(d,2.31,px.x)*stripAA(side,.93,px.y);
  float roof=stripAA(d,1.09,px.x)*stripAA(side,.72,px.y);
  float lamps=stripAA(abs(d)-2.04,.16,px.x)*stripAA(abs(side)-.53,.26,px.y);
  color*=1.-.63*body+.53*roof;
  color+=mix(vec3(1.67,.32,.134),vec3(1.86,1.4,.86),step(.0,across*d))*lamps;
  float street=stripAA(mod(along+sign(across)*6.,24.)-12.,.42,px.x)*stripAA(abs(across)-3.85,.28,px.y);
  return color+vec3(1.37,.74,.39)*street;
}

vec3 skyway(float type,vec3 base,vec3 world,vec3 n,vec2 uv,vec3 eye) {
  float direct=sat(dot(uSceneSun,n))*sunVisibility(world);
  vec3 color=base;
  if(type==46.) {
    if(uv.y<0.) color=skywayConcrete(base,uv,direct);
    else if(uv.y>5.5) color=skywayJoint(base,uv,direct);
    else color=skywaySteel(base,n,uv,eye,direct);
  } else if(uv.y<0.) color=lowerTraffic(base,uv);
  else {
    color=skywayGlass(base,n,uv,eye,direct,type==45.);
    // A second bank lies between the elevated road and the blocks beyond.
    // Its height varies across the city. In Dream Race both the bank and
    // the reflection move with the district rather than with the driver.
    vec3 p=(world-uCityShift)*uCityFrame;
    float d=length(world-cameraPosition);
    if(p.y<108. && d>57.) {
      vec2 uvw=p.xz*.00119+uWeatherTime*vec2(.00018,.00013);
      float bank=textureLod(uNoise,uvw,1.).r;
      float billow=textureLod(uNoise,uvw*5.4+.031+p.yy*vec2(.0031,-.002),1.).r;
      float mist=smoothstep(.322,.578,bank+.46*(billow-.5));
      float altitude=35.+72.*(bank-.46)+27.*(billow-.51);
      float cover=exp(-sq((p.y-altitude)*.041))*(1.-smoothstep(69.,108.,p.y));
      float scattering=mist*cover*smoothstep(57.,225.,d);
      vec3 haze=mix(vec3(.683,.668,.782),horizonLight(-eye*uCityFrame),.39);
      color=mix(color,haze,.67*scattering);
    }
  }
  return color;
}
