varying vec2 vScreen;
uniform vec3 uEye;
uniform mat4 uRay;
uniform sampler2D uNoise;
uniform sampler2D uShadow;
uniform sampler2D uReflection;
uniform vec4 uAxles;
uniform float uNight;
uniform float uInspect;
uniform float uLamps;
uniform float uMirror;
uniform float uOverhead;

void main(){
  vec4 point=uRay*vec4(vScreen,0.,1.);
  vec3 d=normalize(point.xyz/point.w-uEye);
  float vignette=dot(vScreen,vScreen);
  float pool=exp(-vignette*.91);
  vec3 col=mix(vec3(.703,.697,.715)+pool*.155-.008*vScreen.y,
               vec3(.052,.06,.078)+pool*vec3(.138,.143,.154),uNight);
  if(d.y<-.00001) {
    vec2 p=uEye.xz-d.xz*uEye.y/d.y;
    float near=1.-smoothstep(2.6,8.31,length(p));
    if(near>.0) {
      vec2 ax=vec2(abs(abs(p.x)-uAxles.x),min(abs(p.y-uAxles.z),abs(p.y-uAxles.w)));
      vec2 foot=vec2(max(ax.x-uAxles.y*.89,0.)/.126,ax.y/.253);
      bool bike=uAxles.y==0.;
      float contact=exp(-dot(foot,foot));
      float distanceToWheel=length(ax*vec2(1.,.72));
      float blur=bike?3.51:mix(1.03,3.24,smoothstep(.047,.585,distanceToWheel));
      vec2 uv=clamp(.5+p/8.,0.,1.);
      float shade=textureLod(uShadow,uv,blur).r;
      float wide=textureLod(uShadow,uv,4.85).r;
      float grain=texture2D(uNoise,p*.49).r-.5;
      float finish=texture2D(uNoise,p*vec2(.51,.49)).b-.5;
      col+=near*(.022*grain+.014*finish);
      vec2 suv=vec2(vScreen.x,-vScreen.y)*.5+.5;
      vec4 reflection=textureLod(uReflection,suv,2.68+finish*.52+wide*1.38);
      float polish=.204-.132*wide+.173*uNight;
      col+=(reflection.rgb-reflection.a*col)*polish*near*uMirror;
      float diffuse=mix(.125+.875*shade,.192+.808*wide,.267);
      diffuse=1.-(1.-diffuse)*smoothstep(.0,.25,1.-diffuse)*(bike?.64:.945);
      diffuse=mix(diffuse,1.,.196*smoothstep(.118,.839,shade));
      if(!bike) diffuse*=1.-.918*contact;
      float edge=smoothstep(.47,.96,abs(vScreen.x));
      col*=mix(1.,diffuse,near*(1.-.32*uOverhead)*(1.-.22*edge*shade));
      if(bike) {
        // The four elliptical lift pods have different spacing on the
        // front and rear fairings. Their wash spreads along the thrust bell.
        vec2 front=vec2(abs(p.x)-.309,p.y+1.011)/vec2(.188,.419);
        vec2 rear=vec2(abs(p.x)-.386,p.y-.997)/vec2(.215,.416);
        float radius2=min(dot(front,front),dot(rear,rear));
        float core=exp(-radius2*1.19);
        vec3 wash=vec3(.148,.021,.079)*exp(-radius2*.97);
        col=col*(1.-.423*core)+wash*(1.+.38*uNight)*uLamps*(1.-step(.5,uInspect));
      }
    }
  }
  float dust=texture2D(uNoise,gl_FragCoord.xy/512.).b-.5;
  float fibre=texture2D(uNoise,gl_FragCoord.xy*vec2(.00094,.0034)).b-.5;
  float grazing=(1.-smoothstep(-.526,.326,vScreen.y))*(1.-.78*uOverhead);
  gl_FragColor=vec4(col+.018*dust+.104*fibre*grazing,1.);
}
