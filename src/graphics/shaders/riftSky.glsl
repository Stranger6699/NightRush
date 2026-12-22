uniform float uTime;
varying vec2 vPoint;
varying vec2 vView;
flat varying vec4 vSite;
flat varying vec2 vGlass;

float roll(float v) {
  v=fract(v*.1031);
  v*=v+33.33;
  return fract(v*(v+v));
}
float chip(float v) {
  float i=floor(v);
  return mix(roll(i),roll(i+1.),fract(v))-.5;
}

// The spine stays attached to the skyline. A fracture runs from one tip to
// the other, splitting the banks wider before the next set of chips lifts.
// Sample the same moving lips in both the pane and the shard vertices.
vec3 fracture(float t,float seed,float farLayer) {
  float spine=.15*chip(seed+t*6.)+.061*chip(seed+t*17.)+.024*chip(seed+t*41.);
  float age=fract(uTime*(.19+.077*roll(seed))+seed*.41-.31*t);
  float wave=smoothstep(.0,.063,age)*(1.-smoothstep(.07,.49,age));
  float shape=1.-abs(2.*t-1.);
  float open=smoothstep(.17,.73,roll(seed+20.));
  float width=(.041+.102*open+.065*chip(seed+t*8.)+.021*chip(seed+t*31.))*(.77+.57*wave);
  width*=smoothstep(.0,.64,shape)*mix(1.,.68,farLayer);
  return vec3(spine,width,wave);
}

