/* ============================================================
   PSX RETRO 3D ENGINE - Character System
   Low-poly characters, skeletal animation, AI
   ============================================================ */
(function(global) {
  'use strict';

  const PSXCharacter = {
    characters: new Map(),
    fallingLimbs: [], // dedicated array for physics-driven detached limbs

    /**
     * Create a low-poly humanoid character — improved geometry & detail
     */
    createHumanoid: function(options) {
      options = options || {};
      const group = new THREE.Group();
      group.name = options.name || 'character';

      const skinColor = options.skinColor || 0xdeb887;
      const shirtColor = options.shirtColor || 0x336699;
      const pantsColor = options.pantsColor || 0x333344;
      const hairColor = options.hairColor || 0x2a1a0a;
      const scale = options.scale || 1.0;
      const vestColor = options.vestColor || 0x2a2a3a;
      const bootColor = options.bootColor || 0x1a1a1a;

      // Materials — flatShading gives the faceted PSX look; slightly varied
      // tones add depth without textures.
      const flat = { flatShading: true };
      const skinMat = new THREE.MeshLambertMaterial(Object.assign({ color: skinColor }, flat));
      const skinDarkMat = new THREE.MeshLambertMaterial(Object.assign({ color: new THREE.Color(skinColor).multiplyScalar(0.85).getHex() }, flat));
      const shirtMat = new THREE.MeshLambertMaterial(Object.assign({ color: shirtColor }, flat));
      const shirtDarkMat = new THREE.MeshLambertMaterial(Object.assign({ color: new THREE.Color(shirtColor).multiplyScalar(0.8).getHex() }, flat));
      const pantsMat = new THREE.MeshLambertMaterial(Object.assign({ color: pantsColor }, flat));
      const pantsDarkMat = new THREE.MeshLambertMaterial(Object.assign({ color: new THREE.Color(pantsColor).multiplyScalar(0.82).getHex() }, flat));
      const hairMat = new THREE.MeshLambertMaterial(Object.assign({ color: hairColor }, flat));
      const vestMat = new THREE.MeshLambertMaterial(Object.assign({ color: vestColor }, flat));
      const vestDarkMat = new THREE.MeshLambertMaterial(Object.assign({ color: new THREE.Color(vestColor).multiplyScalar(0.75).getHex() }, flat));
      const bootMat = new THREE.MeshLambertMaterial(Object.assign({ color: bootColor }, flat));
      const beltMat = new THREE.MeshLambertMaterial(Object.assign({ color: 0x2a1a0a }, flat));
      const buckleMat = new THREE.MeshLambertMaterial(Object.assign({ color: 0x999977 }, flat));
      const pocketMat = new THREE.MeshLambertMaterial(Object.assign({ color: 0x1e1e2a }, flat));
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf0f0f0 });
      const pupilMat = new THREE.MeshBasicMaterial({ color: 0x101010 });
      const irisMat = new THREE.MeshBasicMaterial({ color: 0x334455 });
      const lipMat = new THREE.MeshLambertMaterial(Object.assign({ color: 0xaa6655 }, flat));
      const metalMat = new THREE.MeshLambertMaterial(Object.assign({ color: 0x555560 }, flat));

      // ---- Torso (chest + waist, slightly tapered) ----
      // Chest: main box + rounded front plate for a fuller torso
      const chestGeo = new THREE.BoxGeometry(0.46, 0.42, 0.24);
      const chest = new THREE.Mesh(chestGeo, shirtMat);
      chest.position.y = 1.26;
      group.add(chest);

      // Rounded chest front (cylinder slice gives a curved chest)
      const chestFrontGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.42, 8, 1, false, -Math.PI / 2, Math.PI);
      const chestFront = new THREE.Mesh(chestFrontGeo, shirtMat);
      chestFront.position.set(0, 1.26, 0.0);
      chestFront.rotation.x = Math.PI / 2;
      chestFront.scale.set(1.0, 1.0, 0.5);
      group.add(chestFront);

      // Chest definition (pectoral muscles)
      const pecGeo = new THREE.BoxGeometry(0.18, 0.12, 0.04);
      const leftPec = new THREE.Mesh(pecGeo, shirtMat);
      leftPec.position.set(-0.1, 1.32, 0.13);
      leftPec.rotation.z = 0.1;
      group.add(leftPec);
      const rightPec = new THREE.Mesh(pecGeo, shirtMat);
      rightPec.position.set(0.1, 1.32, 0.13);
      rightPec.rotation.z = -0.1;
      group.add(rightPec);

      // Shoulders (deltoid caps) — rounded spheres for a natural silhouette
      const shoulderCapGeo = new THREE.SphereGeometry(0.1, 7, 6);
      const leftShoulderCap = new THREE.Mesh(shoulderCapGeo, shirtMat);
      leftShoulderCap.position.set(-0.25, 1.42, 0);
      leftShoulderCap.scale.set(0.9, 0.8, 1.1);
      group.add(leftShoulderCap);
      const rightShoulderCap = new THREE.Mesh(shoulderCapGeo, shirtMat);
      rightShoulderCap.position.set(0.25, 1.42, 0);
      rightShoulderCap.scale.set(0.9, 0.8, 1.1);
      group.add(rightShoulderCap);

      // Trapezius (neck-to-shoulder slope)
      const trapGeo = new THREE.BoxGeometry(0.34, 0.07, 0.18);
      const trap = new THREE.Mesh(trapGeo, shirtMat);
      trap.position.set(0, 1.44, -0.02);
      group.add(trap);

      // Abdominal definition
      const absGeo = new THREE.BoxGeometry(0.3, 0.15, 0.03);
      const abs = new THREE.Mesh(absGeo, shirtDarkMat);
      abs.position.set(0, 1.08, 0.12);
      group.add(abs);

      // Side torso panels (obliques) — taper the waist
      const obliqueGeo = new THREE.BoxGeometry(0.06, 0.3, 0.2);
      const leftOblique = new THREE.Mesh(obliqueGeo, shirtDarkMat);
      leftOblique.position.set(-0.21, 1.15, 0);
      leftOblique.rotation.z = 0.08;
      group.add(leftOblique);
      const rightOblique = new THREE.Mesh(obliqueGeo, shirtDarkMat);
      rightOblique.position.set(0.21, 1.15, 0);
      rightOblique.rotation.z = -0.08;
      group.add(rightOblique);

      // Waist: tapered (narrower than chest) for a better V-shape
      const waistGeo = new THREE.BoxGeometry(0.36, 0.24, 0.21);
      const waist = new THREE.Mesh(waistGeo, shirtMat);
      waist.position.y = 0.94;
      group.add(waist);

      // Shirt collar
      const collarGeo = new THREE.BoxGeometry(0.2, 0.06, 0.2);
      const collar = new THREE.Mesh(collarGeo, shirtMat);
      collar.position.y = 1.47;
      group.add(collar);

      // Collar V-neck
      const vneckGeo = new THREE.BoxGeometry(0.08, 0.1, 0.02);
      const vneck = new THREE.Mesh(vneckGeo, skinMat);
      vneck.position.set(0, 1.42, 0.12);
      group.add(vneck);

      // Tactical vest over the chest
      const vestGeo = new THREE.BoxGeometry(0.49, 0.34, 0.27);
      const vest = new THREE.Mesh(vestGeo, vestMat);
      vest.position.y = 1.28;
      group.add(vest);

      // Vest front zipper
      const zipperGeo = new THREE.BoxGeometry(0.02, 0.3, 0.01);
      const zipper = new THREE.Mesh(zipperGeo, new THREE.MeshLambertMaterial({ color: 0x555555 }));
      zipper.position.set(0, 1.28, 0.14);
      group.add(zipper);

      // Belt
      const beltGeo = new THREE.BoxGeometry(0.4, 0.07, 0.24);
      const belt = new THREE.Mesh(beltGeo, beltMat);
      belt.position.y = 0.82;
      group.add(belt);

      // Belt buckle
      const buckleGeo = new THREE.BoxGeometry(0.07, 0.06, 0.02);
      const buckle = new THREE.Mesh(buckleGeo, buckleMat);
      buckle.position.set(0, 0.82, 0.125);
      group.add(buckle);

      // Belt loops
      const loopGeo = new THREE.BoxGeometry(0.025, 0.08, 0.025);
      for (let i = -1; i <= 1; i++) {
        const loop = new THREE.Mesh(loopGeo, beltMat);
        loop.position.set(i * 0.12, 0.82, 0.13);
        group.add(loop);
      }

      // Vest shoulder straps
      const strapGeo = new THREE.BoxGeometry(0.09, 0.03, 0.28);
      const leftStrap = new THREE.Mesh(strapGeo, vestMat);
      leftStrap.position.set(-0.13, 1.45, 0);
      group.add(leftStrap);
      const rightStrap = new THREE.Mesh(strapGeo, vestMat);
      rightStrap.position.set(0.13, 1.45, 0);
      group.add(rightStrap);

      // Vest chest pockets (with flaps)
      const pocketGeo = new THREE.BoxGeometry(0.11, 0.1, 0.02);
      const pocketFlapGeo = new THREE.BoxGeometry(0.11, 0.025, 0.025);
      const leftPocket = new THREE.Mesh(pocketGeo, pocketMat);
      leftPocket.position.set(-0.11, 1.24, 0.14);
      group.add(leftPocket);
      const leftFlap = new THREE.Mesh(pocketFlapGeo, vestMat);
      leftFlap.position.set(-0.11, 1.3, 0.14);
      group.add(leftFlap);
      const rightPocket = new THREE.Mesh(pocketGeo, pocketMat);
      rightPocket.position.set(0.11, 1.24, 0.14);
      group.add(rightPocket);
      const rightFlap = new THREE.Mesh(pocketFlapGeo, vestMat);
      rightFlap.position.set(0.11, 1.3, 0.14);
      group.add(rightFlap);

      // Magazine pouches on vest
      const magGeo = new THREE.BoxGeometry(0.06, 0.12, 0.04);
      const magMat = new THREE.MeshLambertMaterial({ color: 0x3a3a2a });
      const leftMag = new THREE.Mesh(magGeo, magMat);
      leftMag.position.set(-0.18, 1.18, 0.14);
      group.add(leftMag);
      const rightMag = new THREE.Mesh(magGeo, magMat);
      rightMag.position.set(0.18, 1.18, 0.14);
      group.add(rightMag);

      // ---- Neck + Head ----
      const neckGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.1, 7);
      const neck = new THREE.Mesh(neckGeo, skinDarkMat);
      neck.position.y = 1.5;
      group.add(neck);

      // Trapezius / collar muscle mass — the slope from the neck out to the
      // shoulders. Two angled wedges plus a collar pad, all root-level so they
      // are part of the torsoParts block and move with the torso.
      const trapMuscleGeo = new THREE.BoxGeometry(0.16, 0.05, 0.14);
      const leftCollarMuscle = new THREE.Mesh(trapMuscleGeo, skinDarkMat);
      leftCollarMuscle.position.set(-0.13, 1.49, -0.02);
      leftCollarMuscle.rotation.z = 0.22;
      group.add(leftCollarMuscle);
      const rightCollarMuscle = new THREE.Mesh(trapMuscleGeo, skinDarkMat);
      rightCollarMuscle.position.set(0.13, 1.49, -0.02);
      rightCollarMuscle.rotation.z = -0.22;
      group.add(rightCollarMuscle);

      // Sternocleidomastoid (the two cords down the front of the neck)
      const scmGeo = new THREE.BoxGeometry(0.022, 0.09, 0.022);
      const leftScm = new THREE.Mesh(scmGeo, skinDarkMat);
      leftScm.position.set(-0.045, 1.5, 0.05);
      leftScm.rotation.z = 0.18;
      leftScm.rotation.x = -0.1;
      group.add(leftScm);
      const rightScm = new THREE.Mesh(scmGeo, skinDarkMat);
      rightScm.position.set(0.045, 1.5, 0.05);
      rightScm.rotation.z = -0.18;
      rightScm.rotation.x = -0.1;
      group.add(rightScm);

      const head = new THREE.Group();
      head.position.set(0, 1.5, 0);
      group.add(head);

      // Skull — rounded cranium (sphere gives a natural head shape)
      const skullGeo = new THREE.SphereGeometry(0.135, 10, 8);
      const skull = new THREE.Mesh(skullGeo, skinMat);
      skull.position.y = 0.19;
      skull.scale.set(0.92, 1.05, 0.98);
      head.add(skull);

      // Face plate (flatter front for the facial features)
      const faceGeo = new THREE.BoxGeometry(0.2, 0.22, 0.06);
      const face = new THREE.Mesh(faceGeo, skinMat);
      face.position.set(0, 0.18, 0.1);
      head.add(face);

      // Top of skull (slightly narrower, rounded feel)
      const skullTopGeo = new THREE.BoxGeometry(0.2, 0.06, 0.2);
      const skullTop = new THREE.Mesh(skullTopGeo, skinMat);
      skullTop.position.y = 0.34;
      head.add(skullTop);

      // Back of the head (occiput)
      const occiputGeo = new THREE.BoxGeometry(0.22, 0.22, 0.05);
      const occiput = new THREE.Mesh(occiputGeo, skinMat);
      occiput.position.set(0, 0.2, -0.11);
      head.add(occiput);

      // Cheeks — give the face some structure
      const cheekGeo = new THREE.BoxGeometry(0.06, 0.08, 0.06);
      const leftCheek = new THREE.Mesh(cheekGeo, skinMat);
      leftCheek.position.set(-0.09, 0.13, 0.1);
      head.add(leftCheek);
      const rightCheek = new THREE.Mesh(cheekGeo, skinMat);
      rightCheek.position.set(0.09, 0.13, 0.1);
      head.add(rightCheek);

      // Jaw / chin — more defined
      const jawGeo = new THREE.BoxGeometry(0.19, 0.07, 0.21);
      const jaw = new THREE.Mesh(jawGeo, skinMat);
      jaw.position.set(0, 0.05, 0.01);
      head.add(jaw);

      // Chin
      const chinGeo = new THREE.BoxGeometry(0.1, 0.03, 0.05);
      const chin = new THREE.Mesh(chinGeo, skinMat);
      chin.position.set(0, 0.02, 0.1);
      head.add(chin);

      // Nose — more defined with bridge
      const noseGeo = new THREE.BoxGeometry(0.045, 0.06, 0.05);
      const nose = new THREE.Mesh(noseGeo, skinMat);
      nose.position.set(0, 0.17, 0.135);
      head.add(nose);
      const noseBridgeGeo = new THREE.BoxGeometry(0.03, 0.04, 0.02);
      const noseBridge = new THREE.Mesh(noseBridgeGeo, skinMat);
      noseBridge.position.set(0, 0.2, 0.12);
      head.add(noseBridge);

      // Nostrils
      const nostrilGeo = new THREE.BoxGeometry(0.015, 0.01, 0.01);
      const nostrilMat = new THREE.MeshLambertMaterial({ color: 0x8a6a5a });
      const leftNostril = new THREE.Mesh(nostrilGeo, nostrilMat);
      leftNostril.position.set(-0.02, 0.14, 0.15);
      head.add(leftNostril);
      const rightNostril = new THREE.Mesh(nostrilGeo, nostrilMat);
      rightNostril.position.set(0.02, 0.14, 0.15);
      head.add(rightNostril);

      // Ears — properly placed and mirrored, with an inner concha, a helix
      // rim and a soft earlobe so the silhouette reads as an ear from the side.
      const earGeo = new THREE.BoxGeometry(0.025, 0.07, 0.05);
      const innerEarGeo = new THREE.BoxGeometry(0.015, 0.04, 0.03);
      const innerEarMat = new THREE.MeshLambertMaterial({ color: 0xcc9988 });
      const lobeGeo = new THREE.BoxGeometry(0.018, 0.025, 0.03);
      const helixGeo = new THREE.BoxGeometry(0.012, 0.06, 0.015);
      const buildEar = function(side) {
        const s = side; // -1 = character's left, +1 = character's right
        const ear = new THREE.Mesh(earGeo, skinMat);
        ear.position.set(0.128 * s, 0.18, 0);
        head.add(ear);

        const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
        inner.position.set(0.128 * s, 0.18, 0.02);
        head.add(inner);

        // Helix rim (the folded outer edge of the ear)
        const helix = new THREE.Mesh(helixGeo, skinDarkMat);
        helix.position.set(0.138 * s, 0.19, -0.005);
        helix.rotation.z = 0.12 * s;
        head.add(helix);

        // Earlobe
        const lobe = new THREE.Mesh(lobeGeo, skinMat);
        lobe.position.set(0.125 * s, 0.145, 0.01);
        head.add(lobe);
      };
      buildEar(-1);
      buildEar(1);

      // Eyelids — a thin upper and lower lid over each eye so the eyes sit in
      // a socket instead of floating as bare spheres. Parented to the head
      // group, so they ride along with every head animation.
      const upperLidGeo = new THREE.BoxGeometry(0.052, 0.016, 0.012);
      const lowerLidGeo = new THREE.BoxGeometry(0.046, 0.012, 0.012);
      const leftUpperLid = new THREE.Mesh(upperLidGeo, skinMat);
      leftUpperLid.position.set(-0.055, 0.222, 0.124);
      leftUpperLid.rotation.z = 0.06;
      head.add(leftUpperLid);
      const leftLowerLid = new THREE.Mesh(lowerLidGeo, skinMat);
      leftLowerLid.position.set(-0.055, 0.178, 0.124);
      leftLowerLid.rotation.z = -0.06;
      head.add(leftLowerLid);
      const rightUpperLid = new THREE.Mesh(upperLidGeo, skinMat);
      rightUpperLid.position.set(0.055, 0.222, 0.124);
      rightUpperLid.rotation.z = -0.06;
      head.add(rightUpperLid);
      const rightLowerLid = new THREE.Mesh(lowerLidGeo, skinMat);
      rightLowerLid.position.set(0.055, 0.178, 0.124);
      rightLowerLid.rotation.z = 0.06;
      head.add(rightLowerLid);

      // Eyebrows
      const browGeo = new THREE.BoxGeometry(0.06, 0.015, 0.02);
      const leftBrow = new THREE.Mesh(browGeo, hairMat);
      leftBrow.position.set(-0.055, 0.235, 0.125);
      leftBrow.rotation.z = 0.1;
      head.add(leftBrow);
      const rightBrow = new THREE.Mesh(browGeo, hairMat);
      rightBrow.position.set(0.055, 0.235, 0.125);
      rightBrow.rotation.z = -0.1;
      head.add(rightBrow);

      // Eye sockets (slightly recessed, darker) — adds depth to the face
      const socketGeo = new THREE.SphereGeometry(0.032, 7, 6);
      const leftSocket = new THREE.Mesh(socketGeo, skinDarkMat);
      leftSocket.position.set(-0.055, 0.2, 0.115);
      leftSocket.scale.set(1.0, 0.85, 0.5);
      head.add(leftSocket);
      const rightSocket = new THREE.Mesh(socketGeo, skinDarkMat);
      rightSocket.position.set(0.055, 0.2, 0.115);
      rightSocket.scale.set(1.0, 0.85, 0.5);
      head.add(rightSocket);

      // Eyes — rounded eyeballs with iris and pupil
      const eyeGeo = new THREE.SphereGeometry(0.022, 8, 7);
      const pupilGeo = new THREE.SphereGeometry(0.011, 6, 5);
      const irisGeo = new THREE.SphereGeometry(0.016, 7, 6);

      const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
      leftEye.position.set(-0.055, 0.2, 0.125);
      leftEye.scale.set(1.0, 1.0, 0.6);
      head.add(leftEye);
      const leftIris = new THREE.Mesh(irisGeo, irisMat);
      leftIris.position.set(-0.055, 0.2, 0.134);
      leftIris.scale.set(1.0, 1.0, 0.4);
      head.add(leftIris);
      const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
      leftPupil.position.set(-0.055, 0.2, 0.138);
      leftPupil.scale.set(1.0, 1.0, 0.4);
      head.add(leftPupil);

      const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
      rightEye.position.set(0.055, 0.2, 0.125);
      rightEye.scale.set(1.0, 1.0, 0.6);
      head.add(rightEye);
      const rightIris = new THREE.Mesh(irisGeo, irisMat);
      rightIris.position.set(0.055, 0.2, 0.134);
      rightIris.scale.set(1.0, 1.0, 0.4);
      head.add(rightIris);
      const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
      rightPupil.position.set(0.055, 0.2, 0.135);
      head.add(rightPupil);

      // Lips / mouth
      const mouthGeo = new THREE.BoxGeometry(0.08, 0.015, 0.01);
      const mouth = new THREE.Mesh(mouthGeo, lipMat);
      mouth.position.set(0, 0.09, 0.125);
      head.add(mouth);

      // Hair cap + back of hair
      const hairGeo = new THREE.BoxGeometry(0.26, 0.1, 0.26);
      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.y = 0.33;
      head.add(hair);

      // Layered hair strands on top (gives volume)
      const hairLayerGeo = new THREE.BoxGeometry(0.24, 0.05, 0.24);
      const hairLayer = new THREE.Mesh(hairLayerGeo, hairMat);
      hairLayer.position.y = 0.38;
      hairLayer.rotation.y = 0.3;
      head.add(hairLayer);

      const hairBackGeo = new THREE.BoxGeometry(0.26, 0.2, 0.06);
      const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
      hairBack.position.set(0, 0.24, -0.11);
      head.add(hairBack);

      // Back-of-head hair mass — a deeper block behind the occiput so the head
      // has real volume from behind instead of a flat slab. Kept as one mesh.
      const hairBackMassGeo = new THREE.BoxGeometry(0.24, 0.26, 0.09);
      const hairBackMass = new THREE.Mesh(hairBackMassGeo, hairMat);
      hairBackMass.position.set(0, 0.21, -0.15);
      head.add(hairBackMass);

      // Nape hair (the hairline at the back of the neck)
      const napeGeo = new THREE.BoxGeometry(0.2, 0.07, 0.05);
      const nape = new THREE.Mesh(napeGeo, hairMat);
      nape.position.set(0, 0.06, -0.12);
      head.add(nape);

      // Hair tufts at the back (uneven, more natural)
      for (let i = 0; i < 3; i++) {
        const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.04), hairMat);
        tuft.position.set(-0.08 + i * 0.08, 0.16, -0.13);
        tuft.rotation.x = 0.2 + Math.random() * 0.2;
        head.add(tuft);
      }

      // Sideburns — extended down the jaw line (temples -> cheekbone) on both
      // sides so the hair frames the face instead of stopping at the ear.
      const sideburnGeo = new THREE.BoxGeometry(0.02, 0.09, 0.06);
      const leftSideburn = new THREE.Mesh(sideburnGeo, hairMat);
      leftSideburn.position.set(-0.122, 0.24, 0.04);
      head.add(leftSideburn);
      const rightSideburn = new THREE.Mesh(sideburnGeo, hairMat);
      rightSideburn.position.set(0.122, 0.24, 0.04);
      head.add(rightSideburn);

      // Extended sideburn tapering down toward the jaw (mutton-chop hint)
      const sideburnTipGeo = new THREE.BoxGeometry(0.018, 0.05, 0.045);
      const leftSideburnTip = new THREE.Mesh(sideburnTipGeo, hairMat);
      leftSideburnTip.position.set(-0.121, 0.17, 0.055);
      head.add(leftSideburnTip);
      const rightSideburnTip = new THREE.Mesh(sideburnTipGeo, hairMat);
      rightSideburnTip.position.set(0.121, 0.17, 0.055);
      head.add(rightSideburnTip);

      // Hair fringe (bangs) — split into two for a more natural look
      const fringeGeo = new THREE.BoxGeometry(0.12, 0.04, 0.03);
      const leftFringe = new THREE.Mesh(fringeGeo, hairMat);
      leftFringe.position.set(-0.06, 0.29, 0.12);
      leftFringe.rotation.z = 0.08;
      head.add(leftFringe);
      const rightFringe = new THREE.Mesh(fringeGeo, hairMat);
      rightFringe.position.set(0.06, 0.29, 0.12);
      rightFringe.rotation.z = -0.08;
      head.add(rightFringe);

      // ---- Arms (hierarchical: shoulder pivot -> elbow pivot -> hand) ----
      // Each joint is a Group whose origin sits at the joint, with the mesh
      // offset below it. Rotating the group then swings the whole limb instead
      // of spinning one box in place (which made the arms fold up like Lego).
      const upperArmGeo = new THREE.BoxGeometry(0.11, 0.32, 0.11);
      const lowerArmGeo = new THREE.BoxGeometry(0.095, 0.28, 0.095);
      const handGeo = new THREE.BoxGeometry(0.1, 0.1, 0.07);
      const jointGeo = new THREE.SphereGeometry(0.062, 6, 5);

      // Tapered upper/lower arm cylinders (rounded limbs read better than boxes)
      const upperArmRoundGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.32, 7);
      const lowerArmRoundGeo = new THREE.CylinderGeometry(0.045, 0.038, 0.28, 7);

      // Helper: build a hand with four two-segment fingers + a thumb.
      //
      // The hand is a single MESH (the palm) — bones.leftHand / bones.rightHand
      // point at it — and every finger is a CHILD of that palm. That way the
      // fingers ride along with the elbow/shoulder joints automatically, and
      // the weapon (parented to bones.rightElbow) still sits in the grip.
      const buildHand = function() {
        const hand = new THREE.Mesh(handGeo, skinMat);

        // Wrist joint ball — hides the gap between forearm and palm
        const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), skinDarkMat);
        wrist.position.y = 0.05;
        hand.add(wrist);

        // Four fingers: proximal + distal segment + a knuckle bulge.
        // Lengths taper from index to pinky for a natural fan.
        const fingerLen = [0.055, 0.062, 0.058, 0.046];
        for (let i = 0; i < 4; i++) {
          const x = -0.033 + i * 0.022;
          const len = fingerLen[i];

          const proximal = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, len, 5), skinMat);
          proximal.position.set(x, -0.035 - len * 0.5, 0.005);
          hand.add(proximal);

          const distal = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.0065, len * 0.8, 5), skinMat);
          distal.position.set(x, -0.035 - len - len * 0.4, 0.008);
          hand.add(distal);

          // Knuckle
          const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.013, 5, 4), skinDarkMat);
          knuckle.position.set(x, -0.022, 0.005);
          hand.add(knuckle);
        }

        // Thumb — two segments, angled off the side of the palm
        const thumbProx = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.042, 5), skinMat);
        thumbProx.position.set(0.052, -0.018, 0.012);
        thumbProx.rotation.z = -0.7;
        hand.add(thumbProx);
        const thumbDist = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.0075, 0.032, 5), skinMat);
        thumbDist.position.set(0.068, -0.045, 0.016);
        thumbDist.rotation.z = -0.35;
        hand.add(thumbDist);

        return hand;
      };

      // --- Left arm ---
      const leftShoulder = new THREE.Group();
      leftShoulder.position.set(-0.29, 1.48, 0);   // shoulder joint
      group.add(leftShoulder);

      // Shoulder joint ball
      const leftShoulderBall = new THREE.Mesh(jointGeo, shirtMat);
      leftShoulderBall.position.set(0, 0, 0);
      leftShoulder.add(leftShoulderBall);

      const leftUpperArm = new THREE.Mesh(upperArmRoundGeo, shirtMat);
      leftUpperArm.position.set(0, -0.16, 0);       // hangs below the joint
      leftShoulder.add(leftUpperArm);

      const leftElbow = new THREE.Group();
      leftElbow.position.set(0, -0.32, 0);          // elbow joint
      leftShoulder.add(leftElbow);

      // Elbow joint ball
      const leftElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), skinDarkMat);
      leftElbow.add(leftElbowBall);

      const leftLowerArm = new THREE.Mesh(lowerArmRoundGeo, skinMat);
      leftLowerArm.position.set(0, -0.14, 0);
      leftElbow.add(leftLowerArm);

      const leftHand = buildHand();
      leftHand.position.set(0, -0.32, 0);
      leftElbow.add(leftHand);

      // --- Right arm ---
      const rightShoulder = new THREE.Group();
      rightShoulder.position.set(0.29, 1.48, 0);
      group.add(rightShoulder);

      const rightShoulderBall = new THREE.Mesh(jointGeo, shirtMat);
      rightShoulder.add(rightShoulderBall);

      const rightUpperArm = new THREE.Mesh(upperArmRoundGeo, shirtMat);
      rightUpperArm.position.set(0, -0.16, 0);
      rightShoulder.add(rightUpperArm);

      const rightElbow = new THREE.Group();
      rightElbow.position.set(0, -0.32, 0);
      rightShoulder.add(rightElbow);

      const rightElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), skinDarkMat);
      rightElbow.add(rightElbowBall);

      const rightLowerArm = new THREE.Mesh(lowerArmRoundGeo, skinMat);
      rightLowerArm.position.set(0, -0.14, 0);
      rightElbow.add(rightLowerArm);

      const rightHand = buildHand();
      rightHand.position.set(0, -0.32, 0);
      rightElbow.add(rightHand);

      // ---- Legs (hierarchical: hip pivot -> knee pivot -> boot) ----
      const thighGeo = new THREE.BoxGeometry(0.15, 0.36, 0.15);
      const shinGeo = new THREE.BoxGeometry(0.12, 0.34, 0.12);
      const bootGeo = new THREE.BoxGeometry(0.15, 0.1, 0.22);

      // Tapered leg cylinders (rounded thighs and shins)
      const thighRoundGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.36, 7);
      const shinRoundGeo = new THREE.CylinderGeometry(0.06, 0.048, 0.34, 7);

      // --- Left leg ---
      const leftHip = new THREE.Group();
      leftHip.position.set(-0.11, 0.8, 0);          // hip joint
      group.add(leftHip);

      // Hip joint ball
      const leftHipBall = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), pantsMat);
      leftHip.add(leftHipBall);

      const leftThigh = new THREE.Mesh(thighRoundGeo, pantsMat);
      leftThigh.position.set(0, -0.18, 0);
      leftHip.add(leftThigh);

      const leftKnee = new THREE.Group();
      leftKnee.position.set(0, -0.36, 0);           // knee joint
      leftHip.add(leftKnee);

      // Knee joint ball
      const leftKneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), pantsDarkMat);
      leftKnee.add(leftKneeBall);

      const leftShin = new THREE.Mesh(shinRoundGeo, pantsMat);
      leftShin.position.set(0, -0.17, 0);
      leftKnee.add(leftShin);

      const leftBoot = new THREE.Mesh(bootGeo, bootMat);
      leftBoot.position.set(0, -0.34, 0.03);
      leftKnee.add(leftBoot);

      // Boot sole (darker, gives the boot a base)
      const soleGeo = new THREE.BoxGeometry(0.16, 0.03, 0.24);
      const leftSole = new THREE.Mesh(soleGeo, new THREE.MeshLambertMaterial({ color: 0x0a0a0a, flatShading: true }));
      leftSole.position.set(0, -0.385, 0.04);
      leftKnee.add(leftSole);

      // Toe cap + heel block — gives the boot a real foot shape instead of a
      // plain box. Both are children of the knee joint, so they swing with the
      // boot (bones.leftShoe still points at the boot mesh itself).
      const toeCapGeo = new THREE.BoxGeometry(0.13, 0.06, 0.05);
      const heelBlockGeo = new THREE.BoxGeometry(0.13, 0.07, 0.05);
      const leftToeCap = new THREE.Mesh(toeCapGeo, bootMat);
      leftToeCap.position.set(0, -0.335, 0.135);
      leftKnee.add(leftToeCap);
      const leftHeel = new THREE.Mesh(heelBlockGeo, bootMat);
      leftHeel.position.set(0, -0.325, -0.075);
      leftKnee.add(leftHeel);

      // --- Right leg ---
      const rightHip = new THREE.Group();
      rightHip.position.set(0.11, 0.8, 0);
      group.add(rightHip);

      const rightHipBall = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), pantsMat);
      rightHip.add(rightHipBall);

      const rightThigh = new THREE.Mesh(thighRoundGeo, pantsMat);
      rightThigh.position.set(0, -0.18, 0);
      rightHip.add(rightThigh);

      const rightKnee = new THREE.Group();
      rightKnee.position.set(0, -0.36, 0);
      rightHip.add(rightKnee);

      const rightKneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), pantsDarkMat);
      rightKnee.add(rightKneeBall);

      const rightShin = new THREE.Mesh(shinRoundGeo, pantsMat);
      rightShin.position.set(0, -0.17, 0);
      rightKnee.add(rightShin);

      const rightBoot = new THREE.Mesh(bootGeo, bootMat);
      rightBoot.position.set(0, -0.34, 0.03);
      rightKnee.add(rightBoot);

      const rightSole = new THREE.Mesh(soleGeo, new THREE.MeshLambertMaterial({ color: 0x0a0a0a, flatShading: true }));
      rightSole.position.set(0, -0.385, 0.04);
      rightKnee.add(rightSole);

      const rightToeCap = new THREE.Mesh(toeCapGeo, bootMat);
      rightToeCap.position.set(0, -0.335, 0.135);
      rightKnee.add(rightToeCap);
      const rightHeel = new THREE.Mesh(heelBlockGeo, bootMat);
      rightHeel.position.set(0, -0.325, -0.075);
      rightKnee.add(rightHeel);

      // Apply scale
      group.scale.setScalar(scale);

      // ---- Torso mesh registry -------------------------------------------
      // The torso is built from many separate meshes parented directly to the
      // root group (no bone hierarchy). Any animation that moves the torso must
      // shift ALL of them by the SAME amount, otherwise the pieces separate and
      // the body "falls apart like Lego". This registry stores every torso mesh
      // together with its rest Y so an animation can offset them consistently.
      const torsoParts = [];
      const torsoExclude = new Set([
        leftShoulder, rightShoulder, leftHip, rightHip, head,
      ]);
      group.children.forEach(function(child) {
        if (torsoExclude.has(child)) return;
        if (child.isMesh || child.isGroup) {
          torsoParts.push({ mesh: child, restY: child.position.y });
        }
      });

      // Store bone references for animation.
      // The limb entries point at the JOINT GROUPS (not the meshes) so that
      // rotating them swings the whole limb around the joint.
      group.userData.bones = {
        torso: chest,
        chest: chest,
        waist: waist,
        vest: vest,
        belt: belt,
        neck: neck,
        head: head,
        hair: hair,
        hairBack: hairBack,
        leftEye: leftEye,
        leftPupil: leftPupil,
        rightEye: rightEye,
        rightPupil: rightPupil,

        // Arms - joints
        leftShoulder: leftShoulder,
        leftElbow: leftElbow,
        rightShoulder: rightShoulder,
        rightElbow: rightElbow,

        // Arm meshes (for direct access if needed)
        leftUpperArm: leftUpperArm,
        leftLowerArm: leftLowerArm,
        leftHand: leftHand,
        rightUpperArm: rightUpperArm,
        rightLowerArm: rightLowerArm,
        rightHand: rightHand,

        // Legs - joints
        leftHip: leftHip,
        leftKnee: leftKnee,
        rightHip: rightHip,
        rightKnee: rightKnee,

        // Leg meshes
        leftUpperLeg: leftThigh,
        leftLowerLeg: leftShin,
        leftShoe: leftBoot,
        rightUpperLeg: rightThigh,
        rightLowerLeg: rightShin,
        rightShoe: rightBoot,

        // Neck + shoulder muscle mass (added for anatomical detail). The
        // trapezius wedges and sternocleidomastoids are root-level torso parts,
        // so they are also inside torsoParts and move with the torso block.
        leftCollarMuscle: leftCollarMuscle,
        rightCollarMuscle: rightCollarMuscle,

        // Torso mesh registry (see above) — used by crouch/pickup so the
        // torso moves as one solid block instead of falling apart.
        torsoParts: torsoParts,
      };

      // Add joint spheres at every articulation for a natural silhouette.
      // A box limb rotating about a box joint shows a hard gap; a sphere at the
      // pivot hides it and reads as an anatomical joint. Low segment count (6×5)
      // keeps the PSX look.
      const jointSphereGeo = new THREE.SphereGeometry(0.055, 6, 5);
      const jointDarkMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(skinColor).multiplyScalar(0.8).getHex(), flatShading: true });
      const addJointBall = (jointGroup) => {
        const ball = new THREE.Mesh(jointSphereGeo, jointDarkMat);
        jointGroup.add(ball);
      };
      addJointBall(leftShoulder);
      addJointBall(rightShoulder);
      addJointBall(leftElbow);
      addJointBall(rightElbow);
      addJointBall(leftHip);
      addJointBall(rightHip);
      addJointBall(leftKnee);
      addJointBall(rightKnee);

      // Animation state with blending support
      group.userData.animState = {
        currentAnim: 'idle',
        animTime: 0,
        animSpeed: 1.0,
        blendFactor: 0,       // 0 = fully current, 1 = fully target
        targetAnim: null,     // animation to blend to
        blendDuration: 0.2,   // seconds to blend
        blendTime: 0,         // current blend progress
        previousAnim: null,   // animation we're blending from
        previousAnimTime: 0,  // time snapshot of previous anim
      };

      // AI state
      group.userData.ai = {
        state: 'idle',
        target: null,
        speed: 2.0,
        patrolPoints: [],
        currentPatrolIndex: 0,
        detectionRange: 10,
        attackRange: 1.5,
        health: 100,
        isEnemy: options.isEnemy || false,
      };

      // Collision
      group.userData.collider = true;
      group.userData.type = options.type || 'character';
      group.userData.interactive = options.interactive || false;
      group.userData.createdAt = Date.now();
      group.userData.disposed = false;
      group.userData.characterId = options.id || group.uuid || ('character-' + Date.now() + '-' + Math.floor(Math.random() * 1000000));
      group.userData.ai.maxHealth = Number.isFinite(options.maxHealth) ? Math.max(1, options.maxHealth) : (group.userData.ai.health || 100);
      group.userData.ai.health = Number.isFinite(options.health) ? Math.max(0, options.health) : group.userData.ai.maxHealth;
      group.userData.ai.attackDamage = Number.isFinite(options.attackDamage) ? Math.max(0, options.attackDamage) : (group.userData.ai.attackDamage || 8);
      group.userData.ai.attackCooldown = Math.max(0, group.userData.ai.attackCooldown || 0);
      group.userData.ai.statusEffects = group.userData.ai.statusEffects || Object.create(null);

      // Central registry enables bulk updates, save/load integration and cleanup.
      if (this.characters && typeof this.characters.set === 'function') {
        this.characters.set(group.userData.characterId, group);
      }
      return group;
    },

    /**
     * Create a zombie character
     *
     * `options.variant` (0-3) picks one of four visual archetypes. When it is
     * omitted a variant is chosen deterministically from the zombie's name (or
     * a rolling counter) so the same spawn always looks the same and tests stay
     * stable. The chosen variant is recorded on `userData.ai.variant` and
     * `userData.ai.variantName` so the rest of the engine (and saves) can tell
     * them apart.
     *
     *   0 = thin   — emaciated, gaunt, worst decay, exposed jaw bone
     *   1 = normal — the classic shuffler, balanced decay
     *   2 = heavy  — bulky, thick-limbed, bloated, most gore
     *   3 = hunched — stooped, long arms, one shoulder dropped
     */
    createZombie: function(options) {
      options = options || {};

      // --- Variant selection -------------------------------------------
      // Build the archetype table first: it decides the palette and the body
      // proportions that get passed into createHumanoid.
      //
      //   0 = thin   — emaciated, gaunt, worst decay, exposed jaw bone
      //   1 = normal — the classic shuffler, balanced decay
      //   2 = heavy  — bulky, thick-limbed, bloated, most gore
      //   3 = hunched — stooped, long arms, one shoulder dropped
      //   4 = runner — lean, coiled, fresh-turned: the fast one. Almost no
      //                decay but wild eyes, blood round the mouth and a
      //                sprinter's build. Added in v5.
      const ZOMBIE_VARIANTS = [
        { name: 'thin',   skin: 0x6a7a62, shirt: 0x35352a, pants: 0x242424, hair: 0x14140a, build: 'thin',   decay: 0.95 },
        { name: 'normal', skin: 0x5a7a5a, shirt: 0x3a3a2a, pants: 0x2a2a2a, hair: 0x1a1a0a, build: 'normal', decay: 0.6 },
        { name: 'heavy',  skin: 0x53684f, shirt: 0x2e2e22, pants: 0x1e1e1e, hair: 0x100e08, build: 'heavy',  decay: 0.5 },
        { name: 'hunched',skin: 0x5f7a58, shirt: 0x322a26, pants: 0x26221e, hair: 0x160f08, build: 'hunched',decay: 0.75 },
        { name: 'runner', skin: 0x7a8a6a, shirt: 0x5a2a2a, pants: 0x2a2a30, hair: 0x0e0c06, build: 'runner', decay: 0.2 },
      ];

      let variant;
      if (typeof options.variant === 'number' && options.variant >= 0 && options.variant < ZOMBIE_VARIANTS.length) {
        variant = Math.floor(options.variant);
      } else {
        // Deterministic default: hash the name so a given spawn is stable.
        // Falls back to a rolling counter for unnamed zombies, which still
        // cycles through all four variants instead of clustering on one.
        const key = String(options.name || '');
        if (key.length > 0) {
          let h = 0;
          for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) & 0x7fffffff;
          variant = h % ZOMBIE_VARIANTS.length;
        } else {
          PSXCharacter._variantCounter = ((PSXCharacter._variantCounter || 0) + 1) % ZOMBIE_VARIANTS.length;
          variant = PSXCharacter._variantCounter;
        }
      }
      const V = ZOMBIE_VARIANTS[variant];

      options.skinColor = options.skinColor || V.skin;
      options.shirtColor = options.shirtColor || V.shirt;
      options.pantsColor = options.pantsColor || V.pants;
      options.hairColor = options.hairColor || V.hair;
      options.isEnemy = true;
      options.type = 'enemy';
      options.zombieVariant = variant;

      const zombie = this.createHumanoid(options);

      // Add zombie-specific features
      const bones = zombie.userData.bones;

      // --- Build: scale the silhouette per archetype --------------------
      // createHumanoid builds everything at fixed proportions, so the variant
      // build is applied by scaling the groups that own each body region.
      // Limb JOINT groups keep their pivots (the skeleton contract), only the
      // meshes inside them are reshaped.
      const buildTorso = function(mesh, sx, sy, sz) {
        if (mesh) mesh.scale.set(sx, sy, sz);
      };
      if (V.build === 'thin') {
        buildTorso(bones.chest, 0.84, 1.0, 0.86);
        buildTorso(bones.waist, 0.84, 1.0, 0.86);
        buildTorso(bones.vest, 0.84, 1.0, 0.86);
        buildTorso(bones.leftUpperArm, 0.8, 1.0, 0.8);
        buildTorso(bones.rightUpperArm, 0.8, 1.0, 0.8);
        buildTorso(bones.leftLowerArm, 0.78, 1.0, 0.78);
        buildTorso(bones.rightLowerArm, 0.78, 1.0, 0.78);
        buildTorso(bones.leftUpperLeg, 0.8, 1.0, 0.8);
        buildTorso(bones.rightUpperLeg, 0.8, 1.0, 0.8);
        buildTorso(bones.leftLowerLeg, 0.78, 1.0, 0.78);
        buildTorso(bones.rightLowerLeg, 0.78, 1.0, 0.78);
      } else if (V.build === 'heavy') {
        buildTorso(bones.chest, 1.22, 1.06, 1.16);
        buildTorso(bones.waist, 1.2, 0.98, 1.14);
        buildTorso(bones.vest, 1.22, 1.0, 1.16);
        buildTorso(bones.leftUpperArm, 1.25, 1.0, 1.25);
        buildTorso(bones.rightUpperArm, 1.25, 1.0, 1.25);
        buildTorso(bones.leftLowerArm, 1.2, 1.0, 1.2);
        buildTorso(bones.rightLowerArm, 1.2, 1.0, 1.2);
        buildTorso(bones.leftUpperLeg, 1.24, 1.0, 1.24);
        buildTorso(bones.rightUpperLeg, 1.24, 1.0, 1.24);
        buildTorso(bones.leftLowerLeg, 1.18, 1.0, 1.18);
        buildTorso(bones.rightLowerLeg, 1.18, 1.0, 1.18);
      } else if (V.build === 'hunched') {
        // Stooped: narrower, slightly longer torso, arms reach further.
        buildTorso(bones.chest, 0.94, 1.1, 0.92);
        buildTorso(bones.waist, 0.94, 1.04, 0.92);
        buildTorso(bones.vest, 0.94, 1.0, 0.92);
        buildTorso(bones.leftUpperArm, 0.92, 1.12, 0.92);
        buildTorso(bones.rightUpperArm, 0.92, 1.12, 0.92);
        buildTorso(bones.leftLowerArm, 0.9, 1.14, 0.9);
        buildTorso(bones.rightLowerArm, 0.9, 1.14, 0.9);
      } else if (V.build === 'runner') {
        // Sprinter: long legs, narrow hips, tight shoulders, low mass.
        // Longer thigh/shin reads as a runner's stride even in a shuffle.
        buildTorso(bones.chest, 0.9, 1.02, 0.82);
        buildTorso(bones.waist, 0.86, 1.0, 0.8);
        buildTorso(bones.vest, 0.9, 1.0, 0.82);
        buildTorso(bones.leftUpperArm, 0.84, 1.06, 0.84);
        buildTorso(bones.rightUpperArm, 0.84, 1.06, 0.84);
        buildTorso(bones.leftLowerArm, 0.82, 1.08, 0.82);
        buildTorso(bones.rightLowerArm, 0.82, 1.08, 0.82);
        buildTorso(bones.leftUpperLeg, 0.84, 1.12, 0.84);
        buildTorso(bones.rightUpperLeg, 0.84, 1.12, 0.84);
        buildTorso(bones.leftLowerLeg, 0.82, 1.1, 0.82);
        buildTorso(bones.rightLowerLeg, 0.82, 1.1, 0.82);
      }
      // 'normal' keeps the base proportions untouched.

      // --- Asymmetric shoulders ----------------------------------------
      // The player is a mirror image; every zombie gets a mismatched pair so
      // the silhouette is never a clone. One shoulder sits higher and one is
      // broader, chosen per variant (and slightly per zombie via the id hash).
      const shoulderBias = (variant === 0) ? 0.035 : (variant === 2 ? -0.045 : 0.02);
      const highSide = (variant % 2 === 0) ? -1 : 1;   // which shoulder is raised
      if (bones.leftShoulder) {
        bones.leftShoulder.position.y = 1.48 + (highSide === -1 ? shoulderBias : -shoulderBias * 0.5);
      }
      if (bones.rightShoulder) {
        bones.rightShoulder.position.y = 1.48 + (highSide === 1 ? shoulderBias : -shoulderBias * 0.5);
      }

      // Head tilt (broken neck look) — more severe on the thin/hunched builds
      bones.head.rotation.z = 0.2 + (V.build === 'thin' ? 0.08 : (V.build === 'hunched' ? 0.06 : 0));
      bones.head.rotation.x = 0.12 + (V.build === 'hunched' ? 0.1 : 0);

      // Arms forward (zombie pose) - one arm higher than the other
      bones.leftShoulder.rotation.x = -1.2;
      bones.rightShoulder.rotation.x = -1.05;
      bones.leftElbow.rotation.x = -0.3;
      bones.rightElbow.rotation.x = -0.5;
      bones.leftShoulder.rotation.z = 0.15;
      bones.rightShoulder.rotation.z = -0.25;

      // Hunched zombies reach further forward and lead with one arm
      if (V.build === 'hunched') {
        bones.leftShoulder.rotation.x = -1.32;
        bones.rightShoulder.rotation.x = -0.95;
        bones.leftElbow.rotation.x = -0.45;
        bones.rightElbow.rotation.x = -0.6;
        bones.leftShoulder.rotation.z = 0.2;
        bones.rightShoulder.rotation.z = -0.3;
      }

      // Runners are coiled and low: deep forward hunch, both arms thrust out
      // ahead, head down like a sprinter out of the blocks. The silhouette
      // alone tells you this one is fast before it moves.
      if (V.build === 'runner') {
        bones.leftShoulder.rotation.x = -1.45;
        bones.rightShoulder.rotation.x = -1.35;
        bones.leftElbow.rotation.x = -0.75;
        bones.rightElbow.rotation.x = -0.7;
        bones.leftShoulder.rotation.z = 0.28;
        bones.rightShoulder.rotation.z = -0.32;
        bones.leftHip.rotation.x = 0.28;   // hips already driving forward
        bones.rightHip.rotation.x = 0.22;
        bones.leftKnee.rotation.x = 0.3;
        bones.rightKnee.rotation.x = 0.24;
        bones.head.rotation.x = 0.35;
        bones.head.rotation.z = 0.1;
      }

      // Slumped posture
      let slump = 0.15 + (V.build === 'hunched' ? 0.12 : (V.build === 'heavy' ? 0.04 : 0));
      // Runners are not slumped — they are coiled. A slight forward pitch is
      // all they need; the pose above already sells the sprint.
      if (V.build === 'runner') slump = 0.22;
      bones.torso.rotation.x = slump;
      bones.waist.rotation.x = 0.1 + (V.build === 'hunched' ? 0.08 : (V.build === 'runner' ? 0.12 : 0));

      // --- Wounds and gore (improved) ---
      const bloodMat = new THREE.MeshBasicMaterial({ color: 0x6b0000 });
      const darkBloodMat = new THREE.MeshBasicMaterial({ color: 0x3a0000 });
      const woundMat = new THREE.MeshBasicMaterial({ color: 0x8b1a1a });
      const exposedBoneMat = new THREE.MeshLambertMaterial({ color: 0xd4c8a0 });
      const rotMat = new THREE.MeshLambertMaterial({ color: 0x4a5a3a });

      // Chest wound — larger, with exposed ribs
      const chestWound = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.02), woundMat);
      chestWound.position.set(0.1, 1.2, 0.135);
      zombie.add(chestWound);
      // Ribs visible in wound
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.01), exposedBoneMat);
        rib.position.set(0.1, 1.24 - i * 0.05, 0.145);
        zombie.add(rib);
      }

      // Torn shirt strips — more of them, varied
      const tearGeo = new THREE.BoxGeometry(0.06, 0.14, 0.02);
      for (let i = 0; i < 5; i++) {
        const tear = new THREE.Mesh(tearGeo, darkBloodMat);
        tear.position.set(-0.2 + i * 0.06, 1.05 - i * 0.03, 0.13);
        tear.rotation.z = (Math.random() - 0.5) * 0.6;
        tear.rotation.x = (Math.random() - 0.5) * 0.2;
        zombie.add(tear);
      }

      // Blood down the front of the shirt — drips
      const bloodStreak = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.015), bloodMat);
      bloodStreak.position.set(0.05, 1.0, 0.13);
      zombie.add(bloodStreak);
      for (let i = 0; i < 3; i++) {
        const drip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08 + Math.random() * 0.06, 0.01), bloodMat);
        drip.position.set(0.03 + i * 0.03, 0.85 - i * 0.04, 0.135);
        zombie.add(drip);
      }

      // Blood on the leg — with exposed bone
      const legBlood = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.015), bloodMat);
      legBlood.position.set(-0.12, 0.5, 0.09);
      zombie.add(legBlood);
      const legBone = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.02), exposedBoneMat);
      legBone.position.set(-0.12, 0.42, 0.1);
      zombie.add(legBone);

      // Exposed bone / gash on the arm
      const armGash = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), woundMat);
      armGash.position.set(-0.29, 1.15, 0.06);
      zombie.add(armGash);
      const armBone = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.08, 0.015), exposedBoneMat);
      armBone.position.set(-0.29, 1.12, 0.07);
      zombie.add(armBone);

      // Rotting skin patches
      const rotPatch1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.01), rotMat);
      rotPatch1.position.set(-0.15, 1.35, 0.13);
      zombie.add(rotPatch1);
      const rotPatch2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.01), rotMat);
      rotPatch2.position.set(0.18, 0.95, 0.12);
      zombie.add(rotPatch2);

      // --- Extra decay layers: necrotic patches, missing flesh, wounds ---
      const necroMat = new THREE.MeshLambertMaterial({ color: 0x2a3a2a, flatShading: true });
      const deepWoundMat = new THREE.MeshLambertMaterial({ color: 0x3a0808, flatShading: true });

      // Necrotic patches scattered over the body
      const necroSpots = [
        { x: -0.18, y: 1.3, z: 0.12, s: 0.09 },
        { x: 0.14, y: 1.05, z: 0.12, s: 0.07 },
        { x: -0.1, y: 0.9, z: 0.11, s: 0.06 },
        { x: 0.2, y: 1.32, z: 0.1, s: 0.05 },
      ];
      necroSpots.forEach(function(sp) {
        const patch = new THREE.Mesh(new THREE.BoxGeometry(sp.s, sp.s * 0.7, 0.012), necroMat);
        patch.position.set(sp.x, sp.y, sp.z);
        patch.rotation.z = (Math.random() - 0.5) * 0.8;
        zombie.add(patch);
      });

      // Missing flesh gouges (dark holes)
      const gouges = [
        { x: -0.2, y: 1.15, z: 0.13 },
        { x: 0.16, y: 0.88, z: 0.12 },
      ];
      gouges.forEach(function(g) {
        const gouge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), deepWoundMat);
        gouge.position.set(g.x, g.y, g.z);
        zombie.add(gouge);
      });

      // Bite mark on the shoulder (ring of small teeth marks)
      const biteGroup = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.012), deepWoundMat);
        tooth.position.set(Math.cos(angle) * 0.04, Math.sin(angle) * 0.04, 0);
        biteGroup.add(tooth);
      }
      biteGroup.position.set(0.24, 1.38, 0.1);
      biteGroup.rotation.y = 0.4;
      zombie.add(biteGroup);

      // Blood dripping down the legs
      for (let i = 0; i < 2; i++) {
        const legDrip = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.1 + Math.random() * 0.08, 0.01), bloodMat);
        legDrip.position.set(-0.14 + i * 0.28, 0.35, 0.08);
        zombie.add(legDrip);
      }

      // Exposed spine on the back (a few vertebrae)
      for (let i = 0; i < 4; i++) {
        const vertebra = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.02), exposedBoneMat);
        vertebra.position.set(0, 1.35 - i * 0.06, -0.135);
        zombie.add(vertebra);
      }

      // Sunken eye sockets over the existing eyes (parented to the head)
      const socketMat = new THREE.MeshBasicMaterial({ color: 0x1a0a0a });
      const socketGeo = new THREE.BoxGeometry(0.06, 0.05, 0.01);
      const leftSocket = new THREE.Mesh(socketGeo, socketMat);
      leftSocket.position.set(-0.055, 0.2, 0.128);
      bones.head.add(leftSocket);
      const rightSocket = new THREE.Mesh(socketGeo, socketMat);
      rightSocket.position.set(0.055, 0.2, 0.128);
      bones.head.add(rightSocket);

      // Glowing red eyes — larger, more menacing
      const glowEyeMat = new THREE.MeshBasicMaterial({ color: 0xff2200 });
      const glowEyeGeo = new THREE.BoxGeometry(0.035, 0.035, 0.01);
      const leftGlow = new THREE.Mesh(glowEyeGeo, glowEyeMat);
      leftGlow.position.set(-0.055, 0.2, 0.132);
      bones.head.add(leftGlow);
      const rightGlow = new THREE.Mesh(glowEyeGeo, glowEyeMat);
      rightGlow.position.set(0.055, 0.2, 0.132);
      bones.head.add(rightGlow);

      // Matted, patchy hair (multiple missing clumps)
      const baldMat = new THREE.MeshLambertMaterial({ color: options.skinColor });
      const baldPatch1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.08), baldMat);
      baldPatch1.position.set(0.07, 0.385, 0.06);
      bones.head.add(baldPatch1);
      const baldPatch2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.06), baldMat);
      baldPatch2.position.set(-0.06, 0.385, -0.04);
      bones.head.add(baldPatch2);

      // Exposed skull patch
      const skullPatch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.01), exposedBoneMat);
      skullPatch.position.set(0.03, 0.37, 0.1);
      bones.head.add(skullPatch);

      // Jaw hanging loose
      const jawLoose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.15), rotMat);
      jawLoose.position.set(0.02, 0.03, 0.08);
      jawLoose.rotation.z = 0.15;
      bones.head.add(jawLoose);

      // --- Zombie head detail: torn skin, teeth, blood ---
      const zombieSkinMat = new THREE.MeshLambertMaterial({ color: options.skinColor, flatShading: true });
      const zombieSkinDark = new THREE.MeshLambertMaterial({ color: new THREE.Color(options.skinColor).multiplyScalar(0.8).getHex(), flatShading: true });
      const teethMat = new THREE.MeshLambertMaterial({ color: 0xd8d0b0, flatShading: true });
      const bloodMat2 = new THREE.MeshLambertMaterial({ color: 0x5a0000, flatShading: true });

      // Torn cheek (missing chunk of flesh)
      const tornCheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.03), bloodMat2);
      tornCheek.position.set(-0.1, 0.13, 0.1);
      bones.head.add(tornCheek);

      // Exposed teeth (upper row, hanging out of the torn mouth)
      for (let i = 0; i < 5; i++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.025, 0.01), teethMat);
        tooth.position.set(-0.04 + i * 0.02, 0.075, 0.13);
        tooth.rotation.x = 0.2;
        bones.head.add(tooth);
      }

      // Lower teeth (jutting up, broken jaw)
      for (let i = 0; i < 4; i++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.02, 0.01), teethMat);
        tooth.position.set(-0.03 + i * 0.02, 0.045, 0.135);
        tooth.rotation.x = -0.3;
        bones.head.add(tooth);
      }

      // Blood/saliva dripping from the mouth
      const drool = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.015), bloodMat2);
      drool.position.set(0.01, 0.0, 0.13);
      bones.head.add(drool);
      const drool2 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.06, 0.012), bloodMat2);
      drool2.position.set(-0.03, 0.01, 0.13);
      bones.head.add(drool2);

      // Forehead gash (deep cut with exposed skull)
      const foreheadGash = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), bloodMat2);
      foreheadGash.position.set(-0.04, 0.29, 0.12);
      foreheadGash.rotation.z = 0.3;
      bones.head.add(foreheadGash);

      // Missing ear (torn off, bloody stump)
      const earStump = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.03), bloodMat2);
      earStump.position.set(0.13, 0.18, 0);
      bones.head.add(earStump);

      // Sunken temple (decayed skull)
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), zombieSkinDark);
      temple.position.set(-0.12, 0.22, 0.06);
      bones.head.add(temple);

      // --- Extra gore & decay detail ---
      const goreMat = new THREE.MeshLambertMaterial({ color: 0x4a0a0a, flatShading: true });
      const fleshMat = new THREE.MeshLambertMaterial({ color: 0x7a3a3a, flatShading: true });

      // Torn shoulder flesh (exposed muscle)
      const shoulderFlesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.03), fleshMat);
      shoulderFlesh.position.set(-0.27, 1.4, 0.08);
      shoulderFlesh.rotation.z = 0.3;
      zombie.add(shoulderFlesh);

      // Ribcage showing through a torn side
      const ribCage = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.14), exposedBoneMat);
        rib.position.set(0, i * 0.045, 0);
        ribCage.add(rib);
      }
      ribCage.position.set(0.2, 1.1, 0.05);
      ribCage.rotation.y = 0.3;
      zombie.add(ribCage);

      // Blood-soaked chest patch
      const chestSoak = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.02), goreMat);
      chestSoak.position.set(-0.05, 1.2, 0.135);
      zombie.add(chestSoak);

      // Hanging entrails (a couple of thin strips)
      for (let i = 0; i < 3; i++) {
        const gut = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12 + Math.random() * 0.1, 0.02), fleshMat);
        gut.position.set(-0.02 + i * 0.04, 1.0 - i * 0.02, 0.13);
        gut.rotation.z = (Math.random() - 0.5) * 0.4;
        zombie.add(gut);
      }

      // Exposed bone on the forearm
      const forearmBone = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.1, 6), exposedBoneMat);
      forearmBone.position.set(0, -0.14, 0.05);
      bones.leftElbow.add(forearmBone);

      // Bloody handprint on the shirt
      const handprint = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.01), goreMat);
      handprint.position.set(0.14, 0.98, 0.12);
      zombie.add(handprint);

      // Neck wound (torn throat)
      const throatWound = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.02), goreMat);
      throatWound.position.set(0, 1.48, 0.06);
      zombie.add(throatWound);

      // Decayed skin patches on the arms
      const armRot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.02), rotMat);
      armRot.position.set(0.05, -0.1, 0.06);
      bones.rightShoulder.add(armRot);

      // --- Variant-driven gore ------------------------------------------
      // Everything above is the shared baseline; this block adds the
      // archetype-specific wounds, blood pooling and face decay. The decay
      // factor (0..1) scales how much of it is applied so 'thin' is far more
      // rotted than 'heavy'.
      const decay = V.decay;

      // Sunken eye sockets — deeper, darker hollows behind the glowing eyes.
      // Parented to the head group so they ride the head animation.
      const sunkenSocketMat = new THREE.MeshBasicMaterial({ color: 0x080404 });
      const sunkenDepth = 0.014 + decay * 0.012;
      const sunkenGeo = new THREE.BoxGeometry(0.062, 0.055, 0.02);
      const leftSunken = new THREE.Mesh(sunkenGeo, sunkenSocketMat);
      leftSunken.position.set(-0.055, 0.198, 0.12 + sunkenDepth * 0.4);
      bones.head.add(leftSunken);
      const rightSunken = new THREE.Mesh(sunkenGeo, sunkenSocketMat);
      rightSunken.position.set(0.055, 0.198, 0.12 + sunkenDepth * 0.4);
      bones.head.add(rightSunken);

      // Brow ridge shadow over the sockets (heavier brow = more menacing)
      const browRidgeGeo = new THREE.BoxGeometry(0.075, 0.022, 0.03);
      const leftBrowRidge = new THREE.Mesh(browRidgeGeo, zombieSkinDark);
      leftBrowRidge.position.set(-0.055, 0.238, 0.118);
      leftBrowRidge.rotation.z = 0.1;
      bones.head.add(leftBrowRidge);
      const rightBrowRidge = new THREE.Mesh(browRidgeGeo, zombieSkinDark);
      rightBrowRidge.position.set(0.055, 0.238, 0.118);
      rightBrowRidge.rotation.z = -0.1;
      bones.head.add(rightBrowRidge);

      // Open mouth — a dark cavity behind the teeth row, plus a hanging jaw
      // that opens wider the more decayed the zombie is.
      const mouthCavityMat = new THREE.MeshBasicMaterial({ color: 0x1a0505 });
      const mouthOpen = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045 + decay * 0.03, 0.05), mouthCavityMat);
      mouthOpen.position.set(0, 0.062, 0.115);
      bones.head.add(mouthOpen);

      // Tongue lolling out of the open mouth (decayed variants only)
      if (decay > 0.7) {
        const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.04), new THREE.MeshLambertMaterial({ color: 0x7a2a2a, flatShading: true }));
        tongue.position.set(0.01, 0.04, 0.135);
        tongue.rotation.x = 0.5;
        bones.head.add(tongue);
      }

      // Exposed jaw bone — the mandible stripped of flesh on the more decayed
      // variants. A row of bone segments plus the chin bone itself.
      if (decay > 0.6) {
        const jawBoneRow = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.018), exposedBoneMat);
          seg.position.set(-0.03 + i * 0.02, 0, 0);
          jawBoneRow.add(seg);
        }
        jawBoneRow.position.set(0, 0.028, 0.115);
        jawBoneRow.rotation.x = -0.15;
        bones.head.add(jawBoneRow);

        const chinBone = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.03), exposedBoneMat);
        chinBone.position.set(0, 0.012, 0.115);
        bones.head.add(chinBone);

        // Cheekbone showing through on the worst-decayed archetype
        if (decay > 0.85) {
          const cheekBone = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.02), exposedBoneMat);
          cheekBone.position.set(-0.085, 0.155, 0.105);
          cheekBone.rotation.z = 0.3;
          bones.head.add(cheekBone);
        }
      }

      // Blood pooling on the chest — a wider, darker soak that spreads further
      // down the torso on the heavier builds. Root-level, so it is part of the
      // torsoParts block and moves with the torso.
      const poolWidth = (V.build === 'heavy') ? 0.3 : 0.24;
      const poolHeight = 0.22 + decay * 0.12;
      const chestPool = new THREE.Mesh(
        new THREE.BoxGeometry(poolWidth, poolHeight, 0.022),
        new THREE.MeshBasicMaterial({ color: decay > 0.8 ? 0x3d0000 : 0x520505 })
      );
      chestPool.position.set(-0.04, 1.18, 0.138);
      chestPool.rotation.z = 0.06;
      zombie.add(chestPool);

      // Pooled drips running down from the chest soak
      for (let i = 0; i < 2; i++) {
        const poolDrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.03 + decay * 0.02, 0.12 + Math.random() * 0.1, 0.018),
          new THREE.MeshBasicMaterial({ color: 0x450000 })
        );
        poolDrip.position.set(-0.1 + i * 0.14, 1.02 - i * 0.04, 0.135);
        poolDrip.rotation.z = (Math.random() - 0.5) * 0.2;
        zombie.add(poolDrip);
      }

      // Darkened neck — a bruise/rot collar around the throat that reads as
      // necrotic tissue against the rest of the skin.
      const neckRotMat = new THREE.MeshLambertMaterial({
        color: new THREE.Color(options.skinColor).multiplyScalar(0.45).getHex(),
        flatShading: true,
      });
      const darkNeck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.15), neckRotMat);
      darkNeck.position.set(0, 1.475, 0.0);
      zombie.add(darkNeck);

      // Necrotic collar ring right under the jaw
      const necroCollar = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.035, 0.16),
        new THREE.MeshLambertMaterial({ color: 0x1e2a1e, flatShading: true })
      );
      necroCollar.position.set(0, 1.44, -0.01);
      zombie.add(necroCollar);

      // Heavy builds carry more bulk wounds: a second ribcage showing on the
      // other side and a wider torso gash.
      if (V.build === 'heavy') {
        const ribCage2 = new THREE.Group();
        for (let i = 0; i < 3; i++) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.12), exposedBoneMat);
          rib.position.set(0, i * 0.045, 0);
          ribCage2.add(rib);
        }
        ribCage2.position.set(-0.2, 1.14, 0.04);
        ribCage2.rotation.y = -0.35;
        zombie.add(ribCage2);

        const bellyGash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.02), goreMat);
        bellyGash.position.set(0.05, 0.92, 0.125);
        bellyGash.rotation.z = -0.15;
        zombie.add(bellyGash);
      }

      // Thin builds show more bone: exposed collarbones and a sunken sternum.
      if (V.build === 'thin') {
        const leftClavicle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.016), exposedBoneMat);
        leftClavicle.position.set(-0.1, 1.4, 0.075);
        leftClavicle.rotation.z = 0.22;
        bones.head.add(leftClavicle);
        const rightClavicle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.016), exposedBoneMat);
        rightClavicle.position.set(0.1, 1.4, 0.075);
        rightClavicle.rotation.z = -0.22;
        bones.head.add(rightClavicle);

        const sunkenSternum = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.02),
          new THREE.MeshBasicMaterial({ color: 0x2a0505 }));
        sunkenSternum.position.set(0, 1.33, 0.13);
        zombie.add(sunkenSternum);
      }

      // Record the variant on the ai state so the rest of the engine (and the
      // save system) can tell the archetypes apart.
      zombie.userData.ai.variant = variant;
      zombie.userData.ai.variantName = V.name;

      // --- Runner-specific detail -----------------------------------------
      // The runner is freshly turned, so instead of rot it gets violence:
      // blood round the mouth and down the front, torn shirt, wild eyes.
      if (V.build === 'runner') {
        const freshBlood = new THREE.MeshBasicMaterial({ color: 0x8b0d0d });
        const shirtTorn = new THREE.MeshLambertMaterial({ color: 0x3a1a1a, flatShading: true });

        // Bloody mouth and chin
        const mouthBlood = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.02), freshBlood);
        mouthBlood.position.set(0, 0.05, 0.135);
        bones.head.add(mouthBlood);
        const chinBlood = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.02), freshBlood);
        chinBlood.position.set(0.01, -0.02, 0.125);
        bones.head.add(chinBlood);

        // Blood down the chest and on the hands (it has been feeding)
        const chestBlood = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.02), freshBlood);
        chestBlood.position.set(0, 1.12, 0.135);
        chestBlood.rotation.z = 0.08;
        zombie.add(chestBlood);
        [-0.26, 0.26].forEach(function(hx) {
          const handBlood = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.03), freshBlood);
          handBlood.position.set(hx, 0.86, 0.2);
          zombie.add(handBlood);
        });

        // Shirt torn open at the collar and down one side
        for (let i = 0; i < 3; i++) {
          const tear = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.02), shirtTorn);
          tear.position.set(0.06 + i * 0.02, 1.32 - i * 0.07, 0.13);
          tear.rotation.z = 0.25 - i * 0.12;
          zombie.add(tear);
        }

        // Wide, bloodshot eyes — brighter and wider than the decayed variants
        const wildEyeMat = new THREE.MeshBasicMaterial({ color: 0xff3a10 });
        [-0.055, 0.055].forEach(function(ex) {
          const eye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.012), wildEyeMat);
          eye.position.set(ex, 0.2, 0.133);
          bones.head.add(eye);
        });
        const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xd8d0c0 });
        [-0.075, 0.075].forEach(function(ex) {
          const white = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, 0.011), eyeWhiteMat);
          white.position.set(ex, 0.205, 0.132);
          bones.head.add(white);
        });

        // Sweat / grime streaks
        const grimeMat = new THREE.MeshLambertMaterial({ color: 0x2a2a22, flatShading: true });
        for (let i = 0; i < 4; i++) {
          const streak = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.01), grimeMat);
          streak.position.set(-0.1 + i * 0.07, 1.28, 0.132);
          streak.rotation.z = (Math.random() - 0.5) * 0.2;
          zombie.add(streak);
        }

        // Dishevelled hair — a few strands sticking up
        for (let i = 0; i < 5; i++) {
          const strand = new THREE.Mesh(
            new THREE.BoxGeometry(0.015, 0.07, 0.015),
            new THREE.MeshLambertMaterial({ color: 0x0e0c06, flatShading: true })
          );
          strand.position.set(-0.08 + i * 0.04, 0.4, -0.02);
          strand.rotation.z = (Math.random() - 0.5) * 0.7;
          strand.rotation.x = (Math.random() - 0.5) * 0.4;
          bones.head.add(strand);
        }
      }

      // --- Register the gore into the torsoParts registry ---------------
      // All the wound/blood meshes above were added to the ROOT group AFTER
      // createHumanoid built the torsoParts list, so they are not in it. Any
      // animation that moves the torso as one block (walk/run bob, crouch,
      // pickup) would leave them behind and the body would visibly tear apart.
      // Sweep the root children once and append anything not yet registered.
      if (bones.torsoParts) {
        const jointGroups = new Set([
          bones.leftShoulder, bones.rightShoulder,
          bones.leftHip, bones.rightHip,
          bones.head,
        ]);
        for (let i = 0; i < zombie.children.length; i++) {
          const child = zombie.children[i];
          if (jointGroups.has(child)) continue;
          if (!child.isMesh) continue;              // skip joint Group pivots
          let already = false;
          for (let j = 0; j < bones.torsoParts.length; j++) {
            if (bones.torsoParts[j].mesh === child) { already = true; break; }
          }
          if (!already) bones.torsoParts.push({ mesh: child, restY: child.position.y });
        }
      }

      zombie.userData.ai.detectionRange = 12;
      zombie.userData.ai.attackRange = 1.2;
      zombie.userData.ai.speed = 1.5;
      zombie.userData.ai.health = 50;
      zombie.userData.ai.attackDamage = 8;
      zombie.userData.ai.hasHitThisSwing = false;

      // --- Runner tuning --------------------------------------------------
      // Fast, fragile, and it notices you from much further away. The level
      // code can still override these per spawn.
      if (V.build === 'runner') {
        zombie.userData.ai.speed = 2.8;
        zombie.userData.ai.health = 38;
        zombie.userData.ai.maxHealth = 38;
        zombie.userData.ai.attackDamage = 12;
        zombie.userData.ai.detectionRange = 20;
        zombie.userData.ai.attackRange = 1.5;
        // Slightly taller stride so the fast walk cycle reads as a run.
        zombie.userData.animState.animSpeed = 1.0;
      }

      return zombie;
    },

    /**
     * Animate character
     */
    animate: function(character, deltaTime) {
      if (!character || !character.userData || !character.userData.bones || !character.userData.animState) return;
      deltaTime = Number.isFinite(deltaTime) ? Math.max(0, Math.min(deltaTime, 0.1)) : 1 / 60;
      if (character.userData.disposed) return;
      // Infected dogs have a separate articulated rig and update hook. The
      // humanoid pose/death pass would rotate their hidden biped root.
      if (character.userData && character.userData.isZombieDog) return;
      const bones = character.userData.bones;
      const state = character.userData.animState;

      state.animTime += deltaTime * state.animSpeed;

      // Persistent aim blend: rises while aiming, falls when not. This keeps
      // the pose stable across aim <-> shoot transitions instead of replaying
      // the "raise the gun" motion after every shot.
      const aiming = (state.currentAnim === 'aim' || state.currentAnim === 'shoot');
      if (state.aimBlend === undefined) state.aimBlend = aiming ? 1 : 0;
      if (aiming) {
        state.aimBlend = Math.min(1, state.aimBlend + deltaTime * 5);
      } else {
        state.aimBlend = Math.max(0, state.aimBlend - deltaTime * 5);
      }

      // Reset rotations
      this.resetPose(bones, character);

      // Detached limbs stay hidden (resetPose already handles this correctly)

      switch (state.currentAnim) {
        case 'idle':
          this.animateIdle(bones, state.animTime);
          break;
        case 'walk':
          this.animateWalk(bones, state.animTime, character);
          break;
        case 'run':
          this.animateRun(bones, state.animTime, character);
          break;
        case 'limp':
          // Alias for the humanoid limp: same asymmetric walk cycle, driven by
          // whichever leg is detached. Kept as its own name so callers can ask
          // for a limp explicitly without touching ai.detached_*.
          this.animateWalk(bones, state.animTime, character);
          break;
        case 'attack':
          this.animateAttack(bones, state.animTime);
          break;
        case 'hurt':
          this.animateHurt(bones, state.animTime);
          break;
        case 'death':
          this.animateDeath(bones, state.animTime, character);
          break;
        case 'zombie_walk':
          this.animateZombieWalk(bones, state.animTime, character);
          break;
        case 'zombie_attack':
          this.animateZombieAttack(bones, state.animTime, character);
          break;
        case 'zombie_howl':
          this.animateZombieHowl(bones, state.animTime, character);
          break;
        case 'zombie_bite':
          this.animateZombieBite(bones, state.animTime, character);
          break;
        case 'grabbed':
          this.animateGrabbed(bones, state.animTime, character);
          break;
        case 'push':
          this.animatePush(bones, state.animTime, character);
          break;
        case 'zombie_crawl':
          this.animateZombieCrawl(bones, state.animTime, character);
          break;
        case 'zombie_limp':
          this.animateZombieLimp(bones, state.animTime, character);
          break;
        case 'zombie_rise':
          this.animateZombieRise(bones, state.animTime, character);
          break;
        case 'zombie_fall':
          this.animateZombieFall(bones, state.animTime, character);
          break;
        case 'zombie_crawl_death':
          this.animateZombieCrawlDeath(bones, state.animTime, character);
          break;
        case 'crouch':
          this.animateCrouch(bones, state.animTime);
          break;
        case 'dodge':
          this.animateDodge(bones, state.animTime, character);
          break;
        case 'reload':
          this.animateReload(bones, state.animTime);
          break;
        case 'melee':
          this.animateMelee(bones, state.animTime);
          break;
        case 'stomp':
          // Execution: the player brings a boot down on a downed zombie's head.
          this.animateStomp(bones, state.animTime, character);
          break;
        case 'stomp_victim':
          // The zombie's side of the same execution — skull caved in, then limp.
          this.animateStompVictim(bones, state.animTime, character);
          break;
        case 'use':
          this.animateUse(bones, state.animTime);
          break;
        case 'aim':
          // Use the persistent aim blend so the pose doesn't re-ease from
          // scratch every time we switch back from 'shoot' to 'aim'.
          this.animateAim(bones, state.animTime, state.aimBlend);
          break;
        case 'shoot':
          this.animateShoot(bones, state.animTime, state.aimBlend);
          break;
        case 'interact':
          this.animateInteract(bones, state.animTime);
          break;
        case 'pickup':
          this.animatePickup(bones, state.animTime);
          break;
      }

      // Safety clamp: a standing/walking character must never sink below the
      // floor. Crawling/collapsed characters are handled by their own animations
      // (they lie flat and need a small lift).
      const ai = character.userData.ai;
      if (ai && !ai.isCrawl && !ai.mustFall && state.currentAnim !== 'death' && state.currentAnim !== 'zombie_fall') {
        if (character.position.y < 0) character.position.y = 0;
      }
    },

    /**
     * Shift the whole torso block by ONE shared vertical offset.
     *
     * The torso is built from many sibling meshes parented directly to the root
     * group (no bone hierarchy). Moving them by different amounts makes the body
     * visibly come apart ("Lego"). Every animation that bobs, crouches, picks up
     * or drops the torso MUST go through here so all torso meshes — and only
     * those — move by exactly the same delta. The head is a Group pivot and is
     * handled by the caller (it follows the torso by the same offset).
     */
    setTorsoOffset: function(bones, offsetY) {
      if (!bones || !bones.torsoParts) return;
      for (let i = 0; i < bones.torsoParts.length; i++) {
        const part = bones.torsoParts[i];
        part.mesh.position.y = part.restY + offsetY;
      }
    },

    /**
     * Reset character pose
     * Enhanced with: joint sphere reset, better position restoration,
     * and improved visibility handling
     */
    resetPose: function(bones, character) {
      // Limb joints — only reset visible ones (detached limbs stay hidden)
      if (bones.leftShoulder && bones.leftShoulder.visible) bones.leftShoulder.rotation.set(0, 0, 0);
      if (bones.rightShoulder && bones.rightShoulder.visible) bones.rightShoulder.rotation.set(0, 0, 0);
      if (bones.leftElbow && bones.leftElbow.visible) bones.leftElbow.rotation.set(0, 0, 0);
      if (bones.rightElbow && bones.rightElbow.visible) bones.rightElbow.rotation.set(0, 0, 0);
      if (bones.leftHip && bones.leftHip.visible) bones.leftHip.rotation.set(0, 0, 0);
      if (bones.rightHip && bones.rightHip.visible) bones.rightHip.rotation.set(0, 0, 0);
      if (bones.leftKnee && bones.leftKnee.visible) bones.leftKnee.rotation.set(0, 0, 0);
      if (bones.rightKnee && bones.rightKnee.visible) bones.rightKnee.rotation.set(0, 0, 0);

      // Restore hip joint heights (crouch/pickup lower them)
      if (bones.leftHip) bones.leftHip.position.y = 0.8;
      if (bones.rightHip) bones.rightHip.position.y = 0.8;

      // Body
      if (bones.head) bones.head.rotation.set(0, 0, 0);
      if (bones.head) bones.head.scale.set(1, 1, 1);   // stomp_victim squashes it
      if (bones.torso) bones.torso.rotation.set(0, 0, 0);
      if (bones.torso) bones.torso.scale.set(1, 1, 1);
      if (bones.waist) bones.waist.rotation.set(0, 0, 0);

      // Restore the whole torso block to its rest positions. Every torso mesh
      // is a separate child of the root, so restoring them from the registry
      // keeps the body solid (no "Lego" gaps) after a crouch/pickup/death.
      if (bones.torsoParts) {
        for (let i = 0; i < bones.torsoParts.length; i++) {
          const part = bones.torsoParts[i];
          part.mesh.position.y = part.restY;
          part.mesh.rotation.set(0, 0, 0);
        }
      } else {
        // Fallback for characters created before the registry existed
        if (bones.waist) bones.waist.position.y = 0.94;
        if (bones.vest) bones.vest.position.y = 1.28;
        if (bones.belt) bones.belt.position.y = 0.82;
        if (bones.torso) bones.torso.position.y = 1.26;
        if (bones.neck) bones.neck.position.y = 1.5;
      }
      if (bones.head) bones.head.position.y = 1.5;   // head group pivot (neck)

      // Restore visibility — but NOT for detached limbs (they stay hidden)
      // NOTE: We do NOT force shoulders/eyes visible here. Visibility is
      // controlled by PSXGame.updateWeaponVisibility() which runs every frame
      // and correctly hides arms/face in first-person mode. Forcing them
      // visible here would override that and cause the "3 arms" bug.
      const ai = character.userData.ai;
      const leftArmDetached = ai && ai.detached_leftArm;
      const rightArmDetached = ai && ai.detached_rightArm;
      const leftLegDetached = ai && ai.detached_leftLeg;
      const rightLegDetached = ai && ai.detached_rightLeg;

      if (bones.leftHip && !leftLegDetached) bones.leftHip.visible = true;
      if (bones.rightHip && !rightLegDetached) bones.rightHip.visible = true;
    },

    /**
     * Idle animation - subtle breathing, weight shift, and arm sway
     * Enhanced with: shoulder micro-movement, hip sway, finger flex, breathing rhythm
     */
    animateIdle: function(bones, time) {
      // Breathing: two-frequency for realism (chest + diaphragm)
      const breathe = Math.sin(time * 2) * 0.015;
      const breathe2 = Math.sin(time * 2.3 + 0.5) * 0.008;
      bones.torso.scale.y = 1 + breathe;
      bones.torso.scale.x = 1 + breathe * 0.5 + breathe2 * 0.3;

      // Weight shift side to side (slow, natural)
      bones.torso.rotation.z = Math.sin(time * 0.8) * 0.02;
      bones.waist.rotation.z = Math.sin(time * 0.8) * 0.015;

      // Hip sway (very subtle)
      bones.leftHip.rotation.z = Math.sin(time * 0.8) * 0.01;
      bones.rightHip.rotation.z = -Math.sin(time * 0.8) * 0.01;

      // Arms hang with a light sway — asymmetric for naturalism
      bones.leftShoulder.rotation.x = Math.sin(time * 1.5) * 0.05;
      bones.rightShoulder.rotation.x = Math.sin(time * 1.5 + 1) * 0.05;
      bones.leftShoulder.rotation.z = 0.06 + Math.sin(time * 1.2) * 0.02;
      bones.rightShoulder.rotation.z = -0.06 - Math.sin(time * 1.2 + 0.5) * 0.02;

      // Elbows slightly bent with micro-movement
      bones.leftElbow.rotation.x = -0.1 + Math.sin(time * 1.3) * 0.02;
      bones.rightElbow.rotation.x = -0.1 + Math.sin(time * 1.4 + 0.5) * 0.02;

      // Head movement — looking around with occasional tilt
      bones.head.rotation.y = Math.sin(time * 0.5) * 0.12;
      bones.head.rotation.x = Math.sin(time * 0.7) * 0.03;
      bones.head.rotation.z = Math.sin(time * 0.3) * 0.02;

      // Subtle knee bend (weight on one leg)
      bones.leftKnee.rotation.x = 0.02 + Math.sin(time * 0.8) * 0.01;
      bones.rightKnee.rotation.x = 0.02 - Math.sin(time * 0.8) * 0.01;

      // Breathing lift — the chest rises on the inhale. Applied as ONE shared
      // offset through the torsoParts registry so the whole torso block moves
      // together (moving bones.torso alone tears the body apart).
      const breathLift = Math.sin(time * 2) * 0.006;
      this.setTorsoOffset(bones, breathLift);
      if (bones.head) bones.head.position.y = 1.5 + breathLift;

      // Slow head sway — a gentle look-around, deliberately small so it reads
      // as idle breathing and not a seizure.
      bones.head.rotation.y += Math.sin(time * 0.35) * 0.05;
      bones.head.rotation.x += Math.sin(time * 0.5) * 0.015;
      bones.head.rotation.z += Math.sin(time * 0.22) * 0.012;
    },

    /**
     * Walk animation - legs swing from the hips, knees bend
     * Enhanced with: arm counter-swing, torso rotation, weight transfer,
     * hip sway, ankle flex, head stabilization, foot lift and limp support.
     *
     * `character` is optional so existing callers keep working; it is used to
     * read ai.detached_leftLeg / detached_rightLeg and drive an asymmetric
     * (limping) stride instead of a normal one.
     */
    animateWalk: function(bones, time, character) {
      const freq = 5;
      const amp = 0.45;

      // --- Limp handling -------------------------------------------------
      // A missing leg must not produce a symmetric stride: the healthy leg
      // carries the weight and swings through a full arc, while the injured
      // side barely leaves the ground and the torso lurches onto it.
      const ai = character && character.userData ? character.userData.ai : null;
      const leftLegGone = !!(ai && ai.detached_leftLeg);
      const rightLegGone = !!(ai && ai.detached_rightLeg);
      const limping = leftLegGone || rightLegGone;

      const leftAmp = limping ? (leftLegGone ? 0.12 : amp) : amp;
      const rightAmp = limping ? (rightLegGone ? 0.12 : amp * 0.95) : amp * 0.95;
      // The healthy leg drives the cycle; the injured one trails behind it.
      const leftPhase = limping ? (leftLegGone ? -0.7 : 0) : 0;
      const rightPhase = limping ? (rightLegGone ? 0.7 : Math.PI) : Math.PI;

      // Hips swing the whole leg
      bones.leftHip.rotation.x = Math.sin(time * freq + leftPhase) * leftAmp;
      bones.rightHip.rotation.x = Math.sin(time * freq + rightPhase) * rightAmp;

      // Hip sway (lateral movement during walk) — bigger when limping
      const swayAmp = limping ? 0.07 : 0.03;
      bones.leftHip.rotation.z = Math.sin(time * freq + leftPhase) * swayAmp;
      bones.rightHip.rotation.z = -Math.sin(time * freq + rightPhase) * swayAmp;

      // Knees bend on the back-swing, and the foot lifts clear of the ground.
      // A healthy leg gets a real knee bend; an injured one stays stiff and
      // drags (which is what a limp looks like).
      const kneeAmp = limping ? 0.28 : 0.55;
      bones.leftKnee.rotation.x = Math.max(0, Math.sin(time * freq + leftPhase + Math.PI * 0.5)) * (leftLegGone ? 0.15 : kneeAmp);
      bones.rightKnee.rotation.x = Math.max(0, Math.sin(time * freq + rightPhase + Math.PI * 0.5)) * (rightLegGone ? 0.15 : kneeAmp);

      // Arms counter-swing from the shoulders — more dynamic
      bones.leftShoulder.rotation.x = Math.sin(time * freq + Math.PI) * 0.3;
      bones.rightShoulder.rotation.x = Math.sin(time * freq) * 0.3;
      bones.leftShoulder.rotation.z = 0.06 + Math.sin(time * freq * 0.5) * 0.01;
      bones.rightShoulder.rotation.z = -0.06 - Math.sin(time * freq * 0.5) * 0.01;

      // Elbows bend slightly more on forward swing
      bones.leftElbow.rotation.x = -0.15 - Math.max(0, Math.sin(time * freq + Math.PI)) * 0.1;
      bones.rightElbow.rotation.x = -0.15 - Math.max(0, Math.sin(time * freq)) * 0.1;

      // Torso counter-rotation and slight bob
      bones.torso.rotation.y = Math.sin(time * freq) * 0.07;
      bones.waist.rotation.y = Math.sin(time * freq) * 0.04;

      // Vertical bob — ONE shared offset through the torsoParts registry.
      // The old version moved bones.torso alone, which tore the torso apart.
      // Two bobs per stride (one per foot plant), slower when limping.
      const bobFreq = limping ? freq * 0.5 : freq;
      const bob = Math.abs(Math.sin(time * bobFreq)) * (limping ? 0.05 : 0.025);
      this.setTorsoOffset(bones, bob);
      if (bones.head) bones.head.position.y = 1.5 + bob;

      // Weight shift (lateral)
      bones.torso.rotation.z = Math.sin(time * freq * 0.5) * 0.02;

      // Head stays level with slight counter-rotation (stabilization)
      bones.head.rotation.x = 0.02;
      bones.head.rotation.y = -Math.sin(time * freq) * 0.03;
      bones.head.rotation.z = -Math.sin(time * freq * 0.5) * 0.01;

      // Subtle ankle flex (foot roll) — the foot toes off as the leg extends
      bones.leftHip.rotation.z += Math.sin(time * freq + leftPhase + Math.PI * 0.5) * 0.02;
      bones.rightHip.rotation.z += Math.sin(time * freq + rightPhase + Math.PI * 0.5) * 0.02;
    },

    /**
     * Run animation - bigger stride, more knee bend, forward lean
     * Enhanced with: arm pump, torso bob, dynamic weight shift,
     * hip sway, head stabilization and limp support.
     */
    animateRun: function(bones, time, character) {
      const freq = 9;
      const amp = 0.8;

      // --- Limp handling (same rule as animateWalk) ---
      const ai = character && character.userData ? character.userData.ai : null;
      const leftLegGone = !!(ai && ai.detached_leftLeg);
      const rightLegGone = !!(ai && ai.detached_rightLeg);
      const limping = leftLegGone || rightLegGone;

      const leftAmp = limping ? (leftLegGone ? 0.18 : amp) : amp;
      const rightAmp = limping ? (rightLegGone ? 0.18 : amp * 0.95) : amp * 0.95;
      const leftPhase = limping ? (leftLegGone ? -0.7 : 0) : 0;
      const rightPhase = limping ? (rightLegGone ? 0.7 : Math.PI) : Math.PI;

      // Legs: big stride with high knee lift
      bones.leftHip.rotation.x = Math.sin(time * freq + leftPhase) * leftAmp;
      bones.rightHip.rotation.x = Math.sin(time * freq + rightPhase) * rightAmp;

      // Hip sway (more pronounced during run)
      const swayAmp = limping ? 0.09 : 0.04;
      bones.leftHip.rotation.z = Math.sin(time * freq + leftPhase) * swayAmp;
      bones.rightHip.rotation.z = -Math.sin(time * freq + rightPhase) * swayAmp;

      // Knees bend with more range during run
      const kneeAmp = limping ? 0.5 : 1.2;
      bones.leftKnee.rotation.x = Math.max(0, Math.sin(time * freq + leftPhase + Math.PI * 0.5)) * (leftLegGone ? 0.25 : kneeAmp);
      bones.rightKnee.rotation.x = Math.max(0, Math.sin(time * freq + rightPhase + Math.PI * 0.5)) * (rightLegGone ? 0.25 : kneeAmp);

      // Arms: pump hard with bent elbows — more dynamic
      bones.leftShoulder.rotation.x = Math.sin(time * freq + Math.PI) * 0.55;
      bones.rightShoulder.rotation.x = Math.sin(time * freq) * 0.55;
      bones.leftShoulder.rotation.z = 0.08 + Math.sin(time * freq) * 0.02;
      bones.rightShoulder.rotation.z = -0.08 - Math.sin(time * freq) * 0.02;
      bones.leftElbow.rotation.x = -0.9 - Math.max(0, Math.sin(time * freq + Math.PI)) * 0.3;
      bones.rightElbow.rotation.x = -0.9 - Math.max(0, Math.sin(time * freq)) * 0.3;

      // Torso: forward lean with bob and rotation
      bones.torso.rotation.x = 0.15;
      bones.torso.rotation.y = Math.sin(time * freq) * 0.1;

      // Vertical bob — ONE shared offset (see animateWalk).
      const bobFreq = limping ? freq * 0.5 : freq;
      const bob = Math.abs(Math.sin(time * bobFreq)) * (limping ? 0.07 : 0.035);
      this.setTorsoOffset(bones, bob);
      if (bones.head) bones.head.position.y = 1.5 + bob;

      bones.waist.rotation.y = Math.sin(time * freq) * 0.05;

      // Weight shift (more pronounced during run)
      bones.torso.rotation.z = Math.sin(time * freq * 0.5) * 0.03;

      // Head: looks forward, slight bob with stabilization
      bones.head.rotation.x = -0.05;
      bones.head.rotation.y = -Math.sin(time * freq) * 0.04;
      bones.head.rotation.z = -Math.sin(time * freq * 0.5) * 0.015;
    },

    /**
     * Attack animation - a melee swing with the right arm
     */
    animateAttack: function(bones, time) {
      const attackPhase = Math.min(time * 4, 1);

      if (attackPhase < 0.3) {
        const wind = attackPhase / 0.3;
        bones.rightShoulder.rotation.x = -1.6 * wind;
        bones.rightElbow.rotation.x = -0.9 * wind;
        bones.torso.rotation.y = -0.3 * wind;
      } else if (attackPhase < 0.6) {
        const strike = (attackPhase - 0.3) / 0.3;
        bones.rightShoulder.rotation.x = -1.6 + 2.2 * strike;
        bones.rightElbow.rotation.x = -0.9 + 0.7 * strike;
        bones.torso.rotation.y = -0.3 + 0.6 * strike;
      } else {
        const recover = (attackPhase - 0.6) / 0.4;
        bones.rightShoulder.rotation.x = 0.6 * (1 - recover);
        bones.rightElbow.rotation.x = -0.2 * (1 - recover);
        bones.torso.rotation.y = 0.3 * (1 - recover);
      }
    },

    /**
     * Hurt animation - flinch backwards
     */
    animateHurt: function(bones, time) {
      const hurtPhase = Math.min(time * 2.5, 1);
      const flinch = Math.sin(hurtPhase * Math.PI) * (1 - hurtPhase * 0.5);
      bones.torso.rotation.x = -0.2 * flinch;
      bones.torso.rotation.z = 0.1 * flinch;
      bones.head.rotation.x = -0.25 * flinch;
      bones.head.rotation.z = 0.15 * flinch;
      bones.leftShoulder.rotation.x = -0.4 * flinch;
      bones.rightShoulder.rotation.x = -0.35 * flinch;
      bones.leftShoulder.rotation.z = 0.15 * flinch;
      bones.rightShoulder.rotation.z = -0.15 * flinch;
      bones.leftElbow.rotation.x = -0.3 * flinch;
      bones.rightElbow.rotation.x = -0.25 * flinch;
      bones.leftKnee.rotation.x = 0.15 * flinch;
      bones.rightKnee.rotation.x = 0.15 * flinch;
    },

    /**
     * Aim stance - both arms raised forward holding a weapon at eye level.
     * `blendOverride` lets the caller force the pose (1 = fully aimed) instead
     * of easing in from the animation timer, which is what made the character
     * re-raise the gun after every shot.
     */
    animateAim: function(bones, time, blendOverride) {
      const blend = (blendOverride !== undefined)
        ? blendOverride
        : Math.min(time * 5, 1);

      // Right arm holds the weapon forward, barrel level with the ground.
      // The shoulder swings the arm forward; the elbow is set so the FOREARM
      // ends up horizontal, which points the gun straight ahead.
      bones.rightShoulder.rotation.x = -1.35 * blend;
      bones.rightShoulder.rotation.z = -0.12 * blend;
      bones.rightElbow.rotation.x = -0.28 * blend;   // forearm horizontal

      // Left arm supports UNDER the gun (on the magazine).
      bones.leftShoulder.rotation.x = -1.25 * blend;
      bones.leftShoulder.rotation.z = 0.5 * blend;   // swing inward toward the gun
      bones.leftElbow.rotation.x = -0.35 * blend;    // hand comes under the grip

      // Torso leans slightly forward, head tilts down the sights
      bones.torso.rotation.x = -0.08 * blend;
      bones.head.rotation.x = -0.05 * blend;

      // Subtle breathing sway while aiming
      const sway = Math.sin(time * 3) * 0.012;
      bones.rightShoulder.rotation.x += sway;
      bones.leftShoulder.rotation.x += sway;
    },

    /**
     * Shoot - recoil kick on top of the aim pose (never re-raises the gun)
     */
    animateShoot: function(bones, time, blendOverride) {
      // Full aim pose, no easing - the arms stay up
      this.animateAim(bones, 1, blendOverride !== undefined ? blendOverride : 1);

      const kick = Math.max(0, Math.exp(-time * 10));

      bones.rightShoulder.rotation.x -= kick * 0.25;
      bones.leftShoulder.rotation.x -= kick * 0.2;
      bones.rightElbow.rotation.x -= kick * 0.15;
      bones.torso.rotation.x -= kick * 0.08;
      bones.head.rotation.x -= kick * 0.05;
    },

    /**
     * Interact - reach out with the right hand (doors, switches, buttons)
     */
    animateInteract: function(bones, time) {
      const phase = Math.min(time * 2.5, 1);
      const reach = Math.sin(phase * Math.PI);

      bones.rightShoulder.rotation.x = 1.3 * reach;
      bones.rightShoulder.rotation.z = -0.2 * reach;
      bones.rightElbow.rotation.x = 0.35 * reach;

      bones.torso.rotation.x = 0.12 * reach;
      bones.torso.rotation.y = -0.15 * reach;
      bones.head.rotation.x = 0.08 * reach;
    },

    /**
     * Pickup - crouch down and reach for an item on the ground
     * Enhanced with: weight shift, hand coordination, and smooth recovery
     */
    animatePickup: function(bones, time) {
      const phase = Math.min(time * 2, 1);
      const crouch = Math.sin(phase * Math.PI);

      // Drop the whole torso block by one shared offset (no "Lego" gaps)
      const drop = crouch * 0.35;
      if (bones.torsoParts) {
        for (let i = 0; i < bones.torsoParts.length; i++) {
          bones.torsoParts[i].mesh.position.y = bones.torsoParts[i].restY - drop;
        }
      } else {
        if (bones.torso) bones.torso.position.y = 1.26 - drop;
        if (bones.waist) bones.waist.position.y = 0.94 - drop;
        if (bones.vest) bones.vest.position.y = 1.28 - drop;
        if (bones.belt) bones.belt.position.y = 0.82 - drop;
        if (bones.neck) bones.neck.position.y = 1.5 - drop;
      }
      if (bones.head) bones.head.position.y = 1.5 - drop;

      // Bend forward with slight twist
      if (bones.torso) {
        bones.torso.rotation.x = 0.6 * crouch;
        bones.torso.rotation.y = -0.1 * crouch;
      }
      if (bones.head) bones.head.rotation.x = -0.3 * crouch;

      // Knees fold, hips drop with the body
      if (bones.leftHip && bones.leftHip.visible) {
        bones.leftHip.position.y = 0.8 - drop;
        bones.leftHip.rotation.x = 0.9 * crouch;
        bones.leftKnee.rotation.x = 1.4 * crouch;
      }
      if (bones.rightHip && bones.rightHip.visible) {
        bones.rightHip.position.y = 0.8 - drop;
        bones.rightHip.rotation.x = 0.85 * crouch;
        bones.rightKnee.rotation.x = 1.35 * crouch;
      }

      // Right arm reaches down with elbow coordination
      bones.rightShoulder.rotation.x = -0.9 * crouch;
      bones.rightShoulder.rotation.z = -0.15 * crouch;
      bones.rightElbow.rotation.x = -0.4 * crouch;

      // Left arm balances
      bones.leftShoulder.rotation.x = 0.2 * crouch;
      bones.leftShoulder.rotation.z = 0.1 * crouch;
    },

    /**
     * Death animation - the character topples over as one rigid body.
     *
     * The character is built from many sibling meshes (no bone hierarchy), so
     * moving each part individually makes it fall apart like Lego. Instead we
     * rotate the whole group around its feet and drop it to the ground, then
     * add a small amount of limb limpness on top.
     */
    animateDeath: function(bones, time, character) {
      const deathPhase = Math.min(time * 1.4, 1);
      // Ease-out: quick tip, then settle
      const fall = 1 - Math.pow(1 - deathPhase, 2.2);

      // --- Whole-body topple (rotate the root group around the feet) ---
      if (character) {
        // Tip over to the side/back and drop so the body lies flat
        character.rotation.x = -fall * (Math.PI / 2) * 0.92;

        // Lower the whole body as it goes down so it rests on the ground
        if (character.userData.deathBaseY === undefined || character.userData.deathBaseY === null) {
          character.userData.deathBaseY = character.position.y;
          character.userData.deathBaseRotationX = character.rotation.x;
          character.userData.deathBaseRotationZ = character.rotation.z;
        }
        // Keep the root grounded and use a slight sideways roll to avoid a stiff,
        // perfectly identical backward topple. The random side is chosen once.
        if (character.userData.deathFallSide === undefined) {
          character.userData.deathFallSide = character.userData.ai && character.userData.ai.id
            ? (String(character.userData.ai.id).length % 2 ? 1 : -1)
            : (character.position.x >= 0 ? 1 : -1);
        }
        character.rotation.x = character.userData.deathBaseRotationX - fall * (Math.PI / 2) * 0.82;
        character.rotation.z = character.userData.deathBaseRotationZ + fall * character.userData.deathFallSide * 0.12;
        character.position.y = Math.max(0, character.userData.deathBaseY - fall * 0.015);
      }

      // --- Limp limbs on top of the topple (kept subtle) ---
      bones.torso.rotation.x = -fall * 0.25;

      bones.head.rotation.x = -fall * 0.5;
      bones.head.rotation.z = fall * 0.35;

      bones.leftShoulder.rotation.x = -fall * 0.9;
      bones.rightShoulder.rotation.x = -fall * 0.9;
      bones.leftShoulder.rotation.z = fall * 0.4;
      bones.rightShoulder.rotation.z = -fall * 0.4;
      bones.leftElbow.rotation.x = -fall * 0.5;
      bones.rightElbow.rotation.x = -fall * 0.5;

      // Legs go slack and straighten a little
      bones.leftHip.rotation.x = fall * 0.35;
      bones.rightHip.rotation.x = fall * 0.35;
      bones.leftKnee.rotation.x = -fall * 0.4;
      bones.rightKnee.rotation.x = -fall * 0.4;
    },

    /**
     * Zombie walk animation - shambling gait with arms outstretched
     * Enhanced with: more natural movement, weight shift, arm drag,
     * hip sway, head stabilization and limp support.
     */
    animateZombieWalk: function(bones, time, character) {
      // Runners get a fast, driving cycle: higher cadence, bigger stride, real
      // arm swing and a forward-leaning bob. Everything else keeps the classic
      // slow shamble.
      const ai = character && character.userData ? character.userData.ai : null;
      const isRunner = !!(ai && ai.variantName === 'runner');

      const freq = isRunner ? 5.2 : 2.5;
      const amp = isRunner ? 0.72 : 0.35;

      // --- Limp handling -------------------------------------------------
      // When a leg has been shot off the surviving leg does the work and the
      // shamble becomes a one-legged stagger. Read the flags off the ai state
      // so this works for any zombie regardless of which side was hit.
      const leftLegGone = !!(ai && ai.detached_leftLeg);
      const rightLegGone = !!(ai && ai.detached_rightLeg);
      const limping = leftLegGone || rightLegGone;

      const leftAmp = limping ? (leftLegGone ? 0.08 : amp * 1.25) : amp;
      const rightAmp = limping ? (rightLegGone ? 0.08 : amp) : amp * 0.8;
      const leftPhase = limping ? (leftLegGone ? -0.8 : 0) : 0;
      const rightPhase = limping ? (rightLegGone ? 0.8 : Math.PI) : Math.PI;

      // Legs: asymmetric shamble (one leg drags more)
      bones.leftHip.rotation.x = Math.sin(time * freq + leftPhase) * leftAmp;
      bones.rightHip.rotation.x = Math.sin(time * freq + rightPhase) * rightAmp;

      // Hip sway (lateral movement)
      const swayAmp = limping ? 0.09 : (isRunner ? 0.07 : 0.04);
      bones.leftHip.rotation.z = Math.sin(time * freq + leftPhase) * swayAmp;
      bones.rightHip.rotation.z = -Math.sin(time * freq + rightPhase) * swayAmp;

      // Knees bend with more range
      const kneeAmp = limping ? 0.2 : (isRunner ? 0.85 : 0.4);
      bones.leftKnee.rotation.x = Math.max(0, Math.sin(time * freq + leftPhase + Math.PI * 0.5)) * (leftLegGone ? 0.1 : kneeAmp);
      bones.rightKnee.rotation.x = Math.max(0, Math.sin(time * freq + rightPhase + Math.PI * 0.5)) * (rightLegGone ? 0.1 : kneeAmp * 0.6);

      // Weight shift side to side (more pronounced)
      bones.torso.rotation.z = Math.sin(time * freq * 0.5) * (limping ? 0.2 : (isRunner ? 0.14 : 0.12));
      bones.waist.rotation.z = Math.sin(time * freq * 0.5) * (limping ? 0.12 : (isRunner ? 0.09 : 0.08));

      // Arms: outstretched but with drag and asymmetry
      bones.leftShoulder.rotation.x = -1.15 + Math.sin(time * freq) * 0.12;
      bones.rightShoulder.rotation.x = -1.05 + Math.sin(time * freq + 1.2) * 0.15;
      bones.leftShoulder.rotation.z = 0.18 + Math.sin(time * freq * 0.7) * 0.05;
      bones.rightShoulder.rotation.z = -0.28 + Math.sin(time * freq * 0.6) * 0.06;
      bones.leftElbow.rotation.x = -0.35 + Math.sin(time * freq * 0.8) * 0.08;
      bones.rightElbow.rotation.x = -0.5 + Math.sin(time * freq * 0.9) * 0.1;

      // Head: lolls and twitches with more variation
      bones.head.rotation.z = 0.22 + Math.sin(time * freq * 0.3) * 0.12;
      bones.head.rotation.y = Math.sin(time * 0.7) * 0.35;
      bones.head.rotation.x = 0.1 + Math.sin(time * 1.1) * 0.05;

      // Slight forward hunch with breathing
      bones.torso.rotation.x = 0.12 + Math.sin(time * freq * 0.5) * 0.03;
      bones.torso.scale.y = 1 + Math.sin(time * 1.5) * 0.01;

      // Shamble bob — ONE shared offset through the torsoParts registry.
      // A one-legged zombie lurches once per stride instead of twice.
      const bob = Math.abs(Math.sin(time * (limping ? freq * 0.5 : freq))) * (limping ? 0.06 : (isRunner ? 0.045 : 0.02));
      this.setTorsoOffset(bones, bob);
      if (bones.head) bones.head.position.y = 1.5 + bob;
    },

    /**
     * Zombie attack animation - improved with torso twist, head snap, and arm asymmetry
     * Enhanced with: weight shift, hip rotation, and more dynamic movement
     */
    animateZombieAttack: function(bones, time, character) {
      const attackPhase = Math.min(time * 2.5, 1);

      if (attackPhase < 0.35) {
        // Wind up: raise arms with torso twist
        const raise = attackPhase / 0.35;
        const ease = raise * raise; // ease-in
        bones.leftShoulder.rotation.x = -1.2 - 0.6 * ease;
        bones.rightShoulder.rotation.x = -1.1 - 0.5 * ease;
        bones.leftShoulder.rotation.z = 0.15 + 0.2 * ease;
        bones.rightShoulder.rotation.z = -0.25 - 0.15 * ease;
        bones.torso.rotation.y = -0.25 * ease;
        bones.torso.rotation.x = 0.15 + 0.1 * ease;
        bones.head.rotation.x = 0.1 - 0.15 * ease;
        bones.head.rotation.y = -0.2 * ease;
        // Weight shifts back
        bones.torso.rotation.z = 0.05 * ease;
        bones.leftHip.rotation.x = -0.1 * ease;
        bones.rightHip.rotation.x = -0.1 * ease;
      } else if (attackPhase < 0.6) {
        // Swipe down fast
        const swipe = (attackPhase - 0.35) / 0.25;
        const ease = 1 - Math.pow(1 - swipe, 3); // ease-out
        bones.leftShoulder.rotation.x = -1.8 + 1.3 * ease;
        bones.rightShoulder.rotation.x = -1.6 + 1.1 * ease;
        bones.leftShoulder.rotation.z = 0.35 - 0.15 * ease;
        bones.rightShoulder.rotation.z = -0.4 + 0.2 * ease;
        bones.torso.rotation.y = -0.25 + 0.55 * ease;
        bones.torso.rotation.x = 0.25 + 0.15 * ease;
        bones.head.rotation.x = -0.05 + 0.25 * ease;
        bones.head.rotation.y = -0.2 + 0.4 * ease;
        // Elbows bend on swipe
        bones.leftElbow.rotation.x = -0.3 - 0.3 * ease;
        bones.rightElbow.rotation.x = -0.5 - 0.2 * ease;
        // Weight shifts forward
        bones.torso.rotation.z = 0.05 - 0.1 * ease;
        bones.leftHip.rotation.x = -0.1 + 0.2 * ease;
        bones.rightHip.rotation.x = -0.1 + 0.2 * ease;
      } else {
        // Recover back to zombie pose
        const recover = (attackPhase - 0.6) / 0.4;
        const ease = recover;
        bones.leftShoulder.rotation.x = -0.5 * (1 - ease) - 1.15 * ease;
        bones.rightShoulder.rotation.x = -0.5 * (1 - ease) - 1.05 * ease;
        bones.leftShoulder.rotation.z = 0.2 * (1 - ease) + 0.18 * ease;
        bones.rightShoulder.rotation.z = -0.2 * (1 - ease) - 0.28 * ease;
        bones.torso.rotation.y = 0.3 * (1 - ease);
        bones.torso.rotation.x = 0.4 * (1 - ease) + 0.12 * ease;
        bones.head.rotation.x = 0.2 * (1 - ease) + 0.1 * ease;
        bones.head.rotation.y = 0.2 * (1 - ease);
        bones.leftElbow.rotation.x = -0.6 * (1 - ease) - 0.35 * ease;
        bones.rightElbow.rotation.x = -0.7 * (1 - ease) - 0.5 * ease;
        // Weight returns to center
        bones.torso.rotation.z = -0.05 * (1 - ease);
        bones.leftHip.rotation.x = 0.1 * (1 - ease);
        bones.rightHip.rotation.x = 0.1 * (1 - ease);
      }
      const kind=character&&character.userData&&character.userData.ai&&character.userData.ai.specialKind;
      if(kind==='brute'){
        bones.torso.rotation.x+=0.2+Math.sin(time*5)*0.08;
        bones.leftShoulder.rotation.x-=0.28; bones.rightShoulder.rotation.x-=0.28;
      } else if(kind==='stalker'){
        bones.torso.rotation.y+=Math.sin(time*10)*0.22;
        bones.head.rotation.z+=Math.sin(time*13)*0.14;
      } else if(kind==='spitter'){
        bones.torso.rotation.x-=0.22; bones.head.rotation.x-=0.2;
        bones.leftShoulder.rotation.z+=0.18;
      }
    },

    /** A distinct howl pose: the chest opens, arms spread and head throws back. */
    animateZombieHowl: function(bones,time,character){
      const swell=0.5+0.5*Math.sin(time*9);
      bones.torso.rotation.x=-0.28-swell*0.16;
      bones.waist.rotation.x=-0.08;
      bones.head.rotation.x=-0.42-swell*0.12;
      bones.head.rotation.z=Math.sin(time*4)*0.035;
      bones.leftShoulder.rotation.x=-1.75-swell*0.18;
      bones.rightShoulder.rotation.x=-1.75-swell*0.18;
      bones.leftShoulder.rotation.z=0.58;
      bones.rightShoulder.rotation.z=-0.58;
      bones.leftElbow.rotation.x=-0.24;
      bones.rightElbow.rotation.x=-0.24;
      if(character)character.position.y=Math.abs(Math.sin(time*9))*0.035;
    },

    /** Close looping bite: the zombie braces, lunges its jaw and recoils. */
    animateZombieBite: function(bones,time){
      const bite=Math.max(0,Math.sin(time*7.2));
      bones.torso.rotation.x=0.12+bite*0.3;
      bones.head.rotation.x=-0.18-bite*0.48;
      bones.head.rotation.y=Math.sin(time*3)*0.06;
      bones.leftShoulder.rotation.x=-0.8-bite*0.25;
      bones.rightShoulder.rotation.x=-0.8-bite*0.25;
      bones.leftShoulder.rotation.z=0.28;
      bones.rightShoulder.rotation.z=-0.28;
      bones.leftElbow.rotation.x=-0.82;
      bones.rightElbow.rotation.x=-0.82;
    },

    /** The victim braces both arms against the zombie and struggles in place. */
    animateGrabbed: function(bones,time,character){
      const strain=0.5+0.5*Math.sin(time*12);
      bones.torso.rotation.x=0.22+strain*0.12;
      bones.torso.rotation.z=Math.sin(time*8)*0.12;
      bones.head.rotation.x=-0.12-strain*0.12;
      bones.leftShoulder.rotation.x=-1.65+strain*0.12;
      bones.rightShoulder.rotation.x=-1.72+strain*0.12;
      bones.leftShoulder.rotation.z=0.38;
      bones.rightShoulder.rotation.z=-0.38;
      bones.leftElbow.rotation.x=-0.55;
      bones.rightElbow.rotation.x=-0.62;
      if(character)character.position.y=Math.abs(Math.sin(time*12))*0.025;
    },

    /** Quick two-handed shove, used by Q against a standing infected. */
    animatePush: function(bones,time){
      const phase=Math.min(1,time*3.4),reach=Math.sin(phase*Math.PI);
      bones.torso.rotation.x=-0.12-0.12*reach;
      bones.leftShoulder.rotation.x=-1.15-0.62*reach;
      bones.rightShoulder.rotation.x=-1.15-0.62*reach;
      bones.leftShoulder.rotation.z=0.22+0.08*reach;
      bones.rightShoulder.rotation.z=-0.22-0.08*reach;
      bones.leftElbow.rotation.x=-0.25;
      bones.rightElbow.rotation.x=-0.25;
    },

    /** Zombie fall animation; after it finishes, AI switches to crawling. */
    animateZombieFall: function(bones, time, character) {
      const phase = Math.min(time * 1.6, 1);
      // Ease-in fall (accelerating collapse)
      const fall = phase * phase;

      if (character) {
        // Topple FORWARD onto the face (positive X rotation = face-down)
        character.rotation.x = fall * (Math.PI / 2) * 0.95;
        // Drop to the ground, ending at the same height as the crawl pose
        character.position.y = 1.0 - fall * 0.55;
      }

      // Arms flail then reach forward to break the fall
      bones.leftShoulder.rotation.x = -1.3 * fall;
      bones.rightShoulder.rotation.x = -1.3 * fall;
      bones.leftShoulder.rotation.z = 0.25 * fall;
      bones.rightShoulder.rotation.z = -0.25 * fall;
      bones.leftElbow.rotation.x = -0.5 * fall;
      bones.rightElbow.rotation.x = -0.5 * fall;

      // Head snaps forward
      bones.head.rotation.x = -0.6 * fall;

      // Torso folds slightly
      bones.torso.rotation.x = 0.2 * fall;
      bones.waist.rotation.x = 0.15 * fall;

      // Surviving leg collapses
      if (bones.leftHip && bones.leftHip.visible) {
        bones.leftHip.rotation.x = 0.3 * fall;
        bones.leftKnee.rotation.x = 0.4 * fall;
      }
      if (bones.rightHip && bones.rightHip.visible) {
        bones.rightHip.rotation.x = 0.3 * fall;
        bones.rightKnee.rotation.x = 0.4 * fall;
      }
    },

    /**
     * Zombie crawl animation - body flat on ground, arms drag forward
     * The WHOLE character is rotated flat (lying face-down) and crawls forward.
     * Enhanced with: more dynamic arm movement, body sway, and leg drag
     */
    animateZombieCrawl: function(bones, time, character) {
      const freq = 2.0;

      // Rotate the WHOLE character flat onto the ground (face-down crawl).
      // Without this the body would stay upright while only the torso tilts.
      if (character) {
        // Lie face-down (positive X rotation = belly on the ground)
        character.rotation.x = Math.PI / 2 * 0.95;
        // Keep the body resting ON the ground (not sunk into it).
        // The model's origin sits at the feet, so after a 90° rotation the
        // body lies along +Z at Y≈0; lift it by roughly half the body thickness.
        character.position.y = 0.45;
      }

      // Body flat and low - dragging on the ground
      bones.torso.rotation.x = 0.15;
      bones.waist.rotation.x = 0.1;
      bones.head.rotation.x = -0.6;  // head lifted to look forward
      bones.head.rotation.z = 0.1;

      // Arms alternate reaching forward with more dynamic movement
      bones.leftShoulder.rotation.x = -1.3 + Math.sin(time * freq) * 0.7;
      bones.rightShoulder.rotation.x = -1.3 + Math.sin(time * freq + Math.PI) * 0.7;
      bones.leftShoulder.rotation.z = 0.25 + Math.sin(time * freq) * 0.05;
      bones.rightShoulder.rotation.z = -0.25 - Math.sin(time * freq) * 0.05;
      bones.leftElbow.rotation.x = -0.4 + Math.sin(time * freq + 0.5) * 0.25;
      bones.rightElbow.rotation.x = -0.4 + Math.sin(time * freq + Math.PI + 0.5) * 0.25;

      // Legs: drag behind, slight alternating kick (helps push forward)
      if (bones.leftHip && bones.leftHip.visible) {
        bones.leftHip.rotation.x = 0.1 + Math.sin(time * freq) * 0.2;
        bones.leftKnee.rotation.x = 0.2 + Math.sin(time * freq + 0.3) * 0.1;
      }
      if (bones.rightHip && bones.rightHip.visible) {
        bones.rightHip.rotation.x = 0.1 + Math.sin(time * freq + Math.PI) * 0.2;
        bones.rightKnee.rotation.x = 0.2 + Math.sin(time * freq + Math.PI + 0.3) * 0.1;
      }

      // Body sway (crawling rhythm) - more pronounced
      bones.torso.rotation.z = Math.sin(time * freq * 0.5) * 0.08;
      bones.waist.rotation.z = Math.sin(time * freq * 0.5) * 0.04;
    },

    /**
     * Zombie crawl death - the prone zombie reaches out one last time,
     * then goes limp and dies face-down on the ground.
     */
    animateZombieCrawlDeath: function(bones, time, character) {
      // Phase 1 (0..0.5s): final reach forward, dragging itself toward the player
      // Phase 2 (0.5s+): the arm drops, the body goes limp and stays down.
      const reachPhase = Math.min(time / 0.5, 1);
      const deathPhase = Math.max(0, Math.min((time - 0.5) / 0.8, 1));

      // Body stays face-down on the ground the whole time.
      if (character) {
        character.rotation.x = Math.PI / 2 * 0.95;
        // Slight extra sink as it goes limp (stays above the floor)
        character.position.y = 0.45 - deathPhase * 0.08;
      }

      // --- Final reach: right arm stretches forward as far as it can ---
      // The arm reaches out during phase 1, then drops limp in phase 2.
      const reach = reachPhase * (1 - deathPhase * 0.85);

      bones.rightShoulder.rotation.x = -1.5 - reach * 0.4;   // stretched forward
      bones.rightShoulder.rotation.z = -0.1;
      bones.rightElbow.rotation.x = -0.1 * (1 - reach);      // straightens as it reaches

      // Left arm stays limp under the body
      bones.leftShoulder.rotation.x = -0.9;
      bones.leftShoulder.rotation.z = 0.35;
      bones.leftElbow.rotation.x = -0.6;

      // Head lifts to look forward during the reach, then drops
      bones.head.rotation.x = -0.6 + deathPhase * 0.5;
      bones.head.rotation.z = 0.1 + deathPhase * 0.25;

      // Torso goes slack
      bones.torso.rotation.x = 0.15 + deathPhase * 0.1;
      bones.waist.rotation.x = 0.1;
      bones.torso.rotation.z = deathPhase * 0.08;

      // Legs lie still, splayed slightly
      if (bones.leftHip && bones.leftHip.visible) {
        bones.leftHip.rotation.x = 0.15;
        bones.leftKnee.rotation.x = 0.25;
      }
      if (bones.rightHip && bones.rightHip.visible) {
        bones.rightHip.rotation.x = 0.15;
        bones.rightKnee.rotation.x = 0.25;
      }
    },

    /**
     * Crouch animation — a real squat pose.
     *
     * The body is built from many meshes parented directly to the root (no
     * bone hierarchy), so the old version moved each torso mesh by a different
     * amount and the body visibly came apart ("Lego"). This version:
     *   1. drops the ENTIRE torso block by one shared offset (torsoParts),
     *   2. drops both hip joints by the same offset,
     *   3. bends hip + knee so the feet stay planted on the floor,
     *   4. keeps the head attached to the torso.
     */
    animateCrouch: function(bones, time) {
      // --- Geometry constants (match createHumanoid) ---
      const HIP_Y = 0.8;          // hip joint height
      const THIGH = 0.36;         // hip -> knee
      const SHIN = 0.385;         // knee -> sole
      const LEG_LEN = THIGH + SHIN;

      // How deep we want to squat (how far the hips drop).
      const drop = 0.42;

      // Solve hip/knee angles so the vertical span of the leg shrinks by
      // exactly `drop`, keeping the foot on the ground.
      //   THIGH*cos(a) + SHIN*cos(a - k) = LEG_LEN - drop
      // Keep a natural knee:hip ratio and binary-search the single scale
      // parameter `a` — this converges reliably (a two-variable fixed-point
      // iteration oscillates).
      const targetSpan = LEG_LEN - drop;
      const KNEE_RATIO = 1.7;   // knee bends ~1.7x the hip
      const spanFor = function(a) {
        return THIGH * Math.cos(a) + SHIN * Math.cos(a - a * KNEE_RATIO);
      };
      let lo = 0.2, hi = 1.55;  // hip angle search range (rad)
      for (let iter = 0; iter < 30; iter++) {
        const mid = (lo + hi) * 0.5;
        if (spanFor(mid) > targetSpan) lo = mid; else hi = mid;
      }
      const hipAngle = (lo + hi) * 0.5;
      const kneeAngle = hipAngle * KNEE_RATIO;

      // --- 1. Drop the whole torso block by one shared offset ---
      if (bones.torsoParts) {
        for (let i = 0; i < bones.torsoParts.length; i++) {
          bones.torsoParts[i].mesh.position.y = bones.torsoParts[i].restY - drop;
        }
      } else {
        if (bones.torso) bones.torso.position.y = 1.26 - drop;
        if (bones.waist) bones.waist.position.y = 0.94 - drop;
        if (bones.vest) bones.vest.position.y = 1.28 - drop;
        if (bones.belt) bones.belt.position.y = 0.82 - drop;
        if (bones.neck) bones.neck.position.y = 1.5 - drop;
      }

      // --- 2. Head follows the torso (it is a Group, not in torsoParts) ---
      if (bones.head) bones.head.position.y = 1.5 - drop;

      // --- 3. Hips drop with the body; knees fold to keep feet planted ---
      if (bones.leftHip && bones.leftHip.visible) {
        bones.leftHip.position.y = HIP_Y - drop;
        bones.leftHip.rotation.x = hipAngle + Math.sin(time * 1.2) * 0.015;
        bones.leftKnee.rotation.x = kneeAngle;
      }
      if (bones.rightHip && bones.rightHip.visible) {
        bones.rightHip.position.y = HIP_Y - drop;
        bones.rightHip.rotation.x = hipAngle - Math.sin(time * 1.2) * 0.015;
        bones.rightKnee.rotation.x = kneeAngle;
      }

      // --- 4. Upper body: slight forward lean, arms tucked, weapon ready ---
      const breathe = Math.sin(time * 1.8) * 0.012;
      if (bones.torso) {
        bones.torso.rotation.x = 0.22 + breathe;
        bones.torso.rotation.z = Math.sin(time * 1.5) * 0.012;
      }
      if (bones.waist) bones.waist.rotation.x = 0.12;

      bones.leftShoulder.rotation.x = -0.55 + Math.sin(time * 1.5) * 0.02;
      bones.rightShoulder.rotation.x = -0.65 + Math.sin(time * 1.5 + 0.5) * 0.02;
      bones.leftShoulder.rotation.z = 0.22;
      bones.rightShoulder.rotation.z = -0.22;
      bones.leftElbow.rotation.x = -0.95;
      bones.rightElbow.rotation.x = -1.05;

      // Head stays level — it looks forward, not at the floor.
      if (bones.head) bones.head.rotation.x = -0.18;
    },

    /**
     * Dodge roll animation - quick tuck and roll
     * Enhanced with: better tuck, arm positioning, and landing recovery
     */
    animateDodge: function(bones, time, character) {
      const phase = Math.min(time * 2.0, 1);

      // Tuck the body and roll forward
      if (character) {
        // Full forward roll (360° over the duration)
        character.rotation.x = -phase * Math.PI * 2;
        // Slight arc in height with better curve
        character.position.y = Math.sin(phase * Math.PI) * 0.35;
      }

      // Tuck limbs in during the roll — more compact
      const tuck = Math.sin(phase * Math.PI);

      bones.torso.rotation.x = 0.7 * tuck;
      bones.waist.rotation.x = 0.5 * tuck;
      bones.head.rotation.x = 0.6 * tuck;

      if (bones.leftHip && bones.leftHip.visible) {
        bones.leftHip.rotation.x = 1.4 * tuck;
        bones.leftKnee.rotation.x = 1.7 * tuck;
      }
      if (bones.rightHip && bones.rightHip.visible) {
        bones.rightHip.rotation.x = 1.4 * tuck;
        bones.rightKnee.rotation.x = 1.7 * tuck;
      }

      // Arms tuck in for protection
      bones.leftShoulder.rotation.x = -1.0 * tuck;
      bones.rightShoulder.rotation.x = -1.0 * tuck;
      bones.leftShoulder.rotation.z = 0.3 * tuck;
      bones.rightShoulder.rotation.z = -0.3 * tuck;
      bones.leftElbow.rotation.x = -1.4 * tuck;
      bones.rightElbow.rotation.x = -1.4 * tuck;

      // Landing recovery: arms extend at the end
      if (phase > 0.8) {
        const recover = (phase - 0.8) / 0.2;
        bones.leftShoulder.rotation.x = -1.0 * tuck * (1 - recover);
        bones.rightShoulder.rotation.x = -1.0 * tuck * (1 - recover);
      }
    },

    /**
     * Zombie limp animation - stumbling with missing leg
     * Heavy lurch, dragging foot, arms flailing for balance
     * Enhanced with: hip sway, weight shift, dynamic movement and side awareness
     * (the healthy leg is the one that swings; the injured side stays stiff).
     */
    animateZombieLimp: function(bones, time, character) {
      const freq = 2.2;

      // Which leg is gone? Default to the right (the original hard-coded pose)
      // when the ai state doesn't say, so existing saves still animate.
      const ai = character && character.userData ? character.userData.ai : null;
      const leftLegGone = !!(ai && ai.detached_leftLeg);
      const anyLegGone = leftLegGone || !!(ai && ai.detached_rightLeg);
      // No flags at all -> keep the historical right-leg-down pose.
      const rightLegGone = (ai && ai.detached_rightLeg) || !anyLegGone;

      // Healthy leg swings through a real arc and lifts the knee; the injured
      // leg stays bent and stiff and just drags along the ground.
      if (bones.leftHip && bones.leftHip.visible) {
        if (leftLegGone) {
          bones.leftHip.rotation.x = 0.4;              // injured leg stays bent
          bones.leftHip.rotation.z = 0.03;
          bones.leftKnee.rotation.x = 0.7;             // stiff, dragging
        } else {
          bones.leftHip.rotation.x = Math.sin(time * freq) * 0.5;
          bones.leftHip.rotation.z = Math.sin(time * freq) * 0.05;
          bones.leftKnee.rotation.x = Math.max(0, Math.sin(time * freq + 1)) * 0.35;
        }
      }
      if (bones.rightHip && bones.rightHip.visible) {
        if (rightLegGone) {
          bones.rightHip.rotation.x = 0.4;
          bones.rightHip.rotation.z = -0.03;
          bones.rightKnee.rotation.x = 0.7;
        } else {
          bones.rightHip.rotation.x = Math.sin(time * freq) * 0.5;
          bones.rightHip.rotation.z = -Math.sin(time * freq) * 0.05;
          bones.rightKnee.rotation.x = Math.max(0, Math.sin(time * freq + 1)) * 0.35;
        }
      }

      // Torso lurches side to side dramatically with hip sway
      bones.torso.rotation.z = Math.sin(time * freq * 0.5) * 0.2;
      bones.torso.rotation.x = 0.25;
      bones.waist.rotation.z = Math.sin(time * freq * 0.5) * 0.1;

      // Arms flail for balance with more variation
      bones.leftShoulder.rotation.x = -0.9 + Math.sin(time * freq) * 0.4;
      bones.rightShoulder.rotation.x = -0.9 + Math.sin(time * freq + 2) * 0.4;
      bones.leftShoulder.rotation.z = 0.25 + Math.sin(time * freq) * 0.05;
      bones.rightShoulder.rotation.z = -0.25 - Math.sin(time * freq) * 0.05;
      bones.leftElbow.rotation.x = -0.4 + Math.sin(time * freq + 1) * 0.2;
      bones.rightElbow.rotation.x = -0.4 + Math.sin(time * freq + 3) * 0.2;

      // Head lolls more dramatically
      bones.head.rotation.z = 0.25 + Math.sin(time * 0.8) * 0.15;
      bones.head.rotation.x = 0.15;
      bones.head.rotation.y = Math.sin(time * 0.5) * 0.1;

      // Bob up and down with each step (once per stride, since one leg is
      // gone) — ONE shared offset through the torsoParts registry.
      const bob = Math.abs(Math.sin(time * freq)) * 0.05;
      this.setTorsoOffset(bones, bob);
      if (bones.head) bones.head.position.y = 1.5 + bob;
    },

    /**
     * Zombie rise animation - getting up from the ground
     */
    animateZombieRise: function(bones, time, character) {
      const phase = Math.min(time * 0.8, 1);
      const ease = 1 - Math.pow(1 - phase, 2);

      if(character){
        character.rotation.x=(Math.PI/2*0.95)*(1-ease);
        character.position.y=0.45*(1-ease);
      }

      // Start flat, rise to standing
      bones.torso.rotation.x = 0.6 * (1 - ease);
      bones.waist.rotation.x = 0.4 * (1 - ease);
      bones.head.rotation.x = -0.3 * (1 - ease);

      // Legs straighten
      bones.leftHip.rotation.x = 0.3 * (1 - ease);
      bones.rightHip.rotation.x = 0.3 * (1 - ease);
      bones.leftKnee.rotation.x = 0.5 * (1 - ease);
      bones.rightKnee.rotation.x = 0.5 * (1 - ease);

      // Arms come up to zombie pose
      bones.leftShoulder.rotation.x = -1.0 * ease;
      bones.rightShoulder.rotation.x = -1.0 * ease;
      bones.leftShoulder.rotation.z = 0.15 * ease;
      bones.rightShoulder.rotation.z = -0.25 * ease;
    },

    /**
     * Reload animation - eject magazine, insert new one, rack slide
     * Enhanced with: magazine drop physics, hand coordination, and torso movement
     */
    animateReload: function(bones, time) {
      const phase = Math.min(time * 1.2, 1);
      if (phase < 0.3) {
        // Eject magazine — right hand presses mag release, mag drops
        const eject = phase / 0.3;
        const ease = eject * eject; // ease-in
        bones.rightElbow.rotation.x = -0.5 - ease * 0.3;
        bones.rightShoulder.rotation.x = -0.3 - ease * 0.1;
        bones.leftShoulder.rotation.x = -0.8 + ease * 0.4;
        bones.leftElbow.rotation.x = -0.2 - ease * 0.1;
        // Torso slightly twists
        bones.torso.rotation.y = -0.1 * ease;
      } else if (phase < 0.6) {
        // Insert new magazine — left hand brings mag up, pushes in
        const insert = (phase - 0.3) / 0.3;
        const ease = 1 - Math.pow(1 - insert, 2); // ease-out
        bones.leftShoulder.rotation.x = -0.4 + ease * 0.2;
        bones.leftElbow.rotation.x = -0.3 - ease * 0.2;
        bones.rightElbow.rotation.x = -0.8 + ease * 0.2;
        bones.rightShoulder.rotation.x = -0.4 + ease * 0.1;
        // Torso untwists
        bones.torso.rotation.y = -0.1 * (1 - ease);
      } else {
        // Rack slide — right hand pulls slide, releases
        const rack = (phase - 0.6) / 0.4;
        const ease = Math.sin(rack * Math.PI); // smooth in-out
        bones.rightElbow.rotation.x = -0.6 + ease * 0.3;
        bones.rightShoulder.rotation.x = -0.3 - ease * 0.15;
        bones.leftShoulder.rotation.x = -0.2 + ease * 0.1;
        // Torso settles
        bones.torso.rotation.y = 0;
      }
    },

    /**
     * Melee attack - heavy swing with right arm
     * Enhanced with: torso twist, weight transfer, and follow-through
     */
    animateMelee: function(bones, time) {
      const phase = Math.min(time * 2.5, 1);
      if (phase < 0.4) {
        // Wind up — torso twists back, arm cocks
        const wind = phase / 0.4;
        const ease = wind * wind; // ease-in
        bones.rightShoulder.rotation.x = -1.5 * ease;
        bones.rightShoulder.rotation.z = -0.2 * ease;
        bones.rightElbow.rotation.x = -0.8 * ease;
        bones.torso.rotation.y = -0.3 * ease;
        bones.waist.rotation.y = -0.15 * ease;
        // Left arm balances
        bones.leftShoulder.rotation.x = 0.3 * ease;
      } else if (phase < 0.7) {
        // Swing — fast strike with torso twist
        const swing = (phase - 0.4) / 0.3;
        const ease = 1 - Math.pow(1 - swing, 3); // ease-out
        bones.rightShoulder.rotation.x = -1.5 + 2.0 * ease;
        bones.rightShoulder.rotation.z = -0.2 + 0.3 * ease;
        bones.rightElbow.rotation.x = -0.8 + 0.6 * ease;
        bones.torso.rotation.y = -0.3 + 0.6 * ease;
        bones.waist.rotation.y = -0.15 + 0.3 * ease;
        // Left arm swings with torso
        bones.leftShoulder.rotation.x = 0.3 - 0.4 * ease;
      } else {
        // Recover — return to neutral
        const recover = (phase - 0.7) / 0.3;
        const ease = 1 - Math.pow(1 - recover, 2);
        bones.rightShoulder.rotation.x = 0.5 * (1 - recover);
        bones.rightShoulder.rotation.z = 0.1 * (1 - recover);
        bones.rightElbow.rotation.x = -0.2 * (1 - recover);
        bones.torso.rotation.y = 0.3 * (1 - recover);
        bones.waist.rotation.y = 0.15 * (1 - recover);
        bones.leftShoulder.rotation.x = -0.1 * (1 - recover);
      }
    },

    /**
     * Stomp execution (player side).
     *
     * Four beats, ~0.9 s total:
     *   0.00-0.20  wind up — weight back onto the left foot, right knee lifts high
     *   0.20-0.40  drive down — the boot slams onto the skull, torso pitches forward
     *   0.40-0.65  follow through — full weight on the down leg, body low
     *   0.65-1.00  recover — straighten back up
     * The impact is what PSXGame listens for to fire the blood/kill.
     */
    animateStomp: function(bones, time, character) {
      const phase = Math.min(time / 0.9, 1.4);

      // Right leg is the stomping leg: hip flexion lifts the thigh, the knee
      // folds, then both extend hard into the ground.
      let hipR = 0, kneeR = 0, hipL = 0, kneeL = 0, lean = 0, headPitch = 0;

      if (phase < 0.22) {
        // --- Wind up ---
        const w = phase / 0.22;
        const e = w * w;
        hipR = -1.5 * e;          // thigh up in front
        kneeR = 1.7 * e;          // heel tucked behind
        hipL = 0.12 * e;
        kneeL = 0.2 * e;
        lean = -0.14 * e;         // lean back for balance
        headPitch = 0.1 * e;
      } else if (phase < 0.45) {
        // --- Drive down ---
        const s = (phase - 0.22) / 0.23;
        const e = s * s;
        hipR = -1.5 + 1.85 * e;   // thigh swings down past vertical
        kneeR = 1.7 - 1.85 * e;   // leg straightens onto the target
        hipL = 0.12 - 0.12 * e;
        kneeL = 0.2 - 0.05 * e;
        lean = -0.14 + 0.5 * e;   // whole body pitches forward over the foot
        headPitch = 0.1 - 0.35 * e;
      } else if (phase < 0.72) {
        // --- Follow through: crouched, weight on the stomping leg ---
        const f = (phase - 0.45) / 0.27;
        const e = Math.sin(f * Math.PI * 0.5);
        hipR = 0.35 - 0.1 * e;
        kneeR = -0.15 + 0.35 * e; // knee bends as the body settles
        hipL = 0;
        kneeL = 0.15 + 0.55 * e;  // back leg folds under the crouch
        lean = 0.36 - 0.06 * e;
        headPitch = -0.25 + 0.05 * e;
      } else {
        // --- Recover ---
        const r = Math.min((phase - 0.72) / 0.28, 1);
        const e = 1 - Math.pow(1 - r, 3);
        hipR = (0.35 - 0.1) * (1 - e);
        kneeR = (0.2) * (1 - e);
        hipL = 0;
        kneeL = (0.7) * (1 - e);
        lean = 0.3 * (1 - e);
        headPitch = -0.2 * (1 - e);
      }

      bones.rightHip.rotation.x = hipR;
      bones.rightKnee.rotation.x = kneeR;
      bones.leftHip.rotation.x = hipL;
      bones.leftKnee.rotation.x = kneeL;

      // Arms fly out for balance, then come back in.
      const armPhase = Math.min(time / 0.9, 1);
      const swing = Math.sin(armPhase * Math.PI);
      bones.leftShoulder.rotation.x = -0.9 * swing;
      bones.rightShoulder.rotation.x = -0.7 * swing;
      bones.leftShoulder.rotation.z = 0.55 * swing;
      bones.rightShoulder.rotation.z = -0.45 * swing;
      bones.leftElbow.rotation.x = -0.5 * swing;
      bones.rightElbow.rotation.x = -0.4 * swing;

      bones.torso.rotation.x = lean;
      bones.waist.rotation.x = lean * 0.5;
      bones.head.rotation.x = headPitch;

      // The whole body drops as the boot lands — one shared torso offset so the
      // body never comes apart (see setTorsoOffset).
      const drop = (phase > 0.22 && phase < 0.72) ? -0.1 * Math.sin((phase - 0.22) / 0.5 * Math.PI) : 0;
      this.setTorsoOffset(bones, drop);
      if (bones.head) bones.head.position.y = 1.5 + drop;
    },

    /**
     * Stomp execution (zombie side) — the skull takes the boot.
     * The body is already lying flat (crawl pose); this caves the head in,
     * jolts the whole frame, then goes limp and stays down for good.
     */
    animateStompVictim: function(bones, time, character) {
      if (character) {
        // Stay face-down on the ground.
        character.rotation.x = Math.PI / 2 * 0.95;
        character.position.y = 0.42;
      }

      const impact = Math.min(time / 0.28, 1);          // the crush itself
      const limp = Math.max(0, Math.min((time - 0.35) / 0.6, 1));  // then dead weight

      // Head is driven INTO the ground and squashed flat.
      const crush = impact * (1 - limp * 0.35);
      bones.head.rotation.x = 0.85 * crush;   // face mashed down
      bones.head.rotation.z = 0.35 * crush;   // head cocked sideways
      bones.head.scale.y = 1 - 0.55 * crush;  // skull flattened
      bones.head.scale.x = 1 + 0.35 * crush;
      bones.head.scale.z = 1 + 0.25 * crush;

      // Whole-body jolt on impact, then settle.
      const jolt = impact * (1 - limp);
      bones.torso.rotation.x = 0.15 + 0.35 * jolt;
      bones.waist.rotation.x = 0.1 + 0.25 * jolt;
      bones.torso.rotation.z = 0.3 * jolt;
      bones.waist.rotation.z = 0.2 * jolt;

      // Arms splay out on impact, then drop limp.
      const splay = jolt;
      bones.leftShoulder.rotation.x = -0.9 - 0.5 * splay;
      bones.rightShoulder.rotation.x = -1.3 - 0.4 * splay;
      bones.leftShoulder.rotation.z = 0.35 + 0.7 * splay;
      bones.rightShoulder.rotation.z = -0.25 - 0.6 * splay;
      bones.leftElbow.rotation.x = -0.6 + 0.3 * limp;
      bones.rightElbow.rotation.x = -0.1 + 0.4 * limp;

      // Legs give way.
      if (bones.leftHip && bones.leftHip.visible) {
        bones.leftHip.rotation.x = 0.1 + 0.3 * jolt;
        bones.leftKnee.rotation.x = 0.2 + 0.4 * jolt;
      }
      if (bones.rightHip && bones.rightHip.visible) {
        bones.rightHip.rotation.x = 0.1 + 0.35 * jolt;
        bones.rightKnee.rotation.x = 0.2 + 0.45 * jolt;
      }
    },

    /**
     * Use/interact animation - reach forward with right hand
     * Enhanced with: torso lean, head look, and smooth return
     */
    animateUse: function(bones, time) {
      const phase = Math.min(time * 2, 1);
      if (phase < 0.5) {
        // Reach forward with torso lean
        const reach = phase / 0.5;
        const ease = 1 - Math.pow(1 - reach, 2); // ease-out
        bones.rightShoulder.rotation.x = -1.2 * ease;
        bones.rightShoulder.rotation.z = -0.1 * ease;
        bones.rightElbow.rotation.x = -0.2 * ease;
        bones.torso.rotation.x = 0.1 * ease;
        bones.torso.rotation.y = -0.08 * ease;
        bones.head.rotation.x = 0.05 * ease;
      } else {
        // Return with smooth ease
        const ret = (phase - 0.5) / 0.5;
        const ease = ret * ret; // ease-in
        bones.rightShoulder.rotation.x = -1.2 * (1 - ease);
        bones.rightShoulder.rotation.z = -0.1 * (1 - ease);
        bones.rightElbow.rotation.x = -0.2 * (1 - ease);
        bones.torso.rotation.x = 0.1 * (1 - ease);
        bones.torso.rotation.y = -0.08 * (1 - ease);
        bones.head.rotation.x = 0.05 * (1 - ease);
      }
    },

    /**
     * Set animation state with smooth blending
     * Enhanced with: better blend handling, speed ramping, and transition smoothing
     */
    setAnimation: function(character, animName, speed, blendDuration) {
      if (!character || !character.userData || !character.userData.animState || typeof animName !== 'string' || !animName) return false;
      const state = character.userData.animState;
      if (state.currentAnim === animName) return true;

      // Snapshot current pose for blending
      state.previousAnim = state.currentAnim;
      state.previousAnimTime = state.animTime;
      state.targetAnim = animName;
      state.blendDuration = blendDuration || 0.2;
      state.blendTime = 0;
      state.blendFactor = 0;

      state.currentAnim = animName;
      state.animTime = 0;
      state.animSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1.0;
      return true;
    },

    /**
     * Force animation even if it's already set (for crawl/limp priority)
     */
    forceAnimation: function(character, animName, speed) {
      if (!character || !character.userData || !character.userData.animState || typeof animName !== 'string' || !animName) return false;
      const state = character.userData.animState;
      state.currentAnim = animName;
      state.animTime = 0;
      state.animSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1.0;
      state.targetAnim = null;
      state.previousAnim = null;
      state.blendTime = 0;
      state.blendFactor = 0;
      return true;
    },

    /**
     * Update character AI — improved with reactions, flocking, and varied behavior
     * Enhanced with: smoother turning, better attack timing, and improved flocking
     */
    updateAI: function(character, deltaTime, playerPosition, sceneManager) {
      if (!character || !character.userData || character.userData.disposed) return;
      const ai = character.userData.ai;
      if (!ai || !ai.isEnemy || ai.state === 'dead') return;
      deltaTime = Number.isFinite(deltaTime) ? Math.max(0, Math.min(deltaTime, 0.1)) : 1 / 60;
      playerPosition = playerPosition || (global.PSXGame && global.PSXGame.player && global.PSXGame.player.position);
      // Some editor / preview scenes run without a player. Do not let AI throw
      // on distanceTo(null); it can resume automatically when the player exists.
      if (!playerPosition || typeof playerPosition.distanceTo !== 'function') return;

      // The infected grow bolder after dark: longer hearing/vision and faster
      // pursuit, with each spawn's authored daytime stats preserved.
      if (ai._daySpeed === undefined) ai._daySpeed = ai.speed || 1.5;
      if (ai._dayDetection === undefined) ai._dayDetection = ai.detectionRange || 12;
      const tod = global.PSXGame && global.PSXGame.timeOfDay;
      const night = tod !== undefined && (tod >= 0.68 || tod <= 0.18);
      ai.speed = ai._daySpeed * (night ? 1.28 : 1);
      ai.detectionRange = ai._dayDetection * (night ? 1.5 : 1);

      const charPos = character.position;
      let targetCharacter = null;
      let targetDecoy = null;
      let targetPosition = playerPosition;
      let distToPlayer = charPos.distanceTo(playerPosition);
      if (sceneManager && sceneManager.enemies) {
        for (let i=0;i<sceneManager.enemies.length;i++) {
          const candidate=sceneManager.enemies[i];
          if (!candidate || !candidate.userData || !candidate.userData.isTownSurvivor) continue;
          const survivorAI=candidate.userData.ai;
          if (!survivorAI || survivorAI.state==='dead') continue;
          const d=charPos.distanceTo(candidate.position);
          if (d<distToPlayer && d<ai.detectionRange*1.6) {
            distToPlayer=d;targetCharacter=candidate;targetPosition=candidate.position;
          }
        }
      }
      const decoys=global.PSXGame&&global.PSXGame.noiseDecoys||[];
      for(let i=0;i<decoys.length;i++){
        const decoy=decoys[i];
        if(!decoy||decoy.expiresAt<=global.PSXGame.gameTime||decoy.id===ai.ignoredDecoyId)continue;
        const d=charPos.distanceTo(decoy.position);
        if(d<distToPlayer&&d<ai.detectionRange*2){distToPlayer=d;targetPosition=decoy.position;targetDecoy=decoy;targetCharacter=null;}
      }
      ai.targetCharacter=targetCharacter;
      ai.targetDecoy=targetDecoy;

      // Tick the attack cooldown every frame (regardless of state) so a zombie
      // can't chain bites back-to-back.
      if (ai.attackCooldown > 0) ai.attackCooldown -= deltaTime;

      // Update falling limb physics (with deltaTime for frame-rate independence).
      // updateAI runs once per enemy, and this loop is idempotent, so only run
      // it on the first enemy of the frame to avoid walking the array N times.
      const gameTimeStamp = global.PSXGame && Number.isFinite(global.PSXGame.gameTime)
        ? global.PSXGame.gameTime : null;
      const wallClockStamp = gameTimeStamp === null ? Date.now() : null;
      const shouldUpdateLimbs = gameTimeStamp !== null
        ? this._lastLimbGameTime !== gameTimeStamp
        : (this._lastLimbWallClock === undefined || wallClockStamp - this._lastLimbWallClock >= 8);
      if (shouldUpdateLimbs) {
        if (gameTimeStamp !== null) this._lastLimbGameTime = gameTimeStamp;
        else this._lastLimbWallClock = wallClockStamp;
        if (character.parent) this.updateFallingLimbs(character.parent, deltaTime);
        this.cleanupFallingLimbs(character.parent);
      }

      // React to nearby gunshots (alert nearby zombies)
      if (global.PSXGame && global.PSXGame.lastShotTime) {
        const timeSinceShot = Date.now() - global.PSXGame.lastShotTime;
        if (timeSinceShot < 2000 && distToPlayer < ai.detectionRange * 2 && ai.state === 'idle') {
          ai.state = 'chase';
        }
      }

      // Crawling zombies move slower but keep coming
      const statusMods = this.updateStatusEffects(character, deltaTime);
      const speedMod = (ai.isCrawl ? 0.3 : (ai.isLimp ? 0.6 : 1.0)) * statusMods.speedMultiplier;

      // A zombie with a missing leg but no collapse (e.g. restored from a save,
      // where only the detached_* flags come back) must limp, not walk. Without
      // this the walk cycle plays a symmetric stride and the surviving leg is
      // animated as if the missing one were still there.
      if (!ai.isCrawl && !ai.mustFall && (ai.detached_leftLeg || ai.detached_rightLeg)) {
        ai.isLimp = true;
      } else if (!ai.detached_leftLeg && !ai.detached_rightLeg) {
        ai.isLimp = false;
      }

      // If currently playing hurt animation, don't switch to walk/limp/crawl
      const currentAnim = character.userData.animState.currentAnim;
      const animTime = character.userData.animState.animTime;
      const isHurt = currentAnim === 'hurt' && animTime < 0.8;

      if (ai.isRising) {
        if (currentAnim === 'zombie_rise' && animTime >= 1.2) {
          ai.isRising = false;
          character.rotation.x = 0;
          character.position.y = 0;
          ai.state = 'chase';
        } else {
          this.setAnimation(character, 'zombie_rise', 0.9, 0.05);
          return;
        }
      }
      if(ai.howlPose>0){
        ai.howlPose=Math.max(0,ai.howlPose-deltaTime);
        this.setAnimation(character,'zombie_howl',1.0,0.04);
        return;
      }
      if(ai.pushStun>0){
        ai.pushStun=Math.max(0,ai.pushStun-deltaTime);
        if(ai.pushVelocity){
          const shoved=character.position.clone().addScaledVector(ai.pushVelocity,deltaTime);
          if(!sceneManager||!sceneManager.checkCollision(shoved,0.44))character.position.copy(shoved);
          else ai.pushVelocity.set(0,0,0);
          ai.pushVelocity.multiplyScalar(Math.exp(-7*deltaTime));
        }
        this.setAnimation(character,'hurt',1.15,0.05);
        if(ai.pushStun>0)return;
      }
      if (ai.state === 'attack' && (character.userData.isZombieDog || ai.specialKind)) {
        ai.attackElapsed = (ai.attackElapsed || 0) + deltaTime;
      }

      // After the collapse animation finishes, switch to crawl
      if (ai.mustFall && currentAnim === 'zombie_fall' && animTime > 0.65) {
        ai.mustFall = false;
        ai.isCrawl = true;
        this.setAnimation(character, 'zombie_crawl', 1.0, 0.3);
      }

      // Crawl/limp zombies: force the right animation regardless of hurt
      const forceCrawl = ai.isCrawl && !isHurt;
      const forceLimp = ai.isLimp && !ai.isCrawl && !isHurt;

      // Flocking: separation from other zombies (prevents stacking)
      let separation = new THREE.Vector3();
      if (sceneManager && sceneManager.enemies) {
        let neighborCount = 0;
        for (let i = 0; i < sceneManager.enemies.length; i++) {
          const other = sceneManager.enemies[i];
          if (other === character || !other.userData.ai) continue;
          const d = charPos.distanceTo(other.position);
          if (d < 2.0 && d > 0.01) {
            const away = new THREE.Vector3().subVectors(charPos, other.position).normalize();
            separation.add(away.multiplyScalar(1.0 / d));
            neighborCount++;
          }
        }
        if (neighborCount > 0) {
          separation.divideScalar(neighborCount).multiplyScalar(0.5);
        }
      }

      switch (ai.state) {
        case 'idle':
          if (distToPlayer < ai.detectionRange) {
            ai.state = 'chase';
            // Alert nearby zombies
            if (sceneManager && sceneManager.enemies) {
              sceneManager.enemies.forEach((other) => {
                if (other !== character && other.userData.ai && other.userData.ai.isEnemy && other.userData.ai.state === 'idle') {
                  if (other.position.distanceTo(character.position) < 8) {
                    other.userData.ai.state = 'chase';
                  }
                }
              });
            }
          }
          break;

        case 'chase':
          if (distToPlayer > ai.detectionRange * 2) {
            ai.state = 'idle';
          } else if (ai.targetDecoy && distToPlayer < Math.max(ai.attackRange,1.2)) {
            ai.ignoredDecoyId=ai.targetDecoy.id;ai.targetDecoy=null;ai.state='idle';
          } else if (distToPlayer < (ai.specialKind==='stalker'?Math.max(ai.attackRange,2.7):ai.attackRange) && (ai.attackCooldown || 0) <= 0) {
            ai.state = 'attack';
            ai.hasHitThisSwing = false;
            ai.attackElapsed = 0;
            ai.specialWindup=ai.specialKind==='brute'?0.62:ai.specialKind==='stalker'?0.28:0.45;
            if(ai.specialKind==='stalker'){
              const pounceDir=new THREE.Vector3().subVectors(targetPosition,charPos);pounceDir.y=0;
              if(pounceDir.lengthSq()>0.001){pounceDir.normalize();const pounce=charPos.clone().addScaledVector(pounceDir,Math.min(0.85,distToPlayer*0.32));if(!sceneManager||!sceneManager.checkCollision(pounce,0.48))character.position.copy(pounce);}
            }
            this.setAnimation(character, 'zombie_attack', ai.specialKind==='stalker'?1.3:ai.specialKind==='brute'?0.82:1.0, 0.1);
          } else {
            // Move toward player with zigzag + flocking separation
            const dir = new THREE.Vector3()
              .subVectors(targetPosition, charPos)
              .normalize();
            dir.y = 0;

            // Zigzag offset (varies per zombie using position as seed).
            // Uses accumulated AI time rather than Date.now() so the pattern is
            // frame-rate independent and freezes correctly when the game pauses.
            ai.zigzagTime = (ai.zigzagTime || 0) + deltaTime;
            const zigzag = Math.sin(ai.zigzagTime * 3 + charPos.x * 7.3) * 0.3;
            const perp = new THREE.Vector3(-dir.z, 0, dir.x);
            dir.add(perp.multiplyScalar(zigzag)).normalize();

            // Add flocking separation
            dir.add(separation).normalize();

            const newPos = charPos.clone().add(dir.multiplyScalar(ai.speed * speedMod * deltaTime));

            // While collapsing (mustFall), the zombie doesn't advance — it just
            // drops in place, then starts crawling.
            if (ai.mustFall) {
              // no movement during the collapse
            } else if (!sceneManager || !sceneManager.checkCollision(newPos, 0.5)) {
              character.position.copy(newPos);
            } else {
              // Try to slide along walls
              const slideDir = new THREE.Vector3(dir.x, 0, -dir.z).normalize();
              const slidePos = charPos.clone().add(slideDir.multiplyScalar(ai.speed * speedMod * deltaTime));
              if (!sceneManager || !sceneManager.checkCollision(slidePos, 0.5)) {
                character.position.copy(slidePos);
              }
            }

            // Ground the character: a standing zombie's feet sit at y=0, while a
            // crawling one lies flat and needs a small lift (handled in the
            // crawl animation). Reset Y here so a zombie that just got up or is
            // walking never sinks into the floor.
            if (!ai.isCrawl && !ai.mustFall) {
              character.position.y = 0;
            }

            // Face player — but crawling zombies are rotated flat, so we only
            // set the Y rotation (lookAt would overwrite the crawl's X rotation).
            const faceAngle = Math.atan2(
              targetPosition.x - character.position.x,
              targetPosition.z - character.position.z
            );
            if (ai.mustFall) {
              // The fall animation drives the rotation; only spin around Y here.
              character.rotation.y = faceAngle;
            } else if (ai.isCrawl) {
              // Keep the flat crawl rotation (face-down), only spin around Y
              character.rotation.set(Math.PI / 2 * 0.95, faceAngle, 0);
            } else {
              // Smooth turn toward player
              const currentAngle = character.rotation.y;
              let angleDiff = faceAngle - currentAngle;
              while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
              while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
              character.rotation.y += angleDiff * Math.min(1, 5 * deltaTime);
            }

            // Choose animation — crawl/limp ALWAYS take priority.
            // NOTE: use setAnimation (not forceAnimation) so the crawl keeps
            // playing; forceAnimation resets animTime every frame, which freezes it.
            // While the collapse (zombie_fall) is still playing, don't override it.
            if (ai.mustFall) {
              // let the fall animation finish
            } else if (ai.isCrawl) {
              // A crawling zombie must stay in the crawl pose. The flinch that
              // a body shot plays would otherwise overwrite it with 'hurt' and
              // the zombie would stand back up mid-crawl.
              if (isHurt) {
                this.forceAnimation(character, 'zombie_crawl', 1.0);
              } else {
                this.setAnimation(character, 'zombie_crawl', 1.0, 0.2);
              }
            } else if (ai.isLimp) {
              this.setAnimation(character, 'zombie_limp', 1.0, 0.15);
            } else if (!isHurt) {
              this.setAnimation(character, 'zombie_walk', 1.0, 0.15);
            }

            // Main zombie groan — played at intervals while chasing.
            // Positional audio: the sound is attenuated by distance from the
            // player, so a far zombie is (almost) inaudible. The recording is
            // long, so we play a short random slice of it each time.
            if (!ai.isCrawl && !ai.mustFall && !isHurt && distToPlayer < 14) {
              ai.groanTimer = (ai.groanTimer || 0) - deltaTime;
              if (ai.groanTimer <= 0) {
                ai.groanTimer = 2.5 + Math.random() * 3.5; // every 2.5-6 seconds
                if (global.PSXAudio) {
                  global.PSXAudio.playSound('zombie_groan_file', {
                    volume: 0.6,
                    position: charPos,
                    offset: Math.random() * 60,   // random slice of the recording
                    maxDuration: 2.5,
                  });
                }
              }
            }
          }
          break;

        case 'attack':
          // Deal damage once per attack swing (mid-swing, when the arms come down)
          const swingTime = (character.userData.isZombieDog || ai.specialKind) ? (ai.attackElapsed || 0) : character.userData.animState.animTime;
          const hitMoment=ai.specialWindup||0.45;
          const hitReach=ai.specialKind==='brute'?2.25:ai.attackRange*1.35;
          if (!ai.hasHitThisSwing && swingTime > hitMoment && distToPlayer < hitReach) {
            ai.hasHitThisSwing = true;
            if(ai.specialKind==='spitter'&&global.PSXDemoLevel&&global.PSXDemoLevel.spawnAcidSpit){
              global.PSXDemoLevel.spawnAcidSpit(character,ai.targetCharacter||global.PSXGame.player);
            } else if(ai.specialKind==='brute'&&global.PSXGame&&ai.targetCharacter===global.PSXGame.player){
              global.PSXGame.takeDamage(ai.attackDamage||25);
              global.PSXGame.cameraShake=Math.max(global.PSXGame.cameraShake||0,0.48);
            } else if (ai.targetCharacter && ai.targetCharacter.userData && ai.targetCharacter.userData.isTownSurvivor) {
              this.damage(ai.targetCharacter, ai.attackDamage || 8, ai.targetCharacter.position.clone().add(new THREE.Vector3(0,1,0)));
            } else if (global.PSXGame && !character.userData.isZombieDog && distToPlayer < 1.45 && global.PSXGame.startZombieGrab) {
              global.PSXGame.startZombieGrab(character);
            } else if (global.PSXGame && global.PSXGame.takeDamage) {
              global.PSXGame.takeDamage(ai.attackDamage || 8);
              if(character.userData.isZombieDog&&global.PSXGame.infectionEnabled!==false&&Math.random()<0.16){global.PSXGame.infected=true;global.PSXGame.infectionLevel=Math.max(global.PSXGame.infectionLevel||0,5);}
            }
            // Bite sound — positional, played exactly once per swing.
            // The recording is long, so play only a short slice of it.
            if (global.PSXAudio && distToPlayer < 12) {
              global.PSXAudio.playSound('zombie_bite_file', {
                volume: 0.8,
                position: charPos,
                offset: Math.random() * 3,
                maxDuration: 1.5,
              });
            }
          }
          if(global.PSXGame&&global.PSXGame.capturedByZombie===character)return;

          // Return to chase after the swing finishes. The cooldown (ticked at
          // the top of updateAI) prevents the zombie from chaining bites.
          if (distToPlayer > ai.attackRange * 1.5) {
            ai.state = 'chase';
            ai.hasHitThisSwing = false;
          } else if (swingTime > (ai.specialKind==='brute'?1.25:ai.specialKind==='stalker'?0.82:1.0)) {
            ai.state = 'chase';
            ai.hasHitThisSwing = false;
            ai.attackElapsed = 0;
            ai.attackCooldown = ai.specialCooldown||1.2;
          }
          break;

        case 'patrol':
          if (ai.patrolPoints.length > 0) {
            const target = ai.patrolPoints[ai.currentPatrolIndex];
            const dir = new THREE.Vector3().subVectors(target, charPos).normalize();
            dir.y = 0;

            const newPos = charPos.clone().add(dir.multiplyScalar(ai.speed * 0.5 * deltaTime));

            if (!sceneManager || !sceneManager.checkCollision(newPos, 0.5)) {
              character.position.copy(newPos);
            }

            // Keep walking zombies grounded (feet at y=0)
            if (!ai.isCrawl && !ai.mustFall) {
              character.position.y = 0;
            }

            // Smooth turn toward patrol target
            const targetAngle = Math.atan2(dir.x, dir.z);
            const currentAngle = character.rotation.y;
            let angleDiff = targetAngle - currentAngle;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            character.rotation.y += angleDiff * Math.min(1, 4 * deltaTime);

            if (charPos.distanceTo(target) < 0.5) {
              ai.currentPatrolIndex = (ai.currentPatrolIndex + 1) % ai.patrolPoints.length;
            }

            this.setAnimation(character, 'zombie_walk', 0.7, 0.15);
          }

          if (distToPlayer < ai.detectionRange) {
            ai.state = 'chase';
          }
          break;
      }
    },

    /**
     * Create patrol route
     */
    setPatrolRoute: function(character, points) {
      if (!character || !character.userData || !character.userData.ai) return false;
      const valid = Array.isArray(points) ? points.filter(function(p) {
        return p && Number.isFinite(p.x) && Number.isFinite(p.z);
      }) : [];
      character.userData.ai.patrolPoints = valid;
      character.userData.ai.currentPatrolIndex = 0;
      character.userData.ai.state = valid.length ? 'patrol' : 'idle';
      return valid.length;
    },

    /**
     * Damage character.
     * Zombie damage is localized: only a direct hit on a limb can detach it.
     * hitPoint is the world-space position where the bullet struck.
     */
    damage: function(character, amount, hitPoint, impactZone) {
      if (!character || !character.userData) return false;
      const ai = character.userData.ai;
      if (!ai || ai.state === 'dead' || !Number.isFinite(amount) || amount <= 0) return false;

      // Dogs keep enemy AI, but use hit points and their own collapse rig
      // instead of the human zombie headshot and limb rules.
      if (character.userData.isZombieDog) {
        ai.health -= amount;
        if (hitPoint && hitPoint.isVector3 && global.PSXGame) global.PSXGame.spawnBloodPuff(hitPoint.clone());
        if (ai.health <= 0) {
          ai.health = 0;
          ai.state = 'dead';
          this.setAnimation(character, 'death', 1.0);
          if (global.PSXGame) global.PSXGame.addScore(50);
          if (global.PSXAudio) global.PSXAudio.playSound('zombie_groan_file', { volume: 0.45, position: character.position, offset: Math.random() * 60, maxDuration: 1.5 });
        } else {
          this.setAnimation(character, 'hurt', 1.0);
        }
        return;
      }

      const isZombie = ai.isEnemy === true;

      // --- ZOMBIE: headshot = kill, body/limb hit = limb loss only ---
      if (isZombie) {
        // Classify the actual impact in character-local space. A torso hit must
        // never randomly remove an unrelated body part. This is done BEFORE the
        // crawl check so a headshot still finishes off a crawling zombie —
        // worldToLocal accounts for the root rotation, so the head stays at
        // rig-local y~1.5 even when the body is lying flat.
        let localHit = null;
        if (hitPoint && hitPoint.isVector3) {
          character.updateMatrixWorld(true);
          localHit = character.worldToLocal(hitPoint.clone());
        }
        const hitY = localHit ? localHit.y : (hitPoint ? hitPoint.y - character.position.y : 0);
        const hitX = localHit ? localHit.x : 0;
        const absHitX=Math.abs(hitX);
        // The one-shot zone is only the narrow, forward-facing forehead.
        // Cheeks, eyes and the rest of the face need three separate hits.
        const isForehead=impactZone==='forehead'||(!!localHit&&hitY>=1.78&&hitY<=2.06&&absHitX<=0.18);
        const isFace=!!localHit&&hitY>=1.46&&hitY<1.78&&absHitX<=0.34&&localHit.z>=0.28;

        if (isForehead) {
          // A precise forehead hit is fatal; the rest of the skull is tougher.
          ai.health = 0;
          this.setAnimation(character, 'death', 1.0);
          ai.state = 'dead';

          if (global.PSXGame) {
            global.PSXGame.spawnBloodPuff(hitPoint && hitPoint.isVector3 ? hitPoint.clone() : character.position.clone().add(new THREE.Vector3(0, 1.5, 0)));
            global.PSXGame.addScore(50);
          }
          if (global.PSXAudio) {
            global.PSXAudio.playSound('zombie_groan_file', {
              volume: 0.6,
              position: character.position,
              offset: Math.random() * 60,
              maxDuration: 2.0,
            });
          }
          return;
        }

        if(isFace){
          ai.faceWounds=(ai.faceWounds||0)+1;
          if(global.PSXGame&&hitPoint&&hitPoint.isVector3)global.PSXGame.spawnBloodPuff(hitPoint.clone());
          if(ai.faceWounds>=3){
            ai.health=0;ai.state='dead';this.setAnimation(character,'death',1.0);
            if(global.PSXGame)global.PSXGame.addScore(50);
            if(global.PSXAudio)global.PSXAudio.playSound('zombie_groan_file',{volume:0.6,position:character.position,offset:Math.random()*60,maxDuration:2.0});
          }else this.setAnimation(character,'hurt',1.35);
          return;
        }

        // A crawling / collapsed zombie can't lose more limbs and takes no
        // damage from body shots — it just flinches and keeps crawling.
        if (ai.isCrawl || ai.mustFall) {
          this.setAnimation(character, 'hurt', 1.5);
          if (global.PSXGame && hitPoint && hitPoint.isVector3) {
            global.PSXGame.spawnBloodPuff(hitPoint.clone());
          }
          return;
        }

        let struckLimb = null;
        if (localHit) {
          const ax = Math.abs(hitX);
          if (hitY < 0.78 && ax > 0.08 && ax < 0.34) {
            struckLimb = hitX < 0 ? 'leftLeg' : 'rightLeg';
          } else if (hitY >= 0.78 && hitY < 1.48 && ax > 0.22 && ax < 0.62) {
            struckLimb = hitX < 0 ? 'leftArm' : 'rightArm';
          }
        }

        // Body hits never deal damage — only a headshot kills.
        // Detachment is allowed only when the impact point is inside a limb
        // region and that exact limb is still attached.
        if (struckLimb && !ai['detached_' + struckLimb]) {
          ai['detached_' + struckLimb] = true;
          this.detachLimb(character, struckLimb, hitPoint);
        }

        // Losing a leg drops the zombie to the floor; it then gets back up as a
        // crawler and keeps coming after the player. It never dies from this —
        // only a headshot finishes it off.
        if (ai.detached_leftLeg || ai.detached_rightLeg) {
          ai.mustFall = true;
          ai.isCrawl = true;
          ai.isLimp = false;
          this.setAnimation(character, 'zombie_fall', 1.0);
        } else {
          // Arm/eye shot — just flinch
          this.setAnimation(character, 'hurt', 1.5);
        }
        return;
      }

      // --- NON-ZOMBIE: standard damage ---
      ai.health -= amount;

      if (ai.health <= 0) {
        ai.health = 0;
        this.setAnimation(character, 'death', 1.0);
        ai.state = 'dead';

        if (global.PSXGame) {
          global.PSXGame.spawnBloodPuff(character.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
          global.PSXGame.addScore(50);
        }
        if (global.PSXAudio) {
          global.PSXAudio.playSound('zombie_groan_file', {
            volume: 0.6,
            position: character.position,
            offset: Math.random() * 60,
            maxDuration: 2.0,
          });
        }
      } else {
        this.setAnimation(character, 'hurt', 1.5);
      }
    },

    /**
     * Detach a limb from a zombie (visual + gameplay effect).
     * The limb falls with physics (gravity, rotation, bounce) and leaves a blood trail.
     */
    detachLimb: function(character, limbName, hitPoint) {
      const bones = character.userData.bones;
      if (!bones) return;

      const bloodMat = new THREE.MeshBasicMaterial({ color: 0x6b0000 });
      const boneMat = new THREE.MeshLambertMaterial({ color: 0xd4c8a0 });
      const skinMat = new THREE.MeshLambertMaterial({ color: 0x5a7a5a });

      // Build a more detailed severed limb mesh
      let limbMesh;
      if (limbName === 'eye') {
        // Eye pops out — small sphere with optic nerve
        limbMesh = new THREE.Group();
        const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2200 }));
        const nerve = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.003, 0.08, 6), bloodMat);
        nerve.position.set(0, 0, -0.04);
        nerve.rotation.x = Math.PI / 2;
        limbMesh.add(eyeball);
        limbMesh.add(nerve);
      } else if (limbName === 'leftArm' || limbName === 'rightArm') {
        // Arm — upper + lower + hand
        limbMesh = new THREE.Group();
        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.11), skinMat);
        upper.position.y = -0.16;
        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.28, 0.095), skinMat);
        lower.position.y = -0.46;
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.07), skinMat);
        hand.position.y = -0.64;
        // Bone sticking out of the severed end
        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.1, 6), boneMat);
        bone.position.y = 0.02;
        limbMesh.add(upper);
        limbMesh.add(lower);
        limbMesh.add(hand);
        limbMesh.add(bone);
      } else {
        // Leg — upper + lower + boot
        limbMesh = new THREE.Group();
        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.35, 0.13), new THREE.MeshLambertMaterial({ color: 0x2a2a2a }));
        upper.position.y = -0.18;
        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.3, 0.11), skinMat);
        lower.position.y = -0.5;
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.16), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }));
        boot.position.y = -0.68;
        // Bone sticking out
        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.12, 6), boneMat);
        bone.position.y = 0.03;
        limbMesh.add(upper);
        limbMesh.add(lower);
        limbMesh.add(boot);
        limbMesh.add(bone);
      }

      if (hitPoint) {
        limbMesh.position.copy(hitPoint);
      } else {
        limbMesh.position.copy(character.position);
        limbMesh.position.y += 1.0;
      }

      // Add physics data for falling
      limbMesh.userData.physics = {
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 2,
          Math.random() * 2 + 1,
          (Math.random() - 0.5) * 2
        ),
        angularVelocity: new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10
        ),
        grounded: false,
        bounces: 0
      };

      // Add to scene
      if (character.parent) {
        character.parent.add(limbMesh);
      }

      // Track in fallingLimbs array for efficient physics updates
      this.fallingLimbs.push(limbMesh);

      // Blood spray at detachment point
      if (global.PSXGame && hitPoint) {
        global.PSXGame.spawnBloodPuff(hitPoint.clone());
        // Extra blood drips
        for (let i = 0; i < 3; i++) {
          setTimeout(function() {
            if (global.PSXGame) {
              const dripPos = limbMesh.position.clone();
              dripPos.x += (Math.random() - 0.5) * 0.2;
              dripPos.z += (Math.random() - 0.5) * 0.2;
              global.PSXGame.spawnBloodPuff(dripPos);
            }
          }, i * 200);
        }
      }

      // Hide the corresponding bone mesh — map limb name to actual bone names
      const boneNameMap = {
        leftArm: 'leftShoulder',
        rightArm: 'rightShoulder',
        leftLeg: 'leftHip',
        rightLeg: 'rightHip',
        eye: null // eyes are small, just hide both
      };
      const boneName = boneNameMap[limbName];
      if (boneName && bones[boneName]) {
        bones[boneName].visible = false;
      }
      if (limbName === 'eye') {
        if (bones.leftEye) bones.leftEye.visible = false;
        if (bones.rightEye) bones.rightEye.visible = false;
      }

      // Note: the fall/crawl state for a lost leg is decided by the caller
      // (damage()), which sets mustFall + isCrawl. Nothing is set here so the
      // two paths can't fight over isLimp/isCrawl.
    },

    /**
     * Update falling limb physics (call each frame with deltaTime)
     * Uses a dedicated array of falling limbs instead of iterating all scene children.
     */
    updateFallingLimbs: function(scene, deltaTime) {
      if (!scene) return;
      const dt = Number.isFinite(deltaTime) ? Math.max(0, Math.min(deltaTime, 0.05)) : 0.016; // bounded, frame-rate independent step

      // Iterate only over falling limbs (stored in a dedicated array)
      for (let i = 0; i < this.fallingLimbs.length; i++) {
        const limb = this.fallingLimbs[i];
        if (!limb || !limb.userData || !limb.userData.physics) continue;
        const phys = limb.userData.physics;
        if (phys.grounded) continue;

        // Gravity (9.8 m/s^2)
        phys.velocity.y -= 9.8 * dt;
        // Apply velocity
        limb.position.add(phys.velocity.clone().multiplyScalar(dt));
        // Apply rotation
        limb.rotation.x += phys.angularVelocity.x * dt;
        limb.rotation.y += phys.angularVelocity.y * dt;
        limb.rotation.z += phys.angularVelocity.z * dt;
        // Ground collision
        if (limb.position.y <= 0.05) {
          limb.position.y = 0.05;
          if (phys.bounces < 2) {
            phys.velocity.y = Math.abs(phys.velocity.y) * 0.3;
            phys.velocity.x *= 0.5;
            phys.velocity.z *= 0.5;
            phys.angularVelocity.multiplyScalar(0.3);
            phys.bounces++;
          } else {
            phys.grounded = true;
          }
        }
      }
    },

    /**
     * Remove grounded limbs after a timeout to prevent memory leaks
     */
    cleanupFallingLimbs: function(scene) {
      if (!scene) return;
      const now = Date.now();
      for (let i = this.fallingLimbs.length - 1; i >= 0; i--) {
        const limb = this.fallingLimbs[i];
        if (!limb) continue;
        const phys = limb.userData && limb.userData.physics;
        if (phys && phys.grounded) {
          // Remove after 30 seconds
          if (phys.groundedTime === undefined) phys.groundedTime = now;
          if (now - phys.groundedTime > 30000) {
            // Remove from scene
            if (limb.parent) limb.parent.remove(limb);
            // Dispose geometry and materials
            const disposedGeometries = new Set();
            const disposedMaterials = new Set();
            limb.traverse((child) => {
              if (child.geometry && !disposedGeometries.has(child.geometry)) {
                disposedGeometries.add(child.geometry);
                child.geometry.dispose();
              }
              if (child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
                mats.forEach((m) => {
                  if (m && !disposedMaterials.has(m)) {
                    disposedMaterials.add(m);
                    m.dispose();
                  }
                });
              }
            });
            // Remove from array
            this.fallingLimbs.splice(i, 1);
          }
        }
      }
    },

    /**
     * Register an externally-created character in the central registry.
     * Returns a stable id that can be persisted by the save system.
     */
    register: function(character, id) {
      if (!character || !character.userData) return null;
      const key = String(id || character.userData.characterId || character.uuid || ('character-' + Date.now()));
      character.userData.characterId = key;
      character.userData.disposed = false;
      this.characters.set(key, character);
      return key;
    },

    /** Remove a character from registry and optionally from its scene. */
    unregister: function(characterOrId, removeFromScene) {
      const character = typeof characterOrId === 'string'
        ? this.characters.get(characterOrId) : characterOrId;
      if (!character) return false;
      const data = character.userData || {};
      const id = data.characterId || character.uuid;
      if (id) this.characters.delete(String(id));
      if (removeFromScene !== false && character.parent) character.parent.remove(character);
      data.disposed = true;
      return true;
    },

    /** Update animation and AI for all registered characters from one loop. */
    updateAll: function(deltaTime, playerPosition, sceneManager) {
      const dt = Number.isFinite(deltaTime) ? Math.max(0, Math.min(deltaTime, 0.1)) : 1 / 60;
      const snapshot = Array.from(this.characters.values());
      let updated = 0;
      for (let i = 0; i < snapshot.length; i++) {
        const character = snapshot[i];
        if (!character || !character.userData || character.userData.disposed) {
          if (character) this.unregister(character, false);
          continue;
        }
        if (character.userData.animState) this.animate(character, dt);
        if (character.userData.ai && character.userData.ai.isEnemy) {
          this.updateAI(character, dt, playerPosition, sceneManager);
        } else if (character.userData.ai && character.userData.ai.statusEffects) {
          this.updateStatusEffects(character, dt);
        }
        updated++;
      }
      return updated;
    },

    /** Safely adjust common AI parameters without replacing its state object. */
    configureAI: function(character, config) {
      if (!character || !character.userData || !character.userData.ai || !config) return false;
      const ai = character.userData.ai;
      const nonNegative = ['speed', 'detectionRange', 'attackRange', 'attackDamage', 'attackCooldown', 'health', 'maxHealth'];
      nonNegative.forEach(function(key) {
        if (Number.isFinite(config[key])) ai[key] = Math.max(0, config[key]);
      });
      if (typeof config.state === 'string') ai.state = config.state;
      if (typeof config.isEnemy === 'boolean') ai.isEnemy = config.isEnemy;
      if (typeof config.specialKind === 'string' || config.specialKind === null) ai.specialKind = config.specialKind;
      if (Number.isFinite(ai.maxHealth) && Number.isFinite(ai.health)) ai.health = Math.min(ai.health, ai.maxHealth);
      return true;
    },

    /** Apply a timed status effect (slow, stun, poison, burn). */
    applyStatusEffect: function(character, effectName, duration, strength) {
      if (!character || !character.userData || !character.userData.ai || !effectName) return false;
      const ai = character.userData.ai;
      const name = String(effectName).toLowerCase();
      const allowed = ['slow', 'stun', 'poison', 'burn'];
      if (allowed.indexOf(name) === -1) return false;
      const seconds = Number.isFinite(duration) ? Math.max(0, Math.min(duration, 120)) : 1;
      const power = Number.isFinite(strength) ? Math.max(0, strength) : 1;
      ai.statusEffects = ai.statusEffects || Object.create(null);
      const old = ai.statusEffects[name];
      ai.statusEffects[name] = {
        remaining: Math.max(seconds, old && old.remaining || 0),
        strength: Math.max(power, old && old.strength || 0)
      };
      if (name === 'stun') ai.pushStun = Math.max(ai.pushStun || 0, seconds);
      return true;
    },

    /** Tick and expire status effects; returns speed/damage modifiers. */
    updateStatusEffects: function(character, deltaTime) {
      const ai = character && character.userData && character.userData.ai;
      if (!ai || !ai.statusEffects) return { speedMultiplier: 1, damage: 0 };
      const dt = Number.isFinite(deltaTime) ? Math.max(0, Math.min(deltaTime, 0.1)) : 1 / 60;
      let speedMultiplier = 1, damage = 0;
      Object.keys(ai.statusEffects).forEach(function(name) {
        const effect = ai.statusEffects[name];
        if (!effect) { delete ai.statusEffects[name]; return; }
        if (name === 'slow') speedMultiplier = Math.min(speedMultiplier, Math.max(0.15, 1 - 0.65 * effect.strength));
        if (name === 'poison' || name === 'burn') damage += effect.strength * dt;
        effect.remaining -= dt;
        if (effect.remaining <= 0) delete ai.statusEffects[name];
      });
      if (damage > 0) {
        // Status damage bypasses hit-zone rules: poison/burning should work on
        // crawlers and armored archetypes too, unlike a normal body bullet.
        ai.health = Math.max(0, (Number.isFinite(ai.health) ? ai.health : 100) - damage);
        if (ai.health <= 0 && ai.state !== 'dead') {
          ai.state = 'dead';
          if (character.userData.animState) this.setAnimation(character, 'death', 1);
          if (global.PSXGame && ai.isEnemy && !ai._statusDeathScored) {
            ai._statusDeathScored = true;
            if (typeof global.PSXGame.addScore === 'function') global.PSXGame.addScore(50);
          }
        }
      }
      return { speedMultiplier: speedMultiplier, damage: damage };
    },

    /** Set health with consistent clamping and a single death transition. */
    setHealth: function(character, value) {
      const ai = character && character.userData && character.userData.ai;
      if (!ai || !Number.isFinite(value)) return false;
      const max = Number.isFinite(ai.maxHealth) ? ai.maxHealth : 100;
      ai.maxHealth = max;
      ai.health = Math.max(0, Math.min(max, value));
      if (ai.health <= 0 && ai.state !== 'dead') {
        ai.state = 'dead';
        if (character.userData.animState) this.setAnimation(character, 'death', 1);
      }
      return ai.health;
    },

    /** Find the closest registered character satisfying a predicate. */
    findNearest: function(position, maxDistance, predicate) {
      if (!position || typeof position.distanceTo !== 'function') return null;
      const limit = Number.isFinite(maxDistance) ? Math.max(0, maxDistance) : Infinity;
      let nearest = null, best = limit;
      this.characters.forEach(function(character) {
        if (!character || !character.position || !character.userData || character.userData.disposed) return;
        if (predicate && !predicate(character)) return;
        const d = position.distanceTo(character.position);
        if (d <= best) { best = d; nearest = character; }
      });
      return nearest ? { character: nearest, distance: best } : null;
    },

    /** Dispose owned mesh resources and unregister the character. */
    disposeCharacter: function(character, options) {
      if (!character) return false;
      options = options || {};
      this.unregister(character, options.removeFromScene !== false);
      const seenGeometry = new Set(), seenMaterial = new Set();
      if (typeof character.traverse === 'function') {
        character.traverse(function(node) {
          if (node.geometry && !seenGeometry.has(node.geometry)) {
            seenGeometry.add(node.geometry);
            node.geometry.dispose();
          }
          if (node.material) {
            const materials = Array.isArray(node.material) ? node.material : [node.material];
            materials.forEach(function(material) {
              if (material && !seenMaterial.has(material)) {
                seenMaterial.add(material);
                material.dispose();
              }
            });
          }
        });
      }
      return true;
    },

    /**
     * Check if character is alive
     */
    isAlive: function(character) {
      const ai = character && character.userData && character.userData.ai;
      return !!(character && !character.userData.disposed && ai && ai.state !== 'dead' && (ai.health === undefined || ai.health > 0));
    },
  };

  global.PSXCharacter = PSXCharacter;

})(typeof window !== 'undefined' ? window : this);
