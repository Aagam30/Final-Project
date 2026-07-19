document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const dragArea = document.getElementById('dragArea');
    const fileInput = document.getElementById('fileInput');
    const fileNameDisplay = document.getElementById('fileNameDisplay');
    const processBtn = document.getElementById('processBtn');
    const modeSelect = document.getElementById('modeSelect');
    
    const uploadSection = document.getElementById('uploadSection');
    const loadingSection = document.getElementById('loadingSection');
    const resultsSection = document.getElementById('resultsSection');

    let selectedFile = null;
    let wavesurfers = {};
    const stems = ['vocals', 'drums', 'bass', 'other'];
    const colors = {
        vocals: '#ec4899', // pink
        drums: '#3b82f6',  // blue
        bass: '#8b5cf6',   // purple
        other: '#10b981'   // green
    };

    // Drag & Drop Handlers
    dragArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        dragArea.classList.add('active');
    });

    dragArea.addEventListener('dragleave', () => {
        dragArea.classList.remove('active');
    });

    dragArea.addEventListener('drop', (e) => {
        e.preventDefault();
        dragArea.classList.remove('active');
        if (e.dataTransfer.files.length > 0) {
            handleFileSelect(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileSelect(e.target.files[0]);
        }
    });

    function handleFileSelect(file) {
        const validTypes = ['audio/mpeg', 'audio/wav', 'audio/flac', 'audio/x-wav'];
        if (!validTypes.includes(file.type) && !file.name.match(/\.(mp3|wav|flac)$/i)) {
            alert('Please select a valid audio file (MP3, WAV, FLAC).');
            return;
        }
        selectedFile = file;
        fileNameDisplay.textContent = file.name;
        processBtn.disabled = false;
    }

    // Process Button Click
    processBtn.addEventListener('click', async () => {
        if (!selectedFile) return;

        // Switch UI to Loading
        uploadSection.classList.add('hidden');
        loadingSection.classList.remove('hidden');

        try {
            // 1. Upload File
            const formData = new FormData();
            formData.append('file', selectedFile);

            const uploadRes = await fetch('/upload', {
                method: 'POST',
                body: formData
            });
            const uploadData = await uploadRes.json();

            if (!uploadRes.ok) throw new Error(uploadData.error || 'Upload failed');

            // 2. Start Separation
            const mode = modeSelect.value;
            const separateRes = await fetch('/separate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ filename: uploadData.filename, mode: mode })
            });
            const separateData = await separateRes.json();

            if (!separateRes.ok) throw new Error(separateData.error || 'Separation failed');

            // 3. Show Results
            loadingSection.classList.add('hidden');
            resultsSection.classList.remove('hidden');

            initPlayers(separateData.stems);

        } catch (error) {
            alert(`Error: ${error.message}`);
            loadingSection.classList.add('hidden');
            uploadSection.classList.remove('hidden');
        }
    });

    // Initialize Wavesurfer Players
    function initPlayers(stemUrls) {
        stems.forEach(stem => {
            const container = document.getElementById(`waveform-${stem}`);
            
            // Clear existing if any
            container.innerHTML = '';

            const ws = WaveSurfer.create({
                container: container,
                waveColor: 'rgba(255, 255, 255, 0.2)',
                progressColor: colors[stem],
                cursorColor: colors[stem],
                barWidth: 2,
                barGap: 1,
                barRadius: 2,
                height: 60,
                normalize: true
            });

            ws.load(stemUrls[stem]);
            wavesurfers[stem] = ws;

            // Update Download Link
            document.getElementById(`download-${stem}`).href = stemUrls[stem];

            // Sync interactions (click to seek)
            ws.on('interaction', () => {
                const time = ws.getCurrentTime();
                stems.forEach(s => {
                    if (s !== stem) wavesurfers[s].setTime(time);
                });
            });
        });

        setupControls();
    }

    // Setup Remix Controls
    function setupControls() {
        const playAllBtn = document.getElementById('playAllBtn');
        const stopAllBtn = document.getElementById('stopAllBtn');
        let isPlaying = false;

        playAllBtn.addEventListener('click', () => {
            isPlaying = !isPlaying;
            playAllBtn.innerHTML = isPlaying 
                ? '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg> Pause All'
                : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> Play All';
            
            stems.forEach(stem => {
                if (isPlaying) wavesurfers[stem].play();
                else wavesurfers[stem].pause();
            });
        });

        stopAllBtn.addEventListener('click', () => {
            isPlaying = false;
            playAllBtn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> Play All';
            stems.forEach(stem => wavesurfers[stem].stop());
        });

        // Individual Stem Controls
        stems.forEach(stem => {
            const volSlider = document.querySelector(`.volume-slider[data-target="${stem}"]`);
            const muteBtn = document.querySelector(`.mute-btn[data-target="${stem}"]`);
            const soloBtn = document.querySelector(`.solo-btn[data-target="${stem}"]`);

            // Volume
            volSlider.addEventListener('input', (e) => {
                const vol = parseFloat(e.target.value);
                wavesurfers[stem].setVolume(vol);
                if (vol === 0) muteBtn.classList.add('active');
                else muteBtn.classList.remove('active');
            });

            // Mute
            muteBtn.addEventListener('click', () => {
                const ws = wavesurfers[stem];
                const isMuted = ws.getMuted();
                ws.setMuted(!isMuted);
                muteBtn.classList.toggle('active');
                if(!isMuted) volSlider.value = 0; // Just visual feedback
                else volSlider.value = ws.getVolume() || 1;
            });

            // Solo
            soloBtn.addEventListener('click', () => {
                const isSoloActive = soloBtn.classList.contains('active');
                
                if (isSoloActive) {
                    // Turn off solo
                    soloBtn.classList.remove('active');
                    stems.forEach(s => {
                        const mBtn = document.querySelector(`.mute-btn[data-target="${s}"]`);
                        if(!mBtn.classList.contains('active')) wavesurfers[s].setMuted(false);
                    });
                } else {
                    // Turn on solo
                    document.querySelectorAll('.solo-btn').forEach(btn => btn.classList.remove('active'));
                    soloBtn.classList.add('active');
                    
                    stems.forEach(s => {
                        if (s !== stem) wavesurfers[s].setMuted(true);
                        else wavesurfers[s].setMuted(false);
                    });
                }
            });
        });
    }
});
