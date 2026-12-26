uniform sampler2D uNoise;
uniform float uNight;
uniform float uLamps;
uniform float uInspect;

float sat(float v) {return clamp(v,0.,1.);}
float bell(float v) {return exp(-v*v);}

// Reflect the actual point on the panel into the studio. Strip lights
// bend over the fenders and have finite ends, even on a flat windscreen.
float panel(vec2 p,vec2 halfSize,float blur){
  vec2 w=max(fwidth(p)*.56,vec2(blur));
  vec2 mask=1.-smoothstep(halfSize-w,halfSize+w,abs(p));
  return mask.x*mask.y*min(1.,min(halfSize.x/w.x,halfSize.y/w.y));
}

vec3 softbox(vec3 r,float rough,float lacquer){
  vec3 box=vec3(4.45,4.66,6.56);
  vec3 stepRay=(box-sign(r)*vWorld)/max(abs(r),vec3(.0001));
  vec3 hit=vWorld+r*min(stepRay.x,min(stepRay.y,stepRay.z));
  vec3 h=abs(hit);
  float blur=.013+rough*rough*1.32;
  float roof=panel(vec2(hit.z-.32,hit.x-1.21),vec2(4.57,.069),blur+.033)
            +.64*panel(vec2(hit.z,hit.x+1.53),vec2(4.49,.056),blur+.026)
            +.69*panel(vec2(hit.z+1.,h.x-3.02),vec2(3.27,.052),blur);
  // Offset short fluorescent banks, with their individual louvres visible
  // where they reflect across broad glass, a bonnet or a roof.
  vec2 rail=vec2(hit.x-.052,hit.z+.12);
  float louvre=1.-.26*panel(vec2(fract((hit.x+hit.z*.11)*18.)-.5,0.),vec2(.066,1.),.043);
  float ceiling=panel(rail,vec2(.068,.653),blur*.71)
               +panel(rail-vec2(.014,2.341),vec2(.074,.438),blur*.64)
               +panel(rail+vec2(.037,2.16),vec2(.071,.442),blur*.67);
  roof+=louvre*ceiling*.72;
  roof+=.43*panel(h.xz-vec2(1.92,2.69),vec2(1.16,.037),blur+.018);
  roof+=.774*panel(h.zx-vec2(.22,.632),vec2(5.77,.031),.011+.38*blur);
  roof+=.456*panel(h.zx-vec2(.55,2.132),vec2(3.83,.041),.012+.51*blur);
  float side=panel(h.zy-vec2(0.,2.53),vec2(5.57,.055),blur)
            +.27*panel(h.zy-vec2(0.,2.78),vec2(5.08,.031),blur)
            +.74*panel(h.zy-vec2(.41,3.94),vec2(4.12,.068),blur)
            +.33*panel(h.zy-vec2(.16,1.93),vec2(5.35,.034),blur);
  float end=panel(h.xy-vec2(0.,3.21),vec2(3.91,.084),blur)
           +.83*panel(h.yx-vec2(2.36,1.68),vec2(1.13,.057),blur);
  // Narrow strip boxes low on the walls run the length of the studio.
  // Retain their breaks and taper at the corner of the cyclorama.
  side+=.72*panel(h.zy-vec2(.42,3.18),vec2(4.38,.039),blur*.73);
  side+=.31*panel(h.zy-vec2(2.41,1.175),vec2(1.31,.041),blur*.89);
  end+=.61*panel(h.xy-vec2(1.63,2.83),vec2(1.14,.044),blur*.87);
  end+=.42*panel(h.xy-vec2(.93,2.151),vec2(.73,.063),blur)
      +.48*panel(h.xy-vec2(1.98,3.93),vec2(1.557,.035),blur);
  float lamps=dot(vec3(side,roof,end),smoothstep(box-.064,box,h));
  // The main ceiling bank spans both fenders. Slats in the auxiliary
  // banks remain reflected in the glass and the polished fittings.
  float mainBank=panel(vec2(hit.z-.32,h.x-1.43),vec2(4.29,.095),blur+.026)*smoothstep(4.53,4.66,h.y);
  float flankBank=panel(h.zy-vec2(.07,2.79),vec2(4.93,.108),blur)*smoothstep(4.32,4.45,h.x);
  float frontBank=panel(h.xy-vec2(1.93,3.38),vec2(.112,1.02),blur)*smoothstep(6.45,6.56,h.z);
  float size=max(.001,length(fwidth(vWorld)));
  // Soften panel-wide glare where the reflection barely moves across the paint.
  if(lacquer>.97) {
    float softEnds=1.-smoothstep(1.97,4.61,abs(hit.z-.62));
    flankBank*=softEnds*mix(.015,.59,smoothstep(1.85,9.17,fwidth(hit.y)/size));
    mainBank*=mix(.054,1.,smoothstep(1.82,6.17,fwidth(hit.x)/size));
  }
  lamps=mix(lamps,.074*lamps+.789*mainBank+.987*flankBank+.114*frontBank,lacquer);
  float walls=.012+.053*smoothstep(.08,.21,r.y)+.136*smoothstep(.41,.86,r.y);
  float ground=.209*smoothstep(.081,.49,-r.y);
  float band=.302*bell((r.y-.32)*11.1)+.22*bell((r.y-.87)*9.27);
  band+=.319*bell((r.y-.548)*25.56)+.137*bell((r.y-.156)*32.4);
  float cards=.197*bell((h.y-1.22)*3.3)+.154*bell((h.x-3.17)*2.42);
  cards+=.128*bell((h.y-3.61)*2.81)+.148*bell((h.x-2.49)*3.65);
  float strip=panel(h.zy-vec2(.07,1.75),vec2(5.57,.041),blur)*smoothstep(4.37,4.45,h.x);
  // A separate ceiling pair gives the laminated panes a long vertical
  // reflection with a dark centre between the uprights.
  if(lacquer>.5 && lacquer<.95) {
    float skylight=panel(vec2(hit.z-.78,h.x-3.02),vec2(3.24,.073),blur+.023)
                  +.6*panel(vec2(hit.z-.56,h.x-1.82),vec2(2.76,.036),blur+.007);
    lamps=.58*lamps+1.426*skylight*smoothstep(4.51,4.65,h.y);
  }
  float power=(9.21-9.05*rough)*(lamps*smoothstep(.02,.18,r.y)+strip*.087*(1.-.891*lacquer));
  // A strip seen down its length should not turn into a white pool
  // covering the whole hood at the top projection.
  float spread=max(fwidth(hit.x),max(fwidth(hit.y),fwidth(hit.z)));
  power*=mix(1.,.68,smoothstep(.005,.23,spread));
  // A fabric diffuser gradually loses brightness at the ends.
  power*=1.-.265*smoothstep(2.27,6.64,h.z);
  vec3 tint=mix(vec3(1.,.991,.985),vec3(.68,.82,1.),uNight*smoothstep(-.75,.26,r.x));
  return tint*(power+(walls+cards+ground)*(1.-.69*uNight)+band*(1.-.43*uNight));
}

