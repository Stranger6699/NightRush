// The service galleries use the same 12 m bay and 72 m escape interval as
// the physical ribs and doors. The left wall starts half an interval later.
vec3 refineryLining(float type,vec3 base,vec3 world,vec3 n,vec2 uv) {
  vec2 px=max(fwidth(uv),vec2(.002));
  float joint=abs(mod(uv.x+6.,12.)-6.);
  vec3 dirt=texture2D(uNoise,uv*vec2(.22,.047)).rgb;
  vec2 grit=texture2D(uNoise,uv*vec2(.45,.29)).gb;
  float age=smoothstep(.44,.73,dirt.r+.31*(grit.x-.5));
  vec3 red=vec3(1.,.126,.069);
  vec3 c=base;
  if(type==19.) {
    // Dark concrete soffit above the lamp trays. Small shadows at the
    // edges of the beam seats leave the middle almost black between bays.
    vec2 d=abs(mod(uv+vec2(1.5,.72),vec2(3.,1.44))-vec2(1.5,.72));
    float seam=max(stripAA(d.x,.027,px.x),stripAA(d.y,.023,px.y));
    float glow=exp(-sq((abs(uv.y)-4.18)*.44)-sq(joint*.96));
    float white=exp(-sq((abs(uv.y)-7.8)*.61)-sq((joint-5.8)*.29));
    c=base*vec3(.269,.258,.232)*(.61+.57*dirt.r-.41*age);
    c+=red*glow*.21+vec3(.161,.156,.145)*white;
    c*=1.-.61*seam-.24*stripAA(joint,.46,px.x);
    c=agedConcrete(c,uv,.84);
  } else {
    float y=uv.y;
    bool haunch=y>5.45;
    vec2 tile=haunch?vec2(2.,1.59):vec2(.46,.46);
    vec2 d=abs(mod(uv+tile*.5,tile)-tile*.5);
    float seam=max(stripAA(d.x,.008,px.x),stripAA(d.y,.006,px.y));
    float drain=texture2D(uNoise,uv*vec2(.59,.019)+.012*grit).r;
    float stain=age*(.64+.52*smoothstep(.39,.67,dirt.g));
    float soot=smoothstep(.59,.74,drain+.22*(dirt.g-.5)+.17*(grit.y-.5));
    float ceramic=hash21(floor(uv/tile))-.5;
    float ceiling=smoothstep(5.25,6.39,y);
    float downlight=exp(-sq((joint-5.8)*.24)-sq((y-4.12)*.44));
    float toe=smoothstep(.71,1.69,y);
    float door=mod(uv.x-4.8+36.,72.)-36.;
    float panel=stripAA(door,1.27,px.x)*(1.-smoothstep(3.1,3.5,y));
    c=base*vec3(.519,.525,.501)*(.61+.39*downlight+.144*ceramic-.33*ceiling);
    c+=red*(.31*exp(-1.43*joint)+.08*exp(-.49*joint));
    c+=vec3(.022,.185,.142)*exp(-abs(y-4.71)*3.4);
    c+=vec3(.019,.218,.097)*exp(-sq(door*1.21)-sq((y-3.49)*1.61));
    c+=red*.72*exp(-sq((door+1.96)*2.22)-sq((y-2.96)*2.));
    c*=mix(1.,.65,stain)*(.48+.52*toe)*(1.-.51*seam-.41*panel);
    c*=1.-.59*soot*(.29+.71*exp(-sq((y-3.38)*.85)));
    // Oil runs down from the fire reel, breaker hinges and pipe hangers.
    vec2 wear=texture2D(uWeathering,uv*vec2(.573,.067)).gb;
    float oil=smoothstep(.56,.73,wear.y+.43*(grit.x-.5)+.21*(wear.x-.5));
    float reel=exp(-sq((door+1.96)*1.47));
    float gasket=exp(-sq((abs(door)-1.05)*8.3));
    float drip=max(reel*exp(-sq((y-1.15)*1.26)),gasket*exp(-sq((y-2.)*.57)));
    drip+=.58*exp(-sq((y-3.46)*2.9))+.72*exp(-sq((y-.81)*2.8));
    c*=1.-min(.91,(.17+.77*oil)*drip+.52*exp(-joint*4.6));
    c=agedConcrete(c,uv,.59);
    vec3 r=reflect(normalize(world-cameraPosition),n)*uCityFrame;
    float glaze=exp(-sq((r.y-.035+.022*ceramic)*6.));
    c+=textureLod(uGlassCity,r,3.58).rgb*(.071+.217*glaze)*(1.-seam);
    c+=vec3(.136,.142,.139)*downlight*stripAA(d.y-.016,.009,px.y);
    // Fine horizontal conduits and their steel straps. Continue the grime
    // down the wall below the trunking, with no red strip through the door.
    float conduit=y-3.94;
    float carrier=stripAA(conduit,.165,px.y);
    float cable=mod(conduit+.056,.112)-.056;
    float clamps=stripAA(mod(uv.x+1.2,2.4)-1.2,.063,px.x);
    float shine=stripAA(cable-.013,.012,px.y);
    vec3 jacket=vec3(.047,.042,.039)+vec3(.118,.115,.103)*(shine+.52*clamps);
    c*=1.-.4*exp(-sq((conduit+.12)*4.1))-.44*exp(-sq((y-6.5)*3.));
    c=mix(c,jacket,carrier*max(stripAA(cable,.046,px.y),clamps));
    c+=vec3(.38,.45,.49)*headlightSpill(world);
  }
  return c*(.68+.37*grit.x+.27*grit.y);
}

