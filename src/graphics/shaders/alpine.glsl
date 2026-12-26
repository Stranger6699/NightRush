// The centre square of the pass atlas shares two measured relief maps
// with the baked lighting field. A 16 texel periodic border keeps the
// gradients on the same tile at both ends of the repeat.
vec2 alpineRelief(vec2 q) {
  vec2 dx=dFdx(q),dy=dFdy(q);
  vec2 scale=vec2(.96875,-.484375);
  vec2 coord=vec2(.015625,.7421875)+fract(q)*scale;
  float area=max(dot(dx,dx),dot(dy,dy));
  float lod=min(1.,.025*inversesqrt(max(area,1.e-8)));
  vec2 detail=textureGrad(uCurb,coord,dx*scale*lod,dy*scale*lod).ba;
  return (detail-.5)*(1.-smoothstep(.00038,.006,area));
}

// The terrain, tunnel caps and loose talus use the same world-space grain.
// The stratification follows the granite instead of the triangulation of a
// particular quality setting. Snow collects in gullies and on shallow faces.
vec3 alpineRock(float type,vec3 base,vec3 p,vec3 n,vec2 uv,float dist) {
  bool ground=type==28.;
  bool bank=!ground && uv.y>1.5 && uv.y<3.5;
  if((ground||bank) && n.y<0.) n=-n;
  vec3 w=n*n;
  vec3 q=p*vec3(.0062,.0091,.0062);
  vec2 mass=w.x*texture2D(uNoise,q.zy).rg+w.y*texture2D(uNoise,q.xz).rg
           +w.z*texture2D(uNoise,q.xy).rg-.5;
  vec2 bed=p.xz+p.y*vec2(.66,-.85);
  vec2 chips=texture2D(uNoise,bed*.029+.27*mass).rg-.5;
  vec2 fines=alpineRelief(bed*.092+.041*chips);
  vec2 seam=vec2(p.x-p.z,p.y+.16*p.x+.07*p.z);
  vec2 fault=texture2D(uNoise,seam*vec2(.014,.048)+.23*mass).rg-.5;
  vec2 strata=alpineRelief(seam*vec2(.021,-.033)+.097*mass);
  float relief=mass.x+.49*chips.x+.21*chips.y+.34*fines.x;
  float grit=fault.x+.28*fault.y+.44*strata.x;
  float eroded=smoothstep(.11,.23,abs(grit));
  float moon=dot(n,uSceneSun);
  float sun=sat(.22*n.y+.85*moon+.44*relief+.28*grit);
  float ledge=n.y+relief*.83+grit*.55+fines.y*.24;
  float drift=smoothstep(.55,.73,ledge+(bank?.16:ground?0.:-.095));
  float fracture=1.-smoothstep(.06,.25,abs(fault.x+.4*mass.x));
  vec3 rock=base*(.27+.32*sun+.46*relief+.22*grit);
  rock*=.89-.26*fracture+.21*eroded+.54*strata.x;
  vec3 ice=mix(vec3(.174,.231,.341),vec3(.595,.681,.788),sun);
  ice*=1.+.41*relief+.13*grit+.28*fines.y;
  if(!ground) {
    // Oblique bedding planes split the dark granite. Ice is caught in
    // exposed joints as well as on the shoulders of each broken slab.
    vec2 split=alpineRelief(seam*vec2(.130,-.172)+mass*.043);
    float lip=split.r+.46*strata.r+.3*grit;
    float line=1.-smoothstep(.015,.094,abs(lip));
    float crack=1.-smoothstep(-.33,-.13,lip+.15*chips.x);
    float detail=1.-smoothstep(117.,198.,dist);
    rock=base*(.49+.31*sun+.61*relief+.41*grit);
    rock*=max(.19,1.+detail*(.99*split.r+.16*line-.37*crack));
    float perch=smoothstep(.26,.61,n.y+.49*relief+.45*lip);
    drift=max(drift,perch*(.69+.31*eroded));
    drift=max(drift,.34*line*sat(.47+n.y));
  }
  if(ground) {
    // Broken snowfields lie above the tree line. Scoured ribs run down
    // each face and expose rock where the wall is too steep to hold snow.
    float height=smoothstep(73.,266.,p.y+mass.y*56.);
    vec2 run=vec2(p.x*.81-p.z*.62,p.y+.27*p.z);
    vec2 ribs=texture2D(uNoise,run*vec2(.008,.0036)+.29*mass+.059*fault).rg-.5;
    float flute=ribs.r+.42*ribs.g+.54*fault.y+.31*chips.g;
    float cliff=ledge+.51*flute+.13*height;
    float shelf=smoothstep(.48,.613,cliff);
    float field=smoothstep(.26,.435,cliff);
    drift=mix(drift,max(shelf,field*(.54+.19*eroded)),height);
    rock*=1.+height*(.8*flute-.24);
    ice*=mix(vec3(1.),vec3(.846,.923,1.084)*(1.08+.62*flute+.29*strata.r),height);
    // Soft moonlit powder on gentler slopes. A top projection avoids the
    // shearing of the steep rock texture at the foot of the mountains.
    float powder=smoothstep(.62,.91,n.y)*(1.-smoothstep(140.,389.,p.y));
    vec2 dust=alpineRelief(p.xz*.071+mass*.064);
    float bounce=.51+.56*max(0.,moon)+.42*dust.y+.17*mass.r;
    ice=mix(ice,vec3(.463,.553,.717)*bounce,powder);
    drift=mix(drift,1.,powder);
  }
  vec3 color=mix(rock,ice,drift);
  if(ground) {
    // The coarse relief samples carry a horizon shadow and an unbroken
    // tree line. This keeps the distant forest dense between spruce cards.
    float stand=uv.y*(1.-smoothstep(165.,231.,p.y+76.*mass.y));
    float forest=smoothstep(.42,.66,.41+.87*mass.x+.49*chips.y+.37*grit);
    color=mix(color,vec3(.038,.067,.097)*(1.+1.3*grit),stand*forest);
    vec2 tile=clamp((p.xz+vec2(1200.,1920.))/3200.,vec2(.006),vec2(.994));
    vec2 light=textureLod(uCurb,vec2(tile.x,.75-.5*tile.y),0.).rg;
    color*=uv.x*light.r;
    if(uDanger<.5) color+=vec3(.53,.234,.059)*(1.-light.g);
  }
  return color;
}

