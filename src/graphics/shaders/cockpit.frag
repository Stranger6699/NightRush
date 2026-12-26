uniform vec3 uCabinAccent;
uniform vec4 uCluster;
uniform vec4 uDash;
uniform float uDigitScale;
uniform float uRain;
uniform vec4 uNav;
uniform vec2 uRivals[5];
uniform vec2 uGhost;
uniform sampler2D uLeft;
uniform sampler2D uRear;
uniform sampler2D uRight;
varying vec4 vData;
varying vec3 vMirror;

// Small beads remain on the exterior mirror even where the side window
// is clear. Keep the reflected lane readable through the centre of each.
vec3 wetMirror(vec3 color){
  vec2 q=vUV*vec2(22.,11.);
  vec3 seed=textureLod(uGrain,(floor(q)+.5)/256.,0.).rga;
  vec2 d=fract(q)-.16-.68*seed.xy;
  float r=.041+.081*seed.z;
  float px=clamp(.49*length(fwidth(q)),.012,.19);
  float lens=1.-smoothstep(r-px,r+px,length(d));
  float sparkle=1.-smoothstep(.02,.064+px,length(d+vec2(.022,.051)));
  vec3 film=.41*color+vec3(.79,.89,1.)*(.083+1.04*sparkle);
  return mix(color,film,.76*uRain*lens);
}

vec3 navigation() {
  vec3 color=texture2D(uGlyphs,vec2(vUV.x,vUV.y*.5),-.44).rgb;
  vec2 px=max(fwidth(vUV),vec2(.0005));
  float progress=.53125+.395833*uNav.z;
  float bar=1.-smoothstep(.014-px.y*.5,.014+px.y*.5,abs(vUV.y-.206));
  float fill=smoothstep(.53125-px.x,.53125,vUV.x)*(1.-smoothstep(progress,progress+px.x,vUV.x));
  float cursor=1.-smoothstep(.004,.004+px.x,abs(vUV.x-progress));
  color=mix(color,vData.rgb,bar*fill);
  color=mix(color,vec3(.93,.98,1.),cursor*(1.-smoothstep(.021,.021+px.y,abs(vUV.y-.206))));
  if(vUV.x<.5) {
    float nearest=1.;
    for(int i=0;i<5;i++)
      nearest=min(nearest,length((vUV-uRivals[i])*vec2(2.25,1.)));
    color=mix(color,vec3(.05,.025,.07),1.-smoothstep(.035,.042,nearest));
    color=mix(color,vec3(1.1,.29,.17),1.-smoothstep(.022,.030,nearest));
    float ghost=length((vUV-uGhost)*vec2(2.25,1.));
    color=mix(color,vec3(.04,.1,.18),1.-smoothstep(.037,.045,ghost));
    color=mix(color,vec3(.14,1.12,1.27),1.-smoothstep(.025,.032,ghost));
  }
  vec2 q=(vUV-uNav.xy)*vec2(2.25,1.);
  float s=sin(uNav.w), c=cos(uNav.w);
  vec2 arrow=mat2(c,s,-s,c)*q;
  float mark=max(max(.95*abs(arrow.x)+.54*arrow.y-.031,-arrow.y-.034),-.017-.5*abs(arrow.x)-arrow.y);
  color=mix(color,vec3(.02,.04,.12),1.-smoothstep(.004,.014,mark));
  color=mix(color,vec3(1.06),1.-smoothstep(-.006,.005,mark));
  // A quiet falloff under the mask of the LCD. Keep the moving route
  // and progress graphics on the same side of the glass as the lettering.
  vec2 panel=uModel==8.?vec2(fract(vUV.x*2.),vUV.y):vUV;
  vec2 border=min(panel,1.-panel)*vec2(uModel==8.?1.125:2.25,1.);
  float mask=smoothstep(.002,.047,min(border.x,border.y));
  float angle=normalize(vEye).x;
  float glow=smoothstep(.54,1.17,vUV.y-.22*vUV.x+.21*angle);
  vec3 film=vec3(.027,.034,.042)+uWash.rgb*.023;
  return color*(.64+.41*mask)+film*glow*mask;
}

