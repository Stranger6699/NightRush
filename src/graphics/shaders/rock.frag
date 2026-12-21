varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vStone;
varying float vSnow;
void main(){
  vec3 n=normalize(vNormal);
  vec3 eye=normalize(cameraPosition-vWorld);
  vec2 face=vStone.xz+vStone.y*vec2(.63,.81);
  vec3 grain=texture2D(uNoise,face*.63).rgb;
  float crag=texture2D(uNoise,face*.21+grain.rg*.058).r;
  float vein=1.-smoothstep(.005,.027,abs(crag-.38));
  float frost=smoothstep(.46,.89,vStone.y+.94*(crag-.5));
  vec3 stone=mix(vec3(.15,.135,.18),vec3(.53,.45,.38),crag);
  stone+=vec3(.28,.21,.14)*vein;
  vec3 base=mix(stone,vec3(.7,.87,.98),frost);
  vec2 front=uHeadlights.xy-uHeadlights.zw*uBeamMount.z;
  float road=(uBeamPlane.w-dot(front,uBeamPlane.xz))/max(.8,uBeamPlane.y);
  vec3 toLamp=vec3(front.x,road+uBeamMount.y,front.y)-vWorld;
  float beam=auroraBeam(vWorld);
  float rake=sat(dot(normalize(toLamp),n));
  float rim=pow(1.-sat(dot(eye,n)),2.);
  vec3 light=vec3(.21,.276,.397)*(.91+.62*n.y);
  light+=vec3(.81,.93,1.)*beam*(.32+.87*rake);
  vec3 color=base*light*(.42+grain.g*.69+grain.b*.34);
  color+=vec3(.31,.43,.58)*rim*(.4+.22*beam);
  if(vSnow>.5) color=vec3(.52,.71,.96)*(.13+.13*sat(n.y)+.17*crag+.34*beam);
  gl_FragColor=vec4(fogged(color,vWorld),1.);
}