// The safety cage sits in front of the recessed blades. Keep the wires at
// their actual size and remove them as soon as the screen cannot resolve them.
vec3 intakeGuard(vec2 uv) {
  float r=length(uv);
  float px=max(.001,fwidth(r));
  float ring=stripAA(fract(r*10.+.5)-.5,.064,px*10.);
  float a=atan(uv.y,uv.x+.00001)*5./PI;
  float spoke=stripAA((fract(a+.5)-.5)*max(.18,r),.015,px*1.6);
  if(r>1. || max(ring,spoke)<.27) discard;
  return vec3(.57,.533,.481)*(.41+.27*uv.y+.34*spoke+.23*ring);
}

vec3 galleryGrating(vec2 uv) {
  vec2 pitch=uv*vec2(9.,24.);
  vec2 px=max(fwidth(pitch),vec2(.001));
  vec2 end=abs(fract(pitch+.5)-.5);
  float bar=max(stripAA(end.x,.109,px.x),stripAA(end.y,.128,px.y));
  float full=smoothstep(.5,1.36,max(px.x,px.y));
  if(bar+.41*full<.31) discard;
  return vec3(.194,.172,.146)*(.33+.67*bar);
}

// Rolled steel is mapped as angle, axial distance. This keeps the narrow
// highlights on a bend continuous with the horizontal and vertical lengths.
vec3 processTube(vec3 c,vec3 base,vec3 reflected,vec2 uv,vec3 grain,float rim) {
  vec2 st=vec2(uv.x*3.,uv.y);
  vec2 px=max(fwidth(st),vec2(.001));
  float painted=smoothstep(.07,.22,max(base.r,base.b)-min(base.b,base.g));
  float pitch=mix(1.97,5.5,painted);
  float join=abs(mod(st.y+.5*pitch,pitch)-.5*pitch);
  float weld=stripAA(join,.021,px.y);
  float lip=stripAA(join-.034,.009,px.y);
  float scratches=texture2D(uNoise,st*vec2(.17,1.42)).g;
  float wear=texture2D(uNoise,st*vec2(.28,.19)).r;
  float chips=smoothstep(.53,.74,wear+.53*(scratches-.5)+.27*(grain.b-.5));
  float polish=(1.-.78*chips)*(.68+.57*scratches);
  float streak=exp(-sq((reflected.y-.17)*8.));
  float warm=exp(-sq((reflected.y+.13)*13.));
  vec3 bare=vec3(.318,.347,.378)*(.65+.41*grain.g);
  vec3 coat=mix(c,bare,painted*chips*.92);
  coat+=vec3(.38,.433,.492)*streak*polish+vec3(.319,.221,.129)*warm*polish;
  coat*=.75+.32*grain.r+.23*rim-.68*weld+.53*lip;
  float rust=smoothstep(.56,.71,wear+.46*(grain.g-.5)+.29*(grain.b-.5)+.13*exp(-join*7.));
  if(uv.x>3.5) {
    float seam=stripAA(uv.y-.5,.053,max(fwidth(uv.y),.001));
    float rimLight=stripAA(abs(uv.y-.5)-.421,.031,max(fwidth(uv.y),.001));
    coat*=1.-.89*seam+.41*rimLight;
  } else if(uv.x>1.5) {
    // A turned flange uses the same chart on fan lips and main joints.
    float angle=uv.x*16.;
    vec2 bolt=vec2((fract(angle+.5)-.5)*2.24,uv.y-.5);
    float aa=max(px.y,px.x*11.94);
    float washer=stripAA(length(bolt),.251,aa);
    float nut=stripAA(length(bolt+vec2(.018,.034)),.171,aa);
    float glint=stripAA(length(bolt+vec2(.064,.101)),.068,aa);
    coat=c*(1.38-.96*washer+.51*nut+.73*stripAA(.88-uv.y,.069,px.y));
    coat+=vec3(.38,.345,.296)*glint+.037;
  }
  return mix(coat,vec3(.23,.112,.057)*(.66+.91*grain.b),rust*.89);
}

