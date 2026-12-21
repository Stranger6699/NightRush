uniform vec3 uIcePatch;

// Fissures between sheets of refrozen meltwater. Measure the difference
// between the two closest cells, then soften subpixel lines in the distance.
float iceFissures(vec2 q) {
  vec2 cell=floor(q);
  vec2 nearest=vec2(8.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
    vec2 tile=vec2(float(i),float(j));
    float seed=hash21(cell+tile);
    vec2 delta=tile+.18+.64*vec2(seed,fract(seed*13.37))-fract(q);
    float gap=dot(delta,delta);
    nearest=vec2(min(nearest.x,gap),min(nearest.y,max(nearest.x,gap)));
  }
  float aa=max(.006,min(.26,length(fwidth(q))));
  return (1.-smoothstep(.0,.013+aa,nearest.y-nearest.x))*.024/(.024+aa);
}

vec3 auroraIce(vec3 color,vec3 world,vec2 uv,float headlights,vec3 reflection) {
  float margin=min(uv.y-uIcePatch.x,uIcePatch.y-uv.y);
  if(margin<=0.) return color;
  // Match iceAt() including the taper at each end and the dry passing lane.
  float k=smoothstep(.0,15.,margin);
  if(uIcePatch.z!=0.) k*=smoothstep(-2.,1.,uv.x*uIcePatch.z);
  if(k<=.0) return color;
  vec4 grain=texture2D(uNoise,world.xz*.087);
  vec2 streak=texture2D(uNoise,uv*vec2(.46,.047)).rg;
  float edge=4.*k*(1.-k);
  float cover=clamp(k+edge*(grain.r-.5)*.57,.0,1.);
  float frost=smoothstep(.37,.68,grain.r+.23*(streak.r-.5)+edge*.12);
  float light=min(1.,headlights);
  float cracks=iceFissures(world.xz*.29+(grain.rg-.5)*vec2(.18,.047));
  float glint=smoothstep(.64,.94,.61*grain.b+.39*streak.g);
  vec3 eye=normalize(cameraPosition-world);
  float grazing=pow(1.-abs(eye.y),3.);
  vec3 ice=color*vec3(.54,.74,.84);
  ice+=vec3(.039,.113,.161)*(.36+.37*frost+1.19*light);
  ice+=vec3(.43,.72,1.)*(.31+light)*(.38*cracks+.24*glint+.09*streak.g);
  ice+=reflection*vec3(.39,.57,.73)*(.52+.39*grazing)*(1.-.61*frost);
  return mix(color,ice,cover);
}
