// x is measured across the car, y up the curved windscreen from its lower
// edge. zw give the blade offset and inner reach from the spindle, in metres.
uniform vec4 uGlass;
uniform vec4 uSpindles[2];
uniform sampler2D uPane;
uniform vec3 uWipe;
vec4 onGlass(vec2 xy) {
  vec2 uv=xy/uGlass.xy+vec2(.5,0.);
  vec2 size=vec2(textureSize(uPane,0));
  return texture2D(uPane,(uv*(size-1.)+.5)/size);
}

float bladeAngle(float angle, bool passenger) {
  return passenger ? angle*.78 : angle;
}
