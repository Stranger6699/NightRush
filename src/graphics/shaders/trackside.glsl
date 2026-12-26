// Trackside surfaces share the city batches. All distances passed to these
// functions are in metres, independent of the number of curve samples.
uniform sampler2D uCurb;
uniform sampler2D uStores;
uniform sampler2D uClouds;
uniform sampler2D uWeathering;
uniform samplerCube uGlassCity;

// R = pores and formwork, G = scuffed steel, B = oxidation. Two scales
// keep fine pitting legible under the larger runoff stains. Distant mips
// return neutral grey, preserving the colour of the underlying structure.
vec3 agedConcrete(vec3 color,vec2 metres,float amount) {
  vec3 surface=texture2D(uWeathering,metres/4.).rgb-.5;
  vec3 pores=texture2D(uWeathering,metres*vec2(.587,.443)+.234).rgb-.5;
  float grain=1.13*surface.r+.52*pores.r+.34*surface.g;
  float rain=smoothstep(.019,.31,surface.b+.31*pores.g);
  vec3 dirt=vec3(.198,.249,.282)*rain;
  return color*max(vec3(.202),vec3(1.)+amount*(grain-dirt));
}

vec3 agedMetal(vec3 color,vec2 metres,float amount) {
  vec3 patina=texture2D(uWeathering,metres*.25).rgb-.5;
  vec3 scratch=texture2D(uWeathering,metres.yx*.671+.113).rgb-.5;
  float strip=patina.g*.97+scratch.g*.32;
  float rust=smoothstep(.069,.366,patina.b+.44*scratch.b);
  vec3 paint=color*max(.227,1.+amount*strip);
  vec3 oxide=vec3(.919,.374,.132)*(.073+.85*dot(color,vec3(.35,.56,.09))+.26*scratch.r);
  return mix(paint,oxide,rust*.68*amount);
}
float stripAA(float d,float halfSize,float pixel) {
  return min(sat(.5+(halfSize-abs(d))/pixel),2.*halfSize/pixel);
}

float headlightSpill(vec3 p) {
  vec2 q=p.xz-uHeadlights.xy;
  float forward=dot(q,uHeadlights.zw);
  float side=abs(dot(q,vec2(uHeadlights.w,-uHeadlights.z)));
  float rise=dot(uPlane.xyz,p)-uPlane.w;
  float beam=smoothstep(.2,5.,forward)*(1.-smoothstep(10.,37.,forward));
  beam*=1.-smoothstep(.6,2.25+max(0.,forward)*.043,rise);
  return (1.-uBlackout)*beam*exp(-sq(max(0.,side-.81)/(1.4+.25*max(0.,forward))));
}

