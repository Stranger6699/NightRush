varying vec2 vUv;
varying vec4 vClip;
uniform sampler2D uView;
uniform float uTrailing;
uniform float uTime;
uniform float uOpacity;

// Spill from the suspended fracture breaks into longitudinal streaks
// along the tarmac and a fine seam across the exact crossing station.
void main() {
  float x=vUv.x;
  float y=vUv.y;
  float rim=abs(x);
  float grain=fract(sin(dot(floor(vUv*vec2(144.,2.)),vec2(18.172,13.121)))*3499.33);
  float fracture=abs(y+.21*abs(fract(x*7.7)-.5)+.057*sin(78.*x));
  float edge=exp(-fracture*6.7);
  float flood=exp(-abs(y)*.27)*(.14+.18*rim);
  float stroke=abs(rim-.91+.037*sin(y*1.8+x*15.));
  float spill=exp(-stroke*17.-abs(y)*.13);
  float pulse=.57+.43*sin(uTime*3.2+y*.89);
  float glare=spill*(.13+.38*grain+.17*pulse)+flood*(.57+.44*grain);
  vec3 tint=mix(vec3(.069,.77,1.35),vec3(.72,.17,1.3),.53+.46*x);
  vec3 light=tint*(glare+.78*edge)+vec3(.34,.52,.54)*edge;
  vec4 strip=vec4(0.);
  if(uTrailing>.001 && y<0.) {
    vec4 asphalt=texture2D(uView,vClip.xy/vClip.w*.5+.5);
    float weight=uTrailing*asphalt.a*(1.-smoothstep(-.14,.0,y));
    strip=vec4(asphalt.rgb*weight,weight);
  }
  gl_FragColor=strip+vec4(light*uOpacity*(1.-smoothstep(14.,23.,abs(y))),0.);
}
