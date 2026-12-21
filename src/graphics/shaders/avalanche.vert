uniform vec4 uSlide;
varying vec3 vWorld;
varying vec2 vFlow;
varying float vCover;

void main(){
  float age=uSlide.x;
  float strip=uv.y*uSlide.w;
  float crossWave=.27*sin(1.29*strip+age)+.38*sin(.47*strip-age)+.17*sin(2.1*strip+age);
  float edge=min(strip,uSlide.w-strip);
  float nose=uSlide.y+crossWave+.86*(1.-smoothstep(0.,12.,edge));
  float d=mix(nose,110.,uv.x*(.26+.74*uv.x));
  float behind=d-nose;
  // A dense, shallow tongue reaches the road under the powder cloud.
  // At the far end of the slope the ridge drops towards the observatory.
  float rock=max(.0,d-32.)*(.68+.27*smoothstep(42.,94.,d)
    -.26*smoothstep(.31,1.,uv.y)*smoothstep(35.,99.,d));
  float bank=smoothstep(5.,18.,d);
  float surge=sin(.64*d+age*6.+crossWave)*sin(.54*strip+.16*d+age*1.9);
  float swells=.59+.18*crossWave+.32*surge;
  float height=mix(.18+.31*swells,3.2+4.2*swells,bank);
  height*=uSlide.z*smoothstep(.0,14.,edge)*smoothstep(.0,2.6,behind);
  // Tuck all sides into the terrain, including where the road runs high
  // above the foot of the slope. No exposed vertical sheet at a crest.
  float hem=min(min(behind,110.-d),edge);
  vCover=smoothstep(.15,2.42,hem)*smoothstep(.0,.37,uSlide.z)*smoothstep(0.,8.,edge);
  height-=mix(.071,25.,bank)*(1.-smoothstep(0.,mix(1.9,6.,bank),hem));
  vWorld=position+normal*d+vec3(0.,rock+height-.021,0.);
  vFlow=vec2(strip,d+age*mix(2.6,10.,bank));
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
}