// Each piece of equipment has one coordinate rectangle: wired glass,
// galvanized panel and enamel reel cabinet. All edges are in the same UVs
// as the actual hinges, push bar and hose fitted to that piece.
vec3 servicePanel(vec3 c,vec2 uv,vec3 grain,vec3 reflection) {
  // At a silhouette a multisample can be just outside its triangle. Decode
  // at the gap between panels so it cannot wrap to the next hardware edge.
  float offset=uv.x<1.5?0.:uv.x<3.5?2.:4.;
  vec2 p=clamp(uv-vec2(offset,0.),0.,1.);
  vec2 d=.5-abs(p-.5);
  vec2 px=max(fwidth(uv),vec2(.001));
  if(uv.x<1.5) {
    vec2 q=vec2(p.x*5.+p.y*10.,p.x*5.-p.y*10.);
    vec2 grid=abs(fract(q+.5)-.5);
    vec2 aa=max(fwidth(q),vec2(.001));
    float wire=max(stripAA(grid.x,.037,aa.x),stripAA(grid.y,.037,aa.y));
    float lamp=stripAA(p.x-.22,.19,px.x)*stripAA(p.y-.79,.046,px.y);
    c=vec3(.142,.092,.046)+vec3(.24,.123,.03)*exp(-sq((p.y-.8)*4.));
    c+=vec3(.87,.574,.231)*lamp+reflection*.138;
    c=mix(c,vec3(.256,.256,.251)*(.43+.73*grain.g),wire*.91);
    c*=smoothstep(.0,.053,min(d.x,d.y));
  } else if(uv.x>5.5) {
    // The hose winding is continuous through the seam of the tapered reel.
    float spiral=9.*uv.y-uv.x;
    float width=max(.001,fwidth(spiral));
    float gap=abs(fract(spiral+.5)-.5);
    float wrap=stripAA(gap,.077,width);
    float roll=sin(2.*PI*(spiral-.13))*(1.-smoothstep(.23,.64,width));
    float light=.82+.31*sin(2.*PI*uv.x);
    c=vec3(.432,.363,.274)*light*(.94-.78*wrap+.27*roll);
    c*=.54+.63*smoothstep(-.09,.69,uv.y);
  } else {
    bool enamel=uv.x>3.5;
    vec2 scale=enamel?vec2(1.32,1.37):vec2(1.9,2.81);
    float mm=max(.001,max(scale.x*px.x,scale.y*px.y));
    vec2 edge=d*scale;
    float border=min(edge.x,edge.y);
    float gasket=stripAA(border-.032,.008,mm);
    float bevel=stripAA(border-.047,.005,mm);
    vec2 fastener=edge-.087;
    float nut=stripAA(length(fastener),.021,mm);
    float head=stripAA(length(fastener+vec2(.005,.006)),.012,mm);
    float rust=smoothstep(.43,.74,grain.r+.67*(grain.g-.5)+.31*(grain.b-.5));
    c*=.69+.34*smoothstep(.0,.12,border)-.77*gasket+.58*bevel-.67*nut;
    c+=vec3(.373,.338,.297)*head;
    c=mix(c,vec3(.226,.109,.044),rust*.76*exp(-border*7.));
    if(enamel) {
      vec2 inset=abs(p-vec2(.477,.506))-vec2(.355,.357);
      float reveal=max(inset.x,inset.y);
      float seal=stripAA(reveal,.011,mm);
      float recess=1.-smoothstep(.0,mm,reveal);
      c*=1.-.67*seal;
      c=mix(c,vec3(.089,.035,.029)*(.59+.41*grain.g),recess);
    } else {
      c+=vec3(.024,.146,.09)*exp(-sq((1.-p.y)*7.4));
      float bottom=1.-smoothstep(.0,.24,p.y);
      c*=1.-.63*bottom*(.4+rust);
    }
  }
  return c;
}

