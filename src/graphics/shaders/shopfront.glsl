// The shop window is part of the opaque city batch. Follow the eye ray
// beyond the display cases and find the back, side, floor or ceiling of
// the shallow room, all behind the same rain-marked sheet of glass.
vec3 shopWindow(vec3 tint,vec3 world,vec3 n,vec2 uv,float dist) {
  vec3 view=(cameraPosition-world)/max(.001,dist);
  float facing=sat(dot(view,n));
  vec3 reflection=textureLod(uGlassCity,reflect(-view,n)*uCityFrame,1.13).rgb;
  vec3 room;
  if(uv.y<.3) {
    // Cutouts live in the band between the offices and the shop signs.
    vec4 prop=texture2D(uStores,uv);
    if(prop.a<.43) discard;
    room=prop.rgb;
  } else {
    float width=clamp(floor(uv.x),12.,27.);
    vec2 cell=vec2(fract(uv.x),uv.y)*vec2(2.,10.);
    vec2 front=fract(cell);
    vec2 ray=-vec2(dot(view,cross(-uGravity,n)),dot(view,-uGravity))/max(.105,facing);
    vec2 slope=ray*vec2(1.94/width,.47);
    vec2 ends=abs(step(vec2(0.),slope)-front)/max(abs(slope),vec2(.001));
    float depth=min(1.,min(ends.x,ends.y));
    vec2 hit=front+slope*depth;
    bool side=ends.x<ends.y;
    bool floorHit=slope.y<0.;
    vec2 texel=hit;
    if(depth<1.) {
      // Use the cabinets along the return as well, turned through 90°.
      if(side) texel.x+=sign(-slope.x)*.126*(1.-depth);
      else texel.y+=sign(-slope.y)*.52*(1.-depth);
    }
    // Broad shopfronts return the shelves at each end. Leave the centre
    // aisle intact, and add a transom over the 3.1 m high rear wall.
    float span=clamp(width/13.4,1.,1.83);
    vec2 panel=vec2(.5+(texel.x-.5)*span,texel.y*1.322);
    vec2 address=1.-abs(1.-abs(panel));
    vec2 tile=(floor(cell)+clamp(address,vec2(.008,.027),vec2(.992,.973)))*vec2(.5,.1);
    room=textureGrad(uStores,tile,dFdx(uv)*1.07,dFdy(uv)*1.07).rgb;
    vec2 grain=texture2D(uNoise,hit*vec2(3.62,.81)).rg;
    if(depth<1. && !side) {
      vec2 grid=abs(fract(vec2(hit.x*12.,depth*2.7))-.5);
      float seam=1.-smoothstep(.465,.495,max(grid.x,grid.y));
      if(floorHit) room=(vec3(.113,.078,.053)+room*.26)*(.72+.21*seam+.35*grain.r);
      else {
        float lamp=1.-smoothstep(.067,.153,length(grid));
        room=vec3(.127,.079,.046)*(.81+.4*grain.g+.42*seam);
        room+=vec3(1.,.734,.47)*(lamp+1.4*exp(-dot(grid,grid)*26.));
      }
    } else {
      float light=.81+.17*grain.r+.11*grain.g-.11*cos(hit.x*43.);
      light*=1.-.36*smoothstep(.45,.5,abs(panel.x-.5));
      float edge=min(address.x,1.-address.x);
      room*=light*(.48+.52*depth)*(.18+.82*smoothstep(.003,.015,edge));
      if(panel.y>1.) {
        float ribs=sin((panel.y-1.)*91.);
        float strip=1.-smoothstep(.003,.013,abs(panel.y-1.018));
        room=room*.115+vec3(.083,.057,.041)*(.47+.15*ribs+.43*grain.g);
        room+=vec3(.67,.39,.17)*strip*light;
      }
    }
  }
  float rim=sq(1.-facing);
  vec3 wall=world*uCityFrame;
  vec2 pane=vec2(dot(wall.xz,(n*uCityFrame).zx*vec2(1.,-1.)),wall.y);
  vec2 rain=texture2D(uNoise,pane*vec2(.53,.061)).rg;
  float moisture=smoothstep(.54,.774,rain.y+.32*(rain.x-.5));
  vec3 shine=reflection*(.26+.66*rim+.27*moisture);
  shine+=vec3(.057,.073,.081)*moisture*(1.-smoothstep(18.,71.,dist));
  return (room*tint*(.989-.42*rim)+shine)*mix(1.,.58,uStudio);
}