// The readouts are separate quads on one continuous LCD. Use the actual
// position after digit centring so the plate stays fixed at 9/10/100.
vec3 gaugeFace() {
  vec2 p=(vLocal.xy/(uModel==8.?1.:uDigitScale)-vec2(0.,uCluster.x))*1000.;
  vec2 pixel=max(fwidth(p),vec2(.18));
  float x=abs(p.x);
  float rake=p.y-.18*p.x+normalize(vEye).x*42.;
  float reflection=smoothstep(9.,64.,rake);
  vec3 coat=(vec3(.027,.034,.042)+.012*uWash.rgb)*reflection;
  vec3 black=vec3(.012,.017,.025);
  vec3 result=black;
  if(uModel==2. || uModel==4. || uModel==6.){
    // The annular reflection on each recessed drum fades under its lip.
    float radius=uModel==6.?80.:63.;
    vec2 sideCentre=vec2(p.x<0.?uCluster.y:uCluster.z,-uCluster.w)*1000.;
    vec2 q=p-sideCentre;
    if(uModel!=4. && length(p)<radius) q=p;
    else radius=uModel==4.?49.:50.;
    float r=length(q)/radius;
    float ring=smoothstep(.79,.92,r)*(1.-smoothstep(.92,1.,r));
    float gradient=smoothstep(-.8,1.,(q.y-.3*q.x)/radius);
    result=black*vec3(1.,.79,.55)+vec3(.038,.023,.018)*gradient
      +ring*vec3(.065,.045,.032)+coat*(1.-.55*gradient);
  } else if(uModel!=0.){
    // Smoked glass above the four racing LCDs and the rider's speed display.
    float bottom=smoothstep(-50.,33.,p.y);
    float rim=smoothstep(41.,62.,abs(p.y))+.4*smoothstep(87.,154.,x);
    vec3 lcd=black+uCabinAccent*(.008+.022*bottom+.021*rim);
    result=lcd+coat;
  } else {
    float side=x+.12*p.y;
    float edge=1.-smoothstep(114.,150.,x);
    float arc=p.y+11.*p.x*p.x/(86.*86.);
    float fade=1.-smoothstep(83.,92.,x);
    vec3 ice=vec3(.16,.72,.96);
    vec3 bar=mix(ice,vec3(1.,.18,.098),smoothstep(46.,65.,p.x));
    vec3 ink=black+vec3(.002,.032,.046)*smoothstep(-32.,49.,p.y);
    // Recessed side pockets and a hairline chamfer next to the speedometer.
    float pocket=smoothstep(52.,56.,side)*(1.-smoothstep(37.,43.,abs(p.y)));
    ink+=ice*(.027+.048*smoothstep(92.,118.,x))*pocket;
    float cut=1.-smoothstep(.35,.73+pixel.x,abs(side-52.));
    float divider=1.-smoothstep(32.,38.,abs(p.y));
    ink+=ice*cut*divider*.36;
    ink+=ice*.3*(1.-smoothstep(.34,.62+pixel.y,abs(p.y+37.)))*smoothstep(53.,58.,x);
    // A finely divided inner rail follows the increasing shift lights.
    float scale=1.-smoothstep(.54,.78+pixel.y,abs(arc-35.5));
    float ticks=1.-smoothstep(.44,.48+pixel.x,abs(mod(p.x+9.5,19.)-9.5));
    ticks*=1.-smoothstep(1.6,2.4+pixel.y,abs(arc-33.));
    float lit=1.-smoothstep(-1.,5.,p.x-172.*(uDash.w-.5));
    ink+=bar*fade*(scale*.22+ticks*.51+exp(-.13*abs(arc-42.))*(.04+.12*lit));
    result=mix(black,ink+coat,edge);
  }
  return result;
}

void main(){
  float kind=floor(vData.a+.5);
  vec3 color=vData.rgb;
  if(kind==18. || kind==19. || kind==23.){
    vec2 uv=.5+.5*vMirror.xy/vMirror.z;
    color=kind==18.?texture2D(uLeft,uv).rgb:
          kind==19.?texture2D(uRear,uv).rgb:texture2D(uRight,uv).rgb;
    vec2 edge=vUV-.5;
    color=max(vec3(.0),color*vec3(1.047,1.078,1.097)-.021);
    color*=1.-.31*dot(edge,edge);
    color+=vec3(.029,.034,.045)*smoothstep(.836,1.,vUV.y);
    if(kind!=19. && uRain>.01 && uCabinLow<.5) color=wetMirror(color);
  } else if(kind==26.){
    // A tail camera looks along +Z. Flip it horizontally so a car on
    // the rider's left appears on the same side as in the wing mirror.
    vec2 uv=vec2(1.-vUV.x,vUV.y);
    color=texture2D(uRear,uv).rgb*vec3(.994,1.031,1.056)+vec3(.003,.005,.008);
  } else if(kind==20.){
    color=navigation();
  } else if(kind==16.){
    color=gaugeFace();
  } else if(kind>=4. && kind<=12.){
    float alpha=texture2D(uGlyphs,vec2(vUV.x,.5+.5*vUV.y),-.31).a;
    vec3 backing=vec3(5.,7.,12.)/255.;
    // Type 4 also includes the wheel's badge and button legends.
    if(kind>4. || (vUV.y>.5 && vUV.y<.72)) backing=gaugeFace();
    color=mix(backing,color,alpha);
  } else if(kind<3. || kind>14.) color=trim(kind==17.?31.:kind,color);
  if(kind==17.){
    // Reuse the wheel logo in the atlas, inset into the convex glass.
    vec2 badge=vec2(.5,.56445)+vUV*vec2(uModel==8.?.104:.122,.099);
    badge.y=clamp(badge.y,.511,.616);
    float mask=1.-smoothstep(.44,.55,abs(vUV.y));
    float mark=texture2D(uGlyphs,badge,-.34).a*mask;
    float bevel=texture2D(uGlyphs,badge+vec2(0.,.003)).a*mask;
    float sheen=.5+.5*normalize(vNormal).y;
    color*=.35+.37*smoothstep(.65,.96,length(vUV));
    vec3 inlay=uModel==0. || uModel==8.?vec3(.93,.97,1.):
               uModel==6.?vec3(1.,.885,.702):uCabinAccent;
    color+=inlay*mark*(.82+.31*sheen)+.23*max(0.,mark-bevel);
  }
  // The post-processing pass reads the opaque cabin silhouette from alpha.
  gl_FragColor=vec4(color,0.);
}
