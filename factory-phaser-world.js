(() => {
  const sourceRooms = [...document.querySelectorAll("#factory .room")];
  const oldWorld = document.querySelector("#factory .world");
  const shell = document.querySelector("#factory .shell");
  if (!sourceRooms.length || !oldWorld || !shell) return;

  const mount = document.createElement("div");
  mount.id = "phaserFactoryWorld";
  mount.setAttribute("role", "application");
  mount.setAttribute("aria-label", "Interactive top-down 2D underground AI research complex. Tap a department to inspect it.");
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
      { x: 270, y: 155, w: 360, h: 190, type: "bridge" },
      { x: 135, y: 405, w: 270, h: 190, type: "lab" },
      { x: 495, y: 405, w: 270, h: 190, type: "observatory" },
      { x: 135, y: 710, w: 270, h: 190, type: "animation" },
      { x: 495, y: 710, w: 270, h: 190, type: "studio" },
      { x: 270, y: 1010, w: 360, h: 190, type: "reactor" }
    ];
    const palette = [
      { floor: 0x182c3b, wall: 0x456b83, trim: 0x65e6f2, light: 0x8af8ff },
      { floor: 0x172b37, wall: 0x315d76, trim: 0x58cfe6, light: 0x83edff },
      { floor: 0x20243b, wall: 0x514c87, trim: 0xa28bff, light: 0xc1aaff },
      { floor: 0x1c2639, wall: 0x3c6487, trim: 0x69c9ff, light: 0x91e6ff }
    ];

    class FactoryScene extends Phaser.Scene {
      constructor() { super("DeepCoreLaboratory"); }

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
        // Deep subterranean rock surrounds the excavated facility.
        g.fillStyle(0x080b12, 1).fillRect(0, 0, W, H);
        for (let i = 0; i < 230; i++) {
          const x = (i * 149) % W;
          const y = (i * 263) % H;
          const width = 8 + (i % 5) * 5;
          const height = 3 + (i % 4) * 3;
          g.fillStyle(i % 3 === 0 ? 0x29303b : 0x171f2a, 0.48 + (i % 4) * 0.08)
            .fillRect(x, y, width, height);
        }
        // Uneven cavern strata and mineral seams.
        for (let n = 0; n < 18; n++) {
          const y = n * 82 + 18;
          g.lineStyle(2, n % 2 ? 0x293747 : 0x3a3030, 0.34);
          g.lineBetween(0, y, 95 + (n % 4) * 16, y + 22);
          g.lineBetween(805 - (n % 4) * 16, y + 18, W, y - 5);
        }
        g.fillStyle(0x10202a, 0.22).fillEllipse(450, 690, 880, 1320);
        // Subtle cool spill from the laboratory lighting.
        g.fillStyle(0x1a5263, 0.12).fillEllipse(450, 690, 690, 1120);
      }

      drawVessel() {
        const g = this.add.graphics();
        // Excavated footprint: irregular rock walls around one continuous facility.
        const cavern = [
          new Phaser.Math.Vector2(450, 34), new Phaser.Math.Vector2(650, 66),
          new Phaser.Math.Vector2(792, 180), new Phaser.Math.Vector2(858, 370),
          new Phaser.Math.Vector2(840, 1030), new Phaser.Math.Vector2(755, 1220),
          new Phaser.Math.Vector2(610, 1328), new Phaser.Math.Vector2(450, 1352),
          new Phaser.Math.Vector2(285, 1320), new Phaser.Math.Vector2(130, 1210),
          new Phaser.Math.Vector2(52, 1015), new Phaser.Math.Vector2(42, 390),
          new Phaser.Math.Vector2(108, 190), new Phaser.Math.Vector2(260, 72)
        ];
        g.fillStyle(0x252a32, 1).fillPoints(cavern, true);
        g.lineStyle(10, 0x111720, 1).strokePoints(cavern, true);
        g.lineStyle(3, 0x52606c, 0.72).strokePoints(cavern, true);

        // Reinforced retaining wall and a broad concrete-and-steel laboratory floor.
        const inner = cavern.map(p => new Phaser.Math.Vector2(450 + (p.x - 450) * 0.91, 693 + (p.y - 693) * 0.91));
        g.fillStyle(0x0c1721, 1).fillPoints(inner, true);
        g.lineStyle(8, 0x35434e, 1).strokePoints(inner, true);
        g.lineStyle(2, 0x6c8790, 0.65).strokePoints(inner, true);
        g.fillStyle(0x172630, 1).fillPoints([
          new Phaser.Math.Vector2(450, 92), new Phaser.Math.Vector2(690, 150),
          new Phaser.Math.Vector2(790, 300), new Phaser.Math.Vector2(800, 1040),
          new Phaser.Math.Vector2(675, 1190), new Phaser.Math.Vector2(450, 1288),
          new Phaser.Math.Vector2(225, 1190), new Phaser.Math.Vector2(100, 1040),
          new Phaser.Math.Vector2(110, 300), new Phaser.Math.Vector2(210, 150)
        ], true);

        // Continuous floor panel grid, drainage channels and service insets.
        for (let y = 170; y < 1240; y += 72) {
          g.lineStyle(1, 0x8ba2a9, 0.12).lineBetween(135, y, 765, y);
          for (let x = 160; x < 760; x += 120) {
            g.lineStyle(1, 0x8ba2a9, 0.09).lineBetween(x, y, x, y + 72);
          }
        }
        [150, 750].forEach(x => {
          g.fillStyle(0x08121a, 0.95).fillRoundedRect(x - 13, 215, 26, 930, 8);
          g.lineStyle(3, 0x536e78, 0.8).strokeRoundedRect(x - 13, 215, 26, 930, 8);
          g.lineStyle(2, 0x48c5d7, 0.65).lineBetween(x, 245, x, 1115);
          for (let y = 260; y < 1110; y += 58) {
            g.fillStyle(0x78e9ed, 0.72).fillRect(x - 3, y, 6, 4);
          }
        });

        // Heavy structural beams, wall buttresses and recessed inspection windows.
        [260, 560, 860, 1160].forEach(y => {
          g.fillStyle(0x0a141c, 1).fillRoundedRect(83, y - 12, 734, 24, 5);
          g.lineStyle(3, 0x526a75, 0.72).strokeRoundedRect(83, y - 12, 734, 24, 5);
          [105, 795].forEach(x => {
            g.fillStyle(0x34434c, 1).fillRoundedRect(x - 9, y - 23, 18, 46, 4);
            g.fillStyle(0x7adbe3, 0.65).fillRect(x - 3, y - 15, 6, 30);
          });
        });
        // Glass observation panels embedded in the rock-facing perimeter.
        [0, 1, 2, 3].forEach(n => {
          const y = 355 + n * 210;
          g.fillStyle(0x071722, 0.95).fillRoundedRect(57, y, 32, 112, 7);
          g.lineStyle(3, 0x548797, 0.95).strokeRoundedRect(57, y, 32, 112, 7);
          g.fillStyle(0x42b6d0, 0.18).fillRoundedRect(63, y + 6, 20, 100, 4);
          g.fillStyle(0x071722, 0.95).fillRoundedRect(811, y, 32, 112, 7);
          g.lineStyle(3, 0x548797, 0.95).strokeRoundedRect(811, y, 32, 112, 7);
          g.fillStyle(0x42b6d0, 0.18).fillRoundedRect(817, y + 6, 20, 100, 4);
        });

        // Perimeter hazard lamps and recessed wall lighting.
        [205, 490, 775, 1060].forEach(y => {
          [104, 796].forEach(x => {
            g.fillStyle(0x55d9e8, 0.16).fillEllipse(x, y, 42, 20);
            g.fillStyle(0x85f5f2, 0.9).fillRoundedRect(x - 7, y - 3, 14, 6, 2);
          });
        });
        // The facility is underground: no ship prow, wings or engines.
        g.fillStyle(0x0a141d, 1).fillRoundedRect(320, 44, 260, 46, 10);
        g.lineStyle(3, 0x607d88, 0.9).strokeRoundedRect(320, 44, 260, 46, 10);
        g.fillStyle(0x173846, 1).fillRoundedRect(338, 54, 224, 25, 5);
        g.lineStyle(2, 0x63dce7, 0.8).strokeRoundedRect(338, 54, 224, 25, 5);
      }

      drawDeckSystems() {
        const g = this.add.graphics();
        // Overhead utility trunks, coolant pipes and electrical conduits.
        [112, 788].forEach(x => {
          g.fillStyle(0x080f17, 1).fillRoundedRect(x - 18, 170, 36, 1040, 8);
          g.lineStyle(3, 0x526b76, 0.9).strokeRoundedRect(x - 18, 170, 36, 1040, 8);
          g.lineStyle(5, 0x142d38, 1).lineBetween(x - 7, 185, x - 7, 1190);
          g.lineStyle(2, 0x54c9d9, 0.85).lineBetween(x + 5, 185, x + 5, 1190);
          for (let y = 205; y < 1180; y += 44) {
            g.fillStyle(0x6ee4e8, 0.75).fillCircle(x + 5, y, 2);
          }
        });
        // Cross-facility coolant lines and reinforced cable trays.
        [345, 650, 955].forEach(y => {
          g.lineStyle(12, 0x09121a, 1).lineBetween(125, y, 775, y);
          g.lineStyle(5, 0x3a6470, 1).lineBetween(125, y - 3, 775, y - 3);
          g.lineStyle(2, 0x62d9e4, 0.78).lineBetween(125, y + 3, 775, y + 3);
          [145, 755].forEach(x => {
            g.fillStyle(0x101e27, 1).fillRoundedRect(x - 12, y - 17, 24, 34, 4);
            g.lineStyle(2, 0x6aa4ad, 0.8).strokeRoundedRect(x - 12, y - 17, 24, 34, 4);
          });
        });
        // Ceiling-mounted light banks cast pools of cool light onto the floor.
        [[245,185],[655,185],[245,610],[655,610],[245,915],[655,915],[450,1190]].forEach(([x,y],i) => {
          g.fillStyle(i % 2 ? 0x9c83ff : 0x55dce9, 0.07).fillEllipse(x, y, 116, 54);
          g.fillStyle(0x101e29, 1).fillRoundedRect(x - 31, y - 5, 62, 10, 3);
          g.lineStyle(1, 0x6f9aa7, 0.8).strokeRoundedRect(x - 31, y - 5, 62, 10, 3);
          g.fillStyle(i % 2 ? 0xb4a0ff : 0x91f5f5, 0.9).fillRoundedRect(x - 22, y - 2, 44, 4, 2);
        });
        // Safety striping and grated maintenance hatches.
        [390, 675, 980].forEach(y => {
          g.fillStyle(0x0b141c, 1).fillRoundedRect(395, y, 110, 28, 4);
          g.lineStyle(2, 0x5a8792, 0.85).strokeRoundedRect(395, y, 110, 28, 4);
          for (let x = 405; x < 500; x += 12) g.lineStyle(1, 0x7596a0, 0.65).lineBetween(x, y + 4, x, y + 24);
        });
      }

      drawCompartment(room, pal, layout) {
        const { x, y, w, h, type } = layout;
        const g = this.add.graphics();

        // Stations are open work areas on the shared deck, not enclosed rooms.
        // Their floor markings blend into the continuous ship interior.
        g.fillStyle(0x07131e, 0.42).fillEllipse(x + w / 2, y + h / 2 + 8, w * 0.9, h * 0.72);
        g.lineStyle(2, pal.trim, 0.3).strokeEllipse(x + w / 2, y + h / 2 + 8, w * 0.9, h * 0.72);
        g.lineStyle(1, pal.light, 0.18);
        g.lineBetween(x + 20, y + h - 16, x + w - 20, y + h - 16);
        [x + 25, x + w - 25].forEach(px => {
          g.fillStyle(pal.light, 0.75).fillCircle(px, y + h - 16, 2);
        });

        // Department-specific consoles and machinery sit directly on the common deck.
        if (type === "bridge") {
          this.drawCommandConsole(g, x + w / 2, y + 112, pal);
          this.drawPilotStations(g, x + 75, y + 126, pal);
          this.drawPilotStations(g, x + w - 75, y + 126, pal);
          this.drawScreenBank(g, x + w / 2, y + 55, pal, 5);
        } else if (type === "lab" || type === "observatory") {
          this.drawResearchTable(g, x + w / 2, y + 116, pal);
          this.drawScreenBank(g, x + 65, y + 65, pal, 2);
          this.drawScreenBank(g, x + w - 65, y + 65, pal, 2);
          this.drawEquipmentPod(g, x + 45, y + h - 35, pal);
          this.drawEquipmentPod(g, x + w - 45, y + h - 35, pal);
        } else if (type === "animation" || type === "studio") {
          this.drawWorkBay(g, x + 70, y + 110, pal);
          this.drawWorkBay(g, x + w - 70, y + 110, pal);
          this.drawHoloTable(g, x + w / 2, y + 118, pal);
          this.drawScreenBank(g, x + w / 2, y + 52, pal, 4);
        } else {
          this.drawReactor(g, x + w / 2, y + 112, pal);
          this.drawServerRack(g, x + 52, y + 115, pal);
          this.drawServerRack(g, x + w - 52, y + 115, pal);
        }

        // Small wall-side service details add depth without creating room boundaries.
        if (type === "lab" || type === "observatory") {
          this.drawSpecimenPod(g, x + 26, y + 135, pal);
          this.drawSpecimenPod(g, x + w - 26, y + 135, pal);
        } else if (type === "animation" || type === "studio") {
          this.drawToolCart(g, x + 27, y + 145, pal);
          this.drawToolCart(g, x + w - 27, y + 145, pal);
        } else if (type === "reactor") {
          this.drawPipeManifold(g, x + 50, y + 42, pal);
          this.drawPipeManifold(g, x + w - 50, y + 42, pal);
          this.drawWarningBeacon(g, x + w / 2, y + 34, pal);
        } else {
          this.drawWallTerminal(g, x + 28, y + 145, pal);
          this.drawWallTerminal(g, x + w - 28, y + 145, pal);
        }

        // Floating station signage replaces boxed room headers.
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
        this.add.text(x + w / 2, y + 5, short, {
          fontFamily: "monospace", fontSize: "10px",
          fontStyle: "bold", color: "#e9f8ff", letterSpacing: 1
        }).setOrigin(0.5).setDepth(8);

        const status = room.connected ? "ULTRON / ACTIVE" : "NO ASSIGNED AGENTS";
        this.add.text(x + w / 2, y + h - 5, status, {
          fontFamily: "monospace", fontSize: "8px",
          color: room.connected ? "#8dffd5" : "#83b9d2", letterSpacing: 0.5
        }).setOrigin(0.5).setDepth(8);

        const beacon = this.add.circle(x + w - 18, y + 12, 3, room.connected ? 0x8dffd5 : pal.light, 1).setDepth(9);
        if (room.connected) this.tweens.add({ targets: beacon, alpha: 0.25, duration: 850, yoyo: true, repeat: -1 });

        const zone = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).setDepth(15);
        zone.on("pointerdown", () => { if (window.openFactoryRoom) window.openFactoryRoom(room.index); });
        zone.on("pointerover", () => {
          g.lineStyle(3, 0xb4faff, 0.8).strokeEllipse(x + w / 2, y + h / 2 + 8, w * 0.9, h * 0.72);
        });
        zone.on("pointerout", () => {
          g.lineStyle(2, pal.trim, 0.3).strokeEllipse(x + w / 2, y + h / 2 + 8, w * 0.9, h * 0.72);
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

        // No decorative crew bots: only agents with a real active assignment should appear.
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
        // Main circulation spine, visibly integrated into the laboratory floor.
        g.fillStyle(0x0a1821, 0.92).fillRoundedRect(414, 345, 72, 670, 12);
        g.lineStyle(3, 0x476d79, 0.95).strokeRoundedRect(414, 345, 72, 670, 12);
        g.lineStyle(2, 0x5bdce6, 0.78).lineBetween(450, 360, 450, 1000);
        g.lineStyle(1, 0x9bf5f5, 0.32).lineBetween(430, 360, 430, 1000);
        g.lineStyle(1, 0x9bf5f5, 0.32).lineBetween(470, 360, 470, 1000);
        // Wide open thresholds and illuminated floor arrows link every research zone.
        [[417,520],[483,520],[417,825],[483,825]].forEach(([x,y]) => {
          g.fillStyle(0x18323d, 1).fillRect(x, y, 66, 20);
          g.lineStyle(2, 0x6adce5, 0.85).lineBetween(x + 6, y + 10, x + 60, y + 10);
          g.fillStyle(0x9cf5f7, 0.85).fillTriangle(x + 33, y + 5, x + 42, y + 10, x + 33, y + 15);
        });
        [380, 670, 975].forEach(y => {
          g.fillStyle(0x101f29, 1).fillRoundedRect(403, y, 94, 24, 5);
          g.lineStyle(2, 0x6bdde6, 0.78).strokeRoundedRect(403, y, 94, 24, 5);
          g.fillStyle(0xa4f8ff, 0.9).fillRect(435, y + 10, 30, 3);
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
        const label = this.add.text(0, 34, "DEEPCORE / AI CORE", {
          fontFamily: "monospace", fontSize: "9px", color: "#9af6ff", letterSpacing: 2
        }).setOrigin(0.5);
        core.add([...rings, glow, orb, label]).setDepth(12);
        this.tweens.add({ targets: rings, angle: 360, duration: 18000, repeat: -1 });
        this.tweens.add({ targets: orb, scale: 1.25, alpha: 0.55, duration: 1200, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: glow, scale: 1.4, alpha: 0.05, duration: 1500, yoyo: true, repeat: -1 });
      }

      drawManagerBot(x, y) {
        // Ultron: a recognisable silver humanoid machine, rendered in the
        // same hard-edged, high-contrast pixel-art language as DeepCore.
        const bot = this.add.container(x, y);
        const shadow = this.add.ellipse(0, 39, 92, 18, 0x000000, 0.62);
        const armor = this.add.graphics();

        // Rear frame, long mechanical legs and angular knee / shin plates.
        armor.fillStyle(0x202a33, 1).fillPoints([
          new Phaser.Math.Vector2(-21, 20), new Phaser.Math.Vector2(-29, 44),
          new Phaser.Math.Vector2(-25, 72), new Phaser.Math.Vector2(-10, 72),
          new Phaser.Math.Vector2(-7, 47), new Phaser.Math.Vector2(7, 47),
          new Phaser.Math.Vector2(10, 72), new Phaser.Math.Vector2(25, 72),
          new Phaser.Math.Vector2(29, 44), new Phaser.Math.Vector2(21, 20)
        ], true);
        armor.fillStyle(0x78858d, 1)
          .fillPoints([new Phaser.Math.Vector2(-27, 43),new Phaser.Math.Vector2(-12, 40),new Phaser.Math.Vector2(-9, 65),new Phaser.Math.Vector2(-23, 69)],true)
          .fillPoints([new Phaser.Math.Vector2(27, 43),new Phaser.Math.Vector2(12, 40),new Phaser.Math.Vector2(9, 65),new Phaser.Math.Vector2(23, 69)],true);
        armor.fillStyle(0x303b43, 1)
          .fillPoints([new Phaser.Math.Vector2(-28, 67),new Phaser.Math.Vector2(-8, 66),new Phaser.Math.Vector2(-5, 76),new Phaser.Math.Vector2(-31, 76)],true)
          .fillPoints([new Phaser.Math.Vector2(28, 67),new Phaser.Math.Vector2(8, 66),new Phaser.Math.Vector2(5, 76),new Phaser.Math.Vector2(31, 76)],true);
        armor.lineStyle(2, 0xc5cdd0, 0.85).lineBetween(-20, 47, -14, 64).lineBetween(20, 47, 14, 64);
        armor.fillStyle(0x4c5962, 1).fillRoundedRect(-5, 35, 10, 13, 2);

        // Narrow waist and broad, layered torso: a deliberate Ultron silhouette.
        armor.fillStyle(0x202a32, 1).fillPoints([
          new Phaser.Math.Vector2(-16, 8),new Phaser.Math.Vector2(-21, 22),
          new Phaser.Math.Vector2(-13, 34),new Phaser.Math.Vector2(13, 34),
          new Phaser.Math.Vector2(21, 22),new Phaser.Math.Vector2(16, 8)
        ],true);
        armor.fillStyle(0x89959b, 1).fillPoints([
          new Phaser.Math.Vector2(-24, -30),new Phaser.Math.Vector2(-14, -40),
          new Phaser.Math.Vector2(14, -40),new Phaser.Math.Vector2(24, -30),
          new Phaser.Math.Vector2(20, 8),new Phaser.Math.Vector2(0, 20),
          new Phaser.Math.Vector2(-20, 8)
        ],true);
        armor.fillStyle(0xd1d7d9, 1).fillPoints([
          new Phaser.Math.Vector2(-19, -29),new Phaser.Math.Vector2(-11, -35),
          new Phaser.Math.Vector2(0, -30),new Phaser.Math.Vector2(11, -35),
          new Phaser.Math.Vector2(19, -29),new Phaser.Math.Vector2(13, -2),
          new Phaser.Math.Vector2(0, 10),new Phaser.Math.Vector2(-13, -2)
        ],true);
        armor.fillStyle(0x56636c, 1).fillPoints([
          new Phaser.Math.Vector2(-18, -22),new Phaser.Math.Vector2(-4, -16),
          new Phaser.Math.Vector2(-5, 2),new Phaser.Math.Vector2(-17, 5)
        ],true).fillPoints([
          new Phaser.Math.Vector2(18, -22),new Phaser.Math.Vector2(4, -16),
          new Phaser.Math.Vector2(5, 2),new Phaser.Math.Vector2(17, 5)
        ],true);
        armor.lineStyle(2, 0xe4e8e9, 0.9)
          .lineBetween(-17, -29, -5, -23).lineBetween(17, -29, 5, -23)
          .lineBetween(-12, 7, 0, 13).lineBetween(12, 7, 0, 13);
        armor.fillStyle(0x343f47, 1).fillPoints([
          new Phaser.Math.Vector2(-10, 13),new Phaser.Math.Vector2(0, 8),
          new Phaser.Math.Vector2(10, 13),new Phaser.Math.Vector2(7, 27),
          new Phaser.Math.Vector2(-7, 27)
        ],true);
        armor.lineStyle(1, 0xaeb8bd, 0.75).lineBetween(-7, 18, 7, 18).lineBetween(-5, 23, 5, 23);

        // Wide shoulder shells and long articulated arms.
        armor.fillStyle(0x69767e, 1).fillPoints([
          new Phaser.Math.Vector2(-23, -32),new Phaser.Math.Vector2(-39, -27),
          new Phaser.Math.Vector2(-44, -14),new Phaser.Math.Vector2(-34, -4),
          new Phaser.Math.Vector2(-20, -10)
        ],true).fillPoints([
          new Phaser.Math.Vector2(23, -32),new Phaser.Math.Vector2(39, -27),
          new Phaser.Math.Vector2(44, -14),new Phaser.Math.Vector2(34, -4),
          new Phaser.Math.Vector2(20, -10)
        ],true);
        armor.fillStyle(0xc1c9cd, 1).fillPoints([
          new Phaser.Math.Vector2(-38, -24),new Phaser.Math.Vector2(-26, -29),
          new Phaser.Math.Vector2(-22, -14),new Phaser.Math.Vector2(-34, -8)
        ],true).fillPoints([
          new Phaser.Math.Vector2(38, -24),new Phaser.Math.Vector2(26, -29),
          new Phaser.Math.Vector2(22, -14),new Phaser.Math.Vector2(34, -8)
        ],true);
        armor.fillStyle(0x78858d, 1)
          .fillPoints([new Phaser.Math.Vector2(-40, -10),new Phaser.Math.Vector2(-29, -8),new Phaser.Math.Vector2(-31, 18),new Phaser.Math.Vector2(-40, 21)],true)
          .fillPoints([new Phaser.Math.Vector2(40, -10),new Phaser.Math.Vector2(29, -8),new Phaser.Math.Vector2(31, 18),new Phaser.Math.Vector2(40, 21)],true);
        armor.fillStyle(0x3b464e, 1).fillRoundedRect(-42, 16, 13, 12, 3).fillRoundedRect(29, 16, 13, 12, 3);
        armor.fillStyle(0xaeb8bd, 1).fillPoints([
          new Phaser.Math.Vector2(-42, 26),new Phaser.Math.Vector2(-28, 25),
          new Phaser.Math.Vector2(-27, 35),new Phaser.Math.Vector2(-39, 39)
        ],true).fillPoints([
          new Phaser.Math.Vector2(42, 26),new Phaser.Math.Vector2(28, 25),
          new Phaser.Math.Vector2(27, 35),new Phaser.Math.Vector2(39, 39)
        ],true);

        // Neck assembly and the tall, smooth, tapered Ultron skull.
        armor.fillStyle(0x27323a, 1).fillRoundedRect(-9, -48, 18, 14, 3);
        armor.fillStyle(0x68757e, 1).fillPoints([
          new Phaser.Math.Vector2(-20, -82),new Phaser.Math.Vector2(-14, -91),
          new Phaser.Math.Vector2(-6, -96),new Phaser.Math.Vector2(6, -96),
          new Phaser.Math.Vector2(14, -91),new Phaser.Math.Vector2(20, -82),
          new Phaser.Math.Vector2(17, -53),new Phaser.Math.Vector2(11, -43),
          new Phaser.Math.Vector2(0, -38),new Phaser.Math.Vector2(-11, -43),
          new Phaser.Math.Vector2(-17, -53)
        ],true);
        armor.fillStyle(0xd5dadd, 1).fillPoints([
          new Phaser.Math.Vector2(-16, -81),new Phaser.Math.Vector2(-10, -88),
          new Phaser.Math.Vector2(-4, -91),new Phaser.Math.Vector2(4, -91),
          new Phaser.Math.Vector2(10, -88),new Phaser.Math.Vector2(16, -81),
          new Phaser.Math.Vector2(13, -57),new Phaser.Math.Vector2(8, -48),
          new Phaser.Math.Vector2(0, -44),new Phaser.Math.Vector2(-8, -48),
          new Phaser.Math.Vector2(-13, -57)
        ],true);
        armor.lineStyle(2, 0xf1f3f4, 0.92).lineBetween(-9, -87, -3, -92).lineBetween(9, -87, 3, -92);
        armor.lineStyle(1, 0x69757d, 0.95).lineBetween(0, -88, 0, -53);

        // Distinctive heavy brow, narrow red optics, cheek plates and jaw vents.
        armor.fillStyle(0x313b43, 1).fillPoints([
          new Phaser.Math.Vector2(-17, -77),new Phaser.Math.Vector2(-4, -74),
          new Phaser.Math.Vector2(-2, -68),new Phaser.Math.Vector2(-15, -69)
        ],true).fillPoints([
          new Phaser.Math.Vector2(17, -77),new Phaser.Math.Vector2(4, -74),
          new Phaser.Math.Vector2(2, -68),new Phaser.Math.Vector2(15, -69)
        ],true);
        armor.fillStyle(0xff263f, 1).fillPoints([
          new Phaser.Math.Vector2(-14, -72),new Phaser.Math.Vector2(-3, -70),
          new Phaser.Math.Vector2(-3, -67),new Phaser.Math.Vector2(-13, -68)
        ],true).fillPoints([
          new Phaser.Math.Vector2(14, -72),new Phaser.Math.Vector2(3, -70),
          new Phaser.Math.Vector2(3, -67),new Phaser.Math.Vector2(13, -68)
        ],true);
        armor.fillStyle(0xff9aa4, 0.95).fillRect(-11, -71, 5, 1).fillRect(6, -71, 5, 1);
        armor.fillStyle(0x9ca7ad, 1).fillPoints([
          new Phaser.Math.Vector2(-16, -66),new Phaser.Math.Vector2(-8, -63),
          new Phaser.Math.Vector2(-7, -51),new Phaser.Math.Vector2(-14, -56)
        ],true).fillPoints([
          new Phaser.Math.Vector2(16, -66),new Phaser.Math.Vector2(8, -63),
          new Phaser.Math.Vector2(7, -51),new Phaser.Math.Vector2(14, -56)
        ],true);
        armor.fillStyle(0x89959b, 1).fillPoints([
          new Phaser.Math.Vector2(-8, -61),new Phaser.Math.Vector2(0, -57),
          new Phaser.Math.Vector2(8, -61),new Phaser.Math.Vector2(6, -49),
          new Phaser.Math.Vector2(0, -43),new Phaser.Math.Vector2(-6, -49)
        ],true);
        armor.fillStyle(0x202a31, 1).fillRoundedRect(-7, -49, 14, 4, 1);
        armor.lineStyle(1, 0x303a42, 1).lineBetween(-5, -47, -3, -44).lineBetween(0, -47, 0, -43).lineBetween(5, -47, 3, -44);
        armor.lineStyle(2, 0x87939a, 0.9).lineBetween(-13, -57, -8, -51).lineBetween(13, -57, 8, -51);

        // Fine segmented plating, small red temple lights and hard pixel highlights.
        armor.fillStyle(0x4b5861, 1).fillRect(-19, -79, 3, 10).fillRect(16, -79, 3, 10);
        armor.fillStyle(0xff334b, 0.9).fillRect(-19, -76, 2, 3).fillRect(17, -76, 2, 3);
        armor.lineStyle(1, 0xeff4f5, 0.7).lineBetween(-20, -27, -31, -19).lineBetween(20, -27, 31, -19);
        armor.lineStyle(1, 0x34434c, 0.9).lineBetween(-22, -4, -29, 12).lineBetween(22, -4, 29, 12);
        armor.fillStyle(0x222d35, 1).fillRect(-4, 31, 8, 3);

        bot.add([shadow, armor]).setDepth(18);
        const eyeGlow = this.add.ellipse(0, -69, 42, 10, 0xf02e48, 0.12).setDepth(17);
        bot.add(eyeGlow);
        // The visible Ultron sprite is a real touch target, not a decorative prop.
        const hitArea = this.add.zone(x, y - 8, 104, 158)
          .setInteractive({ useHandCursor: true }).setDepth(25);
        hitArea.on("pointerdown", () => {
          if (typeof window.openFactoryManagerChat === "function") window.openFactoryManagerChat();
        });
        hitArea.on("pointerover", () => eyeGlow.setAlpha(0.34));
        hitArea.on("pointerout", () => eyeGlow.setAlpha(0.12));
        this.tweens.add({ targets: eyeGlow, alpha: { from: 0.08, to: 0.25 }, duration: 1050, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: bot, x: { from: x - 5, to: x + 5 }, duration: 5200, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        this.tweens.add({ targets: bot, y: y - 2, duration: 1500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      }

      drawHud() {
        this.add.text(450, 76, "D E E P C O R E", {
          fontFamily: "monospace", fontSize: "17px", color: "#d8faff", letterSpacing: 2
        }).setOrigin(0.5).setDepth(30);
        this.add.text(450, 99, "UNDERGROUND AI RESEARCH COMPLEX  /  FACILITY 01", {
          fontFamily: "monospace", fontSize: "8px", color: "#69cfe2", letterSpacing: 1.5
        }).setOrigin(0.5).setDepth(30);
        this.add.text(450, 1320, "SELECT A DEPARTMENT  ·  ULTRON ONLINE  ·  OWNER AUTHORITY ACTIVE", {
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