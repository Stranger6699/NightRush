#ifdef DREAM_RIBBON
attribute vec4 aRibbon; // horizontal right vector, local metres, lateral offset
attribute vec4 aTurns; // lap two and three roll, road elevation, sine of slope
uniform vec4 uDreamRoad; // lap, local metres, roll, lap length
#ifdef CITY
uniform vec3 uGravity;
#endif

// Rotate the offset and the height normal to the road around its 3D tangent.
// Leave the component along the grade alone. The lane, rails and light halos
// use this same transform even at the seam between uphill and downhill tiles.
vec3 twistRibbon(vec3 p) {
  if(uDreamRoad.x<1.5) return p;
  float dist=abs(aRibbon.z-uDreamRoad.y);
  dist=min(dist,uDreamRoad.w-dist);
  float angle=(uDreamRoad.x>2.5?aTurns.y:aTurns.x)-uDreamRoad.z;
  angle*=smoothstep(4.,17.,dist);
#ifdef CITY
  // Pull in the long underwater piles and viaduct shafts as their bridge
  // lifts. Otherwise the end of a 100 m column can sweep over a hairpin.
  float shaft=aTurns.z-16.-p.y;
  if(shaft>0.) p.y+=.91*shaft*smoothstep(0.,.52,max(1.+uGravity.y,abs(angle)));
#endif
  if(angle==0.) return p;
  float c=cos(angle)-1.,s=sin(angle);
  float scale=length(aRibbon.xy);
  vec2 right=aRibbon.xy/scale;
  float offset=aRibbon.w*scale;
  float grade=aTurns.w,level=sqrt(max(0.,1.-grade*grade));
  vec3 up=vec3(-right.y*grade,level,right.x*grade);
  float height=(p.y-aTurns.z)*level;
  p.xz+=right*(c*offset-s*height);
  return p+up*(s*offset+c*height);
}
#endif
