attribute vec4 aStart;
attribute vec4 aEnd;
varying vec2 vUV;
varying float vGlow;
void main() {
  vec3 a=(viewMatrix*vec4(aStart.xyz,1.)).xyz;
  vec3 b=(viewMatrix*vec4(aEnd.xyz,1.)).xyz;
  vec2 dir=a.xy*b.z-b.xy*a.z;
  dir*=inversesqrt(max(.000001,dot(dir,dir)));
  vec3 p=mix(a,b,position.x);
  float width=aStart.w*(1.+min(1.52,max(.0,-p.z)*.013));
  p.xy+=width*vec2(dir.y,-dir.x)*position.y;
  vUV=position.xy;
  vGlow=aEnd.w;
  gl_Position=projectionMatrix*vec4(p,1.);
}
