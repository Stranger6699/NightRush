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

// Fold the luminous curtains around the horizon in world space. Keeping the
// horizontal direction as a vector avoids a seam at the back of the sky.
vec3 northernLights(vec3 ray) {
  vec2 bearing=ray.xz/max(.001,length(ray.xz));
  float t=uWeatherTime*.033;
  vec2 uv=bearing*.29+vec2(.018*t,.12);
  vec2 field=texture2D(uNoise,uv).rg-.5;
  float fold=.084*sin(dot(bearing,vec2(4.,2.9))+t+.91*field.x)
            +.026*sin(dot(bearing,vec2(-12.,7.))-.6*t)+.19*field.x;
  float h=ray.y-(.245+fold);
  vec2 arc=bearing+vec2(.026,-.048)*h;
  float fine=texture2D(uNoise,arc*2.52+vec2(t*.052,0.)).r;
  float rays=texture2D(uNoise,arc*.83+vec2(-t*.017,.32)).g;
  float light=.44+.48*fine+1.17*smoothstep(.37,.86,rays);
  float fade=.32+.68*smoothstep(-.98,.95,sin(7.*bearing.x+2.*bearing.y+.45*t));
  float base=smoothstep(-.047,.006,h)*exp(-max(0.,h)*9.6);
  float core=exp(-abs(h+.008)*48.);
  vec3 tint=mix(vec3(.035,.76,.47),vec3(.157,.27,.74),smoothstep(.015,.23,h));
  vec3 glow=tint*(.54*base+.16*core)*light*fade;
  float upper=h-.11+.077*sin(dot(bearing,vec2(5.2,-1.8))-t*.37);
  float behind=smoothstep(-.069,.017,upper)*exp(-max(0.,upper)*8.1);
  glow+=mix(vec3(.018,.31,.42),vec3(.27,.13,.55),smoothstep(.01,.19,upper))*behind*(.31+.61*fine);
  return glow*smoothstep(.044,.15,ray.y)*(1.-smoothstep(.62,.95,ray.y));
}

// The far side of a wall ride looks *down*. Project the distant street
// grid onto the ground, never onto the screen. Keep traffic small enough
// to read as depth, with no directional marks resembling route arrows.
vec3 lowerCity(vec3 ray,vec3 sky) {
  vec2 p=(cameraPosition.xz+ray.xz*(158./max(.09,-ray.y)))*.031;
  p=mat2(.94,.342,-.342,.94)*p;
  vec2 px=clamp(fwidth(p),vec2(.0005),vec2(.15));
  vec2 cell=fract(p)-.5;
  vec2 road=.5-abs(cell);
  vec2 avenue=1.-smoothstep(.006-px,.014+px,road);
  float seed=hash21(floor(p));
  vec2 grid=abs(fract(p*4.)-.5);
  vec2 roof=1.-smoothstep(.36-px*2.,.41+px*2.,grid);
  vec3 block=vec3(.034,.047,.095)+vec3(.026,.027,.065)*seed;
  block+=vec3(.025,.018,.061)*roof.x*roof.y*hash21(floor(p*4.));
  vec3 tint=mix(vec3(.17,.61,.96),vec3(1.,.39,.43),step(.68,seed));
  block+=tint*(.21*avenue.x+.11*avenue.y);
  block+=vec3(.24,.16,.51)*exp(-26.*min(road.x,road.y))*.26;
  vec2 dash=fract(p.yx*6.+floor(p)*.397+sign(cell)*uWeatherTime*1.3);
  float car=dot(avenue,1.-smoothstep(vec2(.02),vec2(.22),abs(dash-.5)));
  block+=vec3(1.14,.83,.61)*car*.78*(1.-smoothstep(.009,.042,max(px.x,px.y)));
  return mix(sky,block,smoothstep(.05,.36,-ray.y)*smoothstep(.0,.24,uGravity.y+1.));
}

void main() {
  vec3 d=normalize(vDirection*uCityFrame);
  float v=max(.0,d.y);
  float night=float(uTheme==0. || uTheme==2. || uTheme==4.);
  float bay=float(uTheme==1.);
  float dawn=float(uTheme==3.);
  vec3 horizon=horizonLight(d);
  if(d.y<0.) {
    vec3 ground=mix(horizon,uSky*.44,smoothstep(.0,.38,-d.y));
    if(uGravity.y>-.999) {
      if(night>.5) ground=lowerCity(d,ground);
      else {
        // The mirrors can see past the finite sea and cloud meshes. Fade
        // into the same bay or dawn colours instead of the night traffic.
        vec3 below=mix(vec3(.49,.445,.69),vec3(.073,.134,.228),bay);
        float glint=pow(sat(dot(reflect(d,vec3(0.,1.,0.)),uSun)),54.);
        below+=vec3(.81,.42,.19)*glint*bay;
        ground=mix(ground,below,smoothstep(.015,.26,-d.y)*smoothstep(.0,.24,uGravity.y+1.));
      }
    }
    if(uDanger>.5) ground*=passAmbient;
    gl_FragColor=vec4(ground,1.);
    return;
  }
  float sun=sat(dot(uSun,d));
  float glow=pow(sun,10.);
  if(uDanger>.5) {
    // A torn low cloud layer masks the moon and the bright lower curtains.
    // The dark horizon is the same colour as the fog beyond the last pole.
    vec2 drift=vec2(-.0028,.0009)*uWeatherTime;
    float cloud=cloudField(cloudUV(d,.13)*vec2(.117,.163)+drift);
    float cover=smoothstep(.29,.66,cloud+.075*uStorm);
    vec3 sky=mix(horizon,uSky,1.-exp(-v*6.5));
    sky+=vec3(.026,.038,.052)*cover*smoothstep(.01,.34,v);
    sky+=northernLights(d)*(.24-.16*cover)*(1.-.29*uStorm);
    sky+=vec3(.022,.031,.056)*glow*(1.-.73*cover);
    gl_FragColor=vec4(sky*passAmbient,1.);
    return;
  }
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
  if(uTheme==4.) {
    cover*=.24*(1.-smoothstep(.073,.27,v));
    color=mix(horizon,uSky,1.-exp(-v*8.1))+light*glow*.072;
  }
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
  float radius=uTheme==4.?.024:mix(.032,.017,night)+bay*.006;
  float core=1.-smoothstep(radius-.0013,radius+.0013,angle);
  float gap=1.-cover*.93;
  if(night>.5) {
    if(uTheme==4.) color+=northernLights(d)*gap;
    vec2 sky=d.xz/(.38+d.y)*353.;
    float star=hash21(floor(sky));
    float point=1.-smoothstep(.0,.39,length(fract(sky)-.5));
    float scatter=uTheme==4.?smoothstep(.979,.999,star)*smoothstep(.1,.38,v)
                             :smoothstep(.996,.9997,star)*smoothstep(.17,.63,v);
    color+=point*scatter*.62*gap;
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
