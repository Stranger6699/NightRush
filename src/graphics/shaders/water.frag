varying vec3 vWorld;
varying vec3 vLocal;
uniform sampler2D uSea;
uniform mat4 uSeaVP;
uniform float uSeaActive;
uniform sampler2D uFoam;
uniform sampler2D uSwell;
uniform vec4 uFoamBounds;

// A low layer of morning cloud seen through the gaps between viaducts.
vec3 undercast(vec2 q,vec3 ray) {
  vec2 drift=uWeatherTime*vec2(.00038,.00016);
  vec2 p=q*.0018+drift;
  float bank=texture2D(uNoise,p).r;
  float detail=texture2D(uNoise,p*3.72+drift).r;
  float edge=texture2D(uNoise,p+uSun.xz*.014).r;
  float bright=smoothstep(.34,.63,bank+.35*(detail-.5)+.4*(bank-edge));
  return mix(vec3(.41,.394,.654),mix(horizonLight(ray),vec3(.94,.76,.825),.62),bright);
}

float swellWave(float phase) {
  return sin(phase)*(1.-smoothstep(1.,3.1,fwidth(phase)));
}

vec3 bayWater(vec2 q,vec3 ray) {
  float t=uWeatherTime;
  float distanceToEye=length(vWorld-cameraPosition);
  float farWater=smoothstep(85.,410.,distanceToEye);
  // Each band propagates in its own direction, with faster phase speeds
  // for the long waves. Bend the short ripples over the larger crests.
  mat2 wind=mat2(.91,-.415,.415,.91);
  mat2 turn=mat2(.82,.572,-.572,.82);
  mat2 eddy=mat2(.589,-.808,.808,.589);
  vec2 p=wind*q;
  vec2 gust=texture2D(uNoise,p*.0039+vec2(.0008,.0023)*t).rg-.5;
  vec4 swell=texture2D(uSwell,p/58.7+vec2(.004,.054)*t+.17*gust).rgba-.5;
  vec4 chop=texture2D(uSwell,turn*(p/21.3)+vec2(-.012,.089)*t+.13*gust+.226).rgba-.5;
  vec2 local=p+vec2(.46,.68)*swell.z+vec2(.137,-.193)*chop.z;
  vec4 ripple=texture2D(uSwell,local/7.64+vec2(.007,.152)*t+.581,-.3).rgba-.5;
  vec4 fine=texture2D(uSwell,eddy*(local/2.91)+vec2(.023,.205)*t,-.25).rgba-.5;
  float exposure=sat(.59+1.81*gust.x+.64*swell.z);
  vec2 slope=.438*swell.xy+.364*(chop.xy*turn);
  slope+=(.247*ripple.xy+.208*(fine.xy*eddy))*(.78+.47*exposure);
  vec2 gradient=(slope*wind)*(1.+.57*swell.z+.37*chop.z);
  vec3 n=normalize(vec3(gradient.x,1.,gradient.y));
  vec3 r=reflect(ray,n);
  vec3 sky=mix(horizonLight(r),uSky,smoothstep(.02,.75,r.y));
  float facing=sat(-dot(ray,n));
  float fresnel=.081+.715*pow(1.-facing,4.45);
  float upwell=sat(.38+.87*swell.z+.59*chop.z+.42*ripple.w+.49*gust.x);
  vec3 sea=mix(vec3(.028,.064,.107),vec3(.131,.237,.302),upwell);
  if(uSeaActive>.5) {
    // Distort along and across the visible horizon in the harbour's own
    // frame. Fade at the reflection edge so a rolling deck never sees a
    // stretched copy of the last texel in the mirror.
    vec4 project=uSeaVP*vec4(vWorld,1.);
    vec2 uv=project.xy/project.w*.5+.5;
    vec2 d=vec2(dot(gradient,vec2(ray.z,-ray.x)),dot(gradient,ray.xz));
    vec2 st=uv+d*vec2(.099,.258)*(1.-.67*farWater);
    vec2 border=min(st,1.-st);
    float mask=smoothstep(.0,.038,min(border.x,border.y));
    vec2 tap=vec2(.22,1.28)/vec2(textureSize(uSea,0));
    vec3 reflection=texture2D(uSea,st).rgb*.62;
    reflection+=texture2D(uSea,st+tap).rgb*.19;
    reflection+=texture2D(uSea,st-tap).rgb*.19;
    sky=mix(sky,reflection,mask*(1.-.25*farWater));
  }
  vec3 displaced=vec3(gradient.x*3.42,.91*swell.z+.35*chop.z,gradient.y*3.42);
  float shadow=sunVisibility(vWorld+uCityFrame*displaced);
  vec3 color=mix(sea,sky*vec3(.72,.78,.84),fresnel)*(.88+.12*shadow);
  // A narrow copper path is broken into individual flashes by normals
  // facing halfway between sun and eye. Widen it for subpixel wavelets.
  vec3 bisector=normalize(uSun-ray);
  float spec=sat(dot(n,bisector));
  float highlight=pow(spec,mix(1124.,218.,farWater));
  float path=pow(spec,84.);
  float broad=pow(sat(dot(r,uSun)),45.);
  color+=vec3(1.,.523,.227)*(.162*broad+.47*path+1.75*highlight)*(.12+.88*shadow);
  float ridge=.32*swell.w+.39*chop.w+.61*ripple.w+.41*fine.w+.18*swell.z+.11*chop.z;
  float crest=smoothstep(.096,.354,ridge+.088*ripple.z)*(.54+.65*exposure);
  color+=vec3(.191,.211,.229)*crest*(.61+.39*shadow);
  color+=vec3(.665,.365,.188)*crest*broad*shadow;
  // Break the line of foam around each hull, pier and rock with the same
  // two wave fronts. Leave a darker band of sheltered water behind it.
  vec2 uv=(q+uFoamBounds.xy)*uFoamBounds.z;
  vec2 rim=min(uv,1.-uv);
  float line=texture2D(uFoam,uv).r*smoothstep(.0,.01,min(rim.x,rim.y));
  float coast=(1.-line)*uFoamBounds.w;
  float surf=coast-3.01*chop.z-2.32*ripple.z+1.31*gust.x-3.13*ridge;
  float roll=swellWave(surf*2.28+t*2.2+3.18*swell.z);
  float foam=1.-smoothstep(.29,2.31,surf+.76*roll);
  foam+=.56*(1.-smoothstep(1.77,6.22,surf))*smoothstep(.21,.96,roll+chop.x+fine.y);
  foam*=smoothstep(0.,.26,line);
  color*=1.-.33*line*line;
  color+=vec3(.025,.082,.088)*line;
  color=mix(color,vec3(.817,.799,.764),sat(foam)*sat(.54+.25*shadow+1.37*ripple.w+1.21*chop.y+1.3*fine.z));
  return color;
}

void main(){
  // The foam atlas and the wind directions live in harbour coordinates.
  vec3 ray=normalize(vWorld-cameraPosition)*uCityFrame;
  vec3 color=uTheme==1.?bayWater(vLocal.xz,ray):undercast(vLocal.xz,ray);
  color=fogged(color,vWorld);
  // Match the sky dome at the far clipping plane in high replay shots.
  if(uTheme==1. && uGravity.y<-.999) {
    vec3 horizon=mix(horizonLight(ray),uSky*.44,smoothstep(.0,.38,-ray.y));
    color=mix(color,horizon,smoothstep(1050.,1530.,length(vWorld-cameraPosition)));
  }
  gl_FragColor=vec4(color,1.);
}
