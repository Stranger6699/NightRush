attribute vec4 surface;
uniform vec3 uSeat;
varying vec2 vUV;
varying vec3 vPoint;
varying vec3 vNormal;

void main(){
  vUV=uv;
  vPoint=position-uSeat;
  vNormal=normal;
  // The shared exterior glass batch also contains the lamp covers.
  if(surface.w!=16. && surface.w!=17.) gl_Position=vec4(2.,2.,2.,1.);
  else gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
