uniform sampler2D uSoftbox;
uniform samplerCube uCity;
uniform samplerCube uCityNext;
uniform vec4 uLocalLight;
uniform vec4 uFixtures[4];
uniform vec3 uLampColor;
uniform vec3 uFrontLamp;
uniform vec3 uRearLamp;
uniform vec4 uWheelPhase;
uniform float uThrust;
uniform vec3 uBoostTint;
uniform vec3 uBarrier;
uniform vec4 uExhaust;
uniform float uSweep;
uniform float uBrake;
uniform float uReverse;
uniform float uGhost;
uniform float uPlayer;
uniform vec2 uDamage;
uniform float uBodyFade;
uniform float uDriverView;

vec3 env(vec3 r, float rough) {
  vec2 uv=vec2(.5+atan(r.z,r.x)*.15915494, .5+asin(clamp(r.y,-1.,1.))*.31830989);
  vec3 strips=texture2D(uSoftbox,uv,rough*3.).rgb;
  vec3 probeRay=r*uCityFrame;
  vec3 city=textureCube(uCity,probeRay,rough*4.).rgb;
  vec3 lights=pow(strips,vec3(1.6))*1.53;
  if(uStudio>.5) return mix(lights,city,.53) + vec3(.08,.11,.18)*max(0.,r.y);
  if(uLocalLight.z>0.) city=mix(city,textureCube(uCityNext,probeRay,rough*4.).rgb,uLocalLight.z);
  if(uDanger>.5) return city*.83+passAmbient*(lights*.052+vec3(.012,.021,.043)*max(.0,r.y));
  // The road is deliberately excluded during capture to avoid feedback.
  // Tint downward-facing panels with the dark tarmac directly below them.
  city=mix(city,vec3(.079,.084,.12)+city*.12,1.-smoothstep(-.51,-.085,r.y));
  // The wet city keeps a second, sharp row of shop lights even on a
  // straight where the main reflection looks down the empty street.
  float shop=uTheme==0.?.42:uTheme==2.?.205:.087;
  return city*.95+lights*shop+vec3(.022,.038,.071)*max(0.,r.y);
}

// A broad lobe on the same pair of local probes colours the pigment.
// This catches cool snow, warm tunnel walls and the changing dawn sky
// independently from the much sharper reflection in the clear coat.
vec3 ambientLight(vec3 n) {
  vec3 axis=n*uCityFrame;
  float lod=log2(float(textureSize(uCity,0).x))-1.7;
  vec3 light=textureLod(uCity,axis,lod).rgb;
  if(uLocalLight.z>0.) {
    lod=log2(float(textureSize(uCityNext,0).x))-1.7;
    light=mix(light,textureLod(uCityNext,axis,lod).rgb,uLocalLight.z);
  }
  return min(light,vec3(.97))*smoothstep(-.56,.22,n.y);
}

// The R7 has 32 prisms behind each guide. Integrate the thin filament
// over a pixel and fade individual emitters before they begin to alias.
vec3 ringLamp(vec2 p) {
  float r=length(p);
  float width=max(.001,.48*fwidth(r));
  float body=smoothstep(.524-width,.64+width,r)*(1.-smoothstep(.765-width,.877+width,r));
  float wire=(1.-smoothstep(.022,.043+width,abs(r-.617)))*min(1.,.071/width);
  float detail=1.-smoothstep(.023,.108,width);
  float pulse=.5-.5*cos(32.*atan(p.y,p.x));
  float prisms=(1.-smoothstep(.013,.055+width,abs(r-.736)))*mix(.43,pulse,detail);
  return vec3(.27,.008,.021)+body*vec3(.92,.017,.024)+
         vec3(1.17,.81,.65)*(wire+.49*prisms);
}

float jointCorner(vec2 distances,float radius) {
  vec2 q=radius-distances;
  return radius-min(0.,max(q.x,q.y))-length(max(q,vec2(0.)));
}

// Ceramic dots taper from the bonded rim into the clear area. Once the
// dots are smaller than a pixel, fade into the average printed coverage.
float glassBorder(vec2 uv) {
  vec2 edge=min(uv,1.-uv);
  float d=min(edge.x,edge.y);
  float seal=1.-smoothstep(.008,.024,d);
  float fade=1.-smoothstep(.018,.047,d);
  vec2 cell=uv*vec2(108.,193.);
  float aa=max(.003,.53*max(fwidth(cell.x),fwidth(cell.y)));
  cell.y+=.5*mod(floor(cell.x),2.);
  float r=.391*fade;
  float dotInk=1.-smoothstep(r-aa,r+aa,length(fract(cell)-.5));
  return max(seal,mix(dotInk*fade,PI*r*r,smoothstep(.1,.51,aa)));
}

