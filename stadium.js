// One locally painted environment for WebGL and the canvas fallback.
// Draw the stands once. Thousands of crowd lights do not need animation frames.
export function paintStadium(width, height) {
  const picture = document.createElement("canvas");
  picture.width = width;
  picture.height = height;
  const c = picture.getContext("2d");
  c.scale(width/1800, height/1000);
  let seed = 91;
  function noise() {
    seed = (16807*seed) % 2147483647;
    return seed / 2147483647;
  }
  function halo(x,y,w,h,color) {
    c.save();
    c.translate(x,y);
    c.scale(w,h);
    const fill = c.createRadialGradient(0,0,0,0,0,1);
    fill.addColorStop(0,color);
    fill.addColorStop(1,"transparent");
    c.fillStyle = fill;
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
  function path(color, weight, x1,y1,x2,y2) {
    c.strokeStyle=color;
    c.lineWidth=weight;
    c.beginPath();
    c.moveTo(x1,y1);
    c.lineTo(x2,y2);
    c.stroke();
  }
  c.fillStyle = "#030917";
  c.fillRect(0,0,1800,1000);
  c.globalCompositeOperation = "lighter";
  halo(1260,350,850,455,"#034960");
  halo(1650,405,420,340,"#134a2e");
  halo(820,430,520,300,"#013966");
  const level = x => 396 - 112*((x-900)/900)**2;
  for (let i=0;i<11500;i++) {
    const x=noise()*1800, y=level(x)+noise()*134-15;
    const intensity=noise()**6;
    c.fillStyle = 'rgba(90,195,244,'+intensity*.47+')';
    c.fillRect(x,y,noise()*3.3,1+noise()*2);
  }
  for(const offset of [0, 48, 92]) {
    c.beginPath();
    for(let x=-1;x<1803;x+=4) c.lineTo(x,level(x)+offset);
    c.strokeStyle = offset===48 ? "#00c7ee83" : "#54defb66";
    c.shadowColor = "#41ecff";
    c.shadowBlur = 10;
    c.lineWidth=2;
    c.stroke();
    c.shadowBlur=0;
    for(let x=0;x<1800;x+=8) {
      c.fillStyle=noise()>.96?"#82faff":"#3baace8a";
      c.fillRect(x,level(x)+offset-6,4,1);
    }
  }
  for(let n=0;n<8;n++) {
    const x=80+n*246;
    const y=27+78*Math.sin(n*.45);
    const slant=(900-x)*.39;
    c.save();
    c.translate(x,y);
    c.transform(1,(900-x)*.00021,0,1,0,0);
    for (let i=0;i<8;i++){
      const ray = c.createLinearGradient(0,0,slant,420);
      ray.addColorStop(0,"#5ae1ff10");
      ray.addColorStop(1,"#008cc800");
      c.fillStyle = ray;
      const end=slant-190+noise()*380;
      c.beginPath();
      c.moveTo(-55+i*14,0);
      c.lineTo(end-80,430);
      c.lineTo(end+80,440);
      c.lineTo(-45+i*14,0);
      c.fill();
    }
    halo(0,0,240,120,"#0c8adc83");
    halo(0,0,108,35,"#35c6ff84");
    path("#18b2f466",1,-152,0,152,0);
    for(let k=-5;k<=5;k++) {
      const x=k*12;
      for(const y of [-5,4]){
        c.fillStyle=noise()>.12?"#aafaff":"#2faddc";
        c.fillRect(x-4,y-2,8,4);
        halo(x,y,13,13,"#5dfaff90");
      }
    }
    c.restore();
  }
  for(let i=0;i<60;i++){
    const x=noise()*1800, y=455+noise()*65;
    halo(x,y,120+noise()*280,28+noise()*56,"#147ca00d");
  }
  for(let i=0;i<95;i++) {
    const x=noise()*1800;
    halo(x,level(x)+noise()*60,noise()*17,4,"#7fffffa8");
  }
  halo(1300,430,570,106,"#0087bf42");
  return picture;
}