vec3 guardrail(vec3 base,vec3 world,vec3 n,vec2 uv,float dist,vec3 tint,bool metal) {
  vec2 px=max(fwidth(uv),vec2(.003));
  vec3 coarse=texture2D(uNoise,uv*vec2(.059,.137)).rgb;
  vec3 fine=texture2D(uNoise,uv*.44).rgb;
  vec3 runoff=texture2D(uNoise,uv*vec2(.193,.028)).rgb;
  float near=1.-smoothstep(27.,86.,dist);
  float day=float(uTheme==1. || uTheme==3.)*(1.-uTunnel);
  float incident=day*sunVisibility(world);
  float joint=abs(mod(uv.x+2.4,4.8)-2.4);
  float gap=stripAA(joint,.014,px.x);
  float bevel=stripAA(joint-.025,.01,px.x);
  float sun=incident*sat(dot(n,uSceneSun));
  float light=.309+.137*n.y+.248*day+.162*sun;
  vec3 c=base*(vec3(.91,.943,1.)*light+sun*vec3(.273,.118,.043));
  float streaks=smoothstep(.47,.758,runoff.g+.29*(coarse.r-.5));
  float mottling=1.+.54*(coarse.r-.5)+.41*(fine.g-.5)+.47*(fine.b-.5);
  c*=mottling*(1.-.44*streaks);
  c*=.51+.49*smoothstep(.026,.412,uv.y);
  c*=1.-.67*gap+.21*bevel;
  c*=1.-.42*exp(-abs(uv.y-.833)*21.);
  c+=vec3(.094,.072,.06)*stripAA(uv.y-.819,.008,px.y);
  // Cast-in bolt pockets sit back from the expansion seam. Dark runoff
  // continues below them rather than repeating uniform dirt on every panel.
  vec2 bolt=vec2(joint-.182,uv.y-.414);
  float aa=max(px.x,px.y);
  float recess=stripAA(length(bolt),.039,aa);
  float streak=exp(-sq((bolt.x+.04*(fine.r-.5))/.058))*smoothstep(.0,.28,uv.y)*step(uv.y,.398);
  c*=1.-.78*recess-.29*streak*coarse.r*(1.-smoothstep(10.,40.,dist));
  c+=.088*stripAA(length(bolt),.019,aa);
  float fixture=barrierStation(uv.x);
  float size=barrierLength();
  float height=uTheme==3.?.57:.662;
  float housing=stripAA(uv.y-height,.109,px.y)*stripAA(fixture,size+.069,px.x);
  float lens=stripAA(uv.y-height,.039,px.y)*stripAA(fixture,size,px.x);
  float flare=exp(-abs(uv.y-height)*10.-max(.0,fixture-size)*3.2);
  float groove=stripAA(uv.y-.19,.013,px.y);
  c*=1.-.413*groove-.28*stripAA(uv.y-.091,.017,px.y);
  if(metal) {
    float corrugation=.5+.5*cos(21.1*(uv.y-.479));
    float wash=exp(-sq((barrierStation(uv.x))*.79)-sq((uv.y-.817)*2.9));
    vec3 ray=reflect(normalize(world-cameraPosition),n)*uCityFrame;
    vec3 environment=textureLod(uGlassCity,ray,3.25).rgb;
    float shine=.52+.68*corrugation+.45*max(.0,n.y);
    c=agedMetal(c,uv,.77*near)*shine+environment*(.12+.36*corrugation)*near;
    float fastener=stripAA(length(vec2(joint-.075,uv.y-.63)),.047,aa);
    c+=vec3(.23,.23,.24)*fastener;
    // Snow caught in the trough and rolled upper edge of the steel.
    float frost=smoothstep(.52,.78,coarse.r+.37*fine.g+.19*fine.b-.27);
    float ridge=stripAA(uv.y-.535,.031,px.y)+stripAA(uv.y-.81,.038,px.y);
    c=mix(c,vec3(.27,.345,.419)*(.73+.58*fine.g),sat(ridge*frost*.92));
    lens=0.;
    flare=wash;
  } else {
    c=agedConcrete(c,uv,near*.91);
    float rim=stripAA(uv.y-height,.079,px.y)*stripAA(fixture,size+.042,px.x);
    c=mix(c,c*.47,housing);
    c*=1.-.69*rim;
    c+=vec3(.14,.147,.154)*stripAA(uv.y-height-.081,.009,px.y)*housing;
    if(uTheme==0.) {
      vec3 ray=reflect(normalize(world-cameraPosition),n)*uCityFrame;
      c+=textureLod(uGlassCity,ray,1.9).rgb*near*(.11+.29*runoff.g);
    }
  }
  if(uDanger>.5) {
    float beacon=abs(mod(uv.x+4.8,9.6)-4.8);
    vec3 reflected=vec3(.184,.076,.017)*exp(-sq(beacon/1.31)-sq((uv.y-.88)/.51));
    float beam=auroraBeam(world);
    c=c*vec3(.14,.17,.25)*passAmbient+reflected+vec3(.49,.63,.78)*beam*(.74+.38*fine.r);
  } else {
    c+=tint*(.126*flare+lens*(1.46+.41*day));
    c+=vec3(.45,.48,.51)*lens*stripAA(uv.y-height,.018,px.y);
    c+=vec3(.41,.59,.77)*headlightSpill(world)*(.47+.23*fine.r);
  }
  return c;
}

vec3 parapet(vec3 base,vec3 world,vec3 n,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.001));
  float seam=abs(mod(uv.x+2.4,4.8)-2.4);
  float panel=stripAA(seam,.019,px.x);
  float lip=stripAA(seam-.041,.011,px.x);
  vec3 varied=texture2D(uNoise,uv*vec2(.054,.117)).rgb;
  vec3 weather=texture2D(uNoise,uv*vec2(.352,.052)).rgb;
  float run=smoothstep(.45,.79,weather.r+.35*(varied.r-.45));
  float weep=stripAA(length(vec2(seam-.39,uv.y-.183)),.059,max(px.x,px.y));
  float day=float(uTheme==1. || uTheme==3.);
  float sun=day*sat(dot(n,uSceneSun))*sunVisibility(world);
  float mixLight=.38+.21*day+.39*sun;
  vec3 concrete=base*mixLight*(.67+.33*weather.g+.36*varied.g);
  concrete*=.71+.29*smoothstep(.036,.32,uv.y);
  concrete*=1.-.43*run-.37*panel+.19*lip;
  concrete*=1.-.76*weep-.26*stripAA(uv.y-.774,.012,px.y);
  return agedConcrete(concrete,uv,.8)+vec3(.14,.088,.056)*sun;
}

