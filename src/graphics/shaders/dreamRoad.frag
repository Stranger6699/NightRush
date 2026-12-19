varying vec3 vWorld;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uDreamArt;
uniform samplerCube uGlassCity;
// Lap, projected gravity on the sign (x, y), and the seekable race clock.
uniform vec4 uDreamDeck;

vec3 wetSign(vec2 uv) {
  vec2 p = (uv-.5)*vec2(4.,1.);
  vec2 down = uDreamDeck.yz;
  vec2 lane = vec2(dot(p,vec2(-down.y,down.x)),dot(p,down))*vec2(15.,1.82);
  float seed = hash21(vec2(floor(lane.x),7.1));
  lane.y -= uDreamDeck.w*(.17+.42*seed)+seed*19.;
  vec2 cell = fract(lane)-vec2(.29+.42*seed,.66);
  cell.x += .05*sin(lane.y*21.+seed*7.);
  float bead = exp(-sq(cell.x*8.)-sq(cell.y*41.));
  float trail = exp(-sq(cell.x*17.))*smoothstep(-.5,.0,cell.y)*(1.-smoothstep(-.02,.0,cell.y));
  float close = 1.-smoothstep(.12,.57,fwidth(lane.x));
  vec2 st = uv + (.0024*bead+.0008*trail)*down;
  vec3 ink = texture2D(uDreamArt,st).rgb;
  float scan = .97+.03*cos(uv.y*625.)*(1.-smoothstep(.002,.008,fwidth(uv.y)));
  return ink*(vec3(.96,1.07,1.27)*scan)+(bead*.68+trail*.41)*vec3(.66,.83,.98)*close;
}

// Rows of lit rooms recede behind the fractured cross-section. Windows
// shrink into fog at depth instead of repeating at full brightness.
vec3 well() {
  vec2 cell = vUV*vec2(.69,.84);
  float level = exp(.105*vUV.y);
  float seed = hash21(floor(cell));
  vec2 aa = max(fwidth(cell),vec2(.01));
  vec2 pane = 1.-smoothstep(vec2(.34,.26)-.5*aa,vec2(.34,.26)+.5*aa,abs(fract(cell)-.5));
  vec3 tint = mix(vec3(.31,.7,.96),vec3(.82,.35,.96),seed);
  float frame = 1.-smoothstep(.015,.074,abs(fract(cell.x)-.5));
  float band = 1.-smoothstep(.05,.12,abs(fract(cell.y)-.5));
  vec3 windows = tint*pane.x*pane.y*step(.53,seed)*(.36+.13*seed)*(1.-.72*frame);
  float line = exp(-24.*abs(fract(vUV.y*.21+.49)-.5));
  vec3 recess = vec3(.061,.06,.128)*(1.-.78*band)+vec3(.031,.058,.086)*frame;
  return vec3(.019,.022,.082)+(windows+recess+line*vec3(.63,.14,.53))*level;
}

void main() {
  vec3 c = vData.rgb;
  float kind = floor(vData.a+.5);
  if(kind==0.) {
    c *= .32+.57*abs(dot(vNormal,vec3(.37,.82,-.41)));
  } else if(kind==2.) {
    c = wetSign(vUV);
  } else if(kind==3.) {
    // Ribbed glass at the floor of the building. Its leading edge stays
    // visible with reflections and animated weather disabled.
    vec2 p = vec2(vUV.x*.69,vUV.y-2.58);
    float joint = 1.-smoothstep(.0,.057,abs(fract(p.x)-.5));
    float panel = hash21(vec2(floor(p.x),.72));
    vec3 view=normalize(vWorld-cameraPosition);
    float sky = 1.-abs(dot(view,vNormal));
    vec3 ray = transpose(uCityFrame)*reflect(view,vNormal);
    vec3 glass = textureLod(uGlassCity,ray,2.4).rgb;
    float stripe = 1.-smoothstep(.0,.026,abs(p.y-.17));
    c = vec3(.026,.048,.115)+vec3(.08,.19,.42)*(.27*panel+.18*sky+.27*joint);
    c += min(glass,vec3(.84))*vec3(.28,.35,.49);
    c += vec3(.21,.64,.85)*stripe;
    c += vec3(.081,.041,.14)*smoothstep(.71,.84,p.y);
  } else if(kind==4.) {
    c = well();
  } else if(kind>=5.) {
    vec3 ray = normalize(cameraPosition-vWorld);
    float rim = 1.-abs(dot(ray,vNormal));
    float facet = .26+.73*rim*rim+.13*abs(vNormal.y);
    if(kind==6.) facet *= .78+.22*sin(uDreamDeck.w*1.8+vWorld.x);
    c *= facet;
  }
  gl_FragColor = vec4(fogged(c,vWorld),1.);
}
