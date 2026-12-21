// Deflect incoming air around the chassis. Far from either end the
// tangent returns to the direction of travel, even in a long slide.
// The wet-road glow and the free-standing shell share this centreline.
float windOffset(float z,vec2 span,float slope){
  float r=.21*span.y;
  vec2 d=vec2(z,-z)-span.x;
  vec2 free=.5*(d+sqrt(d*d+r*r));
  return slope*mix(free.x-free.y,z,.07*span.y/span.x);
}