vec3 roofSnow(vec3 base,vec3 p,vec3 n,vec2 uv) {
  float moon=sat(dot(n,uSceneSun)+.21*n.y);
  vec2 crust=alpineRelief(p.xz*.218);
  float drift=texture2D(uNoise,p.xz*.046+p.y*.006).r-.5;
  float edge=smoothstep(0.,.13,uv.x+.056*drift);
  float light=(.46+.41*moon+.19*crust.y+.25*drift)*(.79+.21*edge);
  return base*vec3(.86,.91,1.)*light;
}

vec3 ploughedSnow(vec3 p,vec3 n,vec2 uv) {
  float edge=mod(uv.y,4.);
  // One repeat spans 16 track samples of 2.4 m. Stay in the plough's
  // local frame so clumps keep their scale around every hairpin.
  vec2 face=vec2(uv.x*38.4,edge*.324);
  float cap=step(3.1,edge);
  vec3 crust=texture2D(uNoise,.065*face).rgb-.5;
  vec2 clumps=alpineRelief(.351*face+.048*crust.xy);
  vec2 salt=alpineRelief(.871*face.yx+.073*crust.yx);
  vec3 grains=texture2D(uNoise,face*.677).rgb-.5;
  float chip=.26*crust.r+.43*crust.g+.81*clumps.g+.56*salt.g;
  // Loose crystals catch the light on the crown. At the base, grit,
  // road spray and deep blue occlusion break up the ploughed edge.
  float ridge=edge+.76*chip+.21*grains.g;
  float dirty=1.-smoothstep(.07,.69,ridge);
  float fissure=smoothstep(.084,.23,-chip+.18*grains.g);
  float ice=smoothstep(.22,.42,salt.r+.46*grains.b+.39*chip);
  float curl=mix(smoothstep(.39,1.39,ridge),smoothstep(3.13,3.56,edge+.36*chip),cap);
  float lamp=exp(-sq(5.22*(fract(uv.x+.5)-.5)));
  float marker=exp(-sq(5.5*(fract(uv.x*8.+.5)-.5)));
  float light=max(.18,.337+.121*abs(n.y)+.126*curl+.442*chip+.079*ice+.26*grains.g);
  light*=1.-.33*fissure-.11*dirty;
  vec3 c=mix(vec3(.437,.556,.701),vec3(.66,.791,.948),curl);
  c=mix(c,vec3(.34,.348,.372),dirty)*light;
  if(uDanger<.5) {
    vec3 reflector=uv.y<4.?vec3(.035,.213,.148):vec3(.281,.14,.022);
    c+=light*(lamp*vec3(.36,.188,.063)+marker*reflector);
    c+=vec3(.49,.55,.67)*auroraBeam(p)*light;
  }
  return c;
}

