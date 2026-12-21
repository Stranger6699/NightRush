uniform vec4 uHeadlights;
uniform vec3 uBeamMount;
uniform vec4 uBeamPlane;

// Two focused hot spots diverge gradually, overlapping at range. A broad
// spill picks up the near shoulder while steering across the hairpins.
float auroraCone(float side,float range,float offset) {
  float reach=max(.0,range);
  float spot=(abs(side)-offset-.045*reach)/(.46+.098*reach);
  float spill=side/(1.31+.29*reach);
  float beam=.83*exp(-spot*spot)+.49*exp(-spill*spill);
  return beam*smoothstep(-.22,1.18,range)*(1.-smoothstep(14.,76.,range));
}

// Mount the beams at the actual lamp spacing, height and bumper position.
// Follow the player's road grade even when lighting a rival over the crest.
float auroraBeam(vec3 world) {
  vec2 q=world.xz-uHeadlights.xy;
  float range=dot(q,uHeadlights.zw)+uBeamMount.z;
  float side=dot(q,vec2(uHeadlights.w,-uHeadlights.z));
  float h=dot(uBeamPlane.xyz,world)-uBeamPlane.w-uBeamMount.y;
  float reach=max(.0,range);
  float beam=auroraCone(side,range,uBeamMount.x);
  return beam*(1.-smoothstep(.34+.024*reach,1.79+.11*reach,h))
             *smoothstep(-3.65-.18*reach,-1.5-.084*reach,h);
}
