// Global variables
let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let ttsHistory = JSON.parse(localStorage.getItem('ttsHistory')) || [];
let sttHistory = JSON.parse(localStorage.getItem('sttHistory')) || [];

// DOM elements
const ttsSection = document.getElementById('tts-section');
const sttSection = document.getElementById('stt-section');
const ttsModeBtn = document.getElementById('tts-mode-btn');
const sttModeBtn = document.getElementById('stt-mode-btn');
const speakBtn = document.getElementById('speak-btn');
const startRecordingBtn = document.getElementById('start-recording-btn');
const stopRecordingBtn = document.getElementById('stop-recording-btn');
const ttsStatus = document.getElementById('tts-status');
const recordingStatus = document.getElementById('recording-status');
const sttResult = document.getElementById('stt-result');
const clearHistoryBtn = document.getElementById('clear-history-btn');
const ttsHistoryContent = document.getElementById('tts-history');
const sttHistoryContent = document.getElementById('stt-history');

// Initialize app
document.addEventListener('DOMContentLoaded', function() {
    setupModeButtons();
    setupTTS();
    setupSTT();
    setupHistory();
    loadHistory();
});

// Mode switching
function setupModeButtons() {
    ttsModeBtn.addEventListener('click', function() {
        showSection('tts');
        setActiveButton(ttsModeBtn);
    });

    sttModeBtn.addEventListener('click', function() {
        showSection('stt');
        setActiveButton(sttModeBtn);
    });
}

function showSection(mode) {
    if (mode === 'tts') {
        ttsSection.classList.add('active');
        sttSection.classList.remove('active');
    } else {
        sttSection.classList.add('active');
        ttsSection.classList.remove('active');
    }
}

function setActiveButton(activeBtn) {
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    activeBtn.classList.add('active');
}

// Text to Speech functionality
function setupTTS() {
    speakBtn.addEventListener('click', function() {
        const text = document.getElementById('tts-text').value.trim();
        const language = document.getElementById('tts-language').value;

        if (!text) {
            showStatus(ttsStatus, 'Please enter some text to speak.', 'error');
            return;
        }

        speakText(text, language);
    });
}

async function speakText(text, language) {
    try {
        speakBtn.disabled = true;
        showStatus(ttsStatus, 'Generating speech...', 'info');

        const response = await fetch('/tts', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                text: text,
                language: language
            })
        });

        const data = await response.json();

        if (response.ok) {
            let message = 'Speech generated successfully!';
            if (data.voice_used) {
                message += ` (Voice: ${data.voice_used})`;
            }
            if (data.translated_text && data.translated_text !== text) {
                message += ` | Translated: "${data.translated_text}"`;
            }
            showStatus(ttsStatus, message, 'success');
            
            // Add to history
            addToTTSHistory({
                originalText: text,
                translatedText: data.translated_text,
                language: language,
                voice: data.voice_used,
                timestamp: new Date().toLocaleString()
            });
        } else {
            showStatus(ttsStatus, data.error || 'Error generating speech', 'error');
        }
    } catch (error) {
        showStatus(ttsStatus, 'Network error: ' + error.message, 'error');
    } finally {
        speakBtn.disabled = false;
    }
}

// Speech to Text functionality
function setupSTT() {
    startRecordingBtn.addEventListener('click', startRecording);
    stopRecordingBtn.addEventListener('click', stopRecording);
}

async function startRecording() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
                sampleRate: 16000,
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                googEchoCancellation: true,
                googAutoGainControl: true,
                googNoiseSuppression: true,
                googHighpassFilter: true
            }
        });
        
        // Try to use WAV format if supported
        let options = {};
        if (MediaRecorder.isTypeSupported('audio/wav')) {
            options.mimeType = 'audio/wav';
        } else if (MediaRecorder.isTypeSupported('audio/webm')) {
            options.mimeType = 'audio/webm';
        }
        
        mediaRecorder = new MediaRecorder(stream, options);
        audioChunks = [];
        
        mediaRecorder.ondataavailable = function(event) {
            audioChunks.push(event.data);
        };
        
        mediaRecorder.onstop = function() {
            const mimeType = mediaRecorder.mimeType || 'audio/wav';
            const audioBlob = new Blob(audioChunks, { type: mimeType });
            sendAudioForRecognition(audioBlob);
        };
        
        mediaRecorder.start();
        isRecording = true;
        
        // Update UI
        startRecordingBtn.disabled = true;
        stopRecordingBtn.disabled = false;
        showStatus(recordingStatus, 'Recording... Speak now!', 'info');
        recordingStatus.classList.add('recording');
        
    } catch (error) {
        if (error.name === 'NotAllowedError') {
            showStatus(recordingStatus, 'Microphone access denied. Please allow microphone access and try again.', 'error');
        } else {
            showStatus(recordingStatus, 'Error accessing microphone: ' + error.message, 'error');
        }
    }
}

function stopRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        isRecording = false;
        
        // Update UI
        startRecordingBtn.disabled = false;
        stopRecordingBtn.disabled = true;
        showStatus(recordingStatus, 'Processing audio...', 'info');
        recordingStatus.classList.remove('recording');
    }
}

async function sendAudioForRecognition(audioBlob) {
    try {
        const language = document.getElementById('stt-language').value;
        const formData = new FormData();
        formData.append('audio', audioBlob, 'recording.wav');
        formData.append('language', language);

        const response = await fetch('/stt', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            sttResult.value = data.text;
            showStatus(recordingStatus, 'Speech recognized successfully!', 'success');
            
            // Add to history
            addToSTTHistory({
                recognizedText: data.text,
                language: language,
                timestamp: new Date().toLocaleString()
            });
        } else {
            showStatus(recordingStatus, data.error || 'Error recognizing speech', 'error');
        }
    } catch (error) {
        showStatus(recordingStatus, 'Network error: ' + error.message, 'error');
    }
}

// Utility function to show status messages
function showStatus(element, message, type) {
    element.textContent = message;
    element.className = 'status ' + type;
    
    // Clear status after 5 seconds for success messages
    if (type === 'success') {
        setTimeout(() => {
            element.textContent = '';
            element.className = 'status';
        }, 5000);
    }
}

// History functionality
function setupHistory() {
    // History tab switching
    document.querySelectorAll('.history-tab').forEach(tab => {
        tab.addEventListener('click', function() {
            const targetTab = this.dataset.tab;
            
            // Update active tab
            document.querySelectorAll('.history-tab').forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            
            // Update active content
            document.querySelectorAll('.history-content').forEach(content => {
                content.classList.remove('active');
            });
            document.getElementById(targetTab).classList.add('active');
        });
    });
    
    // Clear history
    clearHistoryBtn.addEventListener('click', function() {
        if (confirm('Are you sure you want to clear all history?')) {
            ttsHistory = [];
            sttHistory = [];
            localStorage.removeItem('ttsHistory');
            localStorage.removeItem('sttHistory');
            loadHistory();
        }
    });
}

function addToTTSHistory(item) {
    ttsHistory.unshift(item); // Add to beginning
    if (ttsHistory.length > 50) ttsHistory.pop(); // Keep only last 50
    localStorage.setItem('ttsHistory', JSON.stringify(ttsHistory));
    loadTTSHistory();
}

function addToSTTHistory(item) {
    sttHistory.unshift(item); // Add to beginning
    if (sttHistory.length > 50) sttHistory.pop(); // Keep only last 50
    localStorage.setItem('sttHistory', JSON.stringify(sttHistory));
    loadSTTHistory();
}

function loadHistory() {
    loadTTSHistory();
    loadSTTHistory();
}

function loadTTSHistory() {
    ttsHistoryContent.innerHTML = '';
    
    if (ttsHistory.length === 0) {
        ttsHistoryContent.innerHTML = '<p style="text-align: center; color: #6c757d; padding: 20px;">No TTS history yet</p>';
        return;
    }
    
    ttsHistory.forEach(item => {
        const historyItem = document.createElement('div');
        historyItem.className = 'history-item';
        historyItem.innerHTML = `
            <div class="history-item-header">
                <span class="history-time">${item.timestamp}</span>
                <span class="history-language">${item.language}</span>
            </div>
            <div class="history-text">
                <strong>Original:</strong> ${item.originalText}<br>
                ${item.translatedText !== item.originalText ? `<strong>Translated:</strong> ${item.translatedText}<br>` : ''}
                <small><strong>Voice:</strong> ${item.voice}</small>
            </div>
        `;
        ttsHistoryContent.appendChild(historyItem);
    });
}

function loadSTTHistory() {
    sttHistoryContent.innerHTML = '';
    
    if (sttHistory.length === 0) {
        sttHistoryContent.innerHTML = '<p style="text-align: center; color: #6c757d; padding: 20px;">No STT history yet</p>';
        return;
    }
    
    sttHistory.forEach(item => {
        const historyItem = document.createElement('div');
        historyItem.className = 'history-item';
        historyItem.innerHTML = `
            <div class="history-item-header">
                <span class="history-time">${item.timestamp}</span>
                <span class="history-language">${item.language}</span>
            </div>
            <div class="history-text">
                <strong>Recognized:</strong> ${item.recognizedText}
            </div>
        `;
        sttHistoryContent.appendChild(historyItem);
    });
}