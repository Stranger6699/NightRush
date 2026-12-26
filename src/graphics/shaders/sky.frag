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

// The red and green channels store two different upper hemispheres.
// Align both solar peaks with the light vector, with horizon and pole fixed.
uniform sampler2D uClouds;
vec3 cloudDome(vec2 uv) {
  // Use wrapped longitude differentials so the edge of the panorama
  // doesn't sample a blurred mip level in reflections.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=floor(dx.x+.5);
  dy.x-=floor(dy.x+.5);
  return textureGrad(uClouds,uv,dx,dy).rgb;
}

vec3 morningClouds(vec3 d,vec3 horizon,float bay,vec2 drift) {
  vec2 sun=normalize(uSun.xz);
  float heading=atan(d.z*sun.x-d.x*sun.y,dot(d.xz,sun)+.000001)/(2.*PI);
  float altitude=asin(clamp(d.y,0.,1.))*(2./PI);
  float flatten=smoothstep(.1,1.,altitude);
  vec2 pitch=altitude*mix(vec2(.0705,.135)/asin(uSun.y),vec2(1.),flatten);
  vec3 high=cloudDome(vec2(.6011+heading,pitch.x));
  float low=cloudDome(vec2(.7009+heading,pitch.y)).g;
  float light=mix(high.r,low,mix(.67,.49,bay));
  float facing=sat(dot(d,uSun));
  float forward=sq(sq(facing));
  float rise=smoothstep(.02,.51,d.y);
  float sunset=exp(-sq((d.y-.09)*6.7));
  float distanceToSun=length(d-uSun);
  // An amber break low in the harbour clouds and soft peach-grey
  // scattering above the elevated roadway.
  vec3 deep=mix(vec3(.431,.432,.577),vec3(.157,.136,.19),bay);
  vec3 bright=mix(vec3(.973,.807,.832),vec3(.872,.537,.442),bay);
  float value=smoothstep(.367,.782,light);
  float bank=exp(-sq((d.y-.26)*5.))*bay;
  value*=1.-bank*.216;
  vec3 cloud=mix(deep,bright,value);
  cloud+=mix(vec3(.061,.049,.057),vec3(.044,.052,.073),bay)*forward;
  cloud+=mix(vec3(.073,.078,.072),vec3(.191,.086,.019),bay)*sunset*forward;
  cloud+=(high.b-.5)*vec3(.167,-.071,-.305);
  cloud+=vec3(.178,.167,.142)*(low-high.r);
  // A slowly moving translucent high layer avoids drifting the fixed sun
  // out of the sea's specular path or moving tower shadows while racing.
  vec2 wisps=cloudUV(d,.167)*vec2(.086,.237)+drift;
  float cirrus=texture2D(uNoise,wisps).r;
  cloud=mix(cloud,uSky,rise*(.12+.43*cirrus));
  // A thin layer of warm aerial perspective remains below the cloud base,
  // including on the side of the bay away from the setting sun.
  cloud=mix(horizon,cloud,smoothstep(.0,.051+.164*bay*(1.-.66*forward),d.y));
  cloud+=vec3(.189,.094,.038)*bay*sunset*pow(facing,9.);
  float radius=mix(.012,.013,bay);
  float disc=1.-smoothstep(radius-.0011,radius+.0011,distanceToSun);
  vec3 core=mix(vec3(1.,.831,.669),vec3(1.,.649,.29),bay);
  cloud+=core*(disc*1.33+.38*exp(-distanceToSun*19.));
  return cloud;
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
  float light=.34+.57*fine+1.08*smoothstep(.37,.86,rays);
  float fade=.36+.64*smoothstep(-.98,.95,sin(7.*bearing.x+2.*bearing.y+.45*t));
  float base=smoothstep(-.041,.017,h)*exp(-max(0.,h)*10.6);
  float core=exp(-abs(h+.001)*45.);
  vec3 tint=mix(vec3(.177,.808,.375),vec3(.058,.338,.36),smoothstep(.015,.18,h));
  vec3 glow=tint*(.61*base+.154*core)*light*fade;
  float upper=h-.11+.077*sin(dot(bearing,vec2(5.2,-1.8))-t*.37);
  float behind=smoothstep(-.069,.017,upper)*exp(-max(0.,upper)*8.1);
  float shafts=texture2D(uNoise,arc*1.662+vec2(.15,t*.018)).g;
  glow+=mix(vec3(.045,.35,.224),vec3(.125,.103,.297),smoothstep(.01,.19,upper))*behind*(.16+1.14*shafts);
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
  float bay=float(uTheme==1.);
  vec3 horizon=horizonLight(d);
  if(d.y<0.) {
    vec3 ground=mix(horizon,uSky*.44,smoothstep(.0,.38,-d.y));
    if(uGravity.y>-.999) {
      if(uTheme!=1. && uTheme!=3.) ground=lowerCity(d,ground);
      else {
        // The mirrors can see past the finite sea and cloud meshes. Fade
        // into the same bay or dawn colours instead of the night traffic.
        vec3 below=mix(vec3(.58,.566,.67),vec3(.073,.134,.228),bay);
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
  vec2 wind=vec2(.00036,.00015)*uWeatherTime;
  if(uTheme==1. || uTheme==3.) {
    gl_FragColor=vec4(morningClouds(d,horizon,bay,wind),1.);
    return;
  }
  bool pass=uTheme==4.;
  vec3 light=vec3(.64,.792,1.);
  vec3 color=mix(horizon,uSky,1.-exp(-v*(pass?7.6:5.1)))+light*glow*.046;
  vec2 p=cloudUV(d,.125)*vec2(.157,.225)+wind+vec2(.123,.203);
  float field=cloudField(p);
  float cover=smoothstep(uTheme==0.?.37:.46,.631,field)*smoothstep(.011,.14,v);
  if(pass) cover*=.23*(1.-smoothstep(.077,.26,v));
  vec3 cloud=mix(horizon,uSky*.95,smoothstep(.03,.41,v));
  cloud+=light*(.064+glow*.133)*sat(1.31-1.09*field);
  color=mix(color,cloud,cover);
  float gap=1.-cover*.91;
  if(pass) color+=northernLights(d)*gap;
  // Project onto a smooth azimuthal chart and attenuate the faint stars
  // before they fall below one pixel in the mirrors.
  vec2 sky=d.xz/(.62+d.y)*254.;
  float star=hash21(floor(sky));
  float footprint=max(.002,max(fwidth(sky.x),fwidth(sky.y)));
  float point=1.-smoothstep(.026,.27+min(.25,footprint*.31),length(fract(sky)-.5));
  float scatter=pass?smoothstep(.977,.999,star)*smoothstep(.079,.38,v)
                    :smoothstep(.997,.9997,star)*smoothstep(.23,.65,v);
  color+=point*scatter*.66*gap*(1.-smoothstep(.51,1.75,footprint));
  float angle=length(d-uSun);
  float radius=pass?.015:.012;
  float core=1.-smoothstep(radius-.0013,radius+.0013,angle);
  vec2 disc=(d.xy-uSun.xy)/radius;
  float maria=smoothstep(.304,.65,texture2D(uNoise,.31*disc).r);
  color+=(vec3(.84,.916,1.)*core*(.64+.32*maria)+light*.101*exp(-angle*16.))*gap;
  color+=light*exp(-max(0.,angle-radius)*55.)*.152*gap;
  gl_FragColor=vec4(color,1.);
}
