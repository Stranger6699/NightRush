attribute vec4 aOrigin;
attribute vec4 aChip;
attribute vec3 aFlight;
uniform float uTime;
uniform float uLow;
uniform float uDay;
uniform vec2 uDriver;
varying vec2 vUv;
varying vec4 vLight;
varying float vSweep;

mat2 turn(float angle) {
  float s=sin(angle),c=cos(angle);
  return mat2(c,s,-s,c);
}

void main() {
  float phase=aChip.x;
  float delta=abs(aChip.y-uDriver.x);
  bool gate=aChip.w>1.5;
  float horizon=gate?(aChip.w>2.5?70.:129.):mix(111.,74.,uLow);
  if(delta>=horizon || abs(aChip.z-uDriver.y)>.5 || (uLow>.5 && phase<49.)) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float fade=1.-smoothstep(horizon*.53,horizon,delta);
  if(gate) fade*=smoothstep(1.3,9.,delta);
  // The fold catches the light, lifts off and tumbles. Both ends of
  // the cycle are fully transparent, so the reset is never visible.
  float burst=gate && uTime>0.?1.-smoothstep(3.,24.,delta):0.;
  float life=fract(phase+uTime*(.52+.37*fract(phase*.23)));
  float free=smoothstep(.02,.97,life);
  fade*=smoothstep(0.,.13,life)*(1.-smoothstep(.63,1.,life));
  float spin=phase+free*(3.4+2.8*fract(phase*.14));
  vec3 p=position*aOrigin.w*(.6+.4*sin(3.14159*life));
  p.xy=turn(phase*3.5+free*(fract(phase)-.5)*7.)*p.xy;
  p.xz=turn(spin)*p.xz;
  p+=aOrigin.xyz+aFlight*(free*(1.+.54*burst)+.54*burst);
  p.y+=.37*sin(3.14159*life);
  float glint=pow(.5+.5*cos(phase+2.13*spin),5.);
  vec3 tone=mix(vec3(.073,.85,1.61),vec3(.75,.25,1.46),fract(phase*.39));
  vLight=vec4(tone*(.59+.59*glint+.18*uDay),fade*(.76+.18*glint));
  vSweep=.5+.78*sin(spin);
  vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
