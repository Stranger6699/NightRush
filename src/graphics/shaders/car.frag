varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uDesign;
uniform sampler2D uSoftbox;
uniform samplerCube uCity;
uniform samplerCube uCityNext;
uniform vec4 uLocalLight;
uniform vec4 uFixtures[4];
uniform vec3 uLampColor;
uniform vec3 uPaint;
uniform vec3 uWheels;
uniform vec3 uGlow;
uniform float uThrust;
uniform vec3 uBoostTint;
uniform vec3 uBarrier;
uniform vec4 uExhaust;
uniform float uSweep;
uniform float uModel;
uniform float uDecals;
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
  return city*.82+lights*.295+vec3(.029,.047,.087)*max(0.,r.y);
}

vec3 passingLamps(vec3 n,vec3 refl,float gloss) {
  vec3 sum=vec3(0.);
  vec3 tube=mix(uTheme==0.?uSecondary:uPrimary,vec3(.8,.91,1.),.33);
  float daylight=float(uTheme==1. || uTheme==3.);
  for (int i=0;i<4;i++) {
    vec4 source=uFixtures[i];
    vec3 v=source.xyz-vWorld;
    float d2=max(.01,dot(v,v));
    vec3 l=v*inversesqrt(d2);
    vec3 tint=source.w<0.?tube:uLampColor*(1.-.73*daylight);
    float distanceFalloff=abs(source.w)*135./(36.+d2);
    float beam=sat(dot(n,l));
    float glint=sat(dot(refl,l));
    float sparkle=.39*pow(glint,42.)+.86*pow(glint,234.);
    sum+=tint*distanceFalloff*beam*(.078+gloss*sparkle);
  }
  return sum;
}

float stripe(float v,float center,float radius) {
  float aa=max(.0005,fwidth(v)*.54);
  return 1.-smoothstep(radius-aa,radius+aa,abs(v-center));
}

