import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Keep the middle of the image sharp while the outer buildings streak past.
export function createLens(){
  return new ShaderPass({
    uniforms:{tDiffuse:{value:null},rush:{value:0},dive:{value:0}},
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;
      uniform float rush,dive;
      varying vec2 vUv;
      void main(){
        vec2 p=vUv-.5;
        float edge=smoothstep(.19,.7,length(p));
        vec3 col=texture2D(tDiffuse,vUv).rgb;
        if(rush*edge>.01){
          for(int i=1;i<=5;i++) col+=texture2D(tDiffuse,vUv-p*float(i)*.008*rush*edge).rgb;
          col/=6.;
        }
        // The glass canyon falls into cool skylight during the steep descent.
        col*=mix(vec3(1.),vec3(.57,.84,1.26),dive);
        float luma=dot(col,vec3(.2126,.7152,.0722));
        col=mix(vec3(luma),col,1.09);
        col+=vec3(.004,.006,.016)*exp(-luma*6.);
        gl_FragColor=vec4(max(vec3(0.),col)*(1.-.27*edge),1.);
      }`
  });
}

export function flightView(speed,vertical,airborne,swinging){
  const dive=airborne&&!swinging?THREE.MathUtils.smoothstep(-vertical,9,56):0;
  const rush=THREE.MathUtils.smoothstep(speed,22,72);
  return {dive,rush,fov:Math.min(95,65+15*THREE.MathUtils.smoothstep(speed,0,42)+15*dive)};
}