// One bay between two vertical steel columns. Light from an occupied
// workshop passes through the transom and falls on the gallery below.
// Integrate the narrow strip lights over the pixel footprint at a distance.
vec3 workshopBay(vec2 uv) {
  vec2 px=max(vec2(.001),fwidth(uv));
  vec2 id=floor(uv);
  vec2 p=fract(uv);
  float order=hash21(id);
  float live=smoothstep(.24,.49,order);
  vec3 tint=mix(vec3(1.,.546,.216),vec3(.68,.833,1.),step(.83,hash21(id+37.)));
  float d=abs(p.x-.5);
  float panel=stripAA(d,.382,px.x)*stripAA(p.y-.587,.138,px.y);
  float bar=stripAA(fract(uv.x*6.+.5)-.5,.057,px.x*6.);
  float pillar=stripAA(.5-d,.037,px.x);
  float deck=stripAA(.5-abs(p.y-.5),.073,px.y);
  float lamp=stripAA(d,.136,px.x)*stripAA(p.y-.818,.047,px.y);
  float spill=exp(-sq(d*4.)-sq((p.y-.797)*3.65));
  float blind=.24+.61*hash21(vec2(floor(uv.x*6.),id.y));
  vec3 wall=vec3(.097,.107,.123)*(.82+.31*order-.39*deck-.26*pillar);
  wall+=vec3(.19,.146,.086)*stripAA(p.y-.241,.014,px.y);
  wall=mix(wall,vec3(.027,.039,.053)+tint*live*blind*(.51+.44*order),panel*(1.-bar));
  wall+=tint*live*(2.18*lamp+.421*spill);
  return wall;
}

