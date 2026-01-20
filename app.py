
from flask import Flask, render_template, request, jsonify
import pyttsx3
import json
import whisper
import tempfile
import os
from translate import Translator

app = Flask(__name__)

# Load Whisper model (medium for better accuracy)
print("Loading Whisper model...")
whisper_model = whisper.load_model("medium")
print("Whisper model loaded successfully!")

# Language mappings for Whisper
WHISPER_LANGUAGES = {
    'english': 'en',
    'russian': 'ru',
    'uzbek': 'uz'  # Whisper supports Uzbek
}

# Translation mappings
TRANSLATE_CODES = {
    'english': 'en',
    'russian': 'ru', 
    'uzbek': 'uz'
}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/tts', methods=['POST'])
def text_to_speech():
    try:
        data = request.get_json()
        text = data.get('text', '').strip()
        language = data.get('language', 'english')
        
        # Validation
        if not text:
            return jsonify({'error': 'Text cannot be empty'}), 400
        
        # Translate text to selected language
        try:
            if language == 'russian':
                translator = Translator(to_lang='ru', from_lang='en')
                translated_text = translator.translate(text)
            elif language == 'uzbek':
                # Uzbek translation (fallback to Russian if Uzbek not available)
                try:
                    translator = Translator(to_lang='uz', from_lang='en')
                    translated_text = translator.translate(text)
                except:
                    # Fallback to Russian for Uzbek
                    translator = Translator(to_lang='ru', from_lang='en')
                    translated_text = translator.translate(text)
            else:
                translated_text = text
        except:
            # If translation fails, use original text
            translated_text = text
        
        # Create new TTS engine for each request
        try:
            engine = pyttsx3.init()
            
            voices = engine.getProperty('voices')
            
            # Select voice based on language
            if voices:
                selected_voice = voices[0]  # Default English
                
                if language == 'russian':
                    # Look for Russian voice
                    for voice in voices:
                        if 'ru' in voice.id.lower() or 'russian' in voice.name.lower():
                            selected_voice = voice
                            break
                    else:
                        # If no Russian voice, use second voice if available
                        if len(voices) > 1:
                            selected_voice = voices[1]
                
                elif language == 'uzbek':
                    # Look for Uzbek voice first
                    for voice in voices:
                        if 'uz' in voice.id.lower() or 'uzbek' in voice.name.lower():
                            selected_voice = voice
                            break
                    else:
                        # Fallback: Use Russian voice if available
                        for voice in voices:
                            if 'ru' in voice.id.lower() or 'russian' in voice.name.lower():
                                selected_voice = voice
                                break
                        else:
                            # Final fallback: Use second voice or default
                            if len(voices) > 1:
                                selected_voice = voices[1]
                            else:
                                selected_voice = voices[0]
                
                engine.setProperty('voice', selected_voice.id)
            
            engine.setProperty('rate', 150)
            
            # Speak the translated text
            engine.say(translated_text)
            engine.runAndWait()
            
            # Clean up engine
            del engine
            
            return jsonify({
                'success': True, 
                'message': 'Speech generated successfully',
                'translated_text': translated_text,
                'voice_used': selected_voice.name if voices else 'Default Voice',
                'language_selected': language
            })
        except Exception as tts_error:
            return jsonify({'error': f'TTS Engine Error: {str(tts_error)}'}), 500
        
    except Exception as e:
        return jsonify({'error': f'Request Error: {str(e)}'}), 500

@app.route('/stt', methods=['POST'])
def speech_to_text():
    try:
        audio_file = request.files.get('audio')
        language = request.form.get('language', 'english')
        
        if not audio_file:
            return jsonify({'error': 'No audio file received'}), 400
        
        if language not in WHISPER_LANGUAGES:
            return jsonify({'error': 'Unsupported language'}), 400
        
        # Check audio file size
        audio_data = audio_file.read()
        audio_size = len(audio_data)
        
        if audio_size < 1000:  # Reduced minimum for Whisper
            return jsonify({'error': f'Audio recording too short. Please record for at least 2-3 seconds.'}), 400
        
        # Save audio to temporary file
        with tempfile.NamedTemporaryFile(delete=False, suffix='.webm') as temp_file:
            temp_path = temp_file.name
            temp_file.write(audio_data)
            
        try:
            # Use Whisper to transcribe audio
            whisper_lang = WHISPER_LANGUAGES[language]
            
            # Transcribe with Whisper (handles WebM format directly)
            result = whisper_model.transcribe(
                temp_path, 
                language=whisper_lang,
                fp16=False  # Better compatibility
            )
            
            text = result["text"].strip()
            
            if not text:
                text = "No speech detected. Please speak clearly."
            
        except Exception as e:
            text = f"Recognition error: {str(e)}"
        
        finally:
            # Clean up temp file
            try:
                if os.path.exists(temp_path):
                    os.unlink(temp_path)
            except:
                pass
        
        return jsonify({'success': True, 'text': text})
        
    except Exception as e:
        return jsonify({'error': f'STT Error: {str(e)}'}), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)