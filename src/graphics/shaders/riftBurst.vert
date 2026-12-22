attribute vec4 aFacet;
uniform vec4 uBurst;
uniform vec2 uPixel;
uniform vec2 uFocus;
varying vec2 vPane;
varying vec2 vScene;
flat varying vec4 vFacet;

mat2 spin(float angle) {
  float c=cos(angle),s=sin(angle);
  return mat2(c,s,-s,c);
}
void main() {
  float phase=uBurst.x;
  float id=fract(aFacet.z+uBurst.z);
  float chip=aFacet.w;
  float rate=fract(id*18.73);
  float delay=.09+.25*rate+.072*chip;
  float age=smoothstep(delay,.96,phase);
  float strength=uBurst.y*smoothstep(delay-.12,delay+.09,phase);
  if(strength<.002 || (uBurst.w>.5 && chip>.5 && id<.61)) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec2 radius=aFacet.xy;
  float turn=age*(1.09+2.04*rate)*(id<.5?-1.:1.);
  float lean=turn*(.98+.77*chip);
  vec2 aspect=vec2(uPixel.y/uPixel.x,1.);
  vec2 local=(position.xy-radius)*aspect;
  vec2 radial=normalize(radius*aspect);
  mat2 basis=mat2(radial,vec2(-radial.y,radial.x));
  vec2 plane=local*basis;
  float tilt=sin(lean)*plane.y;
  plane.y*=cos(lean);
  local=basis*spin(turn*(.22+.51*chip))*plane;
  // Break away into the lens in perspective. The declination follows the
  // actual vanishing point, including steep hills and cockpit head offsets.
  float depth=1.-age*(.55+.19*id+.13*chip)+tilt*.76;
  depth=max(.16,depth);
  vec2 q=radius+local/aspect+(vec2(.5)-uFocus);
  vec2 p=uFocus+q/depth;
  vScene=position.xy+.5;
  vPane=uv;
  vFacet=vec4(id,strength,chip,lean);
  gl_Position=vec4((p*2.-1.)*depth,0.,depth);
}
