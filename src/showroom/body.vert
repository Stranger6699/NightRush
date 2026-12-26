attribute vec4 surface;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;

void main() {
  vec4 p=modelMatrix*vec4(position,1.);
  vWorld=p.xyz;
  vLocal=position;
  vNormal=mat3(modelMatrix)*normal;
  vData=surface;
  // A separate range identifies the calipers in the assembled wheel.
  // They use the same finishes as the rest of the stationary car.
  if(surface.a>=32.) vData.a-=32.;
  vUV=uv;
  gl_Position=projectionMatrix*viewMatrix*p;
}
