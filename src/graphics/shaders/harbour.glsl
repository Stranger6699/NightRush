// The port uses one draw per quay. The U range identifies the exposed face
// of each freight box, so even a shipload of short corrugations costs a quad
// per wall. Filter them away as the crane recedes in the rear-view mirror.
vec3 freightSkin(vec3 paint,vec2 uv,float sun,float grain) {
  bool door=uv.x>3.5;
  vec2 p=vec2(uv.x-(door?4.:2.),uv.y);
  vec2 px=max(fwidth(p),vec2(.0001));
  vec2 edge=min(p,1.-p);
  float band=stripAA(edge.y,.054,px.y);
  float upright=stripAA(edge.x,door?.054:.012,px.x);
  float rim=max(band,upright);
  float phase=p.x*(door?8.:35.);
  float coverage=1.-smoothstep(.24,.67,px.x*(door?8.:35.));
  float flute=sin(phase*2.*PI)*coverage*(1.-rim);
  vec3 c=paint*(.94+.16*rim+flute*(.22+.36*sun));
  c*=.68+.32*smoothstep(.0,.17,p.y);
  c*=1.-.38*stripAA(edge.y-.061,.012,px.y);
  float socket=stripAA(edge.y-.043,.021,px.y)*stripAA(edge.x-(door?.038:.009),door?.022:.006,px.x);
  c*=1.-.81*socket;
  if(door) {
    float handle=abs(abs(p.x-.5)-.25);
    float rod=stripAA(handle-.137,.013,px.x);
    c*=1.-.61*stripAA(p.x-.5,.023,px.x);
    c=mix(c,vec3(.42,.395,.35),rod);
  }
  vec2 mark=abs(p-vec2(.088,.767));
  float label=stripAA(mark.x,.04,px.x)*stripAA(mark.y,.091,px.y);
  float stencil=stripAA(mod(p.y,.041)-.021,.009,px.y);
  return mix(c,vec3(.81,.773,.71),label*(.36+.27*stencil+.36*grain));
}

