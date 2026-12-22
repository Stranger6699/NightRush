uniform sampler2D uScreen;
uniform vec2 uPixel;
uniform vec4 uBurst;
varying vec2 vPane;
varying vec2 vScene;
flat varying vec4 vFacet;

void main() {
  vec2 uv=gl_FragCoord.xy*uPixel;
  float id=vFacet.x;
  float chip=vFacet.z;
  float spin=vFacet.w;
  float reach=mix(max(abs(uv.x-.5),abs(uv.y-.5)),length(uv-.5),.56);
  float edge=min(min(vPane.x,vPane.y),1.-vPane.x-vPane.y);
  float px=max(.0001,fwidth(edge));
  float line=1.-smoothstep(.0,1.45*px+.003,edge);
  float light=exp(-edge/(px*4.7+.024));
  // Mask both the source and destination pixel so a displaced shard
  // cannot pull the dashboard or the tail lights over the open road.
  float mask=smoothstep(.54,.94,texture2D(uScreen,uv).a);
  float gain=mask*vFacet.y*smoothstep(.19,.34,reach);
  vec2 ray=normalize(uv-.5);
  vec2 bend=clamp((vScene-uv)*.41,vec2(-.052),vec2(.052));
  bend+=vec2(ray.y,-ray.x)*(.043*id-.021)*cos(spin);
  vec2 at=clamp(uv+bend,vec2(.005),vec2(.995));
  vec4 sampleColour=texture2D(uScreen,at);
  gain*=smoothstep(.54,.94,sampleColour.a);
  vec3 scene=sampleColour.rgb;
  if(uBurst.w<.5) {
    float prism=.001+.004*abs(sin(spin));
    scene.rb=vec2(texture2D(uScreen,at+ray*prism).r,texture2D(uScreen,at-ray*prism).b);
  }
  vec3 tint=mix(vec3(.03,.84,1.),vec3(.67,.23,1.),smoothstep(.08,.92,uv.x+id*.25-.12));
  float flash=pow(.5+.5*sin(6.28*id+4.*spin),5.);
  float facing=.22+.78*abs(cos(spin));
  float strength=gain*(.17+.34*chip+.53*flash+.22*facing);
  float cover=min(.91,strength*(.58+.21*flash+.16*chip));
  vec3 colour=min(scene,vec3(1.))*cover;
  colour+=tint*(.052+light*.15+line*.38+.15*chip+.072*flash)*strength;
  colour+=vec3(.76,.95,1.)*line*strength*(.17+.37*flash);
  gl_FragColor=vec4(colour,cover);
}
