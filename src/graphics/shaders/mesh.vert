attribute vec4 surface;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
#ifdef CAR
uniform vec2 uDamage;
uniform vec2 uWheelPhase;
#endif
void main() {
  vec3 local = position;
  vec3 n = normal;
  vData = surface;
#ifdef CAR
  // The caliper belongs to the same draw as the spinning wheel. Cancel
  // its rotation about the axle, keeping steering and suspension intact.
  if (surface.a >= 32.) {
    mat2 phase=mat2(uWheelPhase.x,uWheelPhase.y,-uWheelPhase.y,uWheelPhase.x);
    local.yz=phase*local.yz;
    n.yz=phase*n.yz;
    vData.a-=32.;
  }
  // Body and wheel geometry are shared by every copy of this model. Only
  // deform the affected door, in local space, including its reflection normal.
  float damage = position.x < 0. ? uDamage.x : uDamage.y;
  if (damage >= .55 && abs(position.x) > .82 && surface.a == 23.) {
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
  vUV = uv;
  gl_Position = projectionMatrix * viewMatrix * p;
}
