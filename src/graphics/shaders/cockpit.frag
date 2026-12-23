uniform float uTheme;
uniform float uTunnel;
uniform float uDanger;
uniform vec4 uWash;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uHorizon;
uniform vec3 uSceneSun;
uniform vec3 uPaint;
uniform vec4 uNav;
uniform vec2 uRivals[5];
uniform vec2 uGhost;
uniform sampler2D uNoise;
uniform sampler2D uGlyphs;
uniform sampler2D uLeft;
uniform sampler2D uRear;
uniform sampler2D uRight;
varying vec3 vEye;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
varying vec3 vMirror;

vec3 navigation() {
  vec3 color=texture2D(uGlyphs,vec2(vUV.x,vUV.y*.5)).rgb;
  if(vUV.y>.188 && vUV.y<.221 && vUV.x>.53125 && vUV.x<.53125+.396*uNav.z)
    color=vData.rgb;
  if(vUV.x<.5) {
    float nearest=1.;
    for(int i=0;i<5;i++)
      nearest=min(nearest,length((vUV-uRivals[i])*vec2(2.25,1.)));
    color=mix(color,vec3(.05,.025,.07),1.-smoothstep(.035,.042,nearest));
    color=mix(color,vec3(1.3,.23,.12),1.-smoothstep(.022,.030,nearest));
    float ghost=length((vUV-uGhost)*vec2(2.25,1.));
    color=mix(color,vec3(.04,.1,.18),1.-smoothstep(.037,.045,ghost));
    color=mix(color,vec3(.14,1.12,1.27),1.-smoothstep(.025,.032,ghost));
  }
  vec2 q=(vUV-uNav.xy)*vec2(2.25,1.);
  float s=sin(uNav.w), c=cos(uNav.w);
  vec2 arrow=mat2(c,s,-s,c)*q;
  float mark=max(max(.95*abs(arrow.x)+.54*arrow.y-.031,-arrow.y-.034),-.017-.5*abs(arrow.x)-arrow.y);
  color=mix(color,vec3(.02,.04,.12),1.-smoothstep(.004,.014,mark));
  color=mix(color,vec3(1.23),1.-smoothstep(-.006,.005,mark));
  // A quiet falloff under the mask of the LCD. Keep the moving route
  // and progress graphics on the same side of the glass as the lettering.
  vec2 border=min(vUV,1.-vUV)*vec2(2.25,1.);
  float mask=smoothstep(.002,.047,min(border.x,border.y));
  float glow=smoothstep(.69,1.14,vUV.y-.17*vUV.x);
  return color*(.68+.32*mask)+vec3(.043,.063,.081)*glow*mask;
}

// The 2x2 twill alternates the exposed warp and weft every two tows.
// Resolve the weave only while it covers enough pixels to remain stable.
float twill(vec2 p,vec3 n) {
  vec2 q=vec2(p.x+.61*p.y,p.y-.61*p.x)*213.;
  float detail=1.-smoothstep(.22,.58,max(fwidth(q.x),fwidth(q.y)));
  vec2 cell=fract(q)-.5;
  float warp=step(2.,mod(floor(q.x)+floor(q.y),4.));
  float roll=mix(cell.x,cell.y,warp);
  float thread=1.-3.7*roll*roll;
  float sheen=mix(.64+.22*n.x,1.13-.23*n.x,warp);
  return 1.+detail*(thread*sheen-.61)*.55;
}