vec3 plantMetal(float type,vec3 base,vec3 world,vec3 local,vec3 n,vec2 uv,float dist) {
  vec3 view=(cameraPosition-world)/max(.001,dist);
  vec3 r=reflect(-view,n)*uCityFrame;
  vec2 st=vec2(local.x+.713*local.z,local.y-.21*local.x+.19*local.z);
  vec3 grain=texture2D(uNoise,st*.196).rgb;
  float streak=texture2D(uNoise,vec2(st.x*.28,local.y*.022)).r;
  float oxide=smoothstep(.584,.754,streak+.34*(grain.g-.5)+.16*(grain.b-.5));
  float rim=sq(1.-sat(dot(n,view)));
  vec3 probe=textureLod(uGlassCity,r,3.04+.78*grain.g).rgb;
  float key=.5+.5*dot(n,normalize(vec3(-.56,.72,-.41)));
  vec3 c=base*(vec3(.135,.159,.198)+vec3(.27,.264,.258)*key*key);
  c+=probe*(.26+.21*rim)+vec3(.068,.078,.087)*rim;
  // Cool sky streak and a much narrower warm reflection from the work lamps.
  c+=vec3(.23,.257,.314)*pow(sat(dot(r,normalize(vec3(.57,.78,.25)))),16.);
  c+=vec3(.38,.272,.18)*pow(sat(dot(r,normalize(vec3(-.86,.21,-.43)))),34.);
  if(type==68.) {
    c=processTube(c,base,r,uv,grain,rim);
  } else if(type==69.) {
    c=servicePanel(c,uv,grain,probe);
  } else if(type==64. && local.y < -8.76 && n.y>.95) {
    // Only the service yards are wet. Shallow patches, expansion joints
    // and loading-bay markings break up the reflected industrial skyline.
    vec2 site=local.xz;
    vec2 px=max(fwidth(site),vec2(.01));
    vec2 cuts=abs(mod(site+3.,6.)-3.);
    float joint=max(stripAA(cuts.x,.048,px.x),stripAA(cuts.y,.048,px.y));
    vec2 grid=abs(mod(site+36.,72.)-36.);
    float edge=stripAA(min(grid.x,grid.y)-5.,.108,max(px.x,px.y));
    float pool=smoothstep(.39,.68,texture2D(uNoise,site*.028).r+.31*(grain.g-.5));
    vec2 q=grid-vec2(5.,26.);
    vec2 direction=r.xz/max(.01,length(r.xz));
    float along=dot(direction,q);
    float crossfall=dot(direction.yx*vec2(-1.,1.),q)+1.96*(grain.g-.5);
    float wash=exp(-dot(q,q)*.021)*(.57+.6*pool);
    float shine=exp(-sq(along*.077)-sq(crossfall*.78))*pool;
    c=base*(.22+.09*grain.g-.13*joint)+probe*pool*.44;
    c+=vec3(.225,.157,.079)*edge+vec3(.465,.228,.091)*(wash+.82*shine);
  } else if(type==64. && uv.x < -64.) {
    // Tube angle and distance along the overhead main. The polished
    // shoulders catch the lamps in two thin bands, interrupted at welds.
    float h=cos(uv.x*2.*PI);
    float u=abs(mod(uv.y+1.1,2.2)-1.1);
    float weld=stripAA(u,.038,max(fwidth(uv.y),.001));
    float glint=exp(-sq((h+.03)*17.));
    float shoulder=exp(-sq((h+.61)*6.));
    c*=.38+.26*max(0.,h);
    c+=vec3(.353,.396,.401)*glint+vec3(.363,.239,.126)*shoulder;
    c*=1.-.79*weld;
  } else if(type==64. && uv.x < -32.) {
    float z=uv.x+36.;
    float panel=exp(-sq(z*3.3)-sq((uv.y-2.78)*.77));
    float hardware=exp(-sq((z+1.14)*2.05)-sq((uv.y-2.82)*1.56));
    float spill=exp(-sq(z*1.93)-sq((uv.y-2.78)*.51));
    c=agedConcrete(c,uv,.76)*(1.-.52*panel-.72*hardware);
    c+=vec3(.49,.067,.039)*(spill+.42*exp(-sq((z-1.65)*2.36)));
    c*=.57+.43*smoothstep(.29,1.6,uv.y);
  } else if(type==64. && uv.x < -1.5) {
    float phase=uv.x*4.;
    float flutes=(1.-smoothstep(.21,.59,fwidth(phase)))*sin(phase*2.*PI);
    float y=uv.y-4.29;
    float x=uv.x+18.;
    float flood=exp(-sq(x*.51)-sq(y*.32))*smoothstep(-.38,.71,-y);
    c=(c+vec3(.57,.292,.11)*flood)*(.92+.28*flutes);
  } else if(type==65. && uv.y<0.) {
    // Radial roof plates weather most around their lap seams and vents.
    vec2 px=max(fwidth(uv),vec2(.001));
    vec2 d=abs(mod(uv+vec2(1.5,.8),vec2(3.,1.6))-vec2(1.5,.8));
    float joint=max(stripAA(d.x,.019,px.x),stripAA(d.y,.026,px.y));
    float damp=texture2D(uNoise,local.xz*.146).r;
    float crust=smoothstep(.53,.735,damp+.45*(grain.g-.5)+.14*joint);
    c=mix(c,vec3(.216,.101,.047),.86*crust);
    float lamp=exp(-sq((mod(uv.x,12.)-6.)*.53)-sq((uv.y+1.)*.46));
    c+=vec3(.83,.451,.127)*lamp;
    c*=1.-.76*joint;
  } else if(type==65.) {
    // Four evenly spaced luminaires on each gallery, just below its deck.
    // The shell UVs are cylindrical, measured downward from the roof seam.
    vec2 px=max(fwidth(uv),vec2(.002));
    vec2 d=abs(mod(uv+vec2(1.5,1.32),vec2(3.,2.64))-vec2(1.5,1.32));
    float weld=max(stripAA(d.x,.018,px.x),stripAA(d.y,.025,px.y));
    float edge=stripAA(d.y-.043,.012,px.y);
    float x=mod(uv.x+6.,12.)-6.;
    float y=mod(uv.y-3.2+7.,14.)-7.;
    float spread=1.1+.31*max(0.,y);
    float deck=local.y+2.77+y;
    float pool=exp(-sq(x/spread)-sq(y*.245))*smoothstep(-.8,.67,y);
    c+=vec3(.68,.368,.137)*(pool+exp(-x*x-y*y)*.52)*smoothstep(.72,.78,deck);
    float run=smoothstep(.525,.692,streak+.28*(grain.g-.5))*exp(-d.y*.97);
    c*=1.-.53*weld+.34*edge-.42*exp(-abs(y+3.2)*1.46);
    c*=1.-.42*run-.24*smoothstep(.58,.733,grain.r+.33*(streak-.5));
    c+=vec3(.154,.153,.145)*pow(abs(dot(r.xz,vec2(.833,.553))),28.)*(1.-.52*oxide);
  } else if(type==66.) {
    // Opposite faces share a signed plate coordinate. Bolt rows, lips
    // and the short wash from the inset lamp line up on both approaches.
    vec2 p=abs(uv);
    vec2 px=max(fwidth(uv),vec2(.002));
    float splice=smoothstep(.766,.774,p.y);
    float flange=stripAA(1.-p.x,.138,px.x);
    float joint=stripAA(p.y-.77,.013,px.y);
    float seam=stripAA(p.x-.82,.035,px.x);
    vec2 bolt=vec2(abs(p.x-.41)-.211,abs(p.y-.883)-.052)*vec2(.69,5.4);
    float aa=max(px.x*.69,px.y*5.4);
    float washer=stripAA(length(bolt),.082,aa);
    float stud=stripAA(length(bolt+vec2(.013,.021)),.042,aa);
    float lamp=exp(-sq((1.-uv.x)*.83)-sq(p.y*2.66));
    vec3 tint=base.r>base.g?vec3(1.,.128,.058):vec3(.146,1.,.537);
    float chip=smoothstep(.61,.77,grain.g+(grain.r-.5)*.51+.13*flange);
    c+=tint*(.29*lamp+.016);
    c*=.89+.41*flange-.57*seam-.59*joint+.12*splice-.72*washer;
    c=mix(c,vec3(.083,.056,.037),.84*chip);
    c+=vec3(.23,.24,.25)*stud;
  }
  vec3 localN=abs(n*uCityFrame);
  vec2 sheet=localN.y>.74?local.xz:(localN.x>localN.z?local.zy:local.xy);
  if(type==68.) sheet=vec2(4.*uv.x,uv.y);
  if(type==65. && uv.y>=0.) sheet=uv;
  c=agedMetal(c,sheet,type==68.?.63:type==69.?.52:.72);
  c=mix(c,vec3(.151,.073,.039),oxide*.62);
  return c*(.481+.55*grain.r+.32*grain.g+.132*grain.b);
}

vec3 refinerySurface(float type,vec3 base,vec3 world,vec3 local,vec3 n,vec2 uv,float dist) {
  vec3 c=base;
  if(type==18. || type==19.) c=refineryLining(type,base,world,n,uv);
  else if(type==64. && uv.y>64.) c=workshopBay(uv-vec2(0.,128.));
  else if(type==67.) {
    if(uv.x>1.5) c=galleryGrating(uv);
    else c=intakeGuard(uv);
  }
  else c=plantMetal(type,base,world,local,n,uv,dist);
  return c;
}
