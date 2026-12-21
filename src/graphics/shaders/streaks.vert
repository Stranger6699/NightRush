// A seed describes a lane on the perimeter of the viewport. New streaks
// enter further down that lane as the car travels, without a screen texture.
attribute vec4 aSeed;
uniform float uTravel;
uniform float uBoost;
uniform vec3 uBoostTint;
uniform float uIgnition;
uniform float uSpeed;
uniform vec2 uPixel;
uniform vec2 uFocus;
varying vec2 vRay;
varying vec4 vColor;

void main(){
  float phase=uTravel*(.018+.019*aSeed.z)+aSeed.w;
  float age=fract(phase);
  float cycle=mod(floor(phase),137.);
  float seed=fract(aSeed.y*17.7+cycle*.3761);
  float side=sign(aSeed.x);
  float offset=fract(aSeed.y+cycle*.61941);
  vec2 edge=vec2(.5+.5*side,offset);
  bool top=abs(aSeed.x)>.79;
  if(top) edge=vec2(offset,.5+.5*side);
  vec2 ray=edge-uFocus;
  float speed=smoothstep(.37,1.,uSpeed);
  float burst=uBoost+.79*uIgnition;
  float length=(.052+.137*seed)*(.43+.56*speed+.74*burst);
  float depth=.51+.15*aSeed.w-.11*uIgnition+age*(.43+.26*age);
  float t=depth+position.x*length;
  vec2 axis=normalize(ray/uPixel);
  float size=(1.7+2.9*seed*seed+.81*burst)*max(.75,1./(900.*max(uPixel.x,uPixel.y)));
  vec2 uv=uFocus+t*ray+vec2(axis.y,-axis.x)*position.y*size*uPixel;
  float fade=smoothstep(.0,.29,age)*(1.-smoothstep(.74,1.,age));
  float gain=(.128*speed+.328*burst)*(.24+.76*seed*seed)*fade;
  if(top) gain*=.57*smoothstep(.04,.29,abs(edge.x-.5));
  vec3 tint=mix(uBoostTint,vec3(.84,.91,1.),.11+.39*seed);
  vColor=vec4(mix(vec3(.77,.87,1.),tint,uBoost),gain);
  vRay=position.xy;
  gl_Position=vec4(uv*2.-1.,0.,1.);
}
