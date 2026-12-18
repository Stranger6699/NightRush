attribute vec4 surface;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.);
  vLocal = position;
  vWorld = p.xyz;
  vNormal = mat3(modelMatrix) * normal;
  vData = surface;
  vUV = uv;
  gl_Position = projectionMatrix * viewMatrix * p;
}
