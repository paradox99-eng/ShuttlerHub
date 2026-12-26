import * as T from "./three.module.min.js";
import { studioMap, glowPass, makeShuttle } from "./shuttle-studio.js";
import { paintStadium } from "./stadium.js";

const V = T.Vector3;
const lerp = T.MathUtils.lerp;
const ease = (a,b,value) => T.MathUtils.smoothstep(value,a,b);
const tau = 2*Math.PI;

// The playing surface is in metres. Signed distances keep the doubles and
// service lines sharp in perspective, with one draw call for the entire floor.
function courtFloor(scene, sky) {
  const spot = new V();
  const floor = new T.Mesh(new T.PlaneGeometry(90,90),
    new T.ShaderMaterial({
      uniforms: { sky:{value:sky}, shuttle:{value:spot} },
      vertexShader:`
        varying vec3 world;
        varying vec4 clipPoint;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
          clipPoint=gl_Position;
        }`,
      fragmentShader:`
        varying vec3 world;
        varying vec4 clipPoint;
        uniform sampler2D sky;
        uniform vec3 shuttle;
        float grain(vec2 p){
          vec3 p3=fract(vec3(p.xyx)*.1031);
          p3+=dot(p3,p3.yzx+33.33);
          return fract((p3.x+p3.y)*p3.z);
        }
        vec3 stripe(float d,float width,vec3 hue){
          float aa = clamp(fwidth(d)*.8,.002,.08);
          return hue*(1.-smoothstep(width-aa,width+aa,d)+.6*exp(-d*20.)+.13*exp(-d*4.));
        }
        void main(){
          vec2 q=abs(world.xz);
          float range=length(world-cameraPosition);
          float rough=grain(floor(world.xz*vec2(38.,280.)))-.5;
          vec3 ray=normalize(world-cameraPosition);
          vec2 uv=vec2(.50+.56*ray.x,.5-1.47*ray.y);
          uv+=vec2(.008,.048)*rough;
          vec3 reflection=texture2D(sky,uv,2.).rgb;
          vec3 c=vec3(.002,.010,.024)+reflection*vec3(.26,.36,.45);
          c+=vec3(.0,.13,.165)*exp(-.38*abs(q.y-2.));
          c+=vec3(.07,.14,.005)*exp(-1.75*abs(world.x-2.8));
          c*=1.+.28*rough;
          vec3 ice=vec3(.025,1.48,1.86), lime=vec3(.78,1.37,.09);
          float sideline=max(abs(q.x-3.05),q.y-6.7);
          float singles=max(abs(q.x-2.59),q.y-6.7);
          float service=max(q.x-3.05,min(abs(q.y-1.98),abs(q.y-5.94)));
          float endline=max(q.x-3.05,abs(q.y-6.7));
          float mid=max(max(q.x,1.98-q.y),q.y-6.7);
          c+=stripe(min(sideline,endline),.019,ice);
          c+=stripe(singles,.013,lime)*.75;
          c+=stripe(min(service,mid),.014,ice)*.62;
          vec2 delta=(world.xz-shuttle.xz);
          c+=vec3(.14,.55,.42)*exp(-dot(delta,delta)/(0.05+shuttle.y*.37)) / (1.+shuttle.y*2.);
          float haze=1.-exp(-.00034*range*range*range);
          vec3 distanceColor=texture2D(sky,clipPoint.xy/clipPoint.w*.5+.5).rgb;
          vec3 mist=mix(vec3(.005,.065,.104),distanceColor,smoothstep(10.,30.,range));
          gl_FragColor=vec4(mix(c,mist,haze),1.);
        }`,
    }));
  floor.rotation.x = -Math.PI/2;
  scene.add(floor);
  return spot;
}

function addNet(scene) {
  const texture = document.createElement("canvas");
  texture.width=256; texture.height=64;
  const ctx=texture.getContext("2d");
  ctx.strokeStyle="#89cad7be";
  ctx.lineWidth=1.4;
  ctx.strokeRect(0,0,256,64);
  for(let i=0;i<256;i+=16) ctx.fillRect(i,0,1.7,64);
  for(let i=0;i<64;i+=16) ctx.fillRect(0,i,256,1.7);
  const grid=new T.CanvasTexture(texture);
  grid.wrapS=grid.wrapT=T.RepeatWrapping;
  grid.repeat.set(9,4.5);
  const fabric=new T.Mesh(new T.PlaneGeometry(6.1,.76),
    new T.MeshBasicMaterial({map:grid,color:0x275a75,transparent:true,opacity:.88,side:T.DoubleSide}));
  fabric.position.y=1.155;
  scene.add(fabric);
  function bar(x,y,w,h,color) {
    const item=new T.Mesh(new T.BoxGeometry(w,h,.038),new T.MeshBasicMaterial({color}));
    item.position.set(x,y,0); scene.add(item);
  }
  for(const side of [-1,1]) {
    bar(side*3.05,.785,.053,1.57,0x122d46);
    bar(side*3.05,.788,.015,1.54,0x40faff);
    bar(side*3.05,1.56,.069,.11,0xc0ff38);
  }
  bar(0,1.535,6.1,.026,0x91eef6);
  bar(0,.775,6.1,.011,0x4292a9);
}

