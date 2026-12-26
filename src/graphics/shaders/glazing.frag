uniform vec3 uEye;
uniform vec4 uGlass;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform float uRain;
uniform float uTravel;
uniform vec2 uRainAxis;
varying vec2 vUV;
varying vec3 vPoint;
varying vec3 vNormal;

// Water clings to the side glass outside the sweep of the front blades.
// The pattern is measured along the car, independent of the camera pose.
vec2 droplets(vec2 p,bool mist){
  // Fine beads adhere to the side window while larger ones slide down
  // it. Use different spacing so that the two populations don't line up.
  vec2 q=mist?vec2(63.,74.)*p:vec2(18.,20.)*p;
  bool tilted=dot(uRainAxis,uRainAxis)>.001;
  if(!mist){
    q.x-=uTravel*(tilted?.009:.023);
    if(!tilted) q.y+=uTravel*.0013;
  }
  vec3 v=fract(floor(q).xyx*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  vec3 seed=fract((v.xxy+v.yzz)*v.zyx);
  vec2 d=fract(q)-.15-.70*seed.xy;
  float life=1.;
  if(tilted && !mist) {
    // Stagger the beads. Rotating a travelled distance of several kilometres
    // here would make the window flicker as the car turns onto a wall.
    float phase=fract(seed.z*17.+uTravel*(.008+.006*seed.x));
    life=smoothstep(.0,.15,phase)*(1.-smoothstep(.74,1.,phase));
    vec2 slide=vec2(.14+.53*abs(uRainAxis.x),.58*uRainAxis.y);
    d=fract(q)-.32-.36*seed.xy-slide*(phase-.5);
  }
  if(!mist){
    d.x*=.78-.35*abs(uRainAxis.x);
    d.y*=1.-.34*max(0.,uRainAxis.y);
  }
  float radius=mist?.029+.053*seed.z:.023+.046*seed.z;
  float aa=clamp(.57*length(fwidth(q)),.006,.095);
  float wet=uRain*life*(mist?.69:smoothstep(.24,.4,seed.z));
  float mask=1.-smoothstep(radius-aa,radius+aa,length(d));
  vec2 lens=d/radius;
  float glint=1.-smoothstep(.09,.47+.45*aa/radius,length(lens-vec2(-.28,.47)));
  float caustic=smoothstep(.18,.84,-lens.y+.12*lens.x);
  return vec2(wet*mask,.049+glint*1.58+caustic*.94+(mist?.15:0.));
}

void main(){
  vec3 n=normalize(vNormal),ray=normalize(vPoint-uEye);
  float grazing=1.-abs(dot(n,ray));
  vec3 tint=vec3(.095,.16,.20);
  float opacity=.016+.10*pow(grazing,4.);
  if(abs(n.x)>.65){
    opacity+=.036;
    if(uRain>.001){
      vec2 bead=droplets(vPoint.zy,false);
      vec2 spray=droplets(vPoint.zy,true);
      if(spray.x>bead.x) bead=spray;
      vec3 light=mix(uPrimary,uSecondary,smoothstep(-.16,.16,vPoint.y));
      vec3 sheen=mix(vec3(.83,.92,1.),light,.17);
      float wet=bead.x*.72;
      tint=mix(tint,sheen*bead.y,wet/(opacity+wet));
      opacity+=wet;
    }
  }else{
    // The dark ceramic frit fades into a band of 4 mm dots at the seal.
    vec2 extent=uGlass.yx;
    vec2 d=min(vUV,1.-vUV)*extent;
    float border=1.-smoothstep(.004,.024,min(d.x,d.y));
    vec2 cell=250.*vUV*extent;
    float filterWidth=max(fwidth(cell.x),fwidth(cell.y));
    float dots=1.-smoothstep(.15,.36,length(fract(cell)-.5));
    float frit=border*mix(dots,.22,smoothstep(.20,.68,filterWidth));
    tint*=1.-.85*frit;
    opacity+=.46*frit+.064*smoothstep(.856,1.,vUV.x);
    // A faint reflection where the ray hits the top of the scuttle.
    vec3 r=reflect(ray,n);
    float t=(-.265-vPoint.y)/min(r.y,-.001);
    vec3 hit=vPoint+t*r;
    float dash=smoothstep(.0,.095,t)*(1.-smoothstep(.24,.50,t))
      *smoothstep(-1.48,-1.22,hit.z)*(1.-smoothstep(-.82,-.61,hit.z));
    tint+=dash*mix(uPrimary,uSecondary,smoothstep(-.25,.49,hit.x))*.23;
    opacity+=dash*.044;
  }
  gl_FragColor=vec4(tint,opacity);
}
