varying vec3 vWorld;
varying vec2 vFlow;
varying float vCover;
void main() {
  vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  vec3 snow=texture2D(uNoise,vFlow*.019).rgb;
  float blocks=texture2D(uNoise,vFlow*.073+snow.rg*.103).g;
  float lit=min(1.16,auroraBeam(vWorld));
  float light=.081+.107*sat(n.y)+.093*sat(dot(n,vec3(.4,.53,.66)));
  light*=.41+.78*snow.r+.34*blocks;
  vec3 color=vec3(.51,.72,.96)*light+vec3(.31,.37,.43)*lit*(.61+.74*blocks);
  vec2 q=vWorld.xz-uHeadlights.xy;
  vec2 local=vec2(abs(dot(q,vec2(uHeadlights.w,-uHeadlights.z))),dot(q,uHeadlights.zw));
  vec2 contact=max(abs(local)-vec2(.82,1.94),vec2(0.));
  color*=1.-.76*exp(-dot(contact,contact)*1.58);
  vec2 rear=local-vec2(.73,-2.56);
  color+=vec3(.26,.01,.019)*exp(-dot(rear,rear));
  float cover=sat(vCover+vCover*(1.-vCover)*(blocks-.5)*3.);
  if(cover<.025) discard;
  gl_FragColor=vec4(fogged(color,vWorld),cover);
}