vec3 paving(vec3 base,vec3 world,vec3 normal,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.003));
  vec2 tile=uv*vec2(1.21,1.91);
  tile.x+=.5*mod(floor(tile.y),2.);
  vec2 p=abs(fract(tile+.5)-.5);
  float seed=hash21(floor(tile));
  float seam=max(stripAA(p.x,.013,px.x*1.21),stripAA(p.y,.018,px.y*1.91));
  vec3 noise=texture2D(uNoise,uv*.113).rgb;
  vec3 grain=texture2D(uNoise,uv*.585).rgb;
  vec3 c=agedConcrete(base,uv,.82)*(.185+.255*noise.r+.19*grain.g+.123*seed);
  // Raised tactile strip with drainage breaks between individual tiles.
  float strip=stripAA(uv.x-1.74,.205,px.x);
  float gap=stripAA(mod(uv.y+.21,.42)-.21,.009,px.y);
  vec2 dots=mod(uv+vec2(.045,.035),.07)-.035;
  float bump=stripAA(length(dots),.021,length(px));
  float glint=stripAA(length(dots+vec2(.008,.009)),.01,length(px));
  vec3 ochre=vec3(.626,.398,.134)*(.63+.32*grain.g+.19*bump+.24*glint);
  c=mix(c,ochre,strip);
  vec3 eye=normalize(world-cameraPosition);
  vec3 ray=reflect(eye,normal)*uCityFrame;
  ray.xz+=(grain.rb-.5)*.13;
  ray.y+=.035*(seed-.5)+.131*(grain.g-.5);
  float pool=smoothstep(.29,.63,noise.r+.26*(grain.r-.5));
  vec3 city=textureLod(uGlassCity,ray,1.3+1.57*(1.-pool)).rgb;
  c+=city*(.187+.43*pool+.41*sq(1.-sat(dot(-eye,normal))))*(1.-.58*strip);
  float window=exp(-sq((uv.x-4.82)*.294));
  float band=exp(-sq((mod(uv.y,5.63)-2.815)*.746));
  c+=vec3(.598,.321,.143)*window*(.071+.59*band)*(.352+.69*noise.r+.38*grain.b);
  c*=1.-mix(.74*seam,.53*gap,strip);
  return c*(.43+.57*smoothstep(.91,2.1,uv.x));
}

vec3 tunnelLining(float type,vec3 base,vec3 world,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.003));
  float joint=abs(mod(uv.x+6.,12.)-6.);
  vec3 stains=texture2D(uNoise,uv*vec2(.051,.026)).rgb;
  vec3 fine=texture2D(uNoise,uv*vec2(.27,.19)).rgb;
  vec3 tint=uTheme==0.?uSecondary:uPrimary;
  vec3 c=agedConcrete(base,uv,.67)*(.77+.31*stains.r+.16*fine.b);
  float foot=0.;
  if(type==18.) {
    float y=uv.y;
    vec2 tile=vec2(1.2,.48);
    if(y>5.45) tile=vec2(2.4,1.56);
    vec2 d=abs(mod(uv+tile*.5,tile)-tile*.5);
    float seam=max(stripAA(d.x,.009,px.x),stripAA(d.y,.007,px.y));
    float spot=exp(-sq((joint-5.6)*.233)-sq((y-4.42)*.38));
    float strip=stripAA(y-2.77,.115,px.y);
    float copper=stripAA(y-3.16,.037,px.y);
    float apron=1.-smoothstep(1.29,1.34,y);
    c*=vec3(.51,.57,.73)*(.62+.46*spot)*(1.-.47*seam)*(1.-.42*apron);
    c+=tint*(.31*exp(-sq(joint*.56))+.12*exp(-abs(y-2.71)*1.5));
    c=mix(c,vec3(.065,.082,.129),strip);
    c+=tint*(stripAA(y-2.77,.047,px.y)*1.05+.58*copper);
    c+=vec3(.052,.114,.145)*exp(-sq((y-4.68)*2.42));
    c*=1.-.46*smoothstep(5.26,5.48,y)*(1.-smoothstep(5.62,6.48,y));
    foot=headlightSpill(world);
  } else {
    vec2 d=abs(mod(uv+vec2(1.5,.755),vec2(3.,1.51))-vec2(1.5,.755));
    float seam=max(stripAA(d.x,.039,px.x),stripAA(d.y,.028,px.y));
    float wash=exp(-sq((abs(uv.y)-4.18)*.36)-sq(joint*.61));
    c*=vec3(.26,.31,.43)*(.66+.57*stains.r)*(1.-.54*seam);
    c+=tint*wash*.23;
    c+=vec3(.057,.073,.094)*smoothstep(4.74,8.26,abs(uv.y));
  }
  c*=.67+.33*smoothstep(.06,.83,joint);
  if(uDanger>.5) {
    float beam=auroraBeam(world);
    c=c*vec3(.11,.13,.18)*passAmbient+vec3(.41,.52,.63)*beam;
  } else c+=vec3(.38,.49,.63)*foot;
  return c;
}

