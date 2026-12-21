uniform float uTheme;
uniform float uTunnel;
uniform float uDanger;
uniform vec4 uWash;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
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
  return color;
}

vec3 trim(float kind,vec3 paint) {
  vec3 eye=normalize(-vEye), n=normalize(vNormal);
  if(dot(n,eye)<0.) n=-n;
  float day=float(uTheme==1. || uTheme==3.)*(1.-uTunnel);
  vec3 rim=mix(uPrimary,uSecondary,smoothstep(-.27,.32,vEye.x));
  vec3 key=mix(vec3(.73,.81,1.),vec3(1.,.90,.79),day);
  vec3 light=normalize(vec3(.14,.80,-.43));
  float top=clamp(n.y*.5+.5,0.,1.);
  float front=max(0.,dot(n,eye));
  float edge=1.-front;
  vec2 coord=vLocal.xy+vLocal.z*vec2(.36,.81);
  vec3 noise=texture2D(uNoise,coord*2.).rgb;
  float grain=(noise.g-.5)*.17+(noise.b-.5)*.25;
  float gloss=.18, sharp=16.;
  if(kind==25.){
    paint=uPaint;
    gloss=.52;
    sharp=57.;
  } else if(kind==1.){
    gloss=.43;
    sharp=44.;
    paint*=.57+.20*noise.r;
  } else if(kind==2. || kind==24.){
    // Filter the carbon tow and the tiny grip perforations before they alias.
    vec2 q=kind==2.?vec2(coord.x+coord.y*.68,coord.y-coord.x*.68)*153.:coord*174.;
    float detail=1.-smoothstep(.23,.78,max(fwidth(q.x),fwidth(q.y)));
    vec2 cell=fract(q+vec2(floor(q.y)*.5,0.))-.5;
    float pattern=kind==2.?step(.0,cell.x):smoothstep(.12,.23,length(cell));
    paint*=1.+(pattern-.72)*detail*.51;
    gloss=kind==2.?.24:.09;
  } else if(kind==15.){
    gloss=.16;
    sharp=23.;
    grain=(noise.b-.5)*.22;
  }
  float shade=.75+.19*day-.24*uTunnel+.09*uWash.w;
  float lamp=max(dot(n,normalize(light+eye)),0.);
  vec3 diffuse=paint*key*(.38+.73*top+.18*max(dot(n,light),0.)+grain);
  vec3 spec=key*(pow(lamp,sharp)+pow(top,16.)*.49);
  spec+=rim*edge*edge*.83;
  vec3 color=(diffuse+spec*gloss)*shade;
  color+=rim*(.012+.030*top+.031*edge+.017*uWash.w)*(1.-.55*uTunnel);
  // Catch the passing film on the outer trim, clear of the gauges.
  float side=smoothstep(.23,.79,abs(vEye.x));
  color+=uWash.rgb*(.007+.048*edge*edge+.028*top)*(.24+.76*side);
  if(uDanger>.5) color*=vec3(.38,.43,.53);
  return color;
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