// The weatherboards, ashlar foundations and observation drum use different
// courses. Metre-space joints and frost are stable on every wall orientation.
vec3 alpineWall(vec3 base,vec3 p,vec3 n,vec2 uv) {
  vec2 q=vec2(dot(p.xz,vec2(n.z,-n.x)),p.y);
  float moon=sat(dot(n,uSceneSun));
  vec2 grain=texture2D(uNoise,q*vec2(.07,.29)).rg-.5;
  vec2 run=texture2D(uNoise,q*vec2(.29,.012)).rg-.5;
  vec2 px=max(fwidth(q),vec2(.003));
  float cut=0.;
  float variation=0.;
  if(uv.y>=32.) {
    vec2 sheet=vec2(uv.x,uv.y*.25);
    vec2 edge=abs(fract(sheet+.5)-.5);
    vec2 width=max(fwidth(sheet),vec2(.0001));
    cut=.43*stripAA(edge.x,.014,width.x)+.24*stripAA(edge.y,.008,width.y);
    float bolt=stripAA(edge.x-.056,.018,width.x)*stripAA(mod(uv.y+.22,.44)-.22,.032,width.y*4.);
    cut+=.67*bolt;
    variation=.78*run.x+.32*run.y+.18*grain.y;
  } else if(base.r>base.b) {
    float plank=mod(q.y,.26);
    cut=.57*stripAA(plank-.033,.021,px.y)-.26*stripAA(plank-.07,.013,px.y);
    float timber=hash21(vec2(floor(q.y/.26),floor((q.x+2.*floor(q.y/.26))/6.4)))-.5;
    variation=grain.x+.58*grain.y+.29*run.y+.43*timber;
  } else {
    vec2 cell=vec2(q.x+.51*floor(2.*q.y),q.y);
    vec2 joint=abs(mod(cell+vec2(.53,.25),vec2(1.06,.5))-vec2(.53,.25));
    cut=.51*max(stripAA(joint.x,.019,px.x),stripAA(joint.y,.019,px.y));
    variation=.88*grain.x+.45*grain.y+.68*run.y;
  }
  vec3 c=base*vec3(.71,.76,.91)*(.44+.4*moon)*(1.-cut+.76*variation);
  if(base.r<=base.b) c=agedConcrete(c,q,.71);
  if(uv.y>=32.) {
    c=agedMetal(c,q,.43);
    float spread=abs(uv.x-9.59)-.71;
    float pool=exp(-sq(spread*1.7)-sq((uv.y-49.91)*.78));
    float spill=exp(-sq((uv.x-9.59)*.54)-sq((uv.y-49.)*.33));
    if(uDanger<.5) c+=vec3(.91,.448,.114)*(.88*pool+.26*spill);
  } else if(uv.y>=20.) {
    float halo=exp(-sq(length(vec2(uv.x,uv.y-25.))-2.66));
    float cornice=smoothstep(27.46,28.65,uv.y);
    c*=1.-.26*cornice;
    if(uDanger<.5) c+=vec3(.41,.245,.088)*(.74*halo+.46*cornice);
  } else if(uv.y>=12.) {
    float y=mod(uv.y,4.);
    float x=uv.x-clamp(floor(uv.x/3.1+.5),-1.,1.)*3.1;
    float recess=exp(-sq(max(0.,abs(x)-.87)/.31)-sq(max(0.,abs(y-1.57)-.91)/.31));
    float warmth=exp(-sq(x*.77)-sq((y-1.73)*.81));
    c*=.5+.5*smoothstep(.27,.94,y)*smoothstep(.03,.63,3.35-y);
    if(uDanger<.5) {
      c+=vec3(.29,.14,.035)*warmth;
      if(uv.y>=16.) c+=vec3(.69,.354,.083)*exp(-sq(uv.x-1.46)-sq(.78*(y-2.12)));
    }
    c*=1.-.46*recess;
  }
  return c;
}

