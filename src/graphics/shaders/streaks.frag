uniform sampler2D uScreen;
uniform vec2 uPixel;
varying vec2 vRay;
varying vec4 vColor;

void main(){
  vec2 uv=gl_FragCoord.xy*uPixel;
  float glass=smoothstep(.52,.92,texture2D(uScreen,uv).a);
  float edge=smoothstep(.206,.434,max(abs(uv.x-.5),abs(uv.y-.5)));
  float t=vRay.x;
  float along=smoothstep(0.,.76,t)*(1.-smoothstep(.76,1.,t));
  float width=mix(.083,.21,t);
  float y=vRay.y*vRay.y;
  float line=exp(-y/(width*width))+.21*exp(-y*5.);
  gl_FragColor=vec4(vColor.rgb*(vColor.a*glass*edge*line*along),0.);
}
