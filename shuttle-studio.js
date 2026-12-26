// Shared shuttle and post-processing. Uses the existing WebGL context and no network textures.
import * as T from "./three.module.min.js";
const tau = Math.PI * 2;

// Reflect long studio softboxes and two coloured strip lights in the ferrule.
export function studioMap(renderer) {
  const room = new T.Scene();
  room.background = new T.Color(0x07152a);
  function panel(x,y,z,w,h,color,power) {
    const material = new T.MeshBasicMaterial({ color, side: T.DoubleSide });
    material.color.multiplyScalar(power);
    const plane = new T.Mesh(new T.PlaneGeometry(w,h), material);
    plane.position.set(x,y,z);
    plane.lookAt(0,0,0);
    room.add(plane);
  }
  panel(-3,4,3,5,1.3,0xeafdff,5);
  panel(4,0,2,0.6,7,0xe1ffcb,4);
  panel(-4,0,-2,1.5,8,0x12eaff,8);
  panel(3,-4,-2,5,1.2,0xbaff10,6);
  panel(0,5,-3,7,0.4,0x68eaff,6);
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0, 0.1, 30);
  pmrem.dispose();
  room.children.forEach(p => { p.material.dispose(); p.geometry.dispose(); });
  return target.texture;
}

function texture(w,h,paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w,h);
  const map = new T.CanvasTexture(c);
  map.anisotropy = 4;
  return map;
}

// Diagonal barbs meet the quill, with a fine comb at the free edge.
function plumage() {
  return texture(256,1024,(ctx,w,h) => {
    const fill = ctx.createLinearGradient(0,0,w,0);
    for (const [u,color] of [[0,"#59687d"],[.15,"#a0b6c8"],[.46,"#f5feff"],
      [.51,"#c6d4d8"],[.76,"#9ab5c6"],[.97,"#d5f8ff"],[1,"#ffffff"]])
      fill.addColorStop(u,color);
    ctx.fillStyle = fill;
    ctx.fillRect(0,0,w,h);
    for(let i=-4; i<108; i++) {
      const y=i*10+Math.sin(i*4)*2;
      for (const sign of [-1,1]) {
        ctx.beginPath();
        ctx.moveTo(128,y);
        ctx.quadraticCurveTo(128+sign*62,y-10,128+sign*133,y-56);
        ctx.strokeStyle=i%3 ? "#0c38543d" : "#ffffff8a";
        ctx.lineWidth=2.4;
        ctx.stroke();
      }
    }
    ctx.fillStyle="#ffffff";
    ctx.fillRect(125,0,6,h);
  });
}