vec3 livery(vec3 c,vec3 p,vec3 n,bool deck) {
  float dark=step(.53,dot(c,vec3(.3,.56,.14)));
  vec3 vinyl=mix(vec3(.92,.96,1.),vec3(.038,.042,.065),dark);
  float x=abs(p.x);
  if(uModel==8.) {
    // A number panel on each intake. Keep the graphic clear of the
    // saddle and the gaps between the two pairs of lift pods.
    if(x>.388 && p.z<-.51 && p.z>-1.33) {
      vec2 uv=vec2(.5-(p.z+.929)*sign(p.x)/.68,(p.y-.547-.025*(p.z+.929))/.194);
      if(uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.) {
        vec4 mark=texture2D(uDesign,uv*vec2(1.,.62));
        c=mix(c,mark.rgb*1.22,mark.a);
      }
    }
    if(p.z>.61 && p.z<1.45 && x>.28) {
      float sweep=p.z+.52*p.y;
      c=mix(c,vinyl,max(stripe(sweep,1.405,.05),stripe(sweep,1.515,.017)));
    }
  }
  // Project the numbers into the door opening of each model. In particular
  // the VX door dives inwards well ahead of the side intake.
  else if(x>.745 && p.y<.83 && p.y>.13) {
    vec3 door=uModel==1.?vec3(-.375,.798,.352):uModel==2.?vec3(.045,1.094,.339):
              uModel==3.?vec3(-.146,1.147,.366):uModel==4.?vec3(.047,1.159,.364):
              uModel==5.?vec3(-.373,.77,.35):uModel==6.?vec3(-.05,1.047,.345):
              uModel==7.?vec3(-.36,.67,.35):vec3(-.139,1.23,.335);
    vec2 uv=vec2(-(p.z-door.x)*sign(p.x)/door.y+.5,(p.y-door.z)/(.285*door.y));
    if(uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.) {
      vec4 logo=texture2D(uDesign,uv*vec2(1.,.62));
      // The original designs are paint masks. The rally, muscle and
      // endurance panels use printed ink with its own light and dark areas.
      vec3 printColor=uModel>2.5 ? logo.rgb*1.24 : mix(c,vinyl,logo.r);
      c=mix(c,printColor,logo.a);
    }
    float belt=p.y-.013*p.z;
    float tape=max(stripe(belt,.241,.024),stripe(belt,.282,.006));
    // On the wide noses terminate the tape on the sill, before it could
    // wrap onto part of an intake or the vertical return of a bumper.
    if(uModel>2.5) tape*=1.-smoothstep(.95,1.06,abs(p.z));
    float slash=p.z+(uModel==1.||uModel==5.||uModel==7.?.37*p.y+.085:.68*p.y);
    float accents=max(stripe(slash,1.368,.051),stripe(slash,1.477,.017));
    c=mix(c,vinyl,max(tape,accents));
  }
  // Test against the car's contact plane even on a wall or an inverted road.
  if(uDecals>1.5 && (deck || dot(n,uPlane.xyz)>.46)) {
    if(uModel==8.) {
      if(p.y>.64) c=mix(c,vinyl,max(stripe(x,.055,.037),stripe(x,.111,.006)));
    } else if(p.y>.39 && (uModel<2.5 || p.z<1.7 || p.y>.74)
              && (uModel!=7. || p.z<0. || p.z>1.59)) {
      // Stop at the stamped leading edge, including on a nose that is
      // almost horizontal. Leave the bumper and recessed ducts unwrapped.
      float wrap=max(stripe(x,.096,.072),stripe(x,.193,.009));
      if(deck && vUV.y<0.) {
        float aa=max(.0005,.5*fwidth(vUV.y));
        wrap*=1.-smoothstep(-aa,aa,vUV.y+1.);
      } else if(!deck && p.z<0. && p.y<.78) wrap=0.;
      c=mix(c,vinyl,wrap);
    }
  }
  return c;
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
  bool deck=type==22.;
  bool doors=type==23.;
  if(deck || doors) type=1.;
  if(type==24. || type==25.) {
    if(uStudio>.5 || uDriverView>1.5) discard;
    type=type==25.?2.:0.;
  }
  if(type==26.) {
    if(uDriverView>1.5) discard;
    type=3.;
  }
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
    if (type==7.) c *= .84+.7*uBrake;
    if (type==8.) c*=1.3;
    c*=1.-.975*uBlackout;
  } else if(type==9. || type==10.) {
    vec2 uv=vec2((type==9.?0.:.5)+vUV.x*.5,.634+vUV.y*.366);
    vec4 mask=texture2D(uDesign,uv);
    if(type==10. && mask.a<.24) discard;
    c=mix(vec3(.035,.031,.06),mask.rgb,mask.a)*.87;
  } else {
    float sky=sat(.36+n.y*.58);
    float edge=sat(abs(n.x)*.44+n.y*.4);
    vec3 lightL=normalize(vec3(-.74,.61,-.34));
    vec3 lightR=normalize(vec3(.76,.43,.31));
    float l=sat(dot(n,lightL)), r=sat(dot(n,lightR));
    float incident=(uTheme==1. || uTheme==3.)?sunVisibility(vWorld)*(1.-uLocalLight.w):0.;
    float sunlight=sat(dot(n,uSceneSun))*incident;
    vec3 envLight=env(refl,type==1.?0.24:.42);
    vec3 direct=mix(vec3(.32,.36,.53),vec3(.63,.68,.81),sky);
    direct+=mix(vec3(.18,.62,.87),uPrimary,.40)*l*.39;
    direct+=mix(vec3(.82,.22,.42),uSecondary,.38)*r*.4;
    direct+=vec3(.41,.265,.16)*sunlight;
    direct*=1.-uLocalLight.w*.24;
    if(uDanger>.5) {
      float beam=auroraBeam(vWorld)*sat(dot(n.xz,-uHeadlights.zw));
      direct=direct*vec3(.23,.27,.32)*passAmbient+beam*vec3(.71,.81,.94);
    }
    float gleam=pow(sat(dot(refl,uSceneSun)),165.)+.15*pow(sat(dot(refl,uSceneSun)),32.);
    envLight+=vec3(1.56,.97,.51)*incident*gleam;
    if(uStudio<.5 && (type<6. || type==16. || type==17. || type==19.)) {
      float range=1.-smoothstep(32.,63.,distance(cameraPosition,vWorld));
      if(range>0.) envLight+=passingLamps(n,refl,type==3.?.12:1.)*1.74*range;
    }
    float ao=.38+.62*smoothstep(.035,.72,dot(vWorld,uPlane.xyz)-uPlane.w);
    if(type==1.) {
      vec3 p=vLocal;
      c=uDecals>.5 ? livery(uPaint,p,n,deck) : uPaint;
      float glitter=(texture2D(uNoise,p.xz*.74+vec2(p.y*.81,p.y*.3)).a-.5)*.025;
      vec3 base=pow(c,vec3(1.19))*direct*(.59+.19*edge);
      // Bright strip lights skim the clear coat. Roll off highlights on the
      // body before bloom so pale colours retain their pressed contours.
      vec3 coat=(.215+.49*rim)*envLight;
      coat+=vec3(.24,.56,.77)*pow(sat(dot(refl,lightL)),40.)*.46;
      coat+=vec3(1.,.29,.45)*pow(sat(dot(refl,lightR)),26.)*.315;
      coat+=vec3(.66,.73,.84)*pow(sat(refl.y),78.)*.32;
      coat+=vec3(.115,.16,.242)*pow(f,5.);
      coat+=uStudio*vec3(.269,.024,.103)*pow(sat(dot(refl,normalize(vec3(.91,.23,-.3)))),13.);
      coat+=uStudio*vec3(.247,.036,.093)*pow(sat(dot(n,normalize(vec3(-.28,.09,.93)))),6.);
      if(uDanger>.5) coat=mix(coat,(.31+.52*rim)*envLight,1.-.26*passAmbient);
      c=base+coat+glitter;
      float peak=max(c.r,max(c.g,c.b));
      float over=max(0.,peak-.58);
      c*=1.-over*over/((.382+over)*max(peak,.001));
      float wing=uModel==0. ? .22 : uModel==1. ? .14 : uModel==5. ? .25 : 0.;
      c*=1.-wing*smoothstep(1.66,2.08,p.z)*smoothstep(.77,.89,p.y)*(1.-smoothstep(.94,1.07,p.y));
      if((deck || doors) && uModel!=8.) {
        float edge=vUV.y-vUV.x;
        if(doors) {
          // Signed distances to the nearest upright and to the sill. A
          // rounded return keeps the seam attached through dents and LODs.
          vec2 q=.08-vUV;
          edge=length(max(q,vec2(0.)))+min(0.,max(q.x,q.y))-.08;
        } else if(vUV.y<0.) {
          // The pressing supplies distances to both sides of the cut.
          float radius=uModel==6. ? .064 : uModel==5. ? .037 : .016;
          vec2 q=vUV+vec2(0.,1.)+radius;
          edge=length(max(q,vec2(0.)))+min(0.,max(q.x,q.y))-radius;
        }
        float aa=max(.0005,fwidth(edge)*.63);
        float seam=(1.-smoothstep(.00045,aa+.0024,abs(edge)))*min(1.,.0038/aa);
        float bevel=(1.-smoothstep(.0003,aa+.0016,abs(edge+.0037)))*min(1.,.0017/aa);
        c=c*(1.-.88*seam)+(.04+.15*coat)*bevel;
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
    } else if(type==19.) {
      c=vData.rgb*.055+envLight*(.47+.46*rim)+vec3(.027,.039,.058);
      opacity=.13+.36*rim;
    } else if(type==2. || type==16. || type==17.) {
      c=c*.19+envLight*(.37+.52*rim)+vec3(.034,.052,.079)*sky;
      c+=uPrimary*.041*pow(f,1.8);
      if (type!=2.) {
        vec2 dist=min(vUV,1.-vUV);
        float seal=1.-smoothstep(.008,.055,min(dist.x,dist.y));
        opacity=.595+.29*rim+.115*seal;
        c*=1.-.44*seal;
        if(dot(vNormal,eye)<0.) {
          // The camera sees the cabin side of the far window. Keep it
          // tinted without reflecting the exterior studio a second time.
          c=.24*c+vec3(.021,.027,.047);
          opacity=.7+.22*seal;
        }
        // Through the driver's mirror we look out through one pane. The
        // exterior tint used to conceal the cabin would hide the chase car.
        if(uDriverView>.5) opacity=.12+.68*seal;
      }
      if(type==17.) {
        // Pixel coverage prevents sub-pixel heater wires from sparkling.
        float row=11.*vUV.x;
        float width=max(fwidth(row),.023);
        float wire=(1.-smoothstep(0.,width,abs(fract(row)-.5)))*min(1.,.042/width);
        c=mix(c,vec3(.285,.145,.182),.45*wire);
        vec2 edge=min(vUV,1.-vUV);
        c*=.68+.32*smoothstep(.0,.057,min(edge.x,edge.y));
      }
    } else if(type==13. || type==20. || type==21.) {
      vec2 grille=(type==13. ? vLocal.xy : type==20. ? vLocal.zy : vLocal.xz)*vec2(42.,51.);
      grille.x+=.5*mod(floor(grille.y),2.);
      vec2 cell=abs(fract(grille)-.5);
      float hexagon=max(.77*cell.x+.44*cell.y,cell.y);
      float mesh=smoothstep(.322,.418,hexagon);
      mesh=mix(mesh,.38,smoothstep(.2,.8,length(fwidth(grille))));
      c=c*(.12+.41*mesh)+envLight*.048*mesh;
    } else if(type==18.) {
      // Filter the GT's diagonal slots and the staggered rows of holes
      // on the other rotors as the wheel recedes.
      float slot=float(uModel==2.);
      float turns=vUV.x*mix(24.,14.,slot);
      float row=vUV.y*mix(3.,1.,slot);
      float phase=turns+mix(floor(row)*.19,.42*row,slot);
      float aspect=mix(1.9,1.,slot);
      vec2 delta=abs(fract(vec2(phase,row))-.5);
      float d=length(vec2(aspect*delta.x,max(0.,delta.y-.34*slot)));
      float aa=max(.005,.5*max(aspect*fwidth(turns),fwidth(row)));
      float bore=mix(.145,.034,slot);
      float cut=(1.-smoothstep(bore-aa,bore+aa,d))*(1.-smoothstep(.16,.55,aa));
      float rings=length(vLocal.yz)*280.;
      float polish=sin(2.*PI*rings)*(1.-smoothstep(.13,.48,fwidth(rings)));
      c=(c*(.3+.145*sky+.052*polish)+.12*envLight)*(1.-.89*cut);
    } else if(type==3. || type==14. || type==15.) {
      c=c*(.39+.34*sky)+envLight*(.028+.064*rim);
      if(type==14.) {
        // Three longitudinal channels and staggered shoulder cuts. Filter
        // the fine grooves away when a wheel is only a few pixels across.
        float t=abs(vUV.y-.5);
        float pitch=vUV.x*54.+1.73*t+.5*step(.5,vUV.y);
        float aa=max(fwidth(vUV.y),.001);
        float gap=min(abs(t-.19),t);
        float groove=1.-smoothstep(.014-aa,.014+aa,gap);
        float band=max(.022,fwidth(pitch));
        float notch=1.-smoothstep(.075-band,.075+band,abs(fract(pitch)-.5));
        notch*=smoothstep(.14,.27,t)*(1.-smoothstep(.43,.5,t));
        float sipe=1.-smoothstep(.032-band,.032+band,abs(fract(pitch-3.4*t)-.5));
        sipe*=smoothstep(.024,.06,t)*(1.-smoothstep(.145,.2,t));
        float tread=max(notch,.56*sipe)*(1.-smoothstep(.12,.62,band));
        c*=1.-.58*max(groove*(1.-smoothstep(.04,.17,aa)),tread);
      } else if(type==15.) {
        // Read the existing make badge around each sidewall. UV winding
        // changes on mirrored wheels, even while the tyre turns.
        vec2 dx=dFdx(vUV), dy=dFdy(vUV);
        float arc=fract(vUV.x*2.+.5)-.5;
        float along=arc*sign(dx.y*dy.x-dx.x*dy.y);
        vec2 uv=vec2(.75+clamp(1.42*along,-.24,.24),.818+(.5-vUV.y)*.18);
        float logo=texture2D(uDesign,uv).a*(1.-smoothstep(.145,.17,abs(arc)));
        float aa=max(fwidth(vUV.y),.015);
        float rib=abs(abs(vUV.y-.5)-.386);
        float bead=(1.-smoothstep(0.,aa,rib))*min(1.,.036/aa);
        c+=vec3(.118,.126,.135)*logo*(.65+.4*sky)*(1.-smoothstep(.12,.32,aa))+.035*bead;
      }
    } else if(type==4.) {
      float weave=(vLocal.x+vLocal.z-vLocal.y)*164.;
      float fiber=mix(step(.5,fract(weave)),.5,smoothstep(.15,.48,fwidth(weave)));
      c=c*(.35+.19*fiber+.4*sky)+envLight*(.12+.24*rim);
    } else if(type==5. || type==11.) {
      vec3 metal=type==11. ? uWheels : c;
      c=metal*(.3+.14*sky+envLight*1.46)+rim*.18;
    } else c*=.42+.35*sky;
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
  if(dot(uBarrier,vec3(1.))>.005 && (type==1. || type==2. || type==4. || type==5. || type==16. || type==17.)){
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