vec3 passingLamps(vec3 n,vec3 refl,float gloss,float range,inout vec3 direct) {
  vec3 sum=vec3(0.);
  vec3 tube=mix(uTheme==0.?uSecondary:uPrimary,vec3(.8,.91,1.),.33);
  float daylight=float(uTheme==1. || uTheme==3.);
  for (int i=0;i<4;i++) {
    vec4 source=uFixtures[i];
    vec3 v=source.xyz-vWorld;
    float d2=max(.01,dot(v,v));
    vec3 l=v*inversesqrt(d2);
    vec3 tint=source.w<0.?tube:uLampColor*(1.-.73*daylight);
    float distanceFalloff=abs(source.w)*135.*range/(36.+d2);
    float beam=sat(dot(n,l));
    float glint=sat(dot(refl,l));
    float sparkle=.33*pow(glint,52.)+1.34*pow(glint,341.);
    direct+=tint*distanceFalloff*beam*.138;
    sum+=tint*distanceFalloff*beam*gloss*sparkle;
  }
  return sum;
}

void main(){
  // Screen-door fade preserves depth on overlapping panels, tyres and glass.
  if (uBodyFade<1. && hash21(floor(gl_FragCoord.xy))>=uBodyFade) discard;
  vec3 n=normalize(vNormal);
  vec3 eye=normalize(cameraPosition-vWorld);
  if(dot(n,eye)<0.) n=-n;
  vec3 refl=reflect(-eye,n);
  float f=1.-sat(dot(n,eye));
  float rim=f*f*f;
  float type=floor(vData.a+.5);
  bool caliper=type>=32.;
  if(caliper) type-=32.;
  bool day=uTheme==1. || uTheme==3.;
  bool deck=type==22.;
  bool doors=type==23.;
  if(deck || doors) type=1.;
  if(type==24. || type==25.) {
    if(uStudio>.5 || uDriverView>1.5) discard;
    type=type==25.?2.:0.;
  }
  if(type==26. && uDriverView>1.5) discard;
  float opacity=1.;
  vec3 c=vData.rgb;
  if(type==27.) {
    type=uReverse>.5?6.:5.;
    if(uReverse>.5) c=vec3(1.54,1.79,2.03);
  }
  if (type==28.) {
    // The low-power core stays visible with the optional ground lights off.
    float flux=1.+.09*sin(5.*uWeatherTime-6.*vLocal.z)+.42*uThrust;
    c*=mix(uGlow,vec3(.77,.95,1.),.23*uThrust)*flux*(1.-.975*uBlackout);
  } else if (type>=5.9 && type<8.5) {
    if (type==7.) {
      if(uModel==0. && vUV.x>2.) c=ringLamp(vUV-3.);
      else {
        // Blend the narrow red and ruby ridges together at race distance.
        float tiny=smoothstep(.003,.021,length(fwidth(vLocal)));
        c=mix(c,vec3(1.43,.118,.083),.39*tiny);
      }
      c *= .84+.7*uBrake;
    }
    if (type==8.) c*=day?1.+.3*uLocalLight.w:1.3;
    c*=1.-.975*uBlackout;
  } else if(type==9. || type==10.) {
    c=plate(type)*.87;
  } else {
    float sky=sat(.36+n.y*.58);
    float edge=sat(abs(n.x)*.44+n.y*.4);
    vec3 lightL=normalize(vec3(-.74,.61,-.34));
    vec3 lightR=normalize(vec3(.76,.43,.31));
    float l=sat(dot(n,lightL)), r=sat(dot(n,lightR));
    float incident=day?sunVisibility(vWorld)*(1.-uLocalLight.w):0.;
    float range=1.-smoothstep(32.,63.,distance(cameraPosition,vWorld));
    float sunlight=sat(dot(n,uSceneSun))*incident;
    bool pane=type==16. || type==17. || type==30.;
    bool glossy=pane || type==19. || type==29. || type==2.;
    float wet=(uTheme==0. && uStudio<.5) ? 1.-uLocalLight.w : 0.;
    float beads=0.;
    float glitter=0.;
    if(type==1.) {
      vec4 flakes=texture2D(uNoise,(vLocal.xz+vec2(vLocal.y*1.09,vLocal.y*.41))*.74);
      glitter=(flakes.a-.5)*.026;
      // Broad, nearly imperceptible undulations in the clear coat keep a
      // strip reflection continuous as it moves over the pressed roof.
      refl=normalize(refl+.007*(flakes.rgb-.5)*range);
    }
    if(wet>0. && (pane || type==1.)) {
      // Fixed in body coordinates, with mip filtering on distant cars.
      // The water catches tiny glints and breaks up the reflected strips.
      vec4 drops=texture2D(uNoise,(vLocal.xz+vLocal.y*vec2(.53,.81))*.124);
      beads=wet*smoothstep(.721,.972,drops.b);
      refl=normalize(refl+(drops.gba-.5)*(.006+.12*beads));
    }
    float rough=glossy?.095:type==1.?.157-.092*wet:type==5.?.24:type==11.?.3:.51;
    vec3 envLight=env(refl,rough);
    vec3 direct=mix(vec3(.32,.36,.53),vec3(.63,.68,.81),sky);
    direct+=mix(vec3(.18,.62,.87),uPrimary,.40)*l*.39;
    direct+=mix(vec3(.82,.22,.42),uSecondary,.38)*r*.4;
    if(uStudio<.5) {
      vec3 fill=day?mix(vec3(.491,.451,.487),vec3(.969,.88,.927),sky)
                   :mix(vec3(.325,.342,.408),vec3(.633,.699,.77),sky);
      direct=mix(direct,fill,day?.93:.8);
      if(type==1. && range>0. && uDanger<.5) {
        vec3 bounce=ambientLight(n);
        vec3 irradiance=day?vec3(.38,.349,.316)+.854*bounce:
                            vec3(.299,.31,.331)+.87*bounce+sky*vec3(.126,.137,.159);
        direct=mix(direct,irradiance,.529*range);
      }
    }
    direct+=vec3(.53,.312,.157)*sunlight;
    direct*=1.-uLocalLight.w*.157;
    if(uStudio<.5 && (type<6. || glossy || type==11.) && range>0.) {
      envLight+=passingLamps(n,refl,type==3.?.12:1.,range,direct)*1.74;
    }
    if(uDanger>.5) {
      float beam=auroraBeam(vWorld)*sat(dot(n.xz,-uHeadlights.zw));
      direct=direct*vec3(.23,.27,.32)*passAmbient+beam*vec3(.71,.81,.94);
    } else if(uPlayer<.5 && uStudio<.5 && uGhost<.5 && range>0.) {
      // Illuminate the back of the car ahead, including the far side of a
      // crest. Limit daylight spill and keep the beam off the player's trim.
      float lamp=auroraBeam(vWorld)*sat(dot(n.xz,-uHeadlights.zw));
      direct+=vec3(.34,.381,.43)*lamp*range*(day?.09+.91*uLocalLight.w:1.);
    }
    float gleam=pow(sat(dot(refl,uSceneSun)),165.)+.15*pow(sat(dot(refl,uSceneSun)),32.);
    envLight+=vec3(1.56,.97,.51)*incident*gleam;
    float height=dot(vWorld,uPlane.xyz)-uPlane.w;
    float ao=.38+.62*smoothstep(.035,.72,height);
    if(type==1.) {
      vec3 p=vLocal;
      c=uDecals>.5 ? livery(uPaint,p,dot(n,uPlane.xyz),deck,doors) : uPaint;
      vec3 base=pow(c,vec3(1.19))*direct*(.59+.19*edge);
      // Bright strip lights skim the clear coat. Roll off highlights on the
      // body before bloom so pale colours retain their pressed contours.
      vec3 coat;
      if(uStudio>.5) {
        coat=(.215+.49*rim)*envLight;
        coat+=vec3(.24,.56,.77)*pow(sat(dot(refl,lightL)),40.)*.46;
        coat+=vec3(1.,.29,.45)*pow(sat(dot(refl,lightR)),26.)*.315;
        coat+=vec3(.66,.73,.84)*pow(sat(refl.y),78.)*.32;
        coat+=vec3(.115,.16,.242)*pow(f,5.);
        coat+=vec3(.269,.024,.103)*pow(sat(dot(refl,normalize(vec3(.91,.23,-.3)))),13.);
        coat+=vec3(.247,.036,.093)*pow(sat(dot(n,normalize(vec3(-.28,.09,.93)))),6.);
      } else {
        // White pigment scatters a broad, neutral fill in shadow. Keep
        // coloured signs in the clear coat and the warm direct sun intact.
        if(uDanger<.5) {
          float value=dot(base,vec3(.26,.64,.1));
          float white=smoothstep(.62,.84,min(c.r,min(c.g,c.b)))*(1.-smoothstep(.45,.83,value));
          base=mix(base,vec3(1.143,1.113,1.072)*value,white*(day?.42:.83));
        }
        // A separate dielectric layer keeps the reflected skyline and
        // street fittings neutral over even the most saturated paint.
        float layer=.068+.729*rim+.052*wet;
        // Mix energy before returning to the scene's approximate gamma-2
        // working colours. A saturated lacquer keeps its hue in the sun.
        base+=c*envLight*(.115+.093*f);
        coat=sqrt(mix(base*base,envLight*envLight*1.71,layer))-base;
        // The low sun and the gap between street and buildings form a
        // narrow reflected ribbon across each curved wing. Suppress it
        // under cover and through an actual silhouette in the probe.
        vec3 ray=refl*uCityFrame;
        float horizon=exp(-sq((ray.y-.041)*10.9))*(1.-uLocalLight.w);
        vec3 sheen=max(vec3(0.),envLight-(day?.37:.106))*(.247+.05*f);
        coat+=sheen*(.69+.31*c)+envLight*horizon*.218;
        coat+=vec3(.066,.083,.119)*rim+beads*(.118+.103*envLight);
      }
      if(uDanger>.5) coat=mix(coat,(.31+.52*rim)*envLight,1.-.26*passAmbient);
      c=base+coat+glitter;
      float peak=max(c.r,max(c.g,c.b));
      float over=max(0.,peak-mix(.667,.58,uStudio));
      c*=1.-over*over/((mix(.486,.382,uStudio)+over)*max(peak,.001));
      float wing=uModel==0. ? .22 : uModel==1. ? .14 : uModel==5. ? .25 : 0.;
      c*=1.-wing*smoothstep(1.66,2.08,p.z)*smoothstep(.77,.89,p.y)*(1.-smoothstep(.94,1.07,p.y));
      bool bumper=!deck && vData.z<.001;
      if((deck || doors || bumper) && uModel!=8.) {
        float edge;
        if(bumper) {
          edge=vData.x;
        } else if(doors) {
          edge=jointCorner(vUV,.066);
        } else if(vUV.y<0.) {
          float radius=uModel==6. ? .064 : uModel==5. ? .037 : .016;
          edge=jointCorner(-vUV-vec2(0.,1.),radius);
        } else {
          // Continue the door seam over the shoulder up to the window.
          float door=min(jointCorner(vData.xy,.066),abs(p.x)-.707);
          edge=max(door,jointCorner(vec2(vUV.x-vUV.y,vData.z),.024));
        }
        float aa=max(.0005,fwidth(edge)*.63);
        float seam=(1.-smoothstep(.00045,aa+.0024,abs(edge)))*min(1.,.0038/aa);
        float bevel=(1.-smoothstep(.0003,aa+.0016,abs(edge-.0037)))*min(1.,.0017/aa);
        float strength=bumper?vData.y:1.;
        c=c*(1.-.88*seam*strength)+(.04+.15*coat)*bevel*strength;
      }
      float damage=p.x<0.?uDamage.x:uDamage.y;
      float outerEdge=uModel==8.?.397:.77;
      if(damage>0. && abs(p.x)>outerEdge && p.y<.75) {
        // Long scrapes on the door continue around the rear corner. Break the
        // paint back to a dark primer with thin exposed metal at the cut.
        float along=p.z+smoothstep(2.1,2.34,p.z)*(1.-abs(p.x));
        float y=p.y+.026*along+.006*sin(along*7.+sign(p.x))-(uModel==8.?.6:.493);
        vec4 chips=texture2D(uNoise,vec2(along*.042,y*.465));
        vec4 fleck=texture2D(uNoise,vec2(along*.014,y*.293));
        float depth=sat((chips.a*.46+fleck.b*.54)*1.53-.32);
        float y1=abs(y+.018);
        float y2=abs(y-.036+.047*along)+.083*smoothstep(.16,.89,abs(along+.19));
        float y3=abs(y+.091-.024*along)+.066*smoothstep(.23,.95,abs(along-.37));
        float gouge=min(y1,min(y2,y3));
        float aa=max(.001,fwidth(y));
        float width=.003+damage*.006+chips.g*.006;
        float cut=1.-smoothstep(width-aa,width+aa,gouge);
        float steel=(1.-smoothstep(-aa,.004+aa,gouge))*sat(chips.b+.31);
        float edge=smoothstep(outerEdge,outerEdge+.14,abs(p.x))*(1.-smoothstep(.09,.14,abs(y)));
        float scuff=smoothstep(.19,.68,depth-gouge*6.);
        float wear=sat(scuff*(.54+.46*damage)+cut*depth);
        vec3 scratch=mix(vec3(.071,.063,.086),vec3(.94,1.,1.09)+envLight*.36,sat(steel+.48*step(.84,depth)));
        c=mix(c,scratch,edge*wear*(.69+.31*damage));
      }
      ao=.34+.66*smoothstep(.08,.76,p.y);
    } else if(type==31.) {
      // The VX intake plenum is visible through its own glazed hatch.
      c=c*(.51+.58*direct)+envLight*(.117+.24*rim);
    } else if(type==29.) {
      c=vec3(.125,.139,.15)+envLight*1.24;
    } else if(type==19.) {
      bool shield=uModel==8. && vLocal.y>.855 && abs(vLocal.x)<.241 && vLocal.z<-.732;
      c=c*.23+envLight*(.379+.23*rim)+.009;
      opacity=shield?.626+.197*rim:.112+.193*rim;
    } else if(type==2.) {
      c=c*.24+envLight*(.167+.323*rim)+.011*sky;
    } else if(pane) {
      float seal=glassBorder(vUV);
      float tint=type==30.?.129:type==17.?.407:.363;
      c=vec3(.012,.025,.031)+envLight*(.425+.383*rim);
      if(uStudio<.5 && type!=30.) {
        float grazing=f*f*(1.42-.42*f);
        tint+=.206+.059*wet+.086*grazing;
        c=vec3(.01,.022,.027)+envLight*(.407+.54*grazing)+beads*.186;
      }
      c*=1.-.74*seal;
      opacity=min(.994,tint+.19*rim+.286*seal);
      if(dot(vNormal,eye)<0. && type!=30.) {
        // The far pane is seen from inside the cabin.
        c=vec3(.011,.034,.035)+.024*min(envLight,vec3(.63));
        opacity=.32+.25*seal;
      }
      // Looking back through one pane must leave the chase car visible.
      if(uDriverView>.5) opacity=.12+.68*seal;
      if(type==17.) {
        // Pixel coverage prevents sub-pixel heater wires from sparkling.
        float row=11.*vUV.x;
        float width=max(fwidth(row),.023);
        float wire=(1.-smoothstep(0.,width,abs(fract(row)-.5)))*min(1.,.042/width);
        c=mix(c,vec3(.285,.145,.182),.45*wire);
        vec2 edge=min(vUV,1.-vUV);
        c*=.68+.32*smoothstep(.0,.057,min(edge.x,edge.y));
      }
    } else if(type==12. || type==13. || type==20. || type==21.) {
      c=honeycomb(type,c,envLight);
    } else if(type==18.) {
      // Filter the GT's diagonal slots and the staggered rows of holes
      // on the other rotors as the wheel recedes.
      float slot=float(uModel==2.);
      float turns=vUV.x*mix(24.,12.,slot);
      float row=vUV.y*mix(3.,1.,slot);
      float phase=turns+mix(floor(row)*.19,.42*row,slot);
      float aspect=mix(1.9,1.,slot);
      vec2 delta=abs(fract(vec2(phase,row))-.5);
      float d=length(vec2(aspect*delta.x,max(0.,delta.y-.34*slot)));
      float aa=max(.005,.5*max(aspect*fwidth(turns),fwidth(row)));
      float bore=mix(.145,.034,slot);
      float cut=(1.-smoothstep(bore-aa,bore+aa,d))*(1.-smoothstep(.16,.55,aa));
      c=brakeDisc(c,envLight,sky)*(1.-.89*cut);
    } else if(type==3. || type==14. || type==15.) {
      c=c*(.49+.364*sky)+envLight*(.028+.071*rim);
      if(type!=3.) c=tyre(c,type,sky)+vec3(.029,.026,.021)*(.37+.63*ao);
    } else if(type==26.) {
      float grain=texture2D(uNoise,vec2(vLocal.x+vLocal.z,vLocal.y-.37*vLocal.x)*1.33).b;
      c=c*direct*(.903+.173*grain)+envLight*(.126+.204*rim);
    } else if(type==4.) {
      c=c*(.403+.365*twill(vLocal)+.33*sky)+envLight*(.175+.249*rim);
    } else if(type==5. || type==11.) {
      // Keep the diamond-cut bevel brighter than the recessed spoke face.
      vec3 metal=type==11. ? uWheels*c : c;
      float polish=type==11.?.49*smoothstep(1.,1.28,vData.x):.063;
      if(type==11. && uModel==8.) metal*=vec3(.718,.653,.734);
      if(caliper) {
        // Painted castings sit behind the spokes in the shadow of the rim.
        c=min(metal,vec3(1.))*(.26+.24*sky+.31*direct)+.12*envLight;
      } else {
        float spec=type==11.?1.32:1.71;
        c=(metal+polish)*(.196+.32*sky+min(envLight*spec,vec3(2.57)))+rim*.14;
      }
    } else c*=.42+.35*sky;
    if((caliper || type==11. || type==14. || type==15. || type==18.) && uWheelPhase.z>0.) {
      // The wheel arch shades the rising tread, even as the wheel spins.
      c*=1.-.49*smoothstep(.29,1.,height/uWheelPhase.z-1.);
    }
    if((type==1. || type==2. || type==4. || type==5.) && abs(vLocal.z)>1.) {
      // Spill from the fitted lamp onto its own surround. Keep the mask in
      // body coordinates through banking, braking and suspension movement.
      bool rear=vLocal.z>0.;
      vec3 d=vec3(abs(vLocal.x),vLocal.yz)-(rear?uRearLamp:uFrontLamp);
      d*=vec3(4.38,6.69,5.24);
      vec3 glow=rear?vec3(.24,.009,.014)*(.53+uBrake):vec3(.13,.174,.213);
      c+=glow*exp(-dot(d,d))*(1.-uBlackout)*(day?.37+.63*uLocalLight.w:1.);
    }
    c*=mix(1.,ao, type==1. ? .88 : .45);
  }
  if(uExhaust.w!=0. && type<6.){
    // A hot rim around the actual tips, falling off across the diffuser.
    // The exhaust bank is in body coordinates, so it follows suspension.
    vec3 delta=(vec3(abs(vLocal.x),vLocal.yz)-uExhaust.xyz)*vec3(3.54,4.45,3.19);
    float rimLight=exp(-dot(delta,delta))*(.36+.41*f+.47*float(type==5.));
    vec3 flame=uExhaust.w>0.?mix(vec3(.078,.52,1.15),uBoostTint,.58):vec3(1.5,.37,.059);
    c+=flame*rimLight*abs(uExhaust.w)*(uModel==8.?.61:1.);
  }
  if(dot(uBarrier,vec3(1.))>.005 && (type==1. || type==2. || type==4. || type==5. || type==16. || type==17. || type==30.)){
    // Sweep from bonnet to tail across actual panel edges. A second narrow
    // return follows the leading white line. Do not recolour lamps or decals.
    float path=vLocal.z-.54*vLocal.y+.39*abs(vLocal.x);
    float gap=path-uSweep;
    float arc=exp(-sq(9.*gap))+.46*exp(-sq(19.*(gap+.30)));
    float front=arc+.29*exp(-sq(2.7*gap));
    float field=.68+.32*cos(5.9*path-uWeatherTime*11.);
    vec3 neon=mix(uBoostTint,uBoostTint*uBoostTint,.57*smoothstep(.1,2.6,path));
    float strength=uPlayer>.5?mix(.32,1.,smoothstep(1.1,2.5,distance(cameraPosition,vWorld))):1.;
    float pressure=mix(uBarrier.x,uBarrier.y,smoothstep(-2.75,.4,vLocal.z));
    pressure=mix(pressure,uBarrier.z,smoothstep(.4,4.2,vLocal.z));
    float contact=smoothstep(-2.38,-.52,vLocal.z);
    c+=pressure*strength*(neon*(.051+(.24+.31*contact)*rim+.10*f)*field
                 +(.19+uBoostTint*.87)*front*(.32+.73*f));
  }
  if (uGhost>0.) {
    c=mix(c,vec3(.16,.91,1.6),.37+.45*rim);
  }
  if(uDanger>.5 && type!=1. && type!=28. && (type<6. || type>8.)) {
    c*=.36*passAmbient+.39*auroraBeam(vWorld);
  }
  // Bodywork stays sharp in the on-board views and in both chase shots.
  if(uPlayer>.5 && opacity==1.) opacity=.5;
  gl_FragColor=vec4(fogged(c,vWorld),uGhost>0. ? .28+rim*.42:opacity);
}
