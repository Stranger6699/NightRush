varying vec3 vWorld;
varying vec3 vLocal;
uniform sampler2D uSea;
uniform mat4 uSeaVP;
uniform float uSeaActive;
uniform sampler2D uFoam;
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
  float seconds=uWeatherTime;
  // Two independently travelling wave trains break up the solar reflection.
  vec2 p=mat2(.91,-.415,.415,.91)*q;
  vec2 swellUV=p*vec2(.0024,.0061)+vec2(.00068,.0018)*seconds;
  vec2 swell=texture2D(uNoise,swellUV).rg-.5;
  vec2 chopUV=p*vec2(.014,.057)+swell*.053-vec2(.003,.012)*seconds;
  vec2 chop=texture2D(uNoise,chopUV).rg-.5;
  vec2 ripples=texture2D(uNoise,p*vec2(.036,.167)+chop*.11+seconds*.007).rg-.5;
  // The crests are short across the wind and much longer along it. Rotate
  // their slopes back to world axes for the Fresnel lobe and the sun path.
  vec2 slope=swell*.29+chop*vec2(.21,.39)+ripples*.197;
  vec2 curl=texture2D(uNoise,p*.0079+swell*.081+seconds*vec2(.004,.001)).rg-.5;
  vec2 gust=texture2D(uNoise,p*vec2(.005,.034)+curl*.19-seconds*vec2(.002,.017)).rg-.5;
  float mainWave=swellWave(dot(q,vec2(.268,.472))-2.31*seconds+5.13*swell.y+8.31*curl.x);
  float crossWave=swellWave(dot(q,vec2(-.341,.815))-2.94*seconds+7.62*swell.x+5.04*curl.y);
  slope+=vec2(.015,.038)*mainWave+vec2(-.017,.031)*crossWave;
  slope+=vec2(gust.x*.21,gust.y*.31+gust.x*.11);
  vec2 gradient=mat2(.91,.415,-.415,.91)*slope;
  vec3 n=normalize(vec3(gradient.x,1.,gradient.y));
  vec3 r=reflect(ray,n);
  vec3 sky=mix(horizonLight(r),uSky,smoothstep(.02,.75,r.y));
  float facing=sat(-dot(ray,n));
  float fresnel=.1+.82*pow(1.-facing,3.7);
  vec3 sea=mix(vec3(.039,.084,.157),vec3(.139,.25,.307),sat(.52+swell.x*1.65+chop.x*.48));
  if(uSeaActive>.5) {
    vec4 project=uSeaVP*vec4(vWorld,1.);
    vec2 uv=project.xy/project.w*.5+.5;
    float range=1.-smoothstep(170.,540.,length(vWorld-cameraPosition));
    vec2 d=vec2(dot(gradient,vec2(ray.z,-ray.x)),dot(gradient,ray.xz));
    vec2 st=uv+d*vec2(.034,.103)*(.52+.88*range);
    vec2 border=min(st,1.-st);
    float mask=smoothstep(.0,.038,min(border.x,border.y));
    vec2 tap=vec2(.36,1.09)/vec2(textureSize(uSea,0));
    vec3 reflection=texture2D(uSea,st).rgb*.53;
    reflection+=texture2D(uSea,st+tap).rgb*.235;
    reflection+=texture2D(uSea,st-tap).rgb*.235;
    sky=mix(sky,reflection,mask*(.67+.33*range));
  }
  float shadow=sunVisibility(vWorld);
  vec3 color=mix(sea,sky*.83,fresnel);
  float spec=sat(dot(r,uSun));
  float glint=pow(spec,486.)+.38*pow(spec,69.);
  color*=.79+.21*shadow;
  float crests=smoothstep(.62,.79,.5+chop.x*.61+swell.x*.83+ripples.y*.59);
  color+=vec3(.18,.198,.235)*crests*(.24+.76*shadow);
  color+=vec3(1.62,.835,.319)*glint*shadow;
  vec2 uv=(q+uFoamBounds.xy)*uFoamBounds.z;
  vec2 rim=min(uv,1.-uv);
  float line=texture2D(uFoam,uv).r*smoothstep(.0,.01,min(rim.x,rim.y));
  float distanceToShore=(1.-line)*uFoamBounds.w;
  float surf=distanceToShore+2.3*chop.x+1.77*ripples.x+.39*crossWave+2.88*gust.x;
  float roll=swellWave(surf*2.72+seconds*2.2+1.7*mainWave);
  float foam=1.-smoothstep(.34,1.92,surf+.59*roll);
  foam+=.54*(1.-smoothstep(1.7,5.8,surf))*smoothstep(.37,.96,roll);
  color*=1.-.29*line*line;
  color=mix(color,vec3(.68,.633,.615),sat(foam)*(.49+.28*shadow+.67*ripples.y));
  return color;
}

void main(){
  // The foam atlas and the wind directions live in harbour coordinates.
  vec3 ray=normalize(vWorld-cameraPosition)*uCityFrame;
  vec3 color=uTheme==1.?bayWater(vLocal.xz,ray):undercast(vLocal.xz,ray);
  gl_FragColor=vec4(fogged(color,vWorld),1.);
}
