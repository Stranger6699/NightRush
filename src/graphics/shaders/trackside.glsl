// Trackside surfaces share the city batches. All distances passed to these
// functions are in metres, independent of the number of curve samples.
uniform sampler2D uCurb;
uniform samplerCube uGlassCity;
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

vec3 guardrail(vec3 base,vec3 world,vec3 n,vec2 uv,float dist,vec3 tint) {
  vec2 px=max(fwidth(uv),vec2(.003));
  vec3 coarse=texture2D(uNoise,uv*vec2(.063,.127)).rgb;
  vec3 fine=texture2D(uNoise,uv*.98).rgb;
  float day=float(uTheme==1. || uTheme==3.)*(1.-uTunnel);
  float incident=day*sunVisibility(world);
  float joint=abs(mod(uv.x+2.4,4.8)-2.4);
  float gap=stripAA(joint,.014,px.x);
  float bevel=stripAA(joint-.025,.01,px.x);
  float sun=incident*sat(dot(n,uSceneSun));
  float light=.253+.15*n.y+.22*day+.19*sun;
  vec3 c=base*(vec3(.82,.89,1.)*light+sun*vec3(.28,.095,.018));
  c*=.68+.49*coarse.r+.16*fine.b+.08*coarse.g;
  c*=.63+.37*smoothstep(.045,.41,uv.y);
  c*=1.-.67*gap+.21*bevel;
  // Cast-in bolt pockets sit back from the expansion seam. Dark runoff
  // continues below them rather than repeating uniform dirt on every panel.
  vec2 bolt=vec2(joint-.182,uv.y-.414);
  float aa=max(px.x,px.y);
  float recess=stripAA(length(bolt),.039,aa);
  float streak=exp(-sq((bolt.x+.04*(fine.r-.5))/.058))*smoothstep(.0,.28,uv.y)*step(uv.y,.398);
  c*=1.-.78*recess-.29*streak*coarse.r*(1.-smoothstep(10.,40.,dist));
  c+=.088*stripAA(length(bolt),.019,aa);
  float shroud=stripAA(uv.y-.645,.116,px.y);
  float led=stripAA(uv.y-.647,.043,px.y);
  float breaks=smoothstep(.011,.079+px.x,joint);
  breaks=mix(breaks,1.,smoothstep(.3,1.11,px.x));
  c=mix(c,c*.39,shroud);
  if(uDanger>.5) {
    float beacon=abs(mod(uv.x+4.8,9.6)-4.8);
    vec3 reflected=vec3(.184,.076,.017)*exp(-sq(beacon/1.31)-sq((uv.y-.88)/.51));
    float beam=auroraBeam(world);
    c=c*vec3(.14,.17,.25)*passAmbient+reflected+vec3(.49,.63,.78)*beam*(.74+.38*fine.r);
  } else {
    c+=tint*(.18*exp(-abs(uv.y-.633)*6.)+led*breaks*(1.27-.47*day));
    c+=vec3(.41,.59,.77)*headlightSpill(world)*(.47+.23*fine.r);
  }
  return c;
}

vec3 paving(vec3 base,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.003));
  vec2 p=abs(mod(uv+vec2(.45,.3),vec2(.9,.6))-vec2(.45,.3));
  float seam=max(stripAA(p.x,.009,px.x),stripAA(p.y,.009,px.y));
  vec3 noise=texture2D(uNoise,uv*.092).rgb;
  vec3 c=base*(.42+noise.r*.5+.21*noise.g)*(1.-.47*seam);
  float studs=stripAA(uv.x-1.66,.18,px.x);
  c=mix(c,vec3(.54,.357,.117)*(.57+.25*noise.g),studs);
  c+=mix(uPrimary,uSecondary,.5+.5*sin(uv.y*.173))*.15*noise.r;
  return c*(.57+.43*smoothstep(1.,2.19,uv.x));
}

vec3 tunnelLining(float type,vec3 base,vec3 world,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.003));
  float joint=abs(mod(uv.x+6.,12.)-6.);
  vec3 stains=texture2D(uNoise,uv*vec2(.051,.026)).rgb;
  vec3 fine=texture2D(uNoise,uv*vec2(.27,.19)).rgb;
  vec3 tint=uTheme==0.?uSecondary:uPrimary;
  vec3 c=base*(.77+.31*stains.r+.16*fine.b);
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