// Segmented aluminium reflector. The UV cell edges coincide with the radial
// ribs and annular frames of the parabola rather than a screen-space grid.
vec3 dishPanels(vec3 base,vec3 p,vec3 n,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.0001));
  vec2 edge=abs(fract(uv+.5)-.5);
  float seam=max(stripAA(edge.x,.014,px.x),stripAA(edge.y,.016,px.y));
  float lip=max(stripAA(edge.x-.023,.007,px.x),stripAA(edge.y-.026,.009,px.y));
  float grain=texture2D(uNoise,(p.xz+p.y)*.11).g;
  float panel=hash21(floor(uv));
  float face=sat(dot(n,uSceneSun));
  vec3 color=base*(.34+.29*face+.083*panel+.13*grain)*(1.-.57*seam+.23*lip);
  color=agedMetal(color,p.xz+p.y*vec2(.76,-.68),.18);
  return color*(.53+.47*smoothstep(-.26,.33,n.y));
}

// Keep the lamps behind this glazing on their existing electrical feeds.
// Empty panes reveal that backing, framed by hardwood, curtains and frost.
vec3 casement(vec3 base,vec2 uv) {
  vec2 q=fract(uv);
  vec2 px=max(fwidth(uv),vec2(.0001));
  vec2 edge=min(q,1.-q);
  vec3 c=base;
  if(uv.y>=10.) {
    float gap=1.-smoothstep(.14,.8,px.x);
    if(edge.x<.069*gap) discard;
    float slat=hash21(floor(uv))-.5;
    float dust=smoothstep(.938,1.,q.y+.041*slat);
    c=mix(base*(.39+.23*slat),vec3(.36,.41,.53),dust);
  } else if(uv.y>=8.) {
    float louvre=stripAA(mod(q.y,.125)-.061,.016,px.y);
    float brace=stripAA(abs(q.y-.5)-.33,.051,px.y);
    float rail=stripAA(edge.x,.07,px.x);
    c=base*(.37+.21*max(rail,brace)-.17*louvre);
  } else if(uv.y>=5.) {
    // Carved balusters taper between the two rails. Collapse their gaps
    // when several planks would project onto the same pixel.
    float cut=smoothstep(.01,.28,q.y)*smoothstep(.01,.31,1.-q.y);
    float spindle=.11+.14*sq(sin(q.y*5.));
    if(px.x<.8 && edge.x<cut*spindle) discard;
    float frost=texture2D(uNoise,uv*.38).g;
    c=base*(.29+.42*frost)*(1.-.28*cut);
  } else {
    float frame=max(stripAA(edge.x,.062,px.x),stripAA(edge.y,.069,px.y));
    float sash=stripAA(q.x-.5,.033,px.x);
    float rail=stripAA(q.y-.68,.024,px.y);
    float seed=hash21(floor(uv));
    float fold=sin(q.x*62.+seed);
    float curtain=step(edge.x,.13+.036*fold+.054*seed);
    float frost=texture2D(uNoise,uv*.157).g;
    float ice=step(edge.y+.23*frost,.23);
    c=base*(.49+.37*frost);
    if(max(max(frame,sash),rail)<.41) {
      if(max(ice,curtain)<.5) discard;
      c=vec3(.407,.213,.092)*(.63+.23*fold)+.25*ice;
    }
  }
  return c;
}

vec3 alpineSurface(float type,vec3 base,vec3 world,vec3 normal,vec2 uv,float dist) {
  vec3 c=base;
  if(type==29.) {
    vec3 eye=(cameraPosition-world)/max(.001,dist);
    if(uv.y<.25) {
      float cover=texture2D(uCurb,uv).a*smoothstep(.053,.393,eye.y);
      if(cover<.34) discard;
      float light=texture2D(uCurb,uv-vec2(0.,.125)).a;
      vec3 tint=mix(vec3(.46,.978,1.11),vec3(.886,1.,1.133),smoothstep(.094,.289,light));
      c=base*tint*light;
    } else {
      vec4 fir=texture2D(uCurb,uv);
      float facing=abs(dot(normal,eye));
      if(fir.a*smoothstep(.06,.36,facing)<.35) discard;
      c=base*fir.rgb*(.71+.39*smoothstep(.75,.95,uv.y));
    }
  } else if(type==30. && uv.y>5.5) c=roofSnow(base,world,normal,uv);
  else if(type==40.) c=ploughedSnow(world,normal,uv);
  else if(type==41.) c=alpineWall(base,world,normal,uv);
  else if(type==42.) c=dishPanels(base,world,normal,uv);
  else if(type==43.) c=casement(base,uv);
  else c=alpineRock(type,base,world,normal,uv,dist);
  return c;
}
