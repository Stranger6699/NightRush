varying vec2 vUv;
varying vec4 vLight;
varying float vSweep;

void main() {
  float edge=min(min(vUv.x,vUv.y),1.-vUv.x-vUv.y);
  float stroke=1.-smoothstep(.0,.064+min(.11,fwidth(edge)),edge);
  float facets=gl_FrontFacing?.57:.34;
  float flash=1.-smoothstep(.0,.15,abs(vUv.y+.36*vUv.x-vSweep));
  vec3 colour=vLight.rgb*(facets+stroke*.7)+vec3(.32,.44,.54)*(stroke*.44+flash*.68);
  gl_FragColor=vec4(colour*vLight.a,vLight.a*.71);
}
