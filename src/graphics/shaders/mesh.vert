attribute vec4 surface;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
#if defined(DREAM_RIBBON) && defined(DREAM_ROAD)
varying vec2 vPanel;
#endif
#ifdef CAR
uniform vec2 uDamage;
uniform vec4 uWheelPhase;
#ifdef DREAM_RIVAL
uniform float uReflection;
uniform mat4 uToRoad;
#endif
#elif defined(CITY)
uniform float uTime;
#endif
void main() {
  vec3 local = position;
  vec3 n = normal;
  vData = surface;
#ifdef CAR
  // The caliper belongs to the same draw as the spinning wheel. Cancel
  // its rotation about the axle, keeping steering and suspension intact.
  mat2 phase=mat2(uWheelPhase.x,uWheelPhase.y,-uWheelPhase.y,uWheelPhase.x);
  if (surface.a >= 32.) {
    local.yz=phase*local.yz;
    n.yz=phase*n.yz;
  } else if (surface.a==14. || surface.a==15.) {
    // Compress only the rubber. Work in the non-spinning axle frame so
    // the contact patch stays under the hub through steering and banking.
    // This is the same quadratic roll-off as mountedWheel on the stand.
    vec2 tyre=local.yz*phase;
    float radius=uWheelPhase.z, squash=uWheelPhase.w;
    float height=tyre.x+radius;
    float patchDepth=.58*squash, transition=2.*(squash-patchDepth);
    if(height<patchDepth+transition) {
      float slope=max(0.,(height-patchDepth)/transition);
      tyre.x=-radius+squash+.5*transition*slope*slope;
      local.yz=phase*tyre;
      vec2 axleNormal=n.yz*phase;
      axleNormal.y*=slope;
      n=normalize(vec3(n.x*slope,phase*axleNormal));
    }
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
#elif defined(CITY)
  // The UV of a blade is its position in the plane normal to the shaft.
  // Rotate there, keeping the static hub and its world-space lighting fixed.
  if(surface.a>=32. && surface.a<34.) {
    float angle=(surface.a-32.)*uTime;
    float c=cos(angle),s=sin(angle);
    vec2 d=mat2(c,s,-s,c)*uv-uv;
    local+=vec3(normal.z*d.x,d.y,-normal.x*d.x);
    vData.a=0.;
  }else if(surface.a>=34. && surface.a<37.){
    // The crowd's feet stay planted. Each spectator has a phase and a
    // seat height, shared by their clothing, hands and light sticks.
    float h=max(0.,local.y-uv.y);
    float phase=uv.x+uTime*(4.5+.48*uv.x);
    local.y+=.033*min(h,1.)*sin(phase);
    local.x+=.016*h*h*sin(phase*.57);
    vData.a-=34.;
  }
#endif
  vec4 p = modelMatrix * vec4(local, 1.);
  vLocal = position;
  vWorld = p.xyz;
  vNormal = mat3(modelMatrix) * n;
  vUV = uv;
#ifdef DREAM_RIVAL
  // Wet road reflections are sampled in unfolded deck coordinates. Keep
  // the reflection attached to the tyres as the car climbs the wall.
  if(uReflection==1.) p=uToRoad*p;
#endif
#ifdef DREAM_RIBBON
#ifdef DREAM_ROAD
  // Fade between asphalt and curtain-wall glazing using the actual twist
  // at this section, even when the driver has selected a steady horizon.
  vPanel=abs(sin(aTurns.xy));
#endif
  // Keep the tyre footprint and its lighting planar. Further along the road,
  // each section shows the difference between its roll and the driver's.
  // Position-based shading stays in the same unfolded metres as the physics.
  p.xyz=twistRibbon(p.xyz);
#endif
  gl_Position = projectionMatrix * viewMatrix * p;
}
