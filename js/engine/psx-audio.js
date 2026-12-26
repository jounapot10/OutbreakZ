/* ============================================================
   PSX RETRO 3D ENGINE - Audio System
   Retro sound effects, positional audio, music
   ============================================================ */
(function(global) {
  'use strict';

  const PSXAudio = {
    context: null,
    masterGain: null,
    musicGain: null,
    sfxGain: null,
    ambientGain: null,
    reverbNode: null,
    compressor: null,
    isInitialized: false,
    sounds: new Map(),
    musicTracks: new Map(),
    currentMusic: null,
    ambientSources: [],
    listener: null,

    /**
     * Initialize audio system
     */
    init: function() {
      if (this.isInitialized) return;

      try {
        this.context = new (window.AudioContext || window.webkitAudioContext)();

        // Master chain
        this.masterGain = this.context.createGain();
        this.masterGain.gain.value = 0.7;

        // Compressor for retro sound
        this.compressor = this.context.createDynamicsCompressor();
        this.compressor.threshold.value = -20;
        this.compressor.knee.value = 10;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.01;
        this.compressor.release.value = 0.3;

        // Reverb
        this.reverbNode = this.context.createConvolver();
        this.reverbNode.buffer = this.createReverbIR(1.5, 2.0);

        // Gains
        this.musicGain = this.context.createGain();
        this.musicGain.gain.value = 0.4;

        this.sfxGain = this.context.createGain();
        this.sfxGain.gain.value = 0.6;

        this.ambientGain = this.context.createGain();
        this.ambientGain.gain.value = 0.3;

        // Connect chain
        this.musicGain.connect(this.compressor);
        this.sfxGain.connect(this.compressor);
        this.ambientGain.connect(this.compressor);
        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.context.destination);

        // Reverb send
        this.sfxGain.connect(this.reverbNode);
        this.reverbNode.connect(this.compressor);

        // Create listener for positional audio
        this.listener = this.context.listener;

        this.isInitialized = true;
        console.log('[PSX] Audio system initialized');
      } catch (e) {
        console.warn('[PSX] Audio initialization failed:', e);
      }
    },

    /**
     * Create reverb impulse response
     */
    createReverbIR: function(duration, decay) {
      const rate = this.context.sampleRate;
      const length = rate * duration;
      const impulse = this.context.createBuffer(2, length, rate);

      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
        }
      }

      return impulse;
    },

    /**
     * Generate retro sound effect
     */
    generateSound: function(type, options) {
      options = options || {};
      const duration = options.duration || 0.3;
      const freq = options.freq || 440;
      const rate = this.context.sampleRate;
      const length = Math.floor(rate * duration);
      const buffer = this.context.createBuffer(1, length, rate);
      const data = buffer.getChannelData(0);

      switch (type) {
        case 'footstep':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 30) * 0.5;
          }
          break;

        case 'gunshot':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            const noise = (Math.random() * 2 - 1);
            const tone = Math.sin(2 * Math.PI * 150 * t);
            data[i] = (noise * 0.7 + tone * 0.3) * Math.exp(-t * 15) * 0.8;
          }
          break;

        case 'shotgun':
          for (let i = 0; i < length; i++) {
            const t=i/rate,noise=(Math.random()*2-1),body=Math.sin(2*Math.PI*72*t);
            data[i]=(noise*0.55+body*0.75)*Math.exp(-t*9);
          }
          break;

        case 'glass_break':
          for (let i = 0; i < length; i++) {
            const t=i/rate,crackle=(Math.random()*2-1);
            const ring=Math.sin(2*Math.PI*(1800-900*t)*t);
            data[i]=(crackle*0.6+ring*0.4)*Math.exp(-t*11);
          }
          break;

        case 'zombie_groan':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            const base = Math.sin(2 * Math.PI * (80 + Math.sin(t * 3) * 20) * t);
            const noise = (Math.random() * 2 - 1) * 0.3;
            data[i] = (base * 0.7 + noise) * Math.sin(Math.PI * t / duration) * 0.5;
          }
          break;

        case 'door_creak':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            const freq = 200 + Math.sin(t * 10) * 100;
            data[i] = Math.sin(2 * Math.PI * freq * t) * Math.sin(Math.PI * t / duration) * 0.3;
          }
          break;

        // A refused door: short dull thud plus a metallic rattle, so the
        // player hears "no" instead of the creak of a door that opens.
        case 'locked':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            const thud = Math.sin(2 * Math.PI * 90 * t) * Math.exp(-t * 22);
            const rattle = Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 9) * 0.25;
            data[i] = (thud * 0.6 + rattle) * Math.sin(Math.PI * Math.min(1, t / duration)) * 0.5;
          }
          break;

        // Unlocking: two rising clicks, then a release.
        case 'unlock':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            const click1 = Math.sin(2 * Math.PI * 1400 * t) * Math.exp(-Math.pow((t - 0.05) * 26, 2));
            const click2 = Math.sin(2 * Math.PI * 1900 * t) * Math.exp(-Math.pow((t - 0.16) * 26, 2));
            const release = Math.sin(2 * Math.PI * 700 * t) * Math.exp(-Math.pow((t - 0.3) * 8, 2)) * 0.5;
            data[i] = (click1 + click2 + release) * 0.35;
          }
          break;

        case 'pickup':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            data[i] = Math.sin(2 * Math.PI * (440 + t * 500) * t) * Math.exp(-t * 5) * 0.4;
          }
          break;

        case 'hit':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 20) * 0.6 +
                      Math.sin(2 * Math.PI * 100 * t) * Math.exp(-t * 10) * 0.4;
          }
          break;

        case 'ambient_wind':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            data[i] = (Math.random() * 2 - 1) * 0.1 *
                      (1 + Math.sin(2 * Math.PI * 0.2 * t)) * 0.5;
          }
          break;

        case 'car_alarm':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            const alarm = Math.sin(2 * Math.PI * 800 * t) * (Math.sin(t * 8) > 0 ? 1 : 0);
            data[i] = alarm * Math.exp(-t * 2) * 0.3;
          }
          break;

        case 'reload':
          // Magazine out, magazine in, slide rack — three clicks
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            let click = 0;
            // Click 1 at 0.0s (mag release)
            click += Math.exp(-t * 60) * (Math.random() * 2 - 1);
            // Click 2 at 0.6s (mag insert)
            if (t > 0.6) click += Math.exp(-(t - 0.6) * 60) * (Math.random() * 2 - 1);
            // Click 3 at 1.2s (slide rack)
            if (t > 1.2) click += Math.exp(-(t - 1.2) * 40) * (Math.random() * 2 - 1);
            data[i] = click * 0.5;
          }
          break;

        case 'melee_swing':
          // Whoosh sound
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            const freq = 400 - t * 300;
            data[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 8) * 0.3 * (Math.random() * 0.5 + 0.5);
          }
          break;

        case 'jump':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            data[i] = Math.sin(2 * Math.PI * (200 + t * 400) * t) * Math.exp(-t * 12) * 0.25;
          }
          break;

        case 'empty_click':
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 120) * 0.4;
          }
          break;

        default:
          for (let i = 0; i < length; i++) {
            const t = i / rate;
            data[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 5) * 0.5;
          }
      }

      return buffer;
    },

    /**
     * Load and cache sound
     */
    loadSound: function(name, type, options) {
      if (!this.isInitialized) return null;
      if (this.sounds.has(name)) return this.sounds.get(name);

      const buffer = this.generateSound(type, options);
      this.sounds.set(name, buffer);
      return buffer;
    },

    /**
     * Play sound effect
     */
    playSound: function(name, options) {
      if (!this.isInitialized) return;
      options = options || {};

      let buffer;
      if (typeof name === 'string') {
        buffer = this.sounds.get(name);
        // Auto-generate the sound on first use (the generator type matches
        // the sound name for all built-in effects). Files loaded via
        // loadSoundFile must NOT fall back to procedural generation — if the
        // file isn't loaded yet, just skip the sound.
        if (!buffer && !name.endsWith('_file')) {
          buffer = this.loadSound(name, name, { duration: options.duration || 0.4 });
        }
      } else {
        buffer = name;
      }
      if (!buffer) return;

      const source = this.context.createBufferSource();
      source.buffer = buffer;

      const gain = this.context.createGain();
      const baseVol = options.volume !== undefined ? options.volume : 1.0;
      gain.gain.value = baseVol;

      source.connect(gain);
      gain.connect(this.sfxGain);

      if (options.position && this.listener) {
        // Positional audio — the sound is attenuated by distance from the
        // listener (the player). A sharper rolloff means a zombie a few metres
        // away is clearly quieter than one right next to you.
        const panner = this.context.createPanner();
        panner.positionX.value = options.position.x;
        panner.positionY.value = options.position.y;
        panner.positionZ.value = options.position.z;
        panner.distanceModel = 'inverse';
        panner.refDistance = options.refDistance || 3;
        panner.maxDistance = options.maxDistance || 25;
        panner.rolloffFactor = options.rolloffFactor || 2.2;

        gain.disconnect();
        gain.connect(panner);
        panner.connect(this.sfxGain);
      }

      // Play only a slice of the file when requested. The zombie recordings are
      // long (the groan file is ~96s), so without a cap a single "groan" would
      // loop on for over a minute. `offset` picks where to start, `maxDuration`
      // caps the length, and a short fade-out avoids a click at the end.
      const offset = options.offset || 0;
      const maxDuration = options.maxDuration;
      const now = this.context.currentTime;
      const fade = 0.15;

      if (maxDuration && maxDuration > 0) {
        const end = now + maxDuration;
        source.start(now, offset, maxDuration);
        // Fade out over the last `fade` seconds.
        gain.gain.setValueAtTime(baseVol, Math.max(now, end - fade));
        gain.gain.linearRampToValueAtTime(0, end);
        try { source.stop(end + 0.02); } catch (e) {}
      } else {
        source.start(now, offset);
      }

      return source;
    },

    /**
     * Play background music (procedural)
     */
    playMusic: function(trackName, options) {
      if (!this.isInitialized) return;
      options = options || {};

      this.stopMusic();

      const tempo = options.tempo || 120;
      const key = options.key || 'Am';
      const mood = options.mood || 'dark';

      // Create procedural music loop
      const osc1 = this.context.createOscillator();
      const osc2 = this.context.createOscillator();
      const gain = this.context.createGain();
      const filter = this.context.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.value = 800;
      filter.Q.value = 1;

      gain.gain.value = 0.15;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      // Set waveforms based on mood
      if (mood === 'dark') {
        osc1.type = 'sawtooth';
        osc2.type = 'sine';
      } else if (mood === 'tense') {
        osc1.type = 'square';
        osc2.type = 'sawtooth';
      } else {
        osc1.type = 'triangle';
        osc2.type = 'sine';
      }

      // Play notes using lookahead scheduler (no setInterval drift)
      const notes = this.getMusicNotes(key, mood);
      const noteDuration = 60 / tempo;
      const totalDuration = notes.length * noteDuration;
      let noteIndex = 0;
      let nextNoteTime = this.context.currentTime;

      const scheduleAhead = () => {
        if (!this.currentMusic) return;
        while (nextNoteTime < this.context.currentTime + 0.1) {
          const note = notes[noteIndex % notes.length];
          if (note > 0) {
            osc1.frequency.setValueAtTime(note, nextNoteTime);
            osc2.frequency.setValueAtTime(note * 0.5, nextNoteTime);
          }
          noteIndex++;
          nextNoteTime += noteDuration;
        }
        this._musicScheduler = setTimeout(scheduleAhead, 25);
      };

      osc1.start();
      osc2.start();
      scheduleAhead();

      this.currentMusic = {
        oscillators: [osc1, osc2],
        gain: gain,
        scheduler: this._musicScheduler,
      };
    },

    /**
     * Load an audio file (MP3/OGG/WAV) as a cached sound effect.
     * Returns a promise that resolves when the file is loaded.
     */
    loadSoundFile: function(name, url) {
      if (!this.isInitialized) return Promise.reject(new Error('Audio not initialized'));
      if (this.sounds.has(name)) return Promise.resolve(this.sounds.get(name));

      const self = this;
      return new Promise(function(resolve, reject) {
        fetch(url)
          .then(function(r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.arrayBuffer();
          })
          .then(function(buf) { return self.context.decodeAudioData(buf); })
          .then(function(buffer) {
            self.sounds.set(name, buffer);
            console.log('[PSX] Loaded sound file:', name, 'from', url);
            resolve(buffer);
          })
          .catch(function(err) {
            console.warn('[PSX] Failed to load sound file:', url, err);
            reject(err);
          });
      });
    },

    /**
     * Play an audio file (MP3/OGG) as background music.
     * Falls back to procedural music if the file can't be loaded.
     */
    playMusicFile: function(url, options) {
      if (!this.isInitialized) return;
      options = options || {};

      this.stopMusic();

      const self = this;
      const audio = new Audio();
      audio.src = url;
      audio.loop = options.loop !== false;
      audio.volume = options.volume !== undefined ? options.volume : 0.5;
      audio.preload = 'auto';

      // Route through the Web Audio graph so the master volume/mute applies.
      // (createMediaElementSource can only be called once per element.)
      try {
        if (!audio._psxNode) {
          audio._psxNode = this.context.createMediaElementSource(audio);
          audio._psxNode.connect(this.musicGain);
        }
      } catch (e) {
        // Fall back to plain element playback if routing fails
        console.warn('[PSX] Music file routing failed, using direct playback:', e);
      }

      audio.addEventListener('error', function() {
        console.warn('[PSX] Failed to load music file:', url, '- falling back to procedural music');
        self.playMusic('dark_ambient', { tempo: 60, key: 'Am', mood: 'dark' });
      });

      const playPromise = audio.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(function() {
          // Autoplay blocked — will resume on first user gesture via resume()
          self._pendingMusic = audio;
        });
      }

      this.currentMusic = {
        audioElement: audio,
        isFile: true,
      };
      console.log('[PSX] Playing music file:', url);
    },

    /**
     * Get music notes for procedural generation
     */
    getMusicNotes: function(key, mood) {
      const scales = {
        'Am': [220, 261.63, 293.66, 329.63, 392, 440, 523.25],
        'Dm': [146.83, 174.61, 196, 220, 293.66, 349.23, 392],
        'Em': [164.81, 196, 220, 246.94, 329.63, 392, 440],
      };

      const scale = scales[key] || scales['Am'];
      const notes = [];

      if (mood === 'dark') {
        // Minor, slow, dissonant
        for (let i = 0; i < 8; i++) {
          notes.push(scale[Math.floor(Math.random() * scale.length)] * (Math.random() > 0.7 ? 0.5 : 1));
        }
      } else if (mood === 'tense') {
        // Faster, more notes
        for (let i = 0; i < 16; i++) {
          notes.push(scale[Math.floor(Math.random() * scale.length)]);
        }
      } else {
        // Ambient, sparse
        for (let i = 0; i < 8; i++) {
          notes.push(Math.random() > 0.5 ? scale[Math.floor(Math.random() * scale.length)] : 0);
        }
      }

      return notes;
    },

    /**
     * Stop music
     */
    stopMusic: function() {
      if (this.currentMusic) {
        if (this.currentMusic.isFile && this.currentMusic.audioElement) {
          try { this.currentMusic.audioElement.pause(); } catch (e) {}
        } else if (this.currentMusic.oscillators) {
          this.currentMusic.oscillators.forEach(osc => {
            try { osc.stop(); } catch (e) {}
          });
          clearTimeout(this.currentMusic.scheduler);
        }
        this.currentMusic = null;
      }
    },

    /**
     * Play ambient sound
     */
    playAmbient: function(type, options) {
      if (!this.isInitialized) return;
      options = options || {};

      const buffer = this.generateSound(type, { duration: 5 });
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = this.context.createGain();
      gain.gain.value = options.volume || 0.2;

      source.connect(gain);
      gain.connect(this.ambientGain);
      source.start();

      this.ambientSources.push({ source: source, gain: gain });
      return source;
    },

    /**
     * Stop all ambient sounds
     */
    stopAllAmbient: function() {
      this.ambientSources.forEach(amb => {
        try { amb.source.stop(); } catch (e) {}
      });
      this.ambientSources = [];
    },

    /**
     * Update listener position
     */
    updateListener: function(position, forward) {
      if (!this.isInitialized || !this.listener) return;

      this.listener.positionX.value = position.x;
      this.listener.positionY.value = position.y;
      this.listener.positionZ.value = position.z;

      if (forward) {
        this.listener.forwardX.value = forward.x;
        this.listener.forwardY.value = forward.y;
        this.listener.forwardZ.value = forward.z;
        this.listener.upX.value = 0;
        this.listener.upY.value = 1;
        this.listener.upZ.value = 0;
      }
    },

    /**
     * Set reverb preset
     */
    setReverb: function(preset) {
      if (!this.isInitialized) return;

      const presets = {
        'room': { duration: 0.5, decay: 3 },
        'hall': { duration: 2.0, decay: 2 },
        'cave': { duration: 3.0, decay: 1.5 },
        'none': { duration: 0.1, decay: 10 },
      };

      const p = presets[preset] || presets['room'];
      this.reverbNode.buffer = this.createReverbIR(p.duration, p.decay);
    },

    /**
     * Start storm ambient sound (rain + thunder).
     * Procedurally generated — no external audio files needed.
     * @param {Object} options - { rainVolume, thunderVolume }
     */
    startStorm: function(options) {
      if (!this.isInitialized) return;
      options = options || {};
      this.stopStorm();

      const rainVol = options.rainVolume !== undefined ? options.rainVolume : 0.25;
      const thunderVol = options.thunderVolume !== undefined ? options.thunderVolume : 0.5;

      // --- Rain loop: filtered white noise ---
      const rainBuffer = this.createRainBuffer(4);
      const rainSource = this.context.createBufferSource();
      rainSource.buffer = rainBuffer;
      rainSource.loop = true;

      const rainFilter = this.context.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 3000;
      rainFilter.Q.value = 0.4;

      const rainGain = this.context.createGain();
      rainGain.gain.value = 0;

      rainSource.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.ambientGain);
      rainSource.start();

      // Fade rain in over 2 seconds
      const now = this.context.currentTime;
      rainGain.gain.linearRampToValueAtTime(rainVol, now + 2.0);

      // --- Thunder: schedule random thunder claps ---
      const thunderInterval = { min: 6, max: 18 };
      let thunderTimeout = null;

      const scheduleThunder = () => {
        const delay = (thunderInterval.min + Math.random() * (thunderInterval.max - thunderInterval.min)) * 1000;
        thunderTimeout = setTimeout(() => {
          if (!this._stormActive) return;
          this.playThunder({ volume: thunderVol * (0.7 + Math.random() * 0.6) });
          scheduleThunder();
        }, delay);
      };

      this._stormActive = true;
      this._stormNodes = { rainSource, rainGain, rainFilter, thunderTimeout };
      scheduleThunder();

      console.log('[PSX] Storm audio started');
    },

    /**
     * Stop storm ambient sound (rain fades out, thunder stops)
     */
    stopStorm: function() {
      if (!this._stormActive && !this._stormNodes) return;

      this._stormActive = false;

      if (this._stormNodes) {
        const { rainSource, rainGain, thunderTimeout } = this._stormNodes;

        // Fade rain out over 1.5 seconds
        if (rainGain) {
          try {
            const now = this.context.currentTime;
            rainGain.gain.cancelScheduledValues(now);
            rainGain.gain.setValueAtTime(rainGain.gain.value, now);
            rainGain.gain.linearRampToValueAtTime(0, now + 1.5);
          } catch (e) {}
        }

        // Stop rain source after fade
        setTimeout(() => {
          try { rainSource.stop(); } catch (e) {}
        }, 1600);

        // Stop thunder scheduler
        if (thunderTimeout) {
          clearTimeout(thunderTimeout);
        }

        this._stormNodes = null;
      }

      console.log('[PSX] Storm audio stopped');
    },

    /**
     * Create rain noise buffer (loopable)
     */
    createRainBuffer: function(duration) {
      const rate = this.context.sampleRate;
      const length = Math.floor(rate * duration);
      const buffer = this.context.createBuffer(2, length, rate);

      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        // Brown-ish noise for rain (filtered white noise)
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 3.5;
        }
      }

      return buffer;
    },

    /**
     * Play a single thunder clap (procedural)
     */
    playThunder: function(options) {
      if (!this.isInitialized) return;
      options = options || {};
      const vol = options.volume !== undefined ? options.volume : 0.5;

      const duration = 2.5 + Math.random() * 2;
      const rate = this.context.sampleRate;
      const length = Math.floor(rate * duration);
      const buffer = this.context.createBuffer(1, length, rate);
      const data = buffer.getChannelData(0);

      // Thunder: low-frequency rumble with noise bursts
      for (let i = 0; i < length; i++) {
        const t = i / rate;
        // Initial crack (first 0.1s)
        const crack = t < 0.1 ? (Math.random() * 2 - 1) * Math.exp(-t * 40) : 0;
        // Low rumble
        const rumble = Math.sin(2 * Math.PI * (40 + Math.sin(t * 2) * 15) * t) * 0.6;
        // Mid-frequency wash
        const wash = (Math.random() * 2 - 1) * 0.15 * Math.exp(-t * 1.5);
        // Overall envelope
        const envelope = Math.exp(-t * 1.2) * (1 - Math.exp(-t * 200));
        data[i] = (crack * 0.8 + rumble + wash) * envelope;
      }

      const source = this.context.createBufferSource();
      source.buffer = buffer;

      const gain = this.context.createGain();
      gain.gain.value = vol;

      // Low-pass filter for distance effect
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400 + Math.random() * 300;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ambientGain);
      source.start();
    },

    /**
     * Resume audio context (required after user interaction)
     */
    resume: function() {
      if (this.context && this.context.state === 'suspended') {
        this.context.resume();
      }
      // Retry any music that was blocked by the autoplay policy
      if (this._pendingMusic) {
        const el = this._pendingMusic;
        this._pendingMusic = null;
        const p = el.play();
        if (p && p.catch) p.catch(function() {});
      }
    },
  };

  global.PSXAudio = PSXAudio;

})(typeof window !== 'undefined' ? window : this);