vec3 exitPanel(vec2 uv) {
  vec2 p=vec2(uv.x*2.8,uv.y);
  float dx=abs(p.x-2.19);
  float border=max(abs(uv.x-.5)*2.8-1.33,abs(p.y-.5)-.44);
  float arrow=min(max(abs(p.y-.5)-.057,dx-.4),max(abs(dx+p.y-.59)-.079,dx-.33));
  float door=max(abs(p.x-.52)-.215,abs(p.y-.5)-.328);
  vec2 joint=p-vec2(1.,.49);
  float body=max(abs(joint.x-.45*joint.y)-.084,abs(joint.y)-.16);
  float legs=max(abs(abs(joint.x)+.83*joint.y)-.069,max(joint.y+.086,-joint.y-.343));
  float runner=min(length(p-vec2(1.15,.754))-.092,min(body,legs));
  float d=min(min(door,runner),min(arrow,-border));
  float aa=max(.01,fwidth(d)*.68);
  return mix(vec3(1.,1.27,1.13),vec3(.029,.62,.375),smoothstep(-aa,aa,d));
}

vec3 trackSurface(float type,vec3 base,vec3 world,vec3 normal,vec2 uv,float dist) {
  vec3 c=base;
  if(type==14.) c=paving(base,uv);
  else if(type==16. || type==17.) c=guardrail(base,world,normal,uv,dist,type==16.?uPrimary:uSecondary);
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
    vec2 slope=world.xz+vec2(.17,1.52)*world.y;
    float rock=texture2D(uNoise,slope*.0094).r;
    float sun=sat(dot(normal,uSceneSun));
    c=base*(.6+.51*rock)+vec3(.43,.228,.13)*sun;
    c=mix(c,vec3(.511,.284,.399),.43*(1.-smoothstep(6.,71.,world.y)));
  } else if(type==26.) {
    vec2 p=world.xz*.012+world.y*vec2(-.016,.021);
    vec2 stratum=texture2D(uNoise,p).rg;
    vec2 fault=texture2D(uNoise,p*2.27+.25*stratum).rg;
    float face=sat(dot(normal,uSceneSun)+1.52*(stratum.r-.5)+.86*(fault.r-.5));
    float dry=smoothstep(-11.,-7.,world.y+1.6*stratum.y);
    c=base*(.37+.72*fault.r+.24*dry)+vec3(.41,.21,.116)*face;
    float scrub=smoothstep(.24,.75,dot(normal,-uGravity))*smoothstep(-2.,6.,world.y+11.*stratum.r);
    c=mix(c,vec3(.059,.106,.124)*(.23+1.51*fault.x)+vec3(.166,.114,.061)*face,scrub);
  } else if(type==27.) {
    vec2 px=max(fwidth(uv),vec2(.002));
    vec2 grit=texture2D(uNoise,uv*.088).rg;
    float edge=stripAA(uv.x-33.7,.088,px.x)+stripAA(uv.x-37.5,.088,px.x);
    float joint=stripAA(mod(uv.y,3.6)-1.8,.027,px.y);
    float wet=smoothstep(.43,.67,grit.r+.16*(grit.g-.5));
    vec3 reflected=textureLod(uGlassCity,reflect(normalize(world-cameraPosition),vec3(0.,1.,0.)),3.9).rgb;
    c=base*(.46+.31*grit.g-.33*joint)+reflected*wet*.37+vec3(.51,.312,.101)*edge;
  } else if(type==28. || type==30.) {
    // Interpolated terrain normals can turn away from the eye at a crest.
    // Snow stays on the upper face. The cut tunnel walls remain two-sided.
    if(type==28. && normal.y<0.) normal=-normal;
    // Wind-scoured rock on the steep faces, with snow packed into the
    // gullies. Both scales of the grain stay fixed across terrain blocks.
    vec3 p=world*.0036;
    vec3 w=normal*normal;
    vec2 strata=w.x*texture2D(uNoise,p.zy).rg+w.y*texture2D(uNoise,p.xz).rg
               +w.z*texture2D(uNoise,p.xy).rg-.5;
    vec2 chips=texture2D(uNoise,5.7*(p.xz+vec2(.55,-.31)*p.y)+.14*strata).rg-.5;
    float ridge=strata.x+.62*chips.x+.31*chips.y;
    float face=sat(dot(normal,vec3(-.61,.49,-.62))+.88*ridge);
    float altitude=world.y+145.*strata.x+73.*strata.y;
    float snow=smoothstep(83.,147.,altitude)*smoothstep(.39,.81,normal.y+.81*ridge);
    vec3 rock=base*(.23+.25*face+.43*ridge);
    vec3 ice=mix(vec3(.14,.23,.35),vec3(.52,.69,.8),face);
    c=mix(rock,ice,snow);
  } else if(type==29.) {
    vec4 fir=texture2D(uCurb,uv);
    if(fir.a<.33) discard;
    c=base*fir.rgb;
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