function vane() {
  const geometry = new T.PlaneGeometry(1,1,12,48);
  const {position, uv} = geometry.attributes;
  for (let i=0; i<position.count; i++) {
    const u = 2*uv.getX(i)-1, v=uv.getY(i);
    // Oval end caps and straight, overlapping shoulders.
    const tip = Math.sqrt(Math.max(0, 1 - Math.pow(2*v-1, 8)));
    const width = (.185+.119*v)*tip;
    const x = u*width;
    const y = -.17+1.82*v;
    // Curved, pitched vanes overlap in a common direction around the skirt.
    const z = .596+.56*v-.26*x-.062*u*u*tip;
    position.setXYZ(i,x,y,z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function makeShuttle() {
  const body = new T.Group();
  function part(geometry,material,y=0) {
    const item = new T.Mesh(geometry,material);
    item.position.y=y;
    body.add(item);
    return item;
  }
  const physical = opts => new T.MeshPhysicalMaterial(opts);
  const pearl = physical({color:0xd6e7ef,roughness:.44,clearcoat:.43,clearcoatRoughness:.25});
  const carbon = physical({color:0x081525,metalness:.59,roughness:.24,clearcoat:1});
  const metal = physical({color:0xbcd5e0,metalness:.96,roughness:.16,clearcoat:.5});
  const neon = (color,power) => physical({color,emissive:color,emissiveIntensity:power,roughness:.23});
  const cyan=neon(0x17eaff,2.4), lime=neon(0xc1ff22,2.2);
  const shape = [];
  for (let j=0;j<=24;j++) {
    const t = j*Math.PI/48;
    shape.push(new T.Vector2(.449*Math.sin(t),-1.19-.454*Math.cos(t)));
  }
  for (const [r,y] of [[.453,-1.03],[.451,-.99],[.436,-.96],[0,-.96]])
    shape.push(new T.Vector2(r,y));
  part(new T.LatheGeometry(shape,80),pearl);
  part(new T.CylinderGeometry(.454,.46,.245,80),carbon,-.86);
  function ring(y,radius,gauge,mat) {
    part(new T.TorusGeometry(radius,gauge,8,80),mat,y).rotation.x=Math.PI/2;
  }
  ring(-.981,.448,.014,metal);
  ring(-.937,.456,.013,cyan);
  ring(-.797,.455,.018,lime);
  ring(-.751,.444,.018,metal);
  const sheet = plumage();
  sheet.colorSpace = T.SRGBColorSpace;
  const blade = physical({
    map:sheet,color:0xd5edff,roughness:.42,metalness:.08,
    transparent:true,opacity:.84,depthWrite:false,side:T.DoubleSide,
    sheen:.4,sheenColor:new T.Color(0x71d9f1),sheenRoughness:.6,
  });
  const quill=physical({color:0xe8faff,roughness:.32,metalness:.21});
  const featherGeometry=vane();
  const stems=new T.InstancedMesh(new T.CylinderGeometry(.006,.031,2.505,8),quill,16);
  const transform=new T.Object3D();
  for (let i=0; i<16; i++) {
    const angle=tau*i/16;
    const feather=part(featherGeometry,blade);
    feather.rotation.y=angle;
    // Give Three a centre for transparent sorting around the hollow cone.
    featherGeometry.computeBoundingSphere();
    transform.position.set(.766*Math.sin(angle),.45,.766*Math.cos(angle));
    transform.rotation.set(.306,angle,0,"YXZ");
    transform.updateMatrix();
    stems.setMatrixAt(i,transform.matrix);
  }
  body.add(stems);
  ring(-.44,.546,.019,pearl);
  ring(-.35,.575,.021,pearl);
  ring(-.308,.588,.009,cyan);
  body.rotation.set(-.41,.18,-1.03,"ZXY");
  body.position.set(-.15,-.35,0);
  return body;
}

// Extract highlights and blur horizontally and vertically at reduced resolution.
export function glowPass(renderer, low) {
  const hdr=renderer.extensions.has("EXT_color_buffer_float");
  const type=hdr ? T.HalfFloatType : T.UnsignedByteType;
  const base = new T.WebGLRenderTarget(1,1,{type,samples:0});
  const blur = new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
  const quad = new T.Mesh(new T.PlaneGeometry(2,2));
  const camera = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const size = new T.Vector2();
  const pass = new T.ShaderMaterial({
    transparent:true,blending:T.NoBlending,depthTest:false,depthWrite:false,
    uniforms:{original:{value:base.texture}, source:{value:null}, stepUV:{value:new T.Vector2()},
      horizontal:{value:true},strength:{value:low ? .17 : .34}},
    vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D source,original;
      uniform vec2 stepUV;
      uniform bool horizontal;
      uniform float strength;
      void main(){
        vec3 glow=vec3(0.);
        float total=0.;
        const int radius = ${low ? 3 : 7};
        for(int i=-radius;i<=radius;i++){
          float t=float(i)*7.0/float(radius);
          vec3 c=texture2D(source,coord+t*stepUV).rgb;
          float w=exp(-.08*t*t);
          if(horizontal)c*=smoothstep(.34,1.25,max(c.r,max(c.g,c.b)));
          glow+=min(c,vec3(4.))*w;
          total+=w;
        }
        glow/=total;
        if(horizontal){gl_FragColor=vec4(glow,1.);return;}
        vec4 raw=texture2D(original,coord);
        vec3 rgb=raw.rgb+strength*glow;
        rgb=rgb/(1.+rgb*.72);
        gl_FragColor=vec4(rgb,raw.a);
        #include <colorspace_fragment>
        gl_FragColor.a=max(raw.a,max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)));
      }`
  });
  quad.material=pass;
  const u=pass.uniforms;
  return (scene,view,limited=low) => {
    renderer.getDrawingBufferSize(size);
    const divisor=limited?4:3;
    u.strength.value=limited?.17:.34;
    base.setSize(size.x,size.y);
    blur.setSize(Math.ceil(size.x/divisor),Math.ceil(size.y/divisor));
    renderer.setRenderTarget(base);
    renderer.render(scene,view);
    u.horizontal.value=true;
    u.source.value=base.texture;
    u.stepUV.value.set(.0032*size.y/size.x,0);
    renderer.setRenderTarget(blur);
    renderer.render(quad,camera);
    u.horizontal.value=false;
    u.source.value=blur.texture;
    u.stepUV.value.set(0,.0032);
    renderer.setRenderTarget(null);
    renderer.render(quad,camera);
  };
}

