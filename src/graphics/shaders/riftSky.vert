attribute vec4 aOrigin;
attribute vec4 aPose;
attribute vec4 aSite;
uniform float uLow;

void main() {
  vec3 view=cameraPosition-aOrigin.xyz;
  float range=length(view)/aSite.y;
  float farLayer=aSite.w;
  float fade=smoothstep(.46,.81,range)*(1.-smoothstep(1.18,1.92,range));
  vec3 right=vec3(aPose.x,0.,aPose.y);
  vec3 front=vec3(-aPose.y,0.,aPose.x);
  float angle=dot(front,normalize(view));
  fade*=smoothstep(.16,.45,abs(angle));
  float shard=position.z;
  if(fade<.003 || (uLow>.5 && (shard>10. || (farLayer>.5 && aSite.x<.32)))) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float seed=aSite.x*79.;
  vSite=vec4(seed,fade,aSite.z,farLayer);
  vGlass=vec2(0.);
  vec2 local=position.xy;
  float depth=0.;
  if(shard>.5) {
    float id=seed+shard*5.37;
    float t=.12+.76*roll(id+8.);
    float side=mod(shard,2.)*2.-1.;
    vec3 cut=fracture(t,seed,farLayer);
    float rate=.19+.077*roll(seed);
    float age=fract(uTime*rate+seed*.41-.31*t-.085*roll(id));
    float life=min(1.,age*1.64);
    float show=smoothstep(.0,.08,age)*(1.-smoothstep(.27,.61,age));
    vec2 pivot=vec2(cut.x+side*(cut.y+.014+(.049+.12*roll(id+3.))*life),t-.5);
    pivot.y+=life*(.04-.15*life+.13*roll(id+5.));
    float size=(.023+.044*roll(id))*show;
    vec2 xy=vec2(position.x-.31,.31-position.y)*vec2(.63,1.8)*size;
    float spin=id+life*5.8;
    float tilt=id*1.91-life*4.5;
    depth=side*life*.127+xy.y*sin(tilt);
    local=pivot+mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*vec2(xy.x,xy.y*cos(tilt));
    vGlass=vec2(show,.55+.45*cos(tilt));
  }
  vPoint=position.xy;
  vec2 planar=mat2(aPose.z,-aPose.w,aPose.w,aPose.z)*local;
  vec3 world=aOrigin.xyz+(right*planar.x+vec3(0.,planar.y,0.)+front*depth)*aOrigin.w;
  vec2 parallax=clamp(vec2(dot(view,right),view.y)/aSite.y,vec2(-1.),vec2(1.));
  vView=vec2(.5,.51)+vec2(planar.x*sign(angle),planar.y)*vec2(.82,1.07)-parallax*.075;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
