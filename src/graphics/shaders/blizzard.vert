uniform float uTime;
uniform float uHeight;
uniform float uStorm;
uniform vec4 uMouth;
uniform vec4 uWind;
uniform vec3 uVelocity;
attribute float seed;
varying vec4 vSnow;
varying vec3 vStreak;

void main(){
  // Both clouds wrap in world coordinates. Wind and gravity keep moving the
  // flakes when the driver stops or swings the photo camera around the car.
  float farLayer=step(.52,seed);
  vec3 size=mix(vec3(34.,16.,34.),vec3(106.,41.,106.),farLayer);
  float weight=fract(seed*17.129);
  float fall=2.2+weight*3.3;
  float phase=position.x*46.+(1.5+position.z)*uTime;
  float carry=.76+.32*position.y;
  vec3 travel=vec3(uWind.x*carry,-fall*uTime,uWind.y*carry)
             +vec3(.42*sin(phase),.24*cos(phase*.87),.7*cos(phase));
  vec3 q=mod(position*size+travel-cameraPosition+.5*size,size)-.5*size;
  vec3 p=cameraPosition+q;
  vec3 edge=1.-smoothstep(.39*size,.5*size,abs(q));
  vec4 eye=viewMatrix*vec4(p,1.);
  float depth=max(.1,-eye.z);
  gl_Position=projectionMatrix*eye;

  // A flake stretches along its travel on the image plane. Camera motion
  // spreads the spray outwards at speed instead of increasing gravity.
  vec3 velocity=vec3(carry*uWind.z,-fall,carry*uWind.w)-uVelocity;
  vec3 motion=mat3(viewMatrix)*velocity;
  vec2 flow=motion.xy+eye.xy*motion.z/depth;
  float speed=max(length(flow),.001);
  float pixels=.5*uHeight*projectionMatrix[1][1]/depth;
  // Loose clusters fall as broad, soft flakes. Fine snow streaks further
  // in the wind, making the nearby powder readable even at racing speed.
  float clump=smoothstep(.68,.95,weight);
  float width=clamp((.028+.038*weight+.026*farLayer+.043*clump)*pixels,1.34+.73*clump,7.7);
  float span=min(24.,width+min(speed*(.0044-.0026*clump)*pixels,width*(3.7-2.4*clump)));
  gl_PointSize=span;
  vStreak=vec3(flow/speed,span/width);

  float portal=smoothstep(-.28,.75,dot(uMouth.xy,p.xz)+uMouth.z);
  float alpha=edge.x*edge.y*edge.z*mix(1.,portal,uMouth.w);
  alpha*=smoothstep(1.75,4.2,depth)*mix(1.,smoothstep(8.,22.,depth),farLayer);
  float lit=auroraBeam(p);
  // Avoid a sheet of white across the windscreen at the height of a gust.
  alpha*=max(uStorm,.52*uMouth.w)*(.46+.25*weight+.2*lit)*(.94-.12*farLayer);
  vSnow=vec4(vec3(.38,.51,.69)+lit*vec3(.58,.67,.78),alpha);
}