// A field of points converges on the actual feather and cork vertices.
function formation(body, low) {
  const count=low?420:1250, origin=[], finish=[], color=[];
  const parts=body.children.filter(x=>x.isMesh && !x.isInstancedMesh);
  parts.forEach(x=>x.updateMatrix());
  const point=new V();
  for(let i=0;i<count;i++) {
    const part=parts[i%parts.length];
    const array=part.geometry.attributes.position;
    point.fromBufferAttribute(array,(i*113+43)%array.count).applyMatrix4(part.matrix);
    finish.push(...point.toArray());
    origin.push(6*Math.sin(i*71),4*Math.sin(i*3),2.7*Math.cos(i*39));
    color.push(...(i%4?[.15,1.9,2]:[1.3,2,.04]));
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(origin,3));
  geometry.setAttribute("finish", new T.Float32BufferAttribute(finish,3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(color,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending,
    uniforms:{phase:{value:0}},
    vertexShader:`
      attribute vec3 finish;uniform float phase;varying vec3 tint;
      void main(){
        float t=smoothstep(0.,.8,phase-.12*abs(position.z)*.37);
        vec3 p=mix(position,finish,t);
        tint=color*(1.-smoothstep(.72,1.,phase));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=2.6;
      }`,
    fragmentShader:`varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.-smoothstep(.1,.5,length(gl_PointCoord-.5)));}`,
  });
  const points=new T.Points(geometry,material);
  body.add(points);
  const surfaces=body.children.filter(x=>x!==points);
  return phase=>{
    material.uniforms.phase.value=phase;
    points.visible=phase<1;
    surfaces.forEach(item=>item.visible=phase>.66);
  };
}

// A bundle of tapered filaments with a luminous core and transparent edges.
function wake(scene,low) {
  const steps=48, bands=low?7:15;
  const geometry=new T.PlaneGeometry(1,1,steps,1);
  const lines=[];
  for(let i=0;i<bands;i++) {
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
      uniforms:{color:{value:new T.Color(i%3?0x24dfff:0xc3ff36)},power:{value:1}},
      vertexShader:`varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 tex;uniform float power;uniform vec3 color;
        void main(){
          float r=abs(tex.y-.5)*2.;
          float glow=pow(1.-r,4.)+2.*exp(-r*43.);
          gl_FragColor=vec4(color*glow,power*smoothstep(0.,.17,tex.x)*(1.-smoothstep(.45,1.,tex.x)));
        }`,
    });
    const ribbon=new T.Mesh(geometry.clone(),mat);
    ribbon.frustumCulled=false;
    scene.add(ribbon);lines.push(ribbon);
  }
  return (bird,flight,time,power)=>{
    lines.forEach((line,i)=>{
      line.visible=power>.01;
      if(!line.visible)return;
      const p=line.geometry.attributes.position;
      const k=(i%3===0?1:-1)*(.25+.7*i/bands);
      const width=i<3?.14:.012+(i%4)*.009;
      line.material.uniforms.power.value=power*(i<3?.29:.64);
      for(let a=0;a<=steps;a++){
        const u=a/steps;
        const x=bird.x+.12+u*3.72*(1.-flight*.72);
        const y=bird.y+.025+u*(1.76-flight*.85)+k*(u+.43)*.34
          +u*.24*Math.sin(6*u+k+time*.41)-u*u*.66;
        const z=bird.z-.21+u*flight*2.37;
        for(let j=0;j<2;j++)p.setXYZ(a+j*(steps+1),x,y+(j-.5)*width*(1+u),z);
      }
      p.needsUpdate=true;
    });
  };
}

