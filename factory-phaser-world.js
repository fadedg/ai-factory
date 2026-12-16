(() => {
  const sourceRooms = [...document.querySelectorAll("#factory .room")];
  const oldWorld = document.querySelector("#factory .world");
  const shell = document.querySelector("#factory .shell");
  if (!sourceRooms.length || !oldWorld || !shell) return;

  const mount = document.createElement("div");
  mount.id = "phaserFactoryWorld";
  mount.setAttribute("role", "application");
  mount.setAttribute("aria-label", "Interactive top-down pixel-art AI factory map. Tap a room to inspect it.");
  oldWorld.after(mount);
  oldWorld.hidden = true;

  const loadPhaser = () => {
    if (window.Phaser) return Promise.resolve();
    return new Promise((resolve,reject) => {
      const script=document.createElement("script");
      script.src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js";
      script.onload=resolve;
      script.onerror=()=>reject(new Error("The 2D game engine could not be loaded."));
      document.head.append(script);
    });
  };

  const roomData = sourceRooms.map((button,index)=>({
    title:button.dataset.title || "Factory room",
    description:button.dataset.desc || "",
    code:button.querySelector(".code")?.textContent || "",
    department:["COMMAND","INTELLIGENCE","PRODUCTION","INFRASTRUCTURE"][Math.floor(index/3)],
    connected:index===0,
    color:["#b87843","#4d91aa","#829a4d","#9364ad"][Math.floor(index/3)],
    index
  }));

  function startWorld(){
    const Phaser=window.Phaser;
    const W=900,H=1510, roomW=260,roomH=290;
    const positions=roomData.map((_,i)=>({x:35+(i%3)*285,y:38+Math.floor(i/3)*365}));
    const palette=[
      {floor:0x34302b,wall:0x75523b,trim:0xe3a45e,light:0xffbd68},
      {floor:0x243640,wall:0x467c8e,trim:0x74d8e8,light:0x76e6f2},
      {floor:0x303426,wall:0x697b43,trim:0xb2cb73,light:0xb5e17d},
      {floor:0x2b2638,wall:0x795a91,trim:0xc08be6,light:0xd2a2ff}
    ];

    class FactoryScene extends Phaser.Scene{
      constructor(){super("FactoryWorld");}
      create(){
        this.cameras.main.setBackgroundColor("#09080c");
        const bg=this.add.graphics();
        bg.fillStyle(0x0b090d,1).fillRect(0,0,W,H);
        // Walkways connect every room and all four department levels.
        bg.fillStyle(0x171318,1);
        bg.fillRect(18,330,W-36,34);bg.fillRect(18,695,W-36,34);bg.fillRect(18,1060,W-36,34);
        bg.fillRect(300,20,28,H-40);bg.fillRect(585,20,28,H-40);
        bg.lineStyle(2,0x5b4438,.55);
        [330,695,1060].forEach(y=>{bg.lineBetween(20,y+17,W-20,y+17);});
        [314,599].forEach(x=>bg.lineBetween(x,20,x,H-20));
        // Corridor floor lights.
        [330,695,1060].forEach(y=>{for(let x=48;x<W-30;x+=42){bg.fillStyle(0x986d4c,.6).fillRect(x,y+14,10,4);}});
        roomData.forEach((room,i)=>this.drawRoom(room,positions[i],palette[Math.floor(i/3)]));
        this.drawStairwells();
        this.drawManagerBot(positions[0].x+130,positions[0].y+190);
        this.add.text(22,8,"AI FACTORY  /  CENTRAL OPERATIONS COMPLEX",{fontFamily:"monospace",fontSize:"13px",color:"#e4c49f",letterSpacing:2}).setDepth(20);
        this.add.text(22,H-25,"TAP ANY ROOM TO INSPECT  ·  ONE AGENT CONNECTED",{fontFamily:"monospace",fontSize:"10px",color:"#a99686",letterSpacing:1}).setDepth(20);
      }
      drawRoom(room,pal,iPos){
        const x=iPos.x,y=iPos.y,g=this.add.graphics();
        // Exterior shadow, thick wall frame, inner floor.
        g.fillStyle(0x000000,.55).fillRoundedRect(x+5,y+7,roomW,roomH,4);
        g.fillStyle(pal.wall,1).fillRect(x,y,roomW,roomH);
        g.fillStyle(0x161319,1).fillRect(x+7,y+7,roomW-14,roomH-14);
        g.fillStyle(pal.floor,1).fillRect(x+12,y+12,roomW-24,roomH-24);
        // Pixel floor tiles with alternating shade and seams.
        for(let ty=y+14;ty<y+roomH-15;ty+=18){
          for(let tx=x+14;tx<x+roomW-15;tx+=18){
            const shade=((Math.floor((tx-x)/18)+Math.floor((ty-y)/18))%2)?0xffffff:0x000000;
            g.fillStyle(shade,shade===0xffffff?.035:.08).fillRect(tx,ty,16,16);
            g.lineStyle(1,0x08090b,.18).strokeRect(tx,ty,16,16);
          }
        }
        // Outer metal trim and corner rivets.
        g.lineStyle(3,pal.trim,1).strokeRect(x+3,y+3,roomW-6,roomH-6);
        [[12,12],[roomW-12,12],[12,roomH-12],[roomW-12,roomH-12]].forEach(([dx,dy])=>{
          g.fillStyle(0xe7c08c,1).fillCircle(x+dx,y+dy,2);
        });
        // Doorway threshold and floor path.
        g.fillStyle(0x100e12,1).fillRect(x+roomW/2-24,y+roomH-9,48,11);
        g.fillStyle(pal.trim,.8).fillRect(x+roomW/2-18,y+roomH-7,36,3);
        // Room-specific central feature.
        if(room.index===0){
          this.drawReactor(g,x+130,y+138,pal);
          this.drawDesk(g,x+130,y+220,pal);
          this.drawPlant(g,x+36,y+45);this.drawPlant(g,x+224,y+45);
          this.drawPlant(g,x+36,y+245);this.drawPlant(g,x+224,y+245);
        }else if(room.index===1||room.index===2){
          this.drawDesk(g,x+75,y+85,pal);this.drawDesk(g,x+185,y+85,pal);
          this.drawConsole(g,x+130,y+185,pal);this.drawPlant(g,x+35,y+245);this.drawPlant(g,x+225,y+245);
        }else if(room.index>=3&&room.index<=5){
          this.drawDesk(g,x+75,y+75,pal);this.drawDesk(g,x+185,y+75,pal);
          this.drawConsole(g,x+75,y+195,pal);this.drawConsole(g,x+185,y+195,pal);
          this.drawPlant(g,x+35,y+250);
        }else if(room.index>=6&&room.index<=8){
          this.drawDesk(g,x+75,y+75,pal);this.drawDesk(g,x+185,y+75,pal);
          this.drawConsole(g,x+130,y+185,pal);this.drawPlant(g,x+35,y+245);this.drawPlant(g,x+225,y+245);
        }else{
          this.drawServerRack(g,x+65,y+95,pal);this.drawServerRack(g,x+130,y+95,pal);this.drawServerRack(g,x+195,y+95,pal);
          this.drawConsole(g,x+130,y+220,pal);
        }
        // Label panel.
        g.fillStyle(0x100d11,.94).fillRoundedRect(x+12,y+12,roomW-24,35,3);
        this.add.text(x+20,y+19,room.code,{fontFamily:"monospace",fontSize:"11px",color:"#e0b57e",letterSpacing:1}).setDepth(5);
        const short=room.title.toUpperCase().replace("HEADQUARTERS","HQ").replace("VIDEO PRODUCTION STUDIO","VIDEO STUDIO").replace("OPERATIONS & APPROVAL ROOM","OPERATIONS").replace("PLANNING OBSERVATORY","PLANNING").replace("ENGINEERING WORKSHOP","ENGINEERING").replace("ANIMATION WORKSHOP","ANIMATION").replace("QUALITY CONTROL","QUALITY CONTROL").replace("POWER & NETWORK","POWER / NET").replace("DATA PROCESSING","DATA").replace("DEVELOPMENT LAB","DEV LAB").replace("RESEARCH CENTER","RESEARCH");
        this.add.text(x+20,y+roomH-48,short,{fontFamily:"monospace",fontSize:"12px",fontStyle:"bold",color:"#f2e7d9",letterSpacing:1}).setDepth(5);
        this.add.text(x+20,y+roomH-29,room.connected?"BOT 001 · ONLINE":"DEPARTMENT · PLANNED",{fontFamily:"monospace",fontSize:"8px",color:room.connected?"#83e9c2":"#b9a99b"}).setDepth(5);
        // Small glowing status lamp.
        const lamp=this.add.circle(x+roomW-20,y+25,4,room.connected?0x73f0bf:pal.light,1).setDepth(6);
        if(room.connected)this.tweens.add({targets:lamp,alpha:.35,duration:950,yoyo:true,repeat:-1});
        const zone=this.add.zone(x+roomW/2,y+roomH/2,roomW,roomH).setInteractive({useHandCursor:true}).setDepth(10);
        zone.on("pointerdown",()=>{if(window.openFactoryRoom)window.openFactoryRoom(room.index);});
        zone.on("pointerover",()=>{g.lineStyle(3,0xffd69a,1).strokeRect(x+2,y+2,roomW-4,roomH-4);});
        zone.on("pointerout",()=>{g.lineStyle(3,pal.trim,1).strokeRect(x+3,y+3,roomW-6,roomH-6);});
      }
      drawReactor(g,cx,cy,pal){
        g.fillStyle(0x171116,1).fillCircle(cx,cy,55);
        g.lineStyle(4,pal.trim,1).strokeCircle(cx,cy,48);
        g.lineStyle(2,0xffd18a,.8).strokeCircle(cx,cy,38);
        g.fillStyle(0x6b3b1d,1).fillCircle(cx,cy,28);
        g.fillStyle(0xff9d37,1).fillCircle(cx,cy,20);
        g.fillStyle(0xffdf86,1).fillCircle(cx,cy,10);
        
      }
      drawDesk(g,cx,cy,pal){
        g.fillStyle(0x101116,1).fillRoundedRect(cx-36,cy-23,72,48,3);
        g.fillStyle(0x78583e,1).fillRect(cx-39,cy-27,78,8);
        g.fillStyle(0x31566a,1).fillRect(cx-19,cy-48,38,24);
        g.fillStyle(0x79e6ec,1).fillRect(cx-14,cy-43,28,14);
        g.fillStyle(0x1a2730,1).fillRect(cx-12,cy-41,24,10);
        g.fillStyle(0x9fdfe1,.8).fillRect(cx-15,cy+25,30,4);
      }
      drawConsole(g,cx,cy,pal){
        g.fillStyle(0x11151b,1).fillRoundedRect(cx-31,cy-22,62,43,3);
        g.fillStyle(0x456b7d,1).fillRect(cx-28,cy-19,56,29);
        g.fillStyle(0x101b24,1).fillRect(cx-23,cy-15,46,20);
        g.fillStyle(pal.light,1).fillRect(cx-18,cy-10,5,3);
        g.fillStyle(pal.light,1).fillRect(cx-9,cy-10,5,3);
        g.fillStyle(pal.light,1).fillRect(cx,cy-10,5,3);
        g.fillStyle(0x6e9cac,1).fillRect(cx-7,cy+22,14,5);
      }
      drawServerRack(g,cx,cy,pal){
        g.fillStyle(0x111820,1).fillRoundedRect(cx-23,cy-43,46,86,3);
        g.fillStyle(0x365466,1).fillRect(cx-18,cy-37,36,74);
        for(let n=0;n<4;n++){
          g.fillStyle(0x0d1720,1).fillRect(cx-14,cy-31+n*17,28,12);
          g.fillStyle(n%2?0x66c9d0:0x83e8ba,1).fillRect(cx-10,cy-27+n*17,4,4);
          g.fillStyle(0x7b9baa,1).fillRect(cx-3,cy-26+n*17,18,2);
        }
      }
      drawPlant(g,x,y){
        g.fillStyle(0x463b2b,1).fillRect(x-10,y+8,20,12);
        g.fillStyle(0x557c43,1).fillRect(x-7,y-4,7,13);
        g.fillStyle(0x75a85b,1).fillRect(x+1,y-9,8,14);
        g.fillStyle(0x3e7149,1).fillRect(x-2,y-14,7,9);
      }
      drawStairwells(){
        const g=this.add.graphics();
        [350,715,1080].forEach(y=>{
          [25,875].forEach(x=>{
            g.fillStyle(0x2b2524,1).fillRect(x,y,0,0);
            for(let n=0;n<5;n++){g.fillStyle(n%2?0x87694f:0x554335,1).fillRect(x+n*7,y,5,25);}
            g.lineStyle(1,0xd6a36e,.7).strokeRect(x,y,35,25);
          });
        });
      }
      drawManagerBot(x,y){
        const bot=this.add.container(x,y);
        const shadow=this.add.ellipse(0,16,42,12,0x000000,.45);
        const body=this.add.graphics();
        body.fillStyle(0x5c8594,1).fillRoundedRect(-15,-13,30,27,6);
        body.fillStyle(0xd8f3f7,1).fillRoundedRect(-13,-25,26,25,7);
        body.fillStyle(0x10232d,1).fillRoundedRect(-10,-20,20,13,4);
        body.fillStyle(0x5ff0f0,1).fillRect(-6,-16,4,4);body.fillStyle(0x5ff0f0,1).fillRect(3,-16,4,4);
        body.fillStyle(0x8ab4c2,1).fillRect(-11,11,7,7);body.fillStyle(0x8ab4c2,1).fillRect(4,11,7,7);
        body.lineStyle(2,0x70e7ef,1).lineBetween(0,-25,0,-36);
        body.fillStyle(0x70e7ef,1).fillCircle(0,-38,3);
        bot.add([shadow,body]).setDepth(12);
        this.tweens.add({targets:bot,x:{from:x-22,to:x+22},duration:4200,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});\n        this.tweens.add({targets:bot,y:y-4,duration:520,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
        this.tweens.add({targets:body,angle:3,duration:1100,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
      }
    }

    const game=new Phaser.Game({
      type:Phaser.AUTO,
      parent:mount,
      width:W,
      height:H,
      backgroundColor:"#09080c",
      pixelArt:true,
      antialias:false,
      roundPixels:true,
      scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH,width:W,height:H},
      render:{pixelArt:true,antialias:false,roundPixels:true},
      scene:[FactoryScene]
    });
    window.aiFactoryPhaserGame=game;
  }

  loadPhaser().then(startWorld).catch(error=>{
    mount.innerHTML='<div class="factory-world-error">The pixel-art world could not load. Please check your connection and refresh.</div>';
    console.error("Factory world failed to start:",error);
  });
})();