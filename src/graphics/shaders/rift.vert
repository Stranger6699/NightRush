varying vec2 vUv;
// The seed, angle and visibility are constant over an entire tear.
flat varying vec3 vTear;
#ifdef VERGE
attribute vec4 aWindow;
attribute vec4 aCenter;
uniform vec2 uDriver;
uniform float uLow;
varying vec3 vRay;
varying vec4 vAxis;
#else
uniform float uSeed;
varying vec4 vClip;
#endif

void main() {
  vUv=uv;
  vec4 p=modelMatrix*vec4(position,1.);
#ifdef VERGE
  float delta=abs(aWindow.y-uDriver.x);
  float horizon=mix(214.,174.,uLow);
#ifdef HAIRLINE
  horizon=mix(142.,105.,uLow);
  if(aWindow.x<48. && uLow>.5) horizon=0.;
#endif
  if(delta>=horizon || abs(aWindow.z-uDriver.y)>.5) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  // The screen-facing slice sweeps across a wider landscape as we pass.
  // Use the camera's actual eye, including when looking through a mirror.
  vAxis=vec4(aCenter.xyz-cameraPosition,aCenter.w);
  vRay=p.xyz-cameraPosition;
  float angle=abs(dot(normalize(vAxis.xyz),normal));
  vTear=vec3(aWindow.x,(angle-.31)*aWindow.w,1.-smoothstep(horizon*.63,horizon,delta));
#else
  vTear=vec3(uSeed,0.,1.);
#endif
  gl_Position=projectionMatrix*viewMatrix*p;
#ifndef VERGE
  vClip=gl_Position;
#endif
}
