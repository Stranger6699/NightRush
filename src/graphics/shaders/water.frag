varying vec3 vWorld;
void main(){
  vec2 q=vWorld.xz;
  vec3 dir=normalize(cameraPosition-vWorld);
  vec4 n=texture2D(uNoise,q*.00084+vec2(.0022,.0013)*uTime);
  vec4 m=texture2D(uNoise,q*.0072-vec2(.008,.0)*uTime);
  vec4 t=texture2D(uNoise,q*vec2(.003,.083)+uTime*.0033);
  vec3 color;
  if(uTheme==1.) {
    vec3 normal=normalize(vec3((n.g-.5)*.28+(m.g-.5)*.26,1.,(n.r-.5)*.29+(m.a-.5)*.16+(t.r-.5)*.24));
    vec3 r=reflect(-dir,normal);
    float d=sat(dot(uSun,r));
    color=mix(vec3(.069,.105,.24),vec3(.42,.25,.39),n.r+.22*(t.r-.5));
    color+=vec3(1.4,.72,.19)*(pow(d,188.)+.33*pow(d,37.))*(m.a+.72);
  } else {
    color=mix(vec3(.194,.177,.339),vec3(.83,.64,.85),smoothstep(.31,.75,n.r+.27*(m.r-.31)));
  }
  gl_FragColor=vec4(fogged(color,vWorld),1.);
}
