uniform float uTime;
uniform float uWeatherTime;
uniform float uTheme;
uniform float uStudio;
uniform float uReflection;
uniform float uTunnel;
uniform mat3 uCityFrame;
uniform vec3 uCityShift;
uniform vec3 uGravity;
uniform float uBlackout;
uniform float uDanger;
uniform float uStorm;
uniform vec4 uMouth;
uniform vec4 uPlane;
uniform vec3 uSky;
uniform vec3 uHorizon;
uniform vec3 uFog;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uSun;
uniform vec3 uSceneSun;
uniform highp sampler2DShadow uSunDepth;
uniform mat4 uSunVP;
uniform vec2 uSunTexel;
uniform sampler2D uNoise;
const float PI=3.141592653589793;
// Ambient light remaining on Aurora Pass during a power cut. Apply only to
// the unlit terms, never to the headlamps, emergency guidance or discharges.
const float passAmbient=.53;
float sat(float x) {return clamp(x,0.,1.);}
float sq(float x) {return x*x;}
float sunVisibility(vec3 world) {
  // Static shadows are valid only while the city and road share a frame.
  if(uSunTexel.x==0. || uGravity.y>-.81) return 1.;
  vec3 p=(uSunVP*vec4(world,1.)).xyz*.5+.5;
  vec2 edge=min(p.xy,1.-p.xy);
  float coverage=smoothstep(.0,.045,min(edge.x,edge.y))*smoothstep(.81,.999,-uGravity.y);
  if(coverage<=0.) return 1.;
  p.z-=.000071;
  // Each hardware comparison covers a two-by-two footprint. A second
  // diagonal pair softens the long penumbra at low solar elevations.
  vec2 d=uSunTexel*vec2(.53,.44);
  float visibility=texture(uSunDepth,p+vec3( d.x, d.y,0.))
                  +texture(uSunDepth,p+vec3(-d.x, d.y,0.))
                  +texture(uSunDepth,p+vec3( d.x,-d.y,0.))
                  +texture(uSunDepth,p+vec3(-d.x,-d.y,0.));
  return mix(1.,.25*visibility,coverage);
}
float hash21(vec2 q) {
  vec3 p=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
// The ocean, sky and mist meet at the same horizon. Warm forward scattering
// is confined to the sunward horizon instead of tinting every street orange.
vec3 horizonLight(vec3 ray) {
  if(uDanger>.5) return mix(uFog,uHorizon,.59)+uStorm*vec3(.007,.012,.019);
  float sun=pow(sat(dot(ray,uSun)),8.);
  if(uTheme==1.) return vec3(.551,.326,.373)+vec3(.232,.157,.039)*sun;
  if(uTheme==3.) return vec3(.475,.411,.647)+vec3(.262,.133,.012)*sun;
  return mix(uFog,uHorizon,.33)+vec3(.073,.115,.167)*sun;
}
vec3 fogged(vec3 rgb, vec3 world) {
  vec3 delta=world-cameraPosition;
  float d=length(delta);
  vec3 ray=delta/max(.001,d);
  vec3 city=world;
  if(uGravity.y> -1.) {
    ray=ray*uCityFrame;
    if(uTheme!=0.) city=(world-uCityShift)*uCityFrame;
  }
  float density=uTheme==0.?.00465:uTheme==1.?.00275:uTheme==2.?.0039:.00324;
  if(uTheme==4.) density=.00148;
  if(uDanger>.5) density=.0076+.0074*uStorm;
  float lift=smoothstep(9.,153.,city.y);
  float depth=max(0.,d-5.)*mix(density*(1.-.19*lift),.00725,uStudio);
  float f=1.-exp(-pow(depth,1.3));
  vec3 haze=mix(uFog*.78,horizonLight(ray),.28+.72*smoothstep(30.,450.,d));
  haze=mix(haze,uSky,.41*lift*smoothstep(.09,.64,ray.y));
  if(uStudio>.5) {
    float key=pow(sat(dot(ray,normalize(vec3(.642,.082,-.758)))),36.);
    haze=mix(vec3(.164,.118,.36),vec3(.117,.51,.88),key);
    haze+=vec3(.31,.021,.16)*pow(sat(dot(ray,normalize(vec3(.84,.125,-.54)))),108.);
    haze+=vec3(.15,.18,.25)*pow(sat(dot(ray,uSun)),7.);
  }
  if(uTheme==3. && city.y<0.) {
    // Inversion layer between the viaduct and the lower city. Buildings
    // disappear progressively into the cloud cover before meeting the deck.
    float bank=textureLod(uNoise,city.xz*.0018+uWeatherTime*vec2(.00038,.00016),1.).r;
    float cover=smoothstep(8.,51.,-city.y+(bank-.5)*42.)*smoothstep(.0,56.,d);
    rgb=mix(rgb,mix(vec3(.44,.43,.69),horizonLight(ray),.74),cover*.93);
  }
  // The haze in the bore ends at the lintel. A building beyond the
  // portal is already in daylight while the eye adapts inside the tunnel.
  float openAir=uMouth.w*smoothstep(-5.,9.,dot(uMouth.xy,world.xz)+uMouth.z);
  float inside=uTunnel*(1.-openAir);
  f=mix(f,.95*(1.-exp(-.016*max(0.,d-17.))),inside*.85);
  if(uDanger>.5) haze*=passAmbient;
  vec3 tunnelHaze=uDanger>.5?vec3(.013,.022,.042)*passAmbient:vec3(.083,.067,.108);
  return mix(rgb,mix(haze,tunnelHaze,inside*.88),f);
}
