varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uDesign;
uniform sampler2D uSoftbox;
uniform samplerCube uCity;
uniform vec3 uPaint;
uniform vec3 uWheels;
uniform float uDecals;
uniform float uBrake;
uniform float uStreet;
uniform float uGhost;
uniform float uCapture;
uniform vec2 uDamage;
uniform float uBodyFade;

vec3 env(vec3 r, float rough) {
  vec2 uv=vec2(.5+atan(r.z,r.x)*.15915494, .5+asin(clamp(r.y,-1.,1.))*.31830989);
  vec3 strips=texture2D(uSoftbox,uv,rough*3.).rgb;
  vec3 city=textureCube(uCity,r,rough*4.).rgb;
  vec3 lights=pow(strips,vec3(1.6))*1.53;
  return mix(lights,city,.53*uCapture) + vec3(.08,.11,.18)*max(0.,r.y);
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
  vec3 c=vData.rgb;
  if (type>=5.9 && type<8.5) {
    if (type==7.) c *= .84+.7*uBrake;
    if (type==8.) c*=1.3;
  } else if(type==9. || type==10.) {
    vec2 uv=vec2((type==9.?0.:.5)+vUV.x*.5,.634+vUV.y*.366);
    vec4 mask=texture2D(uDesign,uv);
    c=mix(vec3(.035,.031,.06),mask.rgb,mask.a)*.87;
  } else {
    float sky=sat(.36+n.y*.58);
    float edge=sat(abs(n.x)*.44+n.y*.4);
    vec3 lightL=normalize(vec3(-.74,.61,-.34));
    vec3 lightR=normalize(vec3(.76,.43,.31));
    float l=sat(dot(n,lightL)), r=sat(dot(n,lightR));
    float sunlight=sat(dot(n,uSun));
    vec3 envLight=env(refl,type==1.?0.24:.42);
    vec3 direct=mix(vec3(.33,.38,.65),vec3(.53,.63,.98),sky);
    direct+=mix(vec3(.15,.63,.87),uPrimary,.40)*l*.47;
    direct+=mix(vec3(.82,.16,.42),uSecondary,.38)*r*.49;
    direct+=vec3(.34,.25,.18)*sunlight*float(uTheme==1.);
    direct*=1.-uTunnel*.24;
    float ao=.38+.62*smoothstep(.035,.72,dot(vWorld,uPlane.xyz)-uPlane.w);
    if(type==1.) {
      vec3 p=vLocal;
      c=uPaint;
      if(uDecals>0.5) {
        float dark=step(.45,dot(c,vec3(.3,.51,.19)));
        vec3 vinyl=mix(vec3(.92,.96,1.),vec3(.038,.042,.065),dark);
        if(abs(p.x)>.88 && p.y<.81 && p.y>.13) {
          vec2 uv=vec2(-p.z*sign(p.x)/1.46+.5,(p.y-.307)/.409);
          if(uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.) {
            vec4 logo=texture2D(uDesign,uv*vec2(1.,.62));
            c=mix(c,mix(c,vinyl,logo.r),logo.a);
          }
          if(p.y<.283 || (p.y<.317 && p.y>.298)) c=vinyl;
          float slash=p.z+.74*p.y;
          if((slash>1.36&&slash<1.48)||(slash>1.52&&slash<1.57)) c=vinyl;
        }
        if(uDecals>1.5) {
          float x=abs(p.x);
          if(n.y>.48 && (x<.137 || (x>.173 && x<.21))) c=vinyl;
          if(abs(p.x)>.88 && p.y<.75 && (p.z+.7*p.y>1.60)) c=vinyl;
        }
      }
      float glitter=(texture2D(uNoise,p.xz*.41+vec2(p.y*.81,p.y*.3)).a-.5)*.05;
      vec3 base=pow(max(c,vec3(.0)),vec3(1.25))*direct*(.55+.27*edge);
      c=base + (.26+.55*rim)*envLight + glitter;
      c+=vec3(.24,.56,.77)*pow(sat(dot(refl,lightL)),28.)*.55;
      c+=vec3(1.,.22,.42)*pow(sat(dot(refl,lightR)),18.)*.44;
      c+=vec3(.43,.56,.74)*pow(sat(refl.y),80.)*.5;
      c+=vec3(.13,.19,.31)*pow(f,5.);
      c+=uStudio*vec3(.42,.012,.12)*pow(sat(dot(refl,normalize(vec3(.91,.23,-.3)))),8.);
      c+=uStudio*vec3(.38,.025,.075)*pow(sat(dot(n,normalize(vec3(-.28,.09,.93)))),4.);
      float deckShadow=smoothstep(1.56,1.97,p.z)*smoothstep(.8,.9,p.y)*(1.-smoothstep(.90,1.,p.y));
      c*=1.-.20*deckShadow;
      float damage=p.x<0.?uDamage.x:uDamage.y;
      if(damage>0. && abs(p.x)>.77 && p.y<.75) {
        // Long scrapes on the door continue around the rear corner. Break the
        // paint back to a dark primer with thin exposed metal at the cut.
        float along=p.z+smoothstep(2.1,2.34,p.z)*(1.-abs(p.x));
        float y=p.y+.026*along+.006*sin(along*7.+sign(p.x))-.493;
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
        float edge=smoothstep(.77,.91,abs(p.x))*(1.-smoothstep(.09,.14,abs(y)));
        float scuff=smoothstep(.19,.68,depth-gouge*6.);
        float wear=sat(scuff*(.54+.46*damage)+cut*depth);
        vec3 scratch=mix(vec3(.071,.063,.086),vec3(.94,1.,1.09)+envLight*.36,sat(steel+.48*step(.84,depth)));
        c=mix(c,scratch,edge*wear*(.69+.31*damage));
      }
      ao=.34+.66*smoothstep(.08,.76,p.y);
    } else if(type==2. || type==12.) {
      c=c*.25+envLight*(.39+.53*rim)+vec3(.038,.067,.096)*sky;
      c+=uPrimary*.061*pow(f,1.8);
      if(type==12.) {
        // Pixel coverage prevents sub-pixel heater wires from sparkling.
        float row=11.*vUV.x;
        float width=max(fwidth(row),.023);
        float wire=(1.-smoothstep(0.,width,abs(fract(row)-.5)))*min(1.,.042/width);
        c=mix(c,vec3(.285,.145,.182),.45*wire);
        vec2 edge=min(vUV,1.-vUV);
        c*=.68+.32*smoothstep(.0,.057,min(edge.x,edge.y));
      }
    } else if(type==13.) {
      vec2 grille=vLocal.xy*vec2(39.,48.);
      grille.x+=.5*mod(floor(grille.y),2.);
      vec2 cell=abs(fract(grille)-.5);
      float hexagon=max(.77*cell.x+.44*cell.y,cell.y);
      float mesh=smoothstep(.322,.418,hexagon);
      mesh=mix(mesh,.38,smoothstep(.2,.8,length(fwidth(grille))));
      c=c*(.12+.46*mesh)+envLight*.063*mesh;
    } else if(type==3.) {
      c=c*(.41+.4*sky)+envLight*.04;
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
  if(uStudio<.5 && type<6.) {
    float stripe=mod(uStreet-vLocal.z+11.+n.z*3.,19.)-9.5;
    vec3 light=mix(uPrimary,uSecondary,smoothstep(-.73,.73,n.x));
    c+=light*(.058+.19*sat(n.y))*exp(-stripe*stripe*.65);
    c+=uTunnel*light*.076;
  }
  if (uGhost>0.) {
    c=mix(c,vec3(.16,.91,1.6),.37+.45*rim);
  }
  gl_FragColor=vec4(fogged(c,vWorld),uGhost>0. ? .28+rim*.42:1.);
}
