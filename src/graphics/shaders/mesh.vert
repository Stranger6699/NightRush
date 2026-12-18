attribute vec4 surface;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
#ifdef CAR
uniform vec2 uDamage;
#endif
void main() {
  vec3 local = position;
  vec3 n = normal;
#ifdef CAR
  // Body and wheel geometry are shared by every copy of this model. Only
  // deform the affected door, in local space, including its reflection normal.
  float damage = position.x < 0. ? uDamage.x : uDamage.y;
  if (damage >= .55 && abs(position.x) > .82 && surface.a == 1.) {
    vec2 scale = vec2(3.9, 2.15);
    vec2 d = (position.yz - vec2(.47, -.26)) * scale;
    float dome = max(0., 1. - dot(d, d));
    float depth = sign(position.x) * .071 * damage * dome;
    local.x -= depth * dome;
    n.yz -= 4. * depth * d * scale * n.x;
  }
#endif
  vec4 p = modelMatrix * vec4(local, 1.);
  vLocal = position;
  vWorld = p.xyz;
  vNormal = mat3(modelMatrix) * n;
  vData = surface;
  vUV = uv;
  gl_Position = projectionMatrix * viewMatrix * p;
}