// Local coordinates keep seams, flaking paint and the tidal stain attached
// to their original geometry when Dream Race rolls the whole bay.
vec3 harbourSurface(vec3 base,vec3 local,vec3 world,vec3 n,vec2 uv,float dist) {
  float up=dot(n,-uGravity);
  vec2 face=abs(up)>.993?local.xz:vec2(local.x+.79*local.z,local.y+.31*local.z);
  vec3 grain=texture2D(uNoise,face*.117).rgb;
  vec3 grit=texture2D(uNoise,face*.79).rgb;
  vec2 run=texture2D(uNoise,vec2(face.x*.23,local.y*.024)).rg;
  float direct=sat(dot(n,uSceneSun))*sunVisibility(world);
  float steel=float((uv.x>6.5 && uv.x<9.5) || (uv.x>11.5 && uv.x<13.5));
  float wear=.52*grain.x+.23*grain.y+.25*run.x;
  vec3 c=base;
  if(uv.x>15.5) {
    // Stagger the plate joints down the hull. Use the keel datum for
    // draft marks and the actual sea plane for the fouled boot stripe.
    vec2 hull=vec2((uv.x-16.)*115.,local.y+11.);
    vec2 aa=max(fwidth(hull),vec2(.002));
    float course=floor(hull.y/2.18);
    float weld=stripAA(mod(hull.y+1.09,2.18)-1.09,.028,aa.y);
    float seam=stripAA(mod(hull.x+course*3.44,8.9)-4.45,.019,aa.x);
    float draft=stripAA(abs(hull.x-57.)-54.5,.19,aa.x);
    float scale=stripAA(mod(hull.y,.32)-.16,.055,aa.y);
    float saltLine=1.-smoothstep(.1,2.37,hull.y+.75*(grain.y-.5));
    float trail=smoothstep(.57,.69,run.x+.34*(grit.r-.5));
    c=agedMetal(c,vec2(hull.x,hull.y*.77),.72);
    c*=1.08+.25*(grain.r-.5)-.32*max(seam,weld)-.36*saltLine;
    c=mix(c,vec3(.39,.144,.063),.47*trail);
    c+=vec3(.64,.615,.554)*draft*scale*(1.-smoothstep(4.,5.,hull.y));
    c+=vec3(.35,.29,.235)*stripAA(hull.y-2.34,.078,aa.y);
  } else if(uv.x<1.5 || uv.x>13.5) {
    // Cold joints between lifts and small form-tie sockets. The tide mark
    // follows the actual water plane (seaLevel = -11 m), not the road grade.
    vec2 seam=vec2(face.x,local.y);
    vec2 px=max(fwidth(seam),vec2(.003));
    vec2 joint=abs(mod(seam+vec2(.86,1.36),vec2(1.72,2.72))-vec2(.86,1.36));
    float groove=max(stripAA(joint.x,.017,px.x),stripAA(joint.y,.028,px.y));
    float tie=stripAA(length(joint-vec2(.18,.19)),.035,max(px.x,px.y));
    float stain=smoothstep(.39,.676,run.x+.16*(grain.y-.5));
    c*=1.-(.36*groove+.57*tie+.21*stain)*(1.-abs(up));
    c*=.46+.54*smoothstep(-11.,-8.8,local.y+2.53*(run.y-.44));
    c=agedConcrete(c,face,.72)*(.79+.23*grain.g+.17*grit.b);
    if(uv.x>13.5) {
      // A slotted service drain and an expansion joint between anchorages.
      vec2 p=vec2((uv.x-14.)*6.,uv.y*2.94);
      vec2 aa=max(fwidth(p),vec2(.0001));
      float drain=stripAA(p.y-.45,.207,aa.y);
      float slots=stripAA(mod(p.x,.074)-.037,.021,aa.x);
      float ribs=stripAA(mod(p.y,.091)-.045,.008,aa.y);
      float joint=stripAA(min(p.x,6.-p.x),.013,aa.x);
      c*=1.-.69*joint;
      c=mix(c,vec3(.17,.154,.165)*(.84-.68*slots+.64*ribs),drain);
      c+=vec3(.214,.154,.113)*stripAA(abs(p.y-.45)-.204,.014,aa.y);
    }
  } else if(uv.x<5.5) {
    c=freightSkin(agedMetal(c,face,.52),uv,direct,grain.y);
  } else if(uv.x<9.5) {
    float orange=smoothstep(.35,.72,base.r-base.b);
    float salt=max(.81*orange,float(uv.x>6.5 && uv.x<7.5));
    c=agedMetal(c,face,.29+.56*salt);
    float chips=.22*(grain.g-.5)+.19*(grit.g-.5)+.18*(grit.b-.5);
    float rust=smoothstep(.606-.069*salt,.74-.12*salt,wear+.24*(run.y-.5)+chips);
    c=mix(c,vec3(.22,.087,.04),rust*(.46+.32*salt));
    c+=vec3(.39,.24,.136)*smoothstep(.06,.16,chips)*salt;
    if(steel>.5) c*=.63+.33*grit.r+.38*grit.b;
    if(orange>.0) {
      // Rust blooms under the welds and runs vertically across the paint.
      // Vary the pits independently from the wide streaks on the columns.
      vec2 fleck=texture2D(uNoise,face*.49).rg;
      vec2 runoff=texture2D(uNoise,vec2(face.x*.91,local.y*.057)).rg;
      float flake=smoothstep(.594,.743,runoff.r+.46*(fleck.g-.5));
      float drip=smoothstep(.44,.64,run.x+.26*(fleck.r-.5));
      float stainMask=smoothstep(.45,.67,runoff.g+.13*(grain.g-.5));
      c*=1.-(.45*flake+.34*drip*stainMask)*orange;
      c+=vec3(.297,.166,.065)*orange*smoothstep(.61,.82,fleck.r)*rust;
    }
    // Spiral lay of the individual wires. Fade before a strand becomes
    // narrower than a pixel and the whole fan starts shimmering.
    if(uv.x>7.5) {
      float strand=(uv.x-.63*uv.y)*14.;
      float visible=1.-smoothstep(.16,.58,fwidth(strand));
      float wire=(uv.x-.94*uv.y)*87.;
      float braid=sin(2.*PI*wire)*(1.-smoothstep(.18,.59,fwidth(wire)));
      float furrow=sq(.5+.5*sin(2.*PI*strand));
      c*=1.+visible*(.16-1.05*furrow+.24*braid);
    }
  } else if(uv.x<11.5) {
    // Basalt is darkest just above the water. An irregular capillary
    // fringe makes neighbouring stones read as a single breakwater.
    float dry=smoothstep(-11.,-8.7,local.y+.74*(grain.x+run.y-.89));
    c=agedConcrete(c,face,.55)*(.38+.67*dry+.43*(grain.y-.5));
    c+=vec3(.079,.065,.054)*smoothstep(.55,.7,wear);
  } else {
    vec2 p=(abs(uv-vec2(12.5,.5))-vec2(.375,.404))*vec2(.928,1.114);
    float d=length(p);
    float aa=max(.0001,fwidth(d));
    float nut=max(abs(p.x),dot(abs(p),vec2(.5,.866)));
    c=agedMetal(c,face,.82);
    c*=1.-.84*stripAA(d,.087,aa)+.36*stripAA(d-.081,.006,aa);
    c+=vec3(.19,.181,.163)*stripAA(nut,.057,aa);
    c+=vec3(.44,.39,.34)*stripAA(nut-.053,.005,aa);
    c*=1.-.52*stripAA(d,.033,aa);
  }
  float textureFade=1.-smoothstep(74.,221.,dist);
  c*=1.+(.13+textureFade)*1.12*(wear-.52);
  float west=dot(n,cross(uSceneSun,-uGravity));
  vec3 ambient=vec3(.475,.486,.571)*(.96+.32*up+.17*west);
  vec3 key=vec3(.89,.565,.322)*direct;
  vec3 view=normalize(cameraPosition-world);
  float rim=1.-sat(dot(view,n));
  float spec=pow(sat(dot(reflect(-view,n),uSceneSun)),mix(24.,68.,steel));
  float amber=smoothstep(-.2,.39,dot(n,uSceneSun));
  return c*(ambient+key)+vec3(1.,.73,.49)*spec*direct*(.065+.54*steel)
         +(vec3(.104,.113,.155)*steel+vec3(.191,.093,.027)*amber+vec3(.041,.039,.047))*rim*rim;
}