float exitStroke(vec2 p,vec2 a,vec2 b) {
  vec2 v=b-a;
  return length(p-a-v*sat(dot(p-a,v)/dot(v,v)))-.049;
}

vec3 exitPanel(vec2 uv) {
  vec2 p=vec2(uv.x*2.8,uv.y);
  float border=max(abs(uv.x-.5)*2.8-1.33,abs(p.y-.5)-.44);
  vec2 halfArrow=vec2(p.x,abs(p.y-.5));
  float arrow=min(max(halfArrow.y-.057,abs(p.x-2.17)-.36),
                  exitStroke(halfArrow,vec2(2.55,0.),vec2(2.29,.26)));
  float door=max(abs(p.x-1.49)-.139,abs(p.y-.5)-.328);
  float body=exitStroke(p,vec2(.69,.429),vec2(.841,.644))-.032;
  float arms=min(exitStroke(p,vec2(.42,.48),vec2(.61,.655)),
                 exitStroke(p,vec2(.59,.655),vec2(.84,.655)));
  arms=min(arms,exitStroke(p,vec2(.84,.655),vec2(1.125,.49)));
  float legs=min(exitStroke(p,vec2(.69,.43),vec2(.94,.345)),
                 exitStroke(p,vec2(.94,.345),vec2(1.06,.192)));
  legs=min(legs,exitStroke(p,vec2(.69,.43),vec2(.5,.216)));
  legs=min(legs,exitStroke(p,vec2(.5,.216),vec2(.292,.216)));
  float runner=min(length(p-vec2(.947,.781))-.089,min(body,min(arms,legs)));
  float d=min(min(door,runner),min(arrow,-border));
  float aa=max(.01,fwidth(d)*.68);
  return mix(vec3(1.,1.24,1.07),vec3(.018,.49,.224),smoothstep(-aa,aa,d));
}

// The pass markers are a single face per post. Resolve the stamped surround,
// screws and prismatic inserts only when their footprint is large enough.
vec3 snowMarker(vec3 tint,vec3 world,vec2 uv,float dist) {
  vec2 p=(uv-.5)*vec2(.36,.153);
  vec2 aa=max(vec2(.0002),fwidth(p));
  float near=1.-smoothstep(3.5,19.,dist);
  vec3 glow=tint*vec3(1.91,1.63,1.39);
  vec2 edge=abs(p)-vec2(.127,.038);
  float d=max(edge.x,edge.y);
  float px=max(aa.x,aa.y);
  float lens=1.-smoothstep(-px,px,d);
  vec2 cell=p*vec2(88.,107.);
  cell.x+=.5*mod(floor(cell.y),2.);
  vec2 facet=abs(fract(cell)-.5);
  float spark=1.-smoothstep(.17,.49,facet.x+facet.y*.65);
  spark*=1.-smoothstep(.002,.009,px);
  float bolt=length(vec2(abs(p.x)-.157,p.y));
  float screw=stripAA(bolt,.01,px);
  vec3 metal=vec3(.088,.093,.105)+.166*stripAA(d-.013,.003,px)+screw*(.28-.19*stripAA(p.y,.0016,px));
  float shine=.701+.353*spark+.365*auroraBeam(world);
  vec3 panel=mix(metal,tint*shine+vec3(.16)*spark,lens);
  return mix(glow,panel,near);
}

