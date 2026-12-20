varying vec3 vLocal;
varying vec2 vFloor;
uniform vec4 uAxles;
uniform vec3 uGlow;

void main() {
  float r = length(vLocal.xz);
  float aa = max(.001, fwidth(r) * .65);
  float light = .5 + .5 * dot(vLocal.xz, vec2(-.6, .8));
  vec3 metal = mix(vec3(.145, .19, .275), vec3(.32, .395, .49), light);
  if (vLocal.y < -.0001) {
    float band = smoothstep(-.16, -.04, vLocal.y);
    gl_FragColor = vec4(metal * (.26 + band*.39), 1.);
    return;
  }

  // Contact follows the actual tyre or lift-pod positions in metres.
  vec2 offset = vec2(abs(abs(vFloor.x) - uAxles.x),
                     min(abs(vFloor.y - uAxles.z), abs(vFloor.y - uAxles.w)));
  vec2 edge = max(abs(vFloor) - vec2(uAxles.x*.95, (uAxles.w-uAxles.z)*.62), vec2(0.));
  float shade = exp(-dot(edge, edge) * 4.5);
  vec3 color = metal * (1. - .78*shade);
  if (uAxles.y > 0.) {
    vec2 patchSize = offset / vec2(uAxles.y*1.33, .235);
    float contact = exp(-dot(patchSize, patchSize));
    color += uGlow * .118 * shade;
    color *= 1. - .94*contact;
  } else {
    color += uGlow * .64 * exp(-dot(offset, offset)*9.);
  }
  float trim = 1. - smoothstep(.005-aa, .005+aa, abs(r-.952));
  color += vec3(.18, .39, .5) * trim;
  color += vec3(.14, .16, .19) * smoothstep(.987, 1., r);
  gl_FragColor = vec4(color, 1.);
}
