attribute vec3 origin;
attribute vec4 params;
uniform float uWeatherTime;
uniform vec3 uLampColor;
uniform float uTheme;
uniform float uDanger;
uniform sampler2D uVoltage;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
#ifdef DREAM_RIBBON
uniform mat3 uCityFrame;
uniform vec3 uCityShift;
#endif
varying vec2 vOffset;
varying vec4 vTint;
varying vec2 vSteam;
void main(){
  vOffset=position.xy;
  vec3 location=origin;
  vec2 extent;
  vec3 source=origin;
#ifdef DREAM_RIBBON
  if(params.x==0. || params.x>1.) source=uCityFrame*origin+uCityShift;
  else {
    source=twistRibbon(origin);
    location=source;
  }
#endif
  float distanceToEye=distance(cameraPosition,source);
  if(params.x==0.){
    float age=fract(params.y+uWeatherTime*params.z);
    float fold=age*age;
    float scale=.77+params.w*.57;
    // Buoyancy dominates at the lip. Farther up the crosswind spreads
    // the plume and carries it towards the leeward side of the chimneys.
    location+=vec3(27.*fold,age*(15.+scale*3.),-37.*fold);
    location.xz+=vec2(sin(params.w*13.+age*5.),cos(params.w*8.+age*4.))*age*2.94;
#ifdef DREAM_RIBBON
    location=uCityFrame*location+uCityShift;
#endif
    extent=vec2(1.18,1.)*(2.1+15.6*age)*scale;
    vec3 tint=mix(vec3(.814,.467,.357),vec3(.54,.626,.721),smoothstep(.0,.22,age));
    float density=smoothstep(.0,.064,age)*(1.-smoothstep(.34,1.,age));
    vTint=vec4(tint,.52*density*(1.-smoothstep(81.,314.,distanceToEye)));
    vSteam=vec2(age,params.w);
  } else if(params.x>1.) {
    bool beacon=params.x==3.;
    location=source;
    float fade=(1.-smoothstep(103.,296.,distanceToEye))*smoothstep(2.2,9.,distanceToEye);
    float radius=(beacon?1.23:1.94)+min(165.,distanceToEye)*.023;
    extent=vec2(1.,.89)*radius;
    vec3 hue=beacon?vec3(1.,.083,.035):vec3(1.,.531,.196);
    vTint=vec4(hue,fade*(beacon?.74:.37));
    vSteam=vec2(-1.);
  } else {
    bool tube=params.x<0.;
    vec3 color=tube?(uTheme==0.?uSecondary:uPrimary):uLampColor;
    float power=tube?.143:uTheme==0.?.44:uTheme==2.?.32:.137;
    float falloff=(1.-smoothstep(28.,176.,distanceToEye))*smoothstep(.6,4.2,distanceToEye);
    extent=vec2(tube?3.59:3.27,tube?1.67:3.25);
    if(uDanger>.5) {
      int key=int(params.y);
      float voltage=texelFetch(uVoltage,ivec2(key/4,0),0)[key%4];
      color=tube?vec3(.58,.8,1.):vec3(.49,.75,1.37);
      power=(tube?.22:.43)*voltage;
      falloff*=1.-smoothstep(43.,137.,distanceToEye);
    }
    vTint=vec4(color,power*falloff);
    vSteam=vec2(-1.);
  }
  vec4 eye=viewMatrix*vec4(location,1.);
  eye.xy+=position.xy*extent;
  if(params.x!=0.) eye.z+=params.x>1.?.36:.139;
  gl_Position=vTint.a>.001 ? projectionMatrix*eye : vec4(2.,2.,2.,1.);
}