export function createRally(renderer, low, racket) {
  const scene=new T.Scene();
  const sky=new T.CanvasTexture(paintStadium(low?1024:1920,low?576:1080));
  sky.colorSpace=T.SRGBColorSpace;
  scene.background=sky;
  scene.environment=studioMap(renderer);
  scene.environmentIntensity=.57;
  const camera=new T.PerspectiveCamera(50,1,.03,68);
  const floorSpot=courtFloor(scene,sky);
  addNet(scene);
  const bird=makeShuttle();
  scene.add(bird,racket);
  const form=formation(bird,low);
  const trail=wake(scene,low);
  const draw=glowPass(renderer,low);
  const addLight=(x,y,z,color,intensity)=>{
    const key=new T.DirectionalLight(color,intensity);
    key.position.set(x,y,z);scene.add(key);
  };
  addLight(-4,5,4,0xe3faff,1.65);
  addLight(-3,4,-2,0x00daff,5.7);
  addLight(2,-3,-1,0xb3ff19,3.65);
  const dustGeometry=new T.BufferGeometry();
  const dust=[],colors=[];
  for(let i=0;i<(low?52:186);i++){
    dust.push(3.7*Math.sin(i*37),1.1+2.8*Math.abs(Math.sin(i*53)),2+1.6*Math.sin(i*41));
    colors.push(...(i%3?[.06,1.4,2]:[1.1,2,.04]));
  }
  dustGeometry.setAttribute("position",new T.Float32BufferAttribute(dust,3));
  dustGeometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const motes=new T.Points(dustGeometry,new T.PointsMaterial({
    size:.009,vertexColors:true,transparent:true,opacity:.72,depthWrite:false,blending:T.AdditiveBlending,
  }));
  scene.add(motes);
  const ripple=new T.Mesh(new T.RingGeometry(.979,1,96),new T.MeshBasicMaterial({
    color:0x91faff,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  }));
  scene.add(ripple);
  const racketCentre=new V(), hit=new V();
  return function render(aspect,p,time,angle,tilt,limited,portrait) {
    const ready=ease(0,.27,p), flight=ease(.30,.88,p), impact=ease(.29,.42,p);
    const size=portrait?Math.min(.35,.51*aspect):Math.min(.41,.255*aspect);
    const scale=lerp(size*2.8/3.45,.115,ready);
    const startX=portrait?.124:.212;
    const startY=portrait?-.018:.139;
    const z=3.42-7.38*flight;
    const hover=Math.sin(time*1.33);
    const idle = portrait ? 0 : 1-ready;
    const pop=Math.max(ease(0,.025,p),ease(0,1.35,time));
    bird.scale.setScalar(lerp(scale,.067,flight)*(.84+.16*ease(.6,1,pop)));
    bird.position.set(
      lerp(lerp(startX*aspect*2.8,.26,ready),-.52,flight) + idle*.08*Math.sin(time*.95),
      lerp(1.86+2.8*startY,2.72,ready) + hover*(.044*(1-ready)+.09*idle)
        -2.61*flight+3.5*flight*(1-flight), z);
    bird.rotation.set(-.34-.09*Math.sin(time*.78)+impact*.75,.23+(.1+.28*idle)*Math.sin(time*.63),
      -1.04+(.04+.09*idle)*hover+ready*1.58-impact*1.51+flight*.72,"ZXY");
    form(pop);
    floorSpot.copy(bird.position);
    const sweep=ease(.095,.32,p);
    racket.visible=p>.08 && p<.47;
    if(racket.visible) {
      const k=(1-sweep)*1.4;
      racket.scale.setScalar(.43);
      racket.rotation.set(.32+sweep*.31,-.54-.26*sweep,-1.8+1.24*sweep+impact*1.48,"ZXY");
      racketCentre.set(0,.89*.43,0).applyEuler(racket.rotation);
      hit.set(.34+k*1.9-impact*2.2,2.56+k*.36-impact*1.47,3.62+k*.27-impact*.65);
      racket.position.copy(hit).sub(racketCentre);
    }
    const burst=ease(.308,.47,p);
    const landing=ease(.86,.996,p);
    ripple.visible=(burst>0 && burst<1) || (landing>0 && landing<1);
    ripple.rotation.x=landing>0?-Math.PI/2:0;
    ripple.scale.setScalar(.03+1.02*(landing||burst));
    ripple.material.opacity=1-(landing||burst);
    if(landing>0)ripple.position.set(-.52,.012,-3.96);
    else ripple.position.set(.26,2.67,3.4);
    motes.position.y=.14*Math.cos(time*.29);
    motes.position.x=.19*Math.sin(time*.36);
    motes.geometry.setDrawRange(0,limited?52:dust.length/3);
    trail(bird.position,flight,time,ease(.63,1,pop)*(1-ease(.06,.25,p)+ease(.305,.4,p)-ease(.69,.87,p)));
    camera.aspect=aspect;
    camera.fov=lerp(50,45,ready);
    camera.position.set(
      -.6*flight+.37*Math.sin(flight*Math.PI)+angle*.18,
      lerp(1.86,2.48,ready)+tilt*.12+flight*(1.4-2.41*flight),
      z+lerp(3,portrait?3.25:2.4,ready)-flight*.77);
    camera.lookAt(lerp(0,bird.position.x,ready)+angle*.055,
      lerp(1.86,bird.position.y+.015,ready)+tilt*.042, z);
    camera.updateProjectionMatrix();
    draw(scene,camera,limited);
  };
}
