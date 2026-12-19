varying vec3 vDirection;

// Projection onto two cloud decks. The horizon flattening keeps texture
// gradients finite even in a rear-view mirror or a reflection from below.
vec2 cloudUV(vec3 d,float height) {
  return d.xz/(max(.0,d.y)+height);
}
float cloudField(vec2 p) {
  mat2 turn=mat2(.77,.64,-.64,.77);
  float a=texture2D(uNoise,p).r;
  float b=texture2D(uNoise,turn*p*2.19+vec2(.17,.34)).r;
  float c=texture2D(uNoise,p*5.41+vec2(.6,.12)).r;
  return .59*a+.28*b+.13*c;
}
void main() {
  vec3 d=normalize(vDirection);
  float v=max(.0,d.y);
  float night=float(uTheme==0. || uTheme==2.);
  float bay=float(uTheme==1.);
  float dawn=float(uTheme==3.);
  vec3 horizon=horizonLight(d);
  if(d.y<0.) {
    gl_FragColor=vec4(mix(horizon,uSky*.44,smoothstep(.0,.38,-d.y)),1.);
    return;
  }
  float sun=sat(dot(uSun,d));
  float glow=pow(sun,10.);
  vec3 light=mix(vec3(.65,.78,1.),mix(vec3(1.,.81,.61),vec3(1.,.57,.245),bay),1.-night);
  vec3 middle=mix(uSky,mix(vec3(.395,.39,.665),vec3(.443,.241,.411),bay),1.-night);
  vec3 high=mix(uSky,vec3(.152,.238,.47),dawn*.88);
  vec3 color=mix(horizon,middle,1.-exp(-v*4.2));
  color=mix(color,high,smoothstep(.08,.78,v));
  color+=light*glow*mix(.166,.074,night);
  color+=vec3(.12,.046,.023)*(1.-night)*exp(-sq((v-.123)*6.3))*(.45+glow*.55);
  float weather=uWeatherTime;
  vec2 wind=vec2(.00036,.00015)*weather;
  vec2 layer=cloudUV(d,.091);
  vec2 p=layer*vec2(.157,.225)+wind+vec2(.123,.203);
  // Shear the high cirrus above a slower, heavier layer. A second sample
  // toward the light picks out the illuminated edges of the lower clouds.
  vec2 thin=cloudUV(d,.15)*vec2(.089,.425)+wind*.53;
  thin.y+=texture2D(uNoise,thin*.12).r*.36;
  float silk=smoothstep(.44,.682,texture2D(uNoise,thin).r);
  color=mix(color,mix(color*.65+light*.34,horizon,.24),silk*(.41-.18*night)*smoothstep(.01,.21,v));
  float field=cloudField(p);
  vec2 toSun=normalize(uSun.xz)*vec2(.004,.008);
  float shade=texture2D(uNoise,p+toSun).r;
  float rim=sat(.39+(field-shade)*4.7+(1.-field)*.32);
  float threshold=.491-.061*float(uTheme==0.)+.016*dawn;
  float cover=smoothstep(threshold-.064,threshold+.092,field)*smoothstep(.007,.112,v);
  vec3 low=mix(vec3(.193,.191,.38),vec3(.337,.22,.34),bay);
  low=mix(low,vec3(.51,.47,.715),dawn);
  low=mix(low,uSky*.66+uFog*.19,night);
  vec3 silver=light*mix(.244+glow*.22,.108+glow*.19,night);
  vec3 clouds=mix(horizon,low,smoothstep(.01,.32,v));
  clouds*=.86+(.61-field)*.79;
  clouds+=silver*(rim*.72+.28)*(1.-smoothstep(.44,.68,field));
  color=mix(color,clouds,cover*.93);
  float peak=max(color.r,max(color.g,color.b));
  color*=min(1.,(.74+.05*glow)/max(.01,peak));
  float angle=length(d-uSun);
  float radius=mix(.032,.017,night)+bay*.006;
  float core=1.-smoothstep(radius-.0013,radius+.0013,angle);
  float gap=1.-cover*.93;
  if(night>.5) {
    vec2 sky=d.xz/(.38+d.y)*353.;
    float star=hash21(floor(sky));
    float point=1.-smoothstep(.0,.39,length(fract(sky)-.5));
    color+=point*smoothstep(.996,.9997,star)*smoothstep(.17,.63,v)*.62*gap;
    vec2 disc=(d.xy-uSun.xy)/radius;
    float maria=smoothstep(.304,.65,texture2D(uNoise,.31*disc).r);
    color+=vec3(.88,.953,1.13)*core*(.65+.35*maria)*gap;
  } else {
    color+=vec3(1.86,1.56,1.17)*core*gap;
  }
  color+=light*(.13+.21*(1.-night))*exp(-angle*13.)*(.38+.62*gap);
  color+=light*exp(-max(0.,angle-radius)*66.)*(.23+.43*(1.-night))*gap;
  gl_FragColor=vec4(color,1.);
}