vec3 rollOff(vec3 c) {
  vec3 over=max(vec3(0.),c-.815);
  return c-over*over/(.215+over);
}

float stripLight(vec2 r,vec2 p,vec2 centre,float radius){
  vec2 lamp=vec2(sign(r.x)*centre.x,centre.y)-p;
  float projection=length(r);
  float gap=(lamp.x*r.y-lamp.y*r.x)/max(projection,.01);
  float change=fwidth(gap)/max(.0001,length(fwidth(vWorld)));
  float spread=max(.024,fwidth(gap)*.55+.017);
  float clip=smoothstep(.24,.59,projection)*smoothstep(.8,1.56,dot(r,lamp));
  return (1.-smoothstep(radius-spread,radius+spread,abs(gap)))*min(1.,radius/spread)*clip*mix(.024,1.,smoothstep(.8,7.74,change));
}
void main(){
  float type=floor(vData.a+.5);
  if(type==24. || type==25.) discard;
  bool deck=type==22., doors=type==23.;
  if(deck || doors) type=1.;
  vec3 p=vLocal;
  vec3 eye=normalize(cameraPosition-vWorld);
  vec3 n=normalize(vNormal);
  bool inside=dot(n,eye)<0.;
  if(inside) n=-n;
  vec3 refl=reflect(-eye,n);
  float f=1.-sat(dot(n,eye)), rim=f*f*f;
  float lit=visibility(vWorld,n);
  // Inspection passes run before the paint, UV masks and panel artwork.
  // Body, mounts, tyres and aero parts all use the same clay finish.
  if (uInspect>.5) {
    if(type==16. || type==17. || type==19. || type==30.) {
      gl_FragColor=vec4(vec3(.12,.142,.173)+.084*rim,type==19.?.133:.365+.176*rim);
      return;
    }
    if(type==10.) discard;
    float ao=lit;
    float key=sat(dot(n,normalize(vec3(-.66,1.,-.5))));
    float fill=sat(dot(n,normalize(vec3(.7,.5,.33))));
    vec3 clay=vec3(.455,.472,.504)*(.73+.354*n.y+.416*key+.355*fill);
    float gloss=bell((refl.y-.755)*4.12)+.48*bell((refl.y-.281)*6.73);
    clay+=.115*gloss+.104*rim;
    if(uInspect>1.5){
      // Parallel stripes reflected at infinity expose changes in
      // tangency. Screen-space filtering avoids moire on small fittings.
      float h=dot(refl,vec3(.316,.913,.258))*6.52;
      float footprint=max(.001,fwidth(h));
      float k=smoothstep(-.15,.15,cos(2.*PI*h));
      float zebra=mix(k,.5,smoothstep(.062,.715,footprint));
      clay=mix(vec3(.071,.082,.098),vec3(.961),zebra);
    }
    gl_FragColor=vec4(clay*(.22+.78*ao),1.);
    return;
  }
  float sky=sat(.4+n.y*.6);
  float rough=type==1.?.096:type==2.||type==16.||type==17.||type==19.||type==29.||type==30.?.082:type==31.?.24:
              type==5.?.236:type==11.?.301:type==4.?.436:.79;
  // Cross-polarise side strips on nearly horizontal paint. They still
  // describe the rolled shoulders, without filling the broad centre of a
  // bonnet with rings of light. The ceiling boxes remain unpolarised.
  float crown=type==1.?smoothstep(.25,.839,n.y)*(1.-smoothstep(.253,.683,abs(n.x))):0.;
  bool pane=type==16.||type==17.||type==30.;
  vec3 env=softbox(refl,rough+.054*crown,type==1.?1.:pane?.784:0.);
  float grazing=1.-smoothstep(.61,.913,refl.y);
  vec3 hot=max(vec3(0.),env-.43);
  float wings=smoothstep(.553,.902,abs(p.x));
  // On the rising inner shoulder the long lamps reflect at near-normal
  // incidence. Keep the metallic colour visible through the clear coat.
  float hollow=smoothstep(.011,.138,-n.x*p.x)*smoothstep(.724,.939,n.y);
  float center=max(hollow,crown*(1.-.667*wings));
  env-=mix(.8+.134*grazing,.942+.054*grazing,center)*center*hot;
  env=mix(env,min(env,vec3(.424)),.94*hollow);
  float light=.178+.822*lit;
  float floorLight=.55+.45*smoothstep(.1,.705,vWorld.y);
  float ao=light*mix(.7,1.,floorLight);
  float key=sat(dot(n,normalize(vec3(-.73,.88,-.24))));
  float fill=sat(dot(n,normalize(vec3(.72,.43,.39))));
  float direct=(.595+.303*sky+.142*key+.13*fill)*(1.-.29*uNight);
  float alpha=1.;
  vec3 c=vData.rgb;
  if(type==1.) {
    c=uDecals>.5?livery(uPaint,p,n.y,deck,doors):uPaint;
    float glitter=(texture2D(uNoise,p.xz*1.18+vec2(p.y*1.72,p.y*.63)).a-.5)*.043;
    float pearl=smoothstep(.47,.86,min(c.r,min(c.g,c.b)));
    float flake=.61*min(1.,dot(c,vec3(1.1,1.7,.96)))-.32*pearl;
    float facing=.776+.1*sat(abs(n.x)*.53+n.y*.46)-.015*rim;
    float horizon=smoothstep(.016,.302,abs(refl.y));
    float belt=bell((refl.y-.329)*10.6);
    float warmth=max(c.r-max(c.g,c.b),0.);
    vec3 pigment=c*vec3(1.,1.-.226*warmth,1.-.216*warmth);
    vec3 base=pow(pigment,vec3(1.34))*direct*facing;
    base*=.643+.291*horizon+.154*pearl+.218*abs(n.z)*(1.-pearl)+.12*belt;
    // A broad pair of neutral cards facing the doors bounces light
    // into the lower return and the fender below its rolled shoulder.
    float vertical=1.-smoothstep(.08,.618,abs(n.y));
    float bounce=(.028+.237*vertical)*smoothstep(.39,.872,abs(n.x));
    float edgeTint=max(pigment.g,pigment.b)*(1.-pearl);
    float metallic=.923+.024*sky+.117*pearl;
    base*=1.+bounce*(1.-.833*pearl)+.018*edgeTint;
    float bounceColor=mix(.052,.121,smoothstep(.34,.8,pigment.g+max(0.,pigment.b-pigment.r)));
    base+=bounceColor*pigment*vertical*smoothstep(.48,.869,abs(n.x))*(1.-pearl);
    base*=metallic*(1.-.043*pearl);
    // A continuous satin wall, clear coat and two long diffusion strips
    // parallel to the car. Compute each strip's angular extent at the
    // panel itself, including the width of a pixel at a rolled edge.
    float level=smoothstep(.55,.91,eye.y);
    vec3 ambient=min(env,vec3(.68));
    vec3 coat=ambient*(.204+.357*rim+.436*flake*pigment)+.146*rim;
    float fresnel=(.341+.47*rim)*(1.-.24*pearl);
    float across=smoothstep(.058,.327,abs(n.x));
    float measure=smoothstep(.071,.289,abs(n.z));
    coat+=(env-ambient)*fresnel*(.61+.266*across+.15*measure);
    // A longitudinal softbox has a finite face. The top sheet is cut
    // back over the bonnet so the flank bank can carry across the arch.
    float wall=smoothstep(.047,.314,abs(n.x))*(1.-.58*level);
    float luster=(1.-.28*pearl)*(.898+.32*rim);
    vec2 wallHit=vWorld.zy+refl.zy*((4.46-sign(refl.x)*vWorld.x)/max(.05,abs(refl.x)));
    float rail=stripLight(refl.xy,vWorld.xy,vec2(4.47,3.38),.096);
    rail*=.09+.89*bell((wallHit.x-2.48)*.65);
    float line=stripLight(refl.xy,vWorld.xy,vec2(4.46,1.857),.052)*(.027+.643*bell((wallHit.x+1.36)*.763));
    float side=smoothstep(.134,.577,abs(n.x));
    float axial=abs(refl.z);
    float cutoff=1.-smoothstep(.397,.846,axial);
    float rimAngle=refl.y+.067*axial;
    float width=max(.004,fwidth(rimAngle));
    float run=max(.0001,length(fwidth(vWorld)));
    float band=(1.-smoothstep(.06-.55*width,.06+.55*width,abs(rimAngle-.614)))*min(1.,.121/width);
    band*=mix(.12,1.,smoothstep(.973,5.,fwidth(rimAngle)/run));
    float falloff=.078+.781*bell((wallHit.x-2.113)*.718)+.41*bell((wallHit.x+2.942)*.624);
    float clear=(.125+1.269*wall)*rail+line*side*.663+band*side*1.43*(1.-level)*falloff;
    float centreLight=stripLight(refl.xy,vWorld.xy,vec2(5.25,3.322),.037);
    float lamp=stripLight(refl.xy,vWorld.xy,vec2(2.81,4.53),.065);
    float end=stripLight(refl.zy,vWorld.zy,vec2(5.12,4.75),.052);
    // The end strip terminates before reaching either wall.
    float endX=vWorld.x+refl.x*(5.12-sign(refl.z)*vWorld.z)/max(.025,abs(refl.z));
    end*=1.-smoothstep(2.27,4.28,abs(endX));
    float mask=smoothstep(.032,.267,abs(n.x)+.36*abs(n.z));
    float spread=1.-smoothstep(.045,.316,abs(n.x))*(1.-side);
    float lengthwise=(centreLight*1.30+lamp*1.12)*(.96-.407*side)+end*.658;
    coat+=luster*(clear+lengthwise*(.032+.957*mask*spread*cutoff));
    coat+=(.054+.116*rim)*wall*bell((refl.y-.249)*18.)*(.44+.49*bell(wallHit.x*.37));
    // Narrow rectangular gloss banks. Reflected extents are measured
    // from the car so a solid lamp can fade towards its far end.

    float reflected=panel(vec2(wallHit.y-3.87,wallHit.x-1.91),vec2(.105,1.461),.057)
                  +.59*panel(vec2(wallHit.y-2.93,wallHit.x-.607),vec2(.071,2.643),.05)
                  +.68*panel(vec2(wallHit.x-2.71,wallHit.y-2.61),vec2(.074,1.957),.034);
    // Long raked lights are reflected in the pitch of the fenders.
    float lintel=wallHit.y+.129*wallHit.x;
    float incidence=smoothstep(1.,4.2,fwidth(lintel)/run)*smoothstep(.416,.843,n.y);
    float gleam=panel(vec2(lintel-3.782,wallHit.x-1.91),vec2(.06,2.445),.036)
                +.77*panel(vec2(lintel-1.852,wallHit.x-1.63),vec2(.047,1.61),.039);
    coat+=luster*1.79*incidence*gleam;
    float gloss=bell(4.1*(refl.y-.592));
    float baseCoat=smoothstep(.07,.443,n.y);
    base*=.916+.14*gloss+.043*baseCoat;
    coat+=luster*(.068*gloss+.717*reflected*baseCoat*(.05+.792*mask)*mix(1.,.545,crown));
    coat*=mix(.84,1.,smoothstep(.041,.589,abs(n.x)));
    coat*=1.-.24*pearl-.081*level;
    // At steep incidence a polarizer attenuates direct lamp reflections.
    float keyCard=smoothstep(.12,.82,abs(n.z))*(1.-smoothstep(.45,.87,n.y));
    coat*=1.-.437*keyCard;
    base+=pearl*(.061+.039*n.y)*(.64+.36*keyCard);
    vec3 peak=max(vec3(0.),coat-.151);
    float polarizer=max(level,.892*smoothstep(.79,.978,n.y)*(.482+.518*hollow));
    coat-=polarizer*peak*peak/(peak+.16);
    vec2 alongRoof=vWorld.xz+refl.xz*((4.61-vWorld.y)/max(.12,refl.y));
    float aimed=smoothstep(.445,.811,refl.y);
    float fixture=panel(alongRoof-vec2(0.,-.257),vec2(2.47,.116),.065)
                 +.28*panel(alongRoof-vec2(0.,-3.117),vec2(3.135,.059),.038);
    float broadPanel=bell((alongRoof.y+.269)*3.17)*bell(alongRoof.x*.417);
    float closure=1.-smoothstep(.098,.321,abs(n.x));
    coat+=aimed*(.89+.12*rim)*(.041+.959*closure)*(1.39*fixture+.159*broadPanel)*bell(alongRoof.x*.565);
    base*=1.-(.052-.048*pearl)*level;
    float angle=dot(n,eye);
    float flop=smoothstep(.321,.945,angle);
    base*=mix(.881,1.041,flop);
    c=rollOff((base+glitter)*mix(.27,1.,floorLight)*(.24+.76*lit)+coat*ao);
  } else if(type==31.) {
    c=rollOff(c*(.5+.58*direct)*(.65+.35*ao)+env*(.117+.24*rim));
  } else if(type==28.){
    float core=.52+.48*smoothstep(.09,.95,dot(n,eye));
    c=mix(uGlow,vec3(1.,.76,.952),.266*core)*c*(.91+.53*uNight)*(.21+.79*uLamps);
  } else if(type==6.||type==7.||type==8.){
    vec3 lens=type==7.?vec3(.49,.014,.013):type==6.&&c.r>1.2*c.b?vec3(.65,.24,.023):vec3(.54,.59,.65);
    float face=smoothstep(.17,.95,dot(n,eye));
    vec3 led=c*(type==7.?.9:type==8.?1.22:.981)*(.882+.139*face);
    if(uModel==8. && type==7.)led+=vec3(.235,.13,.082)*face;
    c=mix(lens*direct*light+.122*env,led+.057*rim+.046*env,uLamps);
  } else if(type==9. || type==10.){
    c=plate(type)*(.91+.085*sky)*(.54+.46*lit);
  } else if(type==19.){
    bool shield=uModel==8. && vLocal.y>.855 && abs(vLocal.x)<.241 && vLocal.z<-.732;
    c=vData.rgb*.23+env*(.379+.23*rim)+.009;
    alpha=shield?.626+.197*rim:.112+.193*rim;
  } else if(type==16. || type==17. || type==30.){
    vec2 dist=min(vUV,1.-vUV);
    float seal=1.-smoothstep(.006,.041,min(dist.x,dist.y));
    float glare=smoothstep(.71,5.6,env.g);
    // Long strips turn edge-on when looking straight through the screen.
    // Keep the interior visible through a pane at shallow grazing angles.
    float headOn=smoothstep(.76,.955,abs(eye.z));
    float sideGlass=smoothstep(.57,.86,abs(n.x));
    float polarizer=1.-.698*sideGlass-.138*headOn;
    float tint=type==30.?.214:.312;
    float cpl=1.-.969*smoothstep(.854,.999,abs(eye.z));
    float intensity=mix(1.,.155,smoothstep(.57,.947,abs(eye.z)))*(1.-.62*smoothstep(.716,.951,eye.y));
    vec3 glassLight=min(mix(min(env,vec3(.63)),env,cpl*intensity)*polarizer,vec3(3.61));
    c=rollOff(vec3(.012,.025,.028)+glassLight*(.461+.319*rim)*(.59+.41*lit));
    alpha=tint+.147*rim+(.485-.485*headOn)*glare*(1.-.823*sideGlass);
    if(type==30.)alpha*=.57;
    if(uModel<6.) {
      float sunFilm=uModel==3.?.226:uModel==2.?.043:.079;
      alpha+=sunFilm*sideGlass;
      c=mix(c,vec3(.035,.113,.128),sideGlass*(uModel==3.?.32:.11));
    }
    alpha+=.022*headOn;
    if(type==17.)alpha+=.073;
    alpha+=.21*seal;
    c*=1.-.55*seal;
    if(type==17.) {
      float row=11.*vUV.x;
      float width=max(.016,fwidth(row));
      float wire=(1.-smoothstep(0.,width,abs(fract(row)-.5)))*min(1.,.033/width);
      c=mix(c,vec3(.38,.167,.11),.38*wire);
    }
    alpha*=1.-headOn*glare*.081;
    alpha*=1.-.25*smoothstep(.74,.96,eye.y)*(1.-glare);
    // Back glass is a separate pane. Looking through two tinted windows
    // shouldn't expose the background lights at full brightness.
    if(inside && type!=30.) {
      c=vec3(.011,.034,.035)+.024*min(env,vec3(.63));
      float haze=dot(eye,n);
      alpha=uModel<6.?mix(.348,uModel==3.?.44:.259,haze):.265;
    }
  } else if(type==29.) {
    c=rollOff(vec3(.134,.147,.16)+env*1.36)*ao;
  } else if(type==2.){
    c=(c*.24+env*(.167+.323*rim)+.011*sky)*ao;
  } else if(type==12. || type==13. || type==20. || type==21.) {
    c=honeycomb(type,c,env)*(.25+.75*ao);
  } else if(type==18.) {
    c=brakeDisc(c,env,sky)*(.34+.66*ao);
  } else if(type==3. || type==14. || type==15.) {
    c=c*(.49+.364*sky)+env*(.028+.071*rim);
    if(type!=3.) c=tyre(c,type,sky);
    c*=mix(.37,1.,ao);
    if(type!=3.) c+=vec3(.029,.026,.021)*(.37+.63*ao);
  } else if(type==26.) {
    float grain=texture2D(uNoise,vec2(p.x+p.z,p.y-.37*p.x)*1.33).b;
    c=(c*direct*(.903+.173*grain)+env*(.126+.204*rim))*(.58+.42*ao);
  } else if(type==4.) {
    float weave=twill(p);
    c=(c*(.403+.365*weave+.33*sky)+env*(.175+.249*rim))*(.211+.789*ao);
  } else if(type==5. || type==11. || type==27.) {
    vec3 metal=type==11.?uWheels*c:c;
    if(type==11. && uWheels.r<.4) metal=vec3(dot(metal,vec3(.32,.57,.11)))*vec3(1.225,1.227,1.25);
    if(type==11. && uModel==8.) metal*=vec3(.718,.653,.734);
    else if(type==11. && uWheels.r>uWheels.b+.15) metal*=vec3(.803,.881,1.075);
    else if(type==11. && uWheels.r>.72) metal*=.936;
    float polish=type==11.?.49*smoothstep(1.,1.28,vData.x):.063;
    vec3 sheen=min(env*2.15,vec3(2.57));
    if(uModel!=8. && type==11.) {
      // Bright strip near the window between the dark metal spokes.
      sheen+=.246*bell((refl.y-.09)*8.)+.106*bell((refl.y+.412)*9.);
      metal*=1.046;
    }
    if(uModel==8.) {
      // On the curved pod bells, reflect the dark walls between the
      // vertical light panels as well as the anodised copper ground.
      float phase=6.*atan(refl.z,refl.x+.000001)+.37;
      float coherence=1.-smoothstep(.11,2.1,fwidth(phase));
      float slots=.5+.5*cos(phase)*coherence;
      float soft=bell((slots-.717)*6.5);
      float panel=(.994*soft+.381*slots*slots)*coherence;
      float copper=type==11.?1.:smoothstep(.08,.34,metal.r-metal.b);
      sheen=.566*sheen+vec3(1.,.94,.91)*mix(.096,panel,copper);
      metal*=mix(.876,.619+.341*slots,copper);
      if(abs(p.z)<.75)metal*=1.24;
    }
    c=rollOff(((metal+polish)*(.235+.366*sky+sheen)+rim*.155)*(.274+.726*ao));
    if(uModel==8. && type==11. && vLocal.y<.46) {
      float band=bell((vLocal.y-.361)*32.);
      c+=band*vec3(.19,.026,.079);
    }
  } else c*=direct*ao;
  gl_FragColor=vec4(c,clamp(alpha,0.,1.));
}
