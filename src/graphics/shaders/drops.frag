uniform sampler2D uScreen;
uniform float uCockpit;
uniform vec2 uPixel;
varying vec2 vDrift;
varying float vOpacity;
varying float vSize;

void main() {
  vec2 q = (gl_PointCoord - .5) * vec2(2., -2.);
  // Surface tension rounds the leading edge and pinches the trailing edge.
  float drift = dot(vDrift, q);
  vec2 p = (q - vDrift * (.09 + .31 * drift)) * (1. - .28 * drift);
  float r = length(p);
  float mask = 1. - smoothstep(.53, .69, r);
  if (vOpacity * mask < .002) discard;
  vec2 uv = gl_FragCoord.xy * uPixel;
  if (uCockpit > .5 && texture2D(uScreen,uv).a < .85) discard;
  vec2 bend = p * (.022 + .043 * vSize) * vec2(uPixel.x / uPixel.y, 1.);
  vec3 refracted = texture2D(uScreen, uv - bend).rgb;
  float rim = smoothstep(.33, .61, r);
  float glint = 1. - smoothstep(.01, .25, length(p - vec2(-.18, .32)));
  float caustic = rim * max(0., -p.y + .16*p.x);
  vec3 color = refracted * (1.02 - rim * .56) + vec3(.72, .90, 1.) * (glint * 1.04 + caustic * .96);
  gl_FragColor = vec4(color, mask * vOpacity);
}
