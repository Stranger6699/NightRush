// The shelter belongs to the opaque street batch. Leave the clear areas of
// each pane open and draw only the rain, sealant and reflected light ribbons.
// UVs are metres on the glass, so the drops follow the curved roof as well.
vec3 rainScreen(vec3 base,vec3 world,vec3 normal,vec2 uv,float dist) {
  vec3 view=normalize(cameraPosition-world);
  vec3 ray=reflect(-view,normal)*uCityFrame;
  float rim=1.-sat(dot(normal,view));
  vec3 lit=textureLod(uGlassCity,ray,1.7).rgb;
  vec2 rain=texture2D(uNoise,uv*vec2(.39,.063)).rg;
  vec2 p=uv*vec2(33.,28.)+rain*1.8;
  vec2 cell=floor(p);
  float seed=hash21(cell);
  vec2 q=fract(p)-.5+.68*vec2(seed-.5,hash21(cell+9.)-.5);
  q.y*=.58+.24*seed;
  float px=max(fwidth(p.x),fwidth(p.y));
  float aa=min(.45,px*.53);
  float beads=(1.-smoothstep(.022-aa,.091+.11*seed+aa,length(q)))*step(.74-.33*rain.x,seed)*(1.-smoothstep(.28,.87,px));
  float edge=1.-smoothstep(.012,.034,uv.y);
  float streak=smoothstep(.58,.79,rain.g+.21*(rain.r-.5));
  float shine=max(max(lit.r,lit.g),lit.b)*(.29+.74*rim*rim);
  // A frosted band marks the upright panes above the seat back.
  float gap=abs(uv.y-1.07);
  float band=(1.-smoothstep(.023,.03,gap))*(1.-step(.22,abs(dot(normal,uGravity))));
  band*=step(.21,fract(uv.x*6.6))*(1.-smoothstep(.45,1.7,px));
  float opacity=.66*beads*(1.-smoothstep(4.,18.,dist))+.37*streak+shine+edge;
  if(max(opacity,band)<.27) discard;
  float glint=smoothstep(-.071,.084,dot(q,vec2(-.57,.86)));
  vec3 glass=base*(.25+.26*rain.r)+lit*(.41+.61*rim)+vec3(.47,.58,.68)*beads*(.083+.65*glint);
  return mix(glass,vec3(.29,.44,.51),band*.79);
}