vec3 trim(float kind,vec3 paint) {
  vec3 eye=normalize(-vEye), n=normalize(vNormal);
  if(dot(n,eye)<0.) n=-n;
  float day=float(uTheme==1. || uTheme==3.)*(1.-uTunnel);
  vec3 rim=mix(uPrimary,uSecondary,smoothstep(-.32,.48,vEye.x));
  vec3 key=mix(vec3(.81,.88,1.),vec3(.99,.94,.88),day);
  float edge=1.-clamp(dot(n,eye),0.,1.);
  float aperture=smoothstep(-.8,-.17,vEye.y);
  float shade=(.85+.16*day-.23*uTunnel+.065*uWash.w)*(.62+.38*aperture);
  if(uDanger>.5) shade*=.51;
  // There is no clear coat inside a panel gap or behind a shutter.
  if(kind==28.) return paint*vec3(.38,.41,.5)*shade;
  vec2 coord=vLocal.xy+vLocal.z*vec2(-.81,.76);
  vec4 grain=texture2D(uNoise,coord*1.65)-.5;
  float fleck=dot(grain.gb,vec2(.19,.11));
  float gloss=.105, sharp=21., bump=.055;
  if(kind==25.){
    // The sill is body colour, partially shaded by the window opening.
    paint=uPaint*.6;
    gloss=.33;
    sharp=64.;
    bump=0.;
  } else if(kind==1.){
    float brush=texture2D(uNoise,coord*vec2(.052,1.8)).g-.5;
    gloss=.58+.22*brush;
    sharp=52.;
    paint*=.77+.35*brush;
    bump=.015;
  } else if(kind==2.){
    paint*=twill(coord,n);
    gloss=.19;
    sharp=38.;
    bump=.012;
  } else if(kind==15. || kind==24.){
    // Grained leather, with a staggered punch pattern on the grips.
    bump=.107;
    gloss=.135;
    sharp=28.;
    fleck=dot(grain.gba,vec3(.33,.16,.12));
    if(kind==24.){
      vec2 q=coord*179.;
      float detail=1.-smoothstep(.25,.68,max(fwidth(q.x),fwidth(q.y)));
      vec2 cell=fract(q+vec2(floor(q.y)*.5,0.))-.5;
      float hole=(1.-smoothstep(.105,.242,length(cell)))*detail;
      paint*=1.-.76*hole;
      gloss*=1.-hole;
    }
  } else if(kind==29.){
    gloss=.036;
    sharp=10.;
    paint*=.76;
  } else if(kind==30.){
    gloss=.048;
    sharp=8.;
    fleck=dot(grain,vec4(.12,.35,.26,.11));
    paint*=.91+.29*edge;
  } else if(kind==31.){
    gloss=.36;
    sharp=116.;
    bump=0.;
    fleck=0.;
  }
  // Skylight from the windscreen and a narrower reflection from the side
  // window describe the rolled edges, even on a dark tunnel approach.
  n=normalize(n+bump*grain.bag);
  vec3 reflected=reflect(-eye,n);
  float top=.5+.5*n.y;
  float side=smoothstep(.12,.74,abs(vEye.x));
  vec3 sun=mat3(viewMatrix)*uSceneSun;
  float warm=day*max(0.,dot(n,sun));
  vec3 light=key*(.31+.72*top+.19*side)+uHorizon*warm*.28;
  vec3 diffuse=paint*light*(1.+fleck);
  float sky=pow(max(0.,dot(n,normalize(vec3(.17,.87,-.42)+eye))),sharp);
  float strip=pow(max(0.,dot(abs(reflected),vec3(.891,.415,.18))),sharp*.65);
  float horizon=smoothstep(.12,.27,reflected.y)*(1.-smoothstep(.28,.8,reflected.y));
  vec3 spec=key*(sky*.93+strip*.64+pow(top,12.)*.34+horizon*.22);
  spec+=rim*edge*edge*.59+uHorizon*day*pow(max(0.,dot(sun,reflected)),sharp)*.81;
  vec3 color=diffuse+spec*gloss;
  color+=rim*(.009+.021*top+.022*edge+.013*uWash.w)*(1.-.55*uTunnel);
  color+=uWash.rgb*(.007+.048*edge*edge+.028*top)*(.24+.76*side);
  return color*shade;
}

void main(){
  float kind=floor(vData.a+.5);
  vec3 color=vData.rgb;
  if(kind==18. || kind==19. || kind==23.){
    vec2 uv=.5+.5*vMirror.xy/vMirror.z;
    color=kind==18.?texture2D(uLeft,uv).rgb:
          kind==19.?texture2D(uRear,uv).rgb:texture2D(uRight,uv).rgb;
    vec2 edge=vUV-.5;
    color=color*vec3(.83,.90,.97)*(1.-.55*dot(edge,edge))+.017;
    color+=vec3(.06,.074,.10)*smoothstep(.78,1.,vUV.y);
  } else if(kind==26.){
    // A tail camera looks along +Z. Flip it horizontally so a car on
    // the rider's left appears on the same side as in the wing mirror.
    vec2 uv=vec2(1.-vUV.x,vUV.y);
    color=texture2D(uRear,uv).rgb*vec3(.91,1.,1.07)+vec3(.006,.012,.018);
  } else if(kind==20.){
    color=navigation();
  } else if(kind>=4. && kind<=12.){
    float alpha=texture2D(uGlyphs,vec2(vUV.x,.5+.5*vUV.y)).a;
    color=mix(vec3(5.,7.,12.)/255.,color,alpha);
  } else if(kind<3. || kind>14.) color=trim(kind,color);
  // The post-processing pass reads the opaque cabin silhouette from alpha.
  gl_FragColor=vec4(color,0.);
}
