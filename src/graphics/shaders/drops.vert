// One seed per bead. The phase is tied to travel rather than the frame counter.
uniform float uTravel;
uniform float uStrength;
uniform float uSpeed;
uniform float uCockpit;
uniform vec4 uWipe;
uniform vec4 uMount;
uniform vec2 uPixel;
varying vec2 vDrift;
varying float vOpacity;
varying float vSize;

float swept(vec2 uv, float pivot) {
  // Test the bead centre once per vertex, in the same projection as the
  // blades. The mirror, side window and unswept corners stay untouched.
  vec2 v=vec2((uv.x-pivot)*1.7777778,(uv.y+uMount.z+uWipe.w-1.)/uMount.w);
  float r=length(v);
  float side=v.y*cos(uWipe.y)-v.x*sin(uWipe.y);
  return smoothstep(.057,.086,r)*(1.-smoothstep(.431,.46,r))
    *smoothstep(.005,.024,v.y)*(1.-smoothstep(.022,.048,side));
}

void main() {
  float seed = position.z;
  float phase = fract(seed * 73. + uTravel * (.003 + .007 * seed));
  float life = smoothstep(0., .12, phase) * (1. - smoothstep(.83, 1., phase));
  float side = sign(position.x);
  float path = phase * phase * (.46 + .54 * seed);
  vec2 uv = vec2(.5 + .5 * position.x, position.y);
  uv.x += side * path * .21;
  uv.y += path * (.19 * position.y - .095 + uCockpit * .054);
  float edge = max(abs(uv.x - .5), abs(uv.y - .5));
  float mask = smoothstep(.255, .414, edge);
  if (uCockpit > .5) {
    // The driver's left window also catches droplets. The cabin silhouettes
    // in the scene alpha trim the glass exactly, including head motion.
    uv = vec2(.5, .728) + (uv - .5) * vec2(.997, .517);
    mask *= 1. - smoothstep(.46, .491, edge);
    if(uWipe.z>0.) mask*=1.-uWipe.z*max(swept(uv,uMount.x),swept(uv,uMount.y));
  }
  vSize = .19 + .75 * pow(fract(seed * 37.), 2.65);
  vOpacity = uStrength * mask * life * (.51 + .30 * seed);
  vDrift = vec2(side * .94, position.y * .46 - .23 + uCockpit * .27) * uSpeed;
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
  gl_PointSize = min(52., max(5., vSize * .036 / max(uPixel.x, uPixel.y)));
}