vec3 trackSurface(float type,vec3 base,vec3 world,vec3 normal,vec2 uv,float dist) {
  vec3 c=base;
  if(type==14.) c=paving(base,world,normal,uv);
  else if(type==39.) c=parapet(base,world,normal,uv);
  else if(type==70.) c=snowMarker(base,world,uv,dist);
  else if(type==16. || type==17. || type==37. || type==38.)
    c=guardrail(base,world,normal,uv,dist,barrierTint(float(type==17. || type==38.)),type>=37.);
  else if(type==18. || type==19.) c=tunnelLining(type,base,world,uv);
  else if(type==22.) c=exitPanel(uv);
  else if(type==23.) {
    vec4 leaf=texture2D(uCurb,uv);
    if(leaf.a<.39) discard;
    float sky=smoothstep(2.2,6.1,world.y);
    vec3 neon=mix(uPrimary,uSecondary,.5+.5*sin(world.x*.176+world.z*.124));
    c=base*(.23+.92*leaf.r)*(.67+.46*sky);
    c+=neon*(.026+.18*sky)*leaf.r*leaf.r;
  } else if(type==24.) c=base*texture2D(uCurb,uv).rgb;
  else if(type==25.) {
    // Ridges on the far side of Ember Bay. The gullies twist down the
    // slopes, leaving a narrow warm edge on the shoulders facing the sun.
    vec2 slope=world.xz+vec2(.17,1.52)*world.y;
    vec2 rock=texture2D(uNoise,slope*.0064).rg;
    vec2 channels=texture2D(uNoise,world.xz*.016+rock*.17+world.y*vec2(.008,-.006)).rg;
    float valley=smoothstep(.32,.637,rock.r+.46*(channels.g-.5));
    float face=sat(1.14*dot(normal,uSceneSun)+1.43*(rock.g-.52)+1.27*(channels.r-.54));
    float light=face*(.48+.52*valley);
    c=base*(.39+.52*channels.r+.42*valley)+vec3(.47,.248,.124)*light;
    c+=vec3(.089,.062,.085)*(1.-smoothstep(-6.,33.,world.y));
  } else if(type==26.) {
    vec2 p=world.xz*.012+world.y*vec2(-.016,.021);
    vec2 stratum=texture2D(uNoise,p).rg;
    vec2 fault=texture2D(uNoise,p*2.27+.25*stratum).rg;
    vec2 brush=texture2D(uNoise,world.xz*.094+.13*fault).rg;
    float face=sat(dot(normal,uSceneSun)+1.52*(stratum.r-.5)+.86*(fault.r-.5));
    float dry=smoothstep(-11.,-7.,world.y+1.6*stratum.y+2.1*(brush.r-.5));
    c=base*(.19+.83*fault.r+.36*dry)+vec3(.41,.21,.116)*face;
    float scrub=smoothstep(.24,.75,dot(normal,-uGravity)+brush.g-.52)*smoothstep(-2.,6.,world.y+11.*stratum.r);
    vec3 thicket=mix(vec3(.039,.077,.079),vec3(.147,.164,.094),smoothstep(.31,.67,brush.r));
    c=mix(c,thicket*(.08+1.61*fault.x)+vec3(.166,.114,.061)*face,scrub);
  } else if(type==27.) {
    vec2 px=max(fwidth(uv),vec2(.002));
    vec2 grit=texture2D(uNoise,uv*.088).rg;
    float edge=stripAA(uv.x-33.7,.088,px.x)+stripAA(uv.x-37.5,.088,px.x);
    float joint=stripAA(mod(uv.y,3.6)-1.8,.027,px.y);
    float wet=smoothstep(.43,.67,grit.r+.16*(grit.g-.5));
    vec3 reflected=textureLod(uGlassCity,reflect(normalize(world-cameraPosition),vec3(0.,1.,0.)),3.9).rgb;
    c=base*(.46+.31*grit.g-.33*joint)+reflected*wet*.37+vec3(.51,.312,.101)*edge;
  } else if(type==21.) {
    // Fine mesh below the top rail fades away as soon as the individual
    // wires are too thin to resolve, avoiding a flickering horizon.
    vec2 p=vec2(uv.x+uv.y,uv.x-uv.y)*4.2;
    float wire=min(abs(fract(p.x)-.5),abs(fract(p.y)-.5));
    float resolvable=1.-smoothstep(.14,.52,max(fwidth(p.x),fwidth(p.y)));
    if(wire>=.047*resolvable) discard;
    c=base*(.42+.14*sunVisibility(world));
  }
  return c;
}
