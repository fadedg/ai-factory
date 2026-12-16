(() => {
  const sourceRooms = [...document.querySelectorAll("#factory .room")];
  const oldWorld = document.querySelector("#factory .world");
  const shell = document.querySelector("#factory .shell");
  if (!sourceRooms.length || !oldWorld || !shell) return;

  const mount = document.createElement("div");
  mount.id = "phaserFactoryWorld";
  mount.setAttribute("role", "application");
  mount.setAttribute("aria-label", "Interactive top-down 2D futuristic AI command vessel. Tap a department to inspect it.");
  oldWorld.after(mount);
  oldWorld.hidden = true;

  const loadPhaser = () => {
    if (window.Phaser) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("The 2D game engine could not be loaded."));
      document.head.append(script);
    });
  };

  const selectedRooms = [0, 3, 4, 6, 7, 9];
  const roomData = selectedRooms.filter(index => sourceRooms[index]).map(index => {
    const button = sourceRooms[index];
    const departmentIndex = index === 0 ? 0 : index <= 5 ? 1 : index <= 8 ? 2 : 3;
    return {
      title: button.dataset.title || "Factory compartment",
      description: button.dataset.desc || "",
      code: button.querySelector(".code")?.textContent || "",
      department: ["COMMAND", "INTELLIGENCE", "PRODUCTION", "INFRASTRUCTURE"][departmentIndex],
      connected: index === 0,
      index
    };
  });

  function startWorld() {
    const Phaser = window.Phaser;
    const W = 900, H = 1380;
    const layouts = [
      { x: 260, y: 135, w: 380, h: 215, type: "bridge" },
      { x: 82, y: 405, w: 335, h: 235, type: "lab" },
      { x: 483, y: 405, w: 335, h: 235, type: "observatory" },
      { x: 82, y: 710, w: 335, h: 235, type: "animation" },
      { x: 483, y: 710, w: 335, h: 235, type: "studio" },
      { x: 260, y: 1015, w: 380, h: 235, type: "reactor" }
    ];
    const palette = [
      { floor: 0x182c3b, wall: 0x456b83, trim: 0x65e6f2, light: 0x8af8ff },
      { floor: 0x172b37, wall: 0x315d76, trim: 0x58cfe6, light: 0x83edff },
      { floor: 0x20243b, wall: 0x514c87, trim: 0xa28bff, light: 0xc1aaff },
      { floor: 0x1c2639, wall: 0x3c6487, trim: 0x69c9ff, light: 0x91e6ff }
    ];

    class FactoryScene extends Phaser.Scene {
      constructor() { super("FactoryVessel"); }

      create() {
        this.cameras.main.setBackgroundColor("#050912");
        this.drawSpace();
        this.drawVessel();
        this.drawDeckSystems();
        roomData.forEach((room, i) => {
          const layout = layouts[i];
          const pal = palette[room.index === 0 ? 0 : room.index <= 5 ? 1 : room.index <= 8 ? 2 : 3];
          this.drawCompartment(room, pal, layout);
        });
        this.drawWalkways();
        this.drawHolographicCore();
        this.drawManagerBot(450, 250);
        this.drawHud();
      }

      drawSpace() {
        const g = this.add.graphics();
        g.fillStyle(0x050912, 1).fillRect(0, 0, W, H);
        for (let i = 0; i < 170; i++) {
          const x = (i * 137) % W;
          const y = (i * 239) % H;
          const r = i % 9 === 0 ? 2 : 1;
          g.fillStyle(i % 4 === 0 ? 0x70dff5 : 0x7587ad, i % 5 === 0 ? 0.7 : 0.28).fillCircle(x, y, r);
        }
        g.fillStyle(0x17334b, 0.16).fillCircle(450, 700, 430);
      }

      drawVessel() {
        const g = this.add.graphics();
        const hull = [
          new Phaser.Math.Vector2(450, 28), new Phaser.Math.Vector2(590, 100),
          new Phaser.Math.Vector2(720, 225), new Phaser.Math.Vector2(825, 410),
          new Phaser.Math.Vector2(852, 860), new Phaser.Math.Vector2(760, 1120),
          new Phaser.Math.Vector2(610, 1270), new Phaser.Math.Vector2(450, 1348),
          new Phaser.Math.Vector2(290, 1270), new Phaser.Math.Vector2(140, 1120),
          new Phaser.Math.Vector2(48, 860), new Phaser.Math.Vector2(75, 410),
          new Phaser.Math.Vector2(180, 225), new Phaser.Math.Vector2(310, 100)
        ];
        g.fillStyle(0x101c2a, 1).fillPoints(hull, true);
        g.lineStyle(9, 0x263e55, 1).strokePoints(hull, true);
        g.lineStyle(3, 0x55cde5, 0.9).strokePoints(hull, true);
        const inner = hull.map(p => new Phaser.Math.Vector2(450 + (p.x - 450) * 0.94, 688 + (p.y - 688) * 0.94));
        g.lineStyle(2, 0x8b9fb8, 0.35).strokePoints(inner, true);

        // Forward command prow and armored side plating.
        g.fillStyle(0x1a2b3c, 1).fillPoints([
          new Phaser.Math.Vector2(450, 48), new Phaser.Math.Vector2(565, 116),
          new Phaser.Math.Vector2(510, 148), new Phaser.Math.Vector2(390, 148),
          new Phaser.Math.Vector2(335, 116)
        ], true);
        g.lineStyle(3, 0x72e9f3, 0.9).strokePoints([
          new Phaser.Math.Vector2(450, 48), new Phaser.Math.Vector2(565, 116),
          new Phaser.Math.Vector2(510, 148), new Phaser.Math.Vector2(390, 148),
          new Phaser.Math.Vector2(335, 116)
        ], true);

        // Twin engine nacelles, exhaust glow and rear stabilizers.
        [170, 730].forEach((x, i) => {
          g.fillStyle(0x101c2a, 1).fillRoundedRect(x - 40, 1130, 80, 175, 24);
          g.lineStyle(4, 0x436d8a, 1).strokeRoundedRect(x - 40, 1130, 80, 175, 24);
          g.fillStyle(0x173e58, 1).fillRoundedRect(x - 25, 1150, 50, 125, 16);
          g.fillStyle(0x46d8ef, 0.18).fillEllipse(x, 1305, 74, 100);
          g.fillStyle(0x6beeff, 0.8).fillEllipse(x, 1280, 28, 48);
          g.fillStyle(0xb4faff, 0.9).fillEllipse(x, 1270, 10, 26);
          g.lineStyle(2, 0x6beeff, 0.65).lineBetween(x - 20, 1160, x - 20, 1250);
          g.lineStyle(2, 0x6beeff, 0.65).lineBetween(x + 20, 1160, x + 20, 1250);
        });

        // Wing hardpoints and external sensor arrays.
        [-1, 1].forEach(side => {
          const x = side < 0 ? 74 : 826;
          g.fillStyle(0x1b2c3d, 1).fillRoundedRect(x - 22, 530, 44, 270, 12);
          g.lineStyle(2, 0x4a7792, 1).strokeRoundedRect(x - 22, 530, 44, 270, 12);
          for (let y = 555; y < 780; y += 36) {
            g.fillStyle(0x5bdcf0, 0.75).fillRect(x - 13, y, 26, 3);
          }
          g.fillStyle(0x8ef5ff, 0.75).fillCircle(x, 510, 7);
        });

        // Hull panel seams and illuminated navigation strips.
        g.lineStyle(2, 0x52728b, 0.55);
        [[115,300,225,210],[785,300,675,210],[80,900,205,1050],[820,900,695,1050]].forEach(a => g.lineBetween(...a));
        g.lineStyle(3, 0x4dd9ef, 0.65);
        g.lineBetween(450, 75, 450, 125);
        g.lineBetween(450, 1260, 450, 1320);
        [300, 650, 1000].forEach(y => {
          g.fillStyle(0x62e9f5, 0.7).fillRect(95, y, 16, 4);
          g.fillStyle(0x62e9f5, 0.7).fillRect(789, y, 16, 4);
        });
      }

      drawDeckSystems() {
        const g = this.add.graphics();
        // Structural ribs follow the outer hull, giving the vessel depth and scale.
        [0, 1, 2, 3, 4].forEach(n => {
          const y = 300 + n * 190;
          g.lineStyle(2, 0x47627a, 0.24);
          g.lineBetween(120, y, 780, y);
          g.fillStyle(0x192b3c, 1).fillRect(115, y - 5, 20, 10);
          g.fillStyle(0x192b3c, 1).fillRect(765, y - 5, 20, 10);
        });
        // Side service corridors, conduits and maintenance access panels.
        [120, 780].forEach(x => {
          g.fillStyle(0x0a1420, 0.9).fillRoundedRect(x - 16, 360, 32, 620, 8);
          g.lineStyle(2, 0x3b7790, 0.7).strokeRoundedRect(x - 16, 360, 32, 620, 8);
          for (let y = 385; y < 960; y += 28) {
            g.fillStyle(0x50cde3, 0.48).fillRect(x - 5, y, 10, 3);
          }
        });
        // Floor markings and airlock symbols.
        [380, 675, 980].forEach(y => {
          g.fillStyle(0x0a1420, 1).fillRoundedRect(398, y, 104, 24, 8);
          g.lineStyle(2, 0x55cfe7, 0.7).strokeRoundedRect(398, y, 104, 24, 8);
          g.fillStyle(0x8ef5ff, 0.75).fillRect(432, y + 9, 36, 3);
        });
      }

      drawCompartment(room, pal, layout) {
        const { x, y, w, h, type } = layout;
        const g = this.add.graphics();
        const chamfer = 18;
        const points = [
          new Phaser.Math.Vector2(x + chamfer, y),
          new Phaser.Math.Vector2(x + w - chamfer, y),
          new Phaser.Math.Vector2(x + w, y + chamfer),
          new Phaser.Math.Vector2(x + w, y + h - chamfer),
          new Phaser.Math.Vector2(x + w - chamfer, y + h),
          new Phaser.Math.Vector2(x + chamfer, y + h),
          new Phaser.Math.Vector2(x, y + h - chamfer),
          new Phaser.Math.Vector2(x, y + chamfer)
        ];
        g.fillStyle(0x030811, 0.65).fillRoundedRect(x + 7, y + 9, w, h, 16);
        g.fillStyle(0x0d1b29, 1).fillPoints(points, true);
        g.lineStyle(5, pal.wall, 1).strokePoints(points, true);
        g.lineStyle(2, pal.trim, 0.95).strokePoints(points, true);
        g.fillStyle(pal.floor, 1).fillRoundedRect(x + 9, y + 9, w - 18, h - 18, 12);

        // Metallic deck plating, inset seams, bolts and luminous floor tracks.
        for (let ty = y + 20; ty < y + h - 20; ty += 24) {
          for (let tx = x + 18; tx < x + w - 18; tx += 24) {
            const alternate = ((Math.floor((tx - x) / 24) + Math.floor((ty - y) / 24)) % 2) === 0;
            g.fillStyle(alternate ? 0x8ab5c8 : 0x06111c, alternate ? 0.07 : 0.19).fillRect(tx, ty, 21, 21);
            g.lineStyle(1, 0x07101a, 0.55).strokeRect(tx, ty, 21, 21);
          }
        }
        g.fillStyle(pal.trim, 0.22).fillRect(x + 17, y + 47, w - 34, 2);
        g.fillStyle(pal.trim, 0.17).fillRect(x + 17, y + h - 22, w - 34, 2);
        [[x+15,y+15],[x+w-15,y+15],[x+15,y+h-15],[x+w-15,y+h-15]].forEach(([bx,by]) => {
          g.fillStyle(0xb9d7e8, 0.9).fillCircle(bx, by, 2);
        });

        // Panoramic viewport, overhead light bars and wall conduits.
        g.fillStyle(0x07121f, 1).fillRoundedRect(x + w / 2 - 58, y + 12, 116, 20, 6);
        g.fillStyle(0x1c526b, 1).fillRoundedRect(x + w / 2 - 53, y + 16, 106, 12, 4);
        g.fillStyle(0x8cf2ff, 0.22).fillRect(x + w / 2 - 48, y + 19, 96, 2);
        g.lineStyle(2, pal.trim, 0.8).strokeRoundedRect(x + w / 2 - 58, y + 12, 116, 20, 6);
        g.fillStyle(pal.light, 0.24).fillRect(x + 24, y + 55, w - 48, 3);
        g.fillStyle(pal.trim, 0.18).fillRect(x + 24, y + h - 42, w - 48, 2);

        // Department-specific equipment layouts.
        if (type === "bridge") {
          this.drawCommandConsole(g, x + w / 2, y + 115, pal);
          this.drawPilotStations(g, x + 82, y + 132, pal);
          this.drawPilotStations(g, x + w - 82, y + 132, pal);
          this.drawScreenBank(g, x + w / 2, y + 64, pal, 5);
        } else if (type === "lab" || type === "observatory") {
          this.drawResearchTable(g, x + w / 2, y + 137, pal);
          this.drawScreenBank(g, x + 80, y + 88, pal, 3);
          this.drawScreenBank(g, x + w - 80, y + 88, pal, 3);
          this.drawEquipmentPod(g, x + 60, y + h - 55, pal);
          this.drawEquipmentPod(g, x + w - 60, y + h - 55, pal);
        } else if (type === "animation" || type === "studio") {
          this.drawWorkBay(g, x + 88, y + 133, pal);
          this.drawWorkBay(g, x + w - 88, y + 133, pal);
          this.drawHoloTable(g, x + w / 2, y + 137, pal);
          this.drawScreenBank(g, x + w / 2, y + 66, pal, 4);
        } else {
          this.drawReactor(g, x + w / 2, y + 130, pal);
          this.drawServerRack(g, x + 70, y + 135, pal);
          this.drawServerRack(g, x + w - 70, y + 135, pal);
        }

        // Dense environmental dressing: storage, access panels, cable trays and safety markings.
        this.drawRoomDetails(g, room, layout, pal, type);

        // Header strip and live status panel.
        g.fillStyle(0x07121d, 0.97).fillRoundedRect(x + 15, y + 36, w - 30, 28, 5);
        g.fillStyle(pal.trim, 0.75).fillRect(x + 22, y + 39, 3, 22);
        const short = room.title.toUpperCase()
          .replace("HEADQUARTERS", "HQ")
          .replace("VIDEO PRODUCTION STUDIO", "VIDEO STUDIO")
          .replace("OPERATIONS & APPROVAL ROOM", "OPERATIONS")
          .replace("PLANNING OBSERVATORY", "PLANNING")
          .replace("ENGINEERING WORKSHOP", "ENGINEERING")
          .replace("ANIMATION WORKSHOP", "ANIMATION")
          .replace("POWER & NETWORK", "POWER / NETWORK")
          .replace("DEVELOPMENT LAB", "DEV LAB")
          .replace("RESEARCH CENTER", "RESEARCH");
        this.add.text(x + 31, y + 44, short, {
          fontFamily: "monospace", fontSize: w < 350 ? "10px" : "11px",
          fontStyle: "bold", color: "#e9f8ff", letterSpacing: 1
        }).setDepth(8);
        const status = room.connected ? "BOT 001  /  LINK ESTABLISHED" : "DECK SYSTEM  /  STANDBY";
        this.add.text(x + 22, y + h - 25, status, {
          fontFamily: "monospace", fontSize: "8px",
          color: room.connected ? "#8dffd5" : "#83b9d2", letterSpacing: 0.5
        }).setDepth(8);

        const beacon = this.add.circle(x + w - 23, y + 49, 4, room.connected ? 0x8dffd5 : pal.light, 1).setDepth(9);
        const servicePulse = this.add.circle(x + w - 47, y + 83, 3, pal.light, 0.95).setDepth(10);
        this.tweens.add({ targets: servicePulse, alpha: 0.18, scale: 1.7, duration: 1050 + room.index * 90, yoyo: true, repeat: -1 });
        if (room.connected) this.tweens.add({ targets: beacon, alpha: 0.25, duration: 850, yoyo: true, repeat: -1 });

        const zone = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).setDepth(15);
        zone.on("pointerdown", () => { if (window.openFactoryRoom) window.openFactoryRoom(room.index); });
        zone.on("pointerover", () => {
          g.lineStyle(3, 0xb4faff, 1).strokePoints(points, true);
          this.tweens.add({ targets: beacon, scale: 1.6, duration: 160, yoyo: true });
        });
        zone.on("pointerout", () => {
          g.lineStyle(5, pal.wall, 1).strokePoints(points, true);
          g.lineStyle(2, pal.trim, 0.95).strokePoints(points, true);
        });
      }

      drawRoomDetails(g, room, layout, pal, type) {
        const { x, y, w, h } = layout;
        // Wall-mounted conduit runs with junction boxes and small status LEDs.
        const pipeY = y + h - 49;
        g.lineStyle(4, 0x09131e, 1).lineBetween(x + 28, pipeY, x + w - 28, pipeY);
        g.lineStyle(2, 0x477b92, 0.9).lineBetween(x + 28, pipeY - 2, x + w - 28, pipeY - 2);
        [x + 42, x + w - 42].forEach(px => {
          g.fillStyle(0x101e2b, 1).fillRoundedRect(px - 8, pipeY - 12, 16, 24, 3);
          g.lineStyle(1, pal.trim, 0.8).strokeRoundedRect(px - 8, pipeY - 12, 16, 24, 3);
          g.fillStyle(pal.light, 0.9).fillCircle(px, pipeY, 2);
        });

        // Floor hazard stripes near doors, service hatches and equipment zones.
        [x + 28, x + w - 68].forEach(px => {
          g.fillStyle(0x111a24, 0.95).fillRoundedRect(px, y + h - 78, 40, 12, 2);
          for (let n = 0; n < 5; n++) {
            g.fillStyle(n % 2 ? 0xd6a94f : 0x24303a, 0.9)
              .fillPoints([
                new Phaser.Math.Vector2(px + n * 9, y + h - 78),
                new Phaser.Math.Vector2(px + n * 9 + 5, y + h - 78),
                new Phaser.Math.Vector2(px + n * 9 - 1, y + h - 66),
                new Phaser.Math.Vector2(px + n * 9 - 6, y + h - 66)
              ], true);
          }
        });

        // Access hatches and floor-level storage units vary by department.
        const hatchX = x + 34, hatchY = y + 83;
        g.fillStyle(0x0a1420, 1).fillRoundedRect(hatchX, hatchY, 42, 30, 4);
        g.lineStyle(2, 0x456b83, 0.85).strokeRoundedRect(hatchX, hatchY, 42, 30, 4);
        g.lineStyle(1, 0x7c9eae, 0.7).lineBetween(hatchX + 7, hatchY + 8, hatchX + 35, hatchY + 8);
        g.lineStyle(1, 0x7c9eae, 0.7).lineBetween(hatchX + 7, hatchY + 21, hatchX + 35, hatchY + 21);
        g.fillStyle(pal.light, 0.85).fillCircle(hatchX + 35, hatchY + 15, 2);

        const crateX = x + w - 42, crateY = y + h - 90;
        g.fillStyle(0x111c28, 1).fillRoundedRect(crateX - 19, crateY - 15, 38, 30, 4);
        g.lineStyle(2, 0x55758a, 0.9).strokeRoundedRect(crateX - 19, crateY - 15, 38, 30, 4);
        g.lineStyle(2, 0x7693a3, 0.75).lineBetween(crateX - 13, crateY - 10, crateX + 13, crateY + 10);
        g.lineStyle(2, 0x7693a3, 0.75).lineBetween(crateX + 13, crateY - 10, crateX - 13, crateY + 10);
        g.fillStyle(pal.trim, 0.75).fillRect(crateX - 5, crateY - 2, 10, 4);

        // A small department-specific wall display makes every room read as a working space.
        const panelX = x + w - 47, panelY = y + 82;
        g.fillStyle(0x07111c, 1).fillRoundedRect(panelX - 23, panelY - 17, 46, 34, 4);
        g.lineStyle(1, pal.trim, 0.85).strokeRoundedRect(panelX - 23, panelY - 17, 46, 34, 4);
        g.fillStyle(pal.light, 0.8).fillRect(panelX - 16, panelY - 10, 30, 2);
        g.fillStyle(0x8d8cff, 0.8).fillRect(panelX - 16, panelY - 3, 11, 3);
        g.fillStyle(0x68e8db, 0.8).fillRect(panelX + 1, panelY - 3, 13, 3);
        g.fillStyle(0x7b9eaf, 0.65).fillRect(panelX - 16, panelY + 6, 30, 2);

        // Different departments get distinct practical props and visual identity.
        if (type === "lab" || type === "observatory") {
          this.drawSpecimenPod(g, x + 48, y + 157, pal);
          this.drawSpecimenPod(g, x + w - 48, y + 157, pal);
          this.drawPlantConsole(g, x + w / 2, y + h - 75, pal);
        } else if (type === "animation" || type === "studio") {
          this.drawToolCart(g, x + 48, y + 155, pal);
          this.drawToolCart(g, x + w - 48, y + 155, pal);
          this.drawFloorCable(g, x + w / 2 - 22, y + 175, x + w / 2 + 24, y + 190);
        } else if (type === "reactor") {
          this.drawPipeManifold(g, x + 56, y + 74, pal);
          this.drawPipeManifold(g, x + w - 56, y + 74, pal);
          this.drawWarningBeacon(g, x + w / 2, y + 42, pal);
        } else {
          this.drawWallTerminal(g, x + 48, y + 153, pal);
          this.drawWallTerminal(g, x + w - 48, y + 153, pal);
        }

        // Tiny maintenance drones and staff bots give the deck scale and activity.
        const botCount = type === "bridge" ? 1 : 2;
        for (let n = 0; n < botCount; n++) {
          const bx = x + (n === 0 ? w * 0.35 : w * 0.68);
          const by = y + h * (type === "reactor" ? 0.78 : 0.72) + (n ? 7 : -5);
          this.drawCrewBot(bx, by, pal, n, room.index);
        }
      }

      drawSpecimenPod(g, x, y, pal) {
        g.fillStyle(0x08131f, 1).fillRoundedRect(x - 13, y - 23, 26, 46, 8);
        g.lineStyle(2, pal.trim, 0.85).strokeRoundedRect(x - 13, y - 23, 26, 46, 8);
        g.fillStyle(pal.light, 0.12).fillEllipse(x, y - 1, 17, 31);
        g.lineStyle(1, pal.light, 0.8).strokeEllipse(x, y - 1, 17, 31);
        g.fillStyle(0x9d8cff, 0.75).fillCircle(x, y - 4, 5);
        g.fillStyle(0x72f4dc, 0.9).fillCircle(x + 3, y + 3, 2);
        g.fillStyle(0x6a8291, 1).fillRect(x - 18, y + 22, 36, 4);
      }

      drawPlantConsole(g, x, y, pal) {
        g.fillStyle(0x0b1721, 1).fillRoundedRect(x - 27, y - 13, 54, 26, 6);
        g.lineStyle(1, pal.trim, 0.7).strokeRoundedRect(x - 27, y - 13, 54, 26, 6);
        g.fillStyle(0x285d50, 1).fillEllipse(x, y - 1, 25, 13);
        g.lineStyle(2, 0x75dba7, 0.9).lineBetween(x, y + 5, x - 7, y - 8);
        g.lineStyle(2, 0x75dba7, 0.9).lineBetween(x, y + 5, x + 8, y - 10);
        g.fillStyle(0x78dba5, 0.9).fillEllipse(x - 8, y - 8, 10, 5);
        g.fillStyle(0x78dba5, 0.9).fillEllipse(x + 8, y - 10, 10, 5);
      }

      drawToolCart(g, x, y, pal) {
        g.fillStyle(0x111c27, 1).fillRoundedRect(x - 17, y - 16, 34, 29, 4);
        g.lineStyle(1, pal.trim, 0.85).strokeRoundedRect(x - 17, y - 16, 34, 29, 4);
        g.fillStyle(0x42667b, 1).fillRect(x - 12, y - 10, 24, 4);
        for (let n = 0; n < 3; n++) {
          g.fillStyle(n === 1 ? 0xa28bff : 0x76eaf0, 0.9).fillRect(x - 11 + n * 9, y - 2, 5, 9);
        }
        g.fillStyle(0x060c13, 1).fillCircle(x - 10, y + 16, 3);
        g.fillStyle(0x060c13, 1).fillCircle(x + 10, y + 16, 3);
        g.lineStyle(2, 0x91aaba, 0.8).lineBetween(x + 11, y - 14, x + 19, y - 24);
      }

      drawFloorCable(g, x1, y1, x2, y2) {
        g.lineStyle(5, 0x07101a, 1).lineBetween(x1, y1, x2, y2);
        g.lineStyle(2, 0x56c9df, 0.85).lineBetween(x1, y1 - 1, x2, y2 - 1);
        g.fillStyle(0x9cb5c2, 0.8).fillCircle(x1, y1, 3);
        g.fillStyle(0x9cb5c2, 0.8).fillCircle(x2, y2, 3);
      }

      drawPipeManifold(g, x, y, pal) {
        g.lineStyle(8, 0x09131d, 1).lineBetween(x - 23, y, x + 23, y);
        g.lineStyle(4, 0x4d7489, 1).lineBetween(x - 23, y - 2, x + 23, y - 2);
        [-16, 0, 16].forEach((dx, i) => {
          g.fillStyle(i === 1 ? pal.light : 0x6e899a, 1).fillCircle(x + dx, y, 5);
          g.fillStyle(0x102333, 1).fillCircle(x + dx, y, 2);
        });
        g.lineStyle(3, 0x4d7489, 1).lineBetween(x - 12, y, x - 12, y + 17);
        g.lineStyle(3, 0x4d7489, 1).lineBetween(x + 12, y, x + 12, y + 17);
      }

      drawWarningBeacon(g, x, y, pal) {
        g.fillStyle(0x101923, 1).fillRoundedRect(x - 19, y - 9, 38, 18, 5);
        g.lineStyle(1, 0x637c8b, 0.8).strokeRoundedRect(x - 19, y - 9, 38, 18, 5);
        g.fillStyle(0xffc45d, 0.95).fillCircle(x, y, 5);
        g.fillStyle(0xffe3a3, 0.75).fillCircle(x, y, 2);
      }

      drawWallTerminal(g, x, y, pal) {
        g.fillStyle(0x09131e, 1).fillRoundedRect(x - 15, y - 23, 30, 46, 5);
        g.lineStyle(2, pal.trim, 0.8).strokeRoundedRect(x - 15, y - 23, 30, 46, 5);
        g.fillStyle(0x20445a, 1).fillRoundedRect(x - 10, y - 16, 20, 23, 3);
        g.fillStyle(pal.light, 0.9).fillRect(x - 6, y - 10, 12, 2);
        g.fillStyle(0x9d8cff, 0.85).fillRect(x - 6, y - 4, 7, 3);
        for (let n = 0; n < 3; n++) g.fillStyle(0x9db7c5, 0.85).fillCircle(x - 6 + n * 6, y + 14, 1.5);
      }

      drawCrewBot(x, y, pal, variant, roomIndex) {
        const bot = this.add.container(x, y).setDepth(16);
        const shadow = this.add.ellipse(0, 8, 21, 7, 0x000000, 0.45);
        const body = this.add.graphics();
        const shell = variant === 0 ? 0xc4e9ed : 0x9fb9d0;
        body.fillStyle(0x263e51, 1).fillRoundedRect(-8, -1, 16, 11, 4);
        body.fillStyle(shell, 1).fillRoundedRect(-7, -10, 14, 12, 4);
        body.fillStyle(0x0b1d2b, 1).fillRoundedRect(-5, -8, 10, 6, 2);
        body.fillStyle(variant === 0 ? 0x72f4ff : 0xb29cff, 1).fillCircle(-2.5, -5, 1.4);
        body.fillStyle(variant === 0 ? 0x72f4ff : 0xb29cff, 1).fillCircle(2.5, -5, 1.4);
        body.fillStyle(0x63899e, 1).fillRoundedRect(-6, 8, 4, 3, 1);
        body.fillStyle(0x63899e, 1).fillRoundedRect(2, 8, 4, 3, 1);
        body.fillStyle(pal.trim, 0.95).fillRect(-2, 1, 4, 2);
        const antenna = this.add.circle(0, -13, 1.7, pal.light, 1);
        bot.add([shadow, body, antenna]);

        const left = x - 24 + (variant * 22);
        const right = x + 24 - (variant * 22);
        const top = y - 5;
        const bottom = y + 5;
        const route = [
          { x: left, y: top }, { x: right, y: top },
          { x: right, y: bottom }, { x: left, y: bottom }
        ];
        this.tweens.chain({
          targets: bot,
          loop: -1,
          tweens: route.map(point => ({
            x: point.x, y: point.y, duration: 1050, ease: "Sine.easeInOut"
          }))
        });
        this.tweens.add({ targets: body, angle: { from: -3, to: 3 }, duration: 220, yoyo: true, repeat: -1 });
      }

      drawCommandConsole(g, cx, cy, pal) {
        g.fillStyle(0x07101a, 1).fillRoundedRect(cx - 68, cy - 30, 136, 65, 12);
        g.lineStyle(3, pal.trim, 0.9).strokeRoundedRect(cx - 68, cy - 30, 136, 65, 12);
        g.fillStyle(0x173b50, 1).fillEllipse(cx, cy - 1, 96, 38);
        g.fillStyle(pal.light, 0.18).fillEllipse(cx, cy - 1, 78, 27);
        g.lineStyle(2, pal.light, 0.8).strokeEllipse(cx, cy - 1, 78, 27);
        g.fillStyle(0xb8fbff, 0.9).fillCircle(cx, cy - 1, 5);
        for (let n = 0; n < 6; n++) {
          g.fillStyle(n % 2 ? 0x69d9ee : 0xa28bff, 0.85).fillRect(cx - 46 + n * 18, cy + 24, 9, 3);
        }
      }

      drawPilotStations(g, x, y, pal) {
        g.fillStyle(0x0b1722, 1).fillRoundedRect(x - 34, y - 22, 68, 48, 7);
        g.fillStyle(0x21495e, 1).fillRoundedRect(x - 27, y - 17, 54, 27, 5);
        g.fillStyle(pal.light, 0.85).fillRect(x - 19, y - 11, 38, 2);
        g.fillStyle(0x7feaff, 0.65).fillRect(x - 17, y - 5, 12, 3);
        g.fillStyle(0xb09aff, 0.65).fillRect(x + 5, y - 5, 12, 3);
        g.fillStyle(0x263e50, 1).fillEllipse(x, y + 35, 36, 17);
        g.fillStyle(0x6c91a8, 1).fillRoundedRect(x - 14, y + 24, 28, 18, 6);
      }

      drawResearchTable(g, x, y, pal) {
        g.fillStyle(0x07101a, 1).fillRoundedRect(x - 58, y - 30, 116, 62, 10);
        g.lineStyle(2, pal.trim, 0.85).strokeRoundedRect(x - 58, y - 30, 116, 62, 10);
        g.fillStyle(0x24556c, 1).fillRoundedRect(x - 42, y - 18, 84, 36, 6);
        g.fillStyle(pal.light, 0.35).fillEllipse(x, y, 52, 22);
        g.lineStyle(2, pal.light, 0.85).strokeEllipse(x, y, 52, 22);
        g.fillStyle(0xb4faff, 0.85).fillCircle(x, y, 5);
        for (let n = 0; n < 4; n++) {
          g.fillStyle(0x73e5f4, 0.85).fillCircle(x - 27 + n * 18, y + 39, 2);
        }
      }

      drawWorkBay(g, x, y, pal) {
        g.fillStyle(0x07111c, 1).fillRoundedRect(x - 45, y - 28, 90, 56, 8);
        g.lineStyle(2, pal.trim, 0.8).strokeRoundedRect(x - 45, y - 28, 90, 56, 8);
        g.fillStyle(0x234b60, 1).fillRect(x - 34, y - 18, 68, 28);
        g.fillStyle(pal.light, 0.8).fillRect(x - 26, y - 12, 52, 3);
        for (let n = 0; n < 5; n++) {
          g.fillStyle(n % 2 ? 0x8c8cff : 0x64e9ef, 0.9).fillRect(x - 24 + n * 12, y - 3, 7, 8);
        }
        g.fillStyle(0x536d80, 1).fillRoundedRect(x - 18, y + 32, 36, 13, 5);
        g.fillStyle(0x9cb6c6, 1).fillRect(x - 3, y + 43, 6, 8);
      }

      drawHoloTable(g, x, y, pal) {
        g.fillStyle(0x08121e, 1).fillRoundedRect(x - 48, y - 25, 96, 52, 9);
        g.lineStyle(2, pal.trim, 0.8).strokeRoundedRect(x - 48, y - 25, 96, 52, 9);
        g.lineStyle(2, pal.light, 0.8).strokeEllipse(x, y - 3, 55, 28);
        g.lineStyle(1, pal.light, 0.55).lineBetween(x - 25, y - 3, x + 25, y - 3);
        g.lineStyle(1, pal.light, 0.55).lineBetween(x, y - 16, x, y + 10);
        g.fillStyle(pal.light, 0.18).fillCircle(x, y - 3, 18);
        g.fillStyle(0xc5fbff, 0.9).fillCircle(x, y - 3, 4);
      }

      drawScreenBank(g, x, y, pal, count) {
        const width = count * 24;
        g.fillStyle(0x08121e, 1).fillRoundedRect(x - width / 2 - 7, y - 12, width + 14, 28, 5);
        for (let n = 0; n < count; n++) {
          const sx = x - width / 2 + n * 24;
          g.fillStyle(0x1a4056, 1).fillRoundedRect(sx, y - 7, 19, 18, 3);
          g.fillStyle(n % 2 ? 0x9d8cff : 0x70f0f5, 0.85).fillRect(sx + 4, y - 2, 11, 2);
          g.fillStyle(0x7bcfe0, 0.65).fillRect(sx + 4, y + 4, 7, 2);
        }
      }

      drawEquipmentPod(g, x, y, pal) {
        g.fillStyle(0x0b1723, 1).fillRoundedRect(x - 20, y - 18, 40, 36, 6);
        g.lineStyle(2, pal.trim, 0.7).strokeRoundedRect(x - 20, y - 18, 40, 36, 6);
        g.fillStyle(0x31566c, 1).fillRect(x - 12, y - 10, 24, 20);
        g.fillStyle(pal.light, 0.9).fillRect(x - 7, y - 5, 14, 3);
        g.fillStyle(0x7ef0f4, 0.85).fillCircle(x, y + 6, 3);
      }

      drawReactor(g, x, y, pal) {
        g.fillStyle(0x050b14, 0.9).fillCircle(x, y, 70);
        g.lineStyle(5, 0x355e7a, 1).strokeCircle(x, y, 62);
        g.lineStyle(3, pal.trim, 0.95).strokeCircle(x, y, 51);
        g.lineStyle(2, pal.light, 0.75).strokeCircle(x, y, 39);
        g.fillStyle(0x123d57, 1).fillCircle(x, y, 30);
        g.fillStyle(pal.light, 0.85).fillCircle(x, y, 18);
        g.fillStyle(0xe0ffff, 0.9).fillCircle(x, y, 7);
        for (let n = 0; n < 8; n++) {
          const a = n * Math.PI / 4;
          g.fillStyle(pal.trim, 0.9).fillCircle(x + Math.cos(a) * 56, y + Math.sin(a) * 56, 3);
        }
      }

      drawServerRack(g, x, y, pal) {
        g.fillStyle(0x07111c, 1).fillRoundedRect(x - 23, y - 48, 46, 96, 5);
        g.lineStyle(2, pal.trim, 0.8).strokeRoundedRect(x - 23, y - 48, 46, 96, 5);
        for (let n = 0; n < 5; n++) {
          g.fillStyle(0x18364b, 1).fillRect(x - 16, y - 39 + n * 17, 32, 13);
          g.fillStyle(n % 2 ? 0x8c8cff : 0x6af4dc, 1).fillRect(x - 11, y - 34 + n * 17, 4, 4);
          g.fillStyle(0x8ab7c9, 0.8).fillRect(x - 3, y - 33 + n * 17, 14, 2);
        }
      }

      drawWalkways() {
        const g = this.add.graphics();
        // Open central spine: a continuous illuminated route through the vessel.
        g.fillStyle(0x081521, 0.9).fillRoundedRect(425, 350, 50, 665, 14);
        g.lineStyle(2, 0x397a94, 0.8).strokeRoundedRect(425, 350, 50, 665, 14);
        g.fillStyle(0x64e6f0, 0.55).fillRect(448, 365, 4, 625);
        [390, 670, 975].forEach(y => {
          g.fillStyle(0x122d40, 1).fillRoundedRect(410, y, 80, 24, 6);
          g.lineStyle(2, 0x64e6f0, 0.7).strokeRoundedRect(410, y, 80, 24, 6);
          g.fillStyle(0xa4f8ff, 0.85).fillRect(438, y + 10, 24, 3);
        });
        // Department access bridges.
        [[417, 520], [483, 520], [417, 825], [483, 825]].forEach(([x, y]) => {
          g.fillStyle(0x112c40, 1).fillRect(x, y, 66, 18);
          g.fillStyle(0x65e5f2, 0.6).fillRect(x + 5, y + 7, 56, 3);
        });
      }

      drawHolographicCore() {
        const core = this.add.container(450, 680);
        const rings = [];
        for (let n = 0; n < 3; n++) {
          const ring = this.add.ellipse(0, 0, 72 + n * 24, 28 + n * 9, 0x54dff2, 0.08);
          ring.setStrokeStyle(2, n % 2 ? 0x9d8cff : 0x65e9f4, 0.8);
          rings.push(ring);
        }
        const orb = this.add.circle(0, -3, 13, 0x7cf5ff, 0.9);
        const glow = this.add.circle(0, -3, 29, 0x4dd9ef, 0.12);
        const label = this.add.text(0, 34, "NEURAL CORE", {
          fontFamily: "monospace", fontSize: "9px", color: "#9af6ff", letterSpacing: 2
        }).setOrigin(0.5);
        core.add([...rings, glow, orb, label]).setDepth(12);
        this.tweens.add({ targets: rings, angle: 360, duration: 18000, repeat: -1 });
        this.tweens.add({ targets: orb, scale: 1.25, alpha: 0.55, duration: 1200, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: glow, scale: 1.4, alpha: 0.05, duration: 1500, yoyo: true, repeat: -1 });
      }

      drawManagerBot(x, y) {
        const bot = this.add.container(x, y);
        const shadow = this.add.ellipse(0, 17, 46, 13, 0x000000, 0.5);
        const body = this.add.graphics();
        body.fillStyle(0x477b94, 1).fillRoundedRect(-17, -13, 34, 29, 7);
        body.fillStyle(0xe1faff, 1).fillRoundedRect(-15, -29, 30, 28, 8);
        body.fillStyle(0x102638, 1).fillRoundedRect(-12, -23, 24, 15, 5);
        body.fillStyle(0x72f4ff, 1).fillRoundedRect(-8, -19, 5, 6, 2);
        body.fillStyle(0x72f4ff, 1).fillRoundedRect(3, -19, 5, 6, 2);
        body.fillStyle(0x7baec4, 1).fillRoundedRect(-12, 12, 8, 8, 3);
        body.fillStyle(0x7baec4, 1).fillRoundedRect(4, 12, 8, 8, 3);
        body.lineStyle(2, 0x75f3ff, 1).lineBetween(0, -29, 0, -40);
        body.fillStyle(0x9cfaff, 1).fillCircle(0, -42, 4);
        bot.add([shadow, body]).setDepth(18);
        this.tweens.add({ targets: bot, x: { from: x - 12, to: x + 12 }, duration: 3600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        this.tweens.add({ targets: bot, y: y - 5, duration: 650, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        this.tweens.add({ targets: body, angle: 2, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      }

      drawHud() {
        this.add.text(450, 76, "A I   F A C T O R Y", {
          fontFamily: "monospace", fontSize: "17px", color: "#d8faff", letterSpacing: 2
        }).setOrigin(0.5).setDepth(30);
        this.add.text(450, 99, "AUTONOMOUS COMMAND VESSEL  /  A.F.-01", {
          fontFamily: "monospace", fontSize: "8px", color: "#69cfe2", letterSpacing: 1.5
        }).setOrigin(0.5).setDepth(30);
        this.add.text(450, 1320, "SELECT A DECK  ·  BOT 001 ONLINE  ·  OWNER AUTHORITY ACTIVE", {
          fontFamily: "monospace", fontSize: "9px", color: "#92b8ca", letterSpacing: 0.8
        }).setOrigin(0.5).setDepth(30);
        this.add.text(450, 1350, "COMMAND  /  INTELLIGENCE  /  PRODUCTION  /  INFRASTRUCTURE", {
          fontFamily: "monospace", fontSize: "7px", color: "#557d91", letterSpacing: 0.6
        }).setOrigin(0.5).setDepth(30);
      }
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: mount,
      width: W,
      height: H,
      backgroundColor: "#050912",
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: W, height: H },
      render: { pixelArt: true, antialias: false, roundPixels: true },
      scene: [FactoryScene]
    });
    window.aiFactoryPhaserGame = game;
  }

  loadPhaser().then(startWorld).catch(error => {
    mount.innerHTML = '<div class="factory-world-error">The command vessel could not load. Please check your connection and refresh.</div>';
    console.error("Factory vessel failed to start:", error);
  });
})();