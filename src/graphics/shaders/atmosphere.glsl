uniform float uTime;
uniform float uTheme;
uniform float uStudio;
uniform float uReflection;
uniform float uTunnel;
uniform vec4 uPlane;
uniform vec3 uSky;
uniform vec3 uHorizon;
uniform vec3 uFog;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uSun;
uniform sampler2D uNoise;
const float PI=3.141592653589793;
float sat(float x) {return clamp(x,0.,1.);}
float sq(float x) {return x*x;}
float sunVisibility(vec3 world) {
  return 1.;
}
float hash21(vec2 q) {
  vec3 p=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
vec3 fogged(vec3 rgb, vec3 world) {
  vec3 delta=world-cameraPosition;
  float d=length(delta);
  float base=uTheme==0.?0.0043:uTheme==1.?0.00245:0.0033;
  float k=1.-exp(-pow(max(0.,d-6.)*mix(base,.00725,uStudio),1.37));
  vec3 haze=mix(uFog,uHorizon,.30*sat(d*.002));
  float sun=pow(sat(dot(normalize(delta),uSun)),7.);
  if (uStudio>.5){
    float key=pow(sat(dot(normalize(delta),normalize(vec3(.642,.082,-.758)))),36.);
    haze=mix(vec3(.164,.118,.36),vec3(.117,.51,.88),key);
    haze+=vec3(.31,.021,.16)*pow(sat(dot(normalize(delta),normalize(vec3(.84,.125,-.54)))),108.);
  }
  haze+=mix(vec3(.15,.18,.25),vec3(.169,.105,.044),float(uTheme==1.))*sun;
  haze*=mix(1.,.75,float(uTheme==1.));
  float f=mix(k,.92*(1.-exp(-.017*max(0.,d-18.))),uTunnel*.78);
  return mix(rgb,mix(haze,vec3(.09,.072,.118),uTunnel*.84),f);
}
