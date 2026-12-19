// One seed per bead. The phase is tied to travel rather than the frame counter.
uniform float uTravel;
uniform float uStrength;
uniform float uSpeed;
uniform vec2 uRainAxis;
uniform float uCockpit;
uniform mat4 uGlassToClip;
uniform vec2 uPixel;
varying vec2 vDrift;
varying float vOpacity;
varying float vSize;

float swept(vec2 xy, bool passenger) {
  vec4 spindle=uSpindles[passenger?1:0];
  vec2 v=xy-spindle.xy;
  float angle=spindle.z+bladeAngle(uWipe.y,passenger);
  float r=length(v);
  float side=v.y*cos(angle)+v.x*sin(angle);
  float rest=v.y*cos(spindle.z)+v.x*sin(spindle.z);
  float inner=length(uGlass.zw);
  return smoothstep(inner-.01,inner+.01,r)*(1.-smoothstep(spindle.w-.01,spindle.w+.01,r))
    *smoothstep(uGlass.z-.01,uGlass.z+.01,rest)*(1.-smoothstep(uGlass.z-.01,uGlass.z+.01,side));
}

void main() {
  float seed = position.z;
  float phase = fract(seed * 73. + uTravel * (.003 + .007 * seed));
  float life = smoothstep(0., .12, phase) * (1. - smoothstep(.83, 1., phase));
  float side = sign(position.x);
  float path = phase * phase * (.46 + .54 * seed);
  vec2 uv = vec2(.5 + .5 * position.x, position.y);
  vec2 airflow=vec2(side*.21,.19*position.y-.095+uCockpit*.054);
  bool tilted=dot(uRainAxis,uRainAxis)>.001;
  // A bead travels a bounded distance over its lifetime. Scale the wind
  // separately so the gravity component stays legible even at full speed.
  vec2 travel=tilted ? airflow*.39+uRainAxis*vec2(.17,.24) : airflow;
  uv+=path*travel;
  float edge = max(abs(uv.x - .5), abs(uv.y - .5));
  float mask = smoothstep(.255, .414, edge);
  float scale = 1.;
  vDrift = vec2(side * .94, position.y * .46 - .23 + uCockpit * .27) * uSpeed;
  if(tilted) vDrift=vDrift*.34+uRainAxis*.81;
  if (uCockpit > .5) {
    vec2 xy=(uv-vec2(.5,0.))*uGlass.xy;
    vec4 pane=onGlass(xy);
    mask*=pane.w*(1.-smoothstep(.46,.5,edge));
    if(uWipe.z>0.) mask*=1.-uWipe.z*max(swept(xy,false),swept(xy,true));
    gl_Position=uGlassToClip*vec4(pane.xyz,1.);
    // Project the whole up vector. Its vertical component vanishes on
    // the wall and changes sign on the ceiling.
    vec2 up=uGlassToClip[1].xy*vec2(uPixel.y/uPixel.x,1.);
    scale=length(up)*.39/max(.35,gl_Position.w);
    up=normalize(up);
    vDrift=mat2(up.y,-up.x,up.x,up.y)*vDrift;
  } else gl_Position=vec4(uv*2.-1.,0.,1.);
  vSize = .19 + .75 * pow(fract(seed * 37.), 2.65);
  vOpacity = uStrength * mask * life * (.51 + .30 * seed);
  gl_PointSize = min(52., max(5., vSize * .036 * scale / max(uPixel.x, uPixel.y)));
}
