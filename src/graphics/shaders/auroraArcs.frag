varying vec2 vUV;
varying float vGlow;
void main() {
  float d=abs(vUV.y);
  float core=1.-smoothstep(.035,.34,d);
  float halo=exp(-4.8*d*d);
  vec3 c=vec3(.97,1.33,1.61)*core+vec3(.11,.39,1.12)*halo;
  if(vGlow<0.) c=(vec3(1.89,.82,.23)*halo+vec3(.5,.59,.66)*core)*vUV.x;
  gl_FragColor=vec4(c*abs(vGlow),0.);
}
