import os
import subprocess
from flask import Flask, request, jsonify, send_file, render_template

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['OUTPUT_FOLDER'] = 'outputs'

# Ensure directories exist
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['OUTPUT_FOLDER'], exist_ok=True)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    if file:
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], file.filename)
        file.save(filepath)
        return jsonify({'filename': file.filename, 'message': 'File uploaded successfully'})

@app.route('/separate', methods=['POST'])
def separate():
    data = request.json
    filename = data.get('filename')
    mode = data.get('mode', 'fast') # 'fast' or 'quality'
    
    if not filename:
        return jsonify({'error': 'No filename provided'}), 400
        
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(filepath):
        return jsonify({'error': 'File not found'}), 404
        
    model = 'htdemucs_ft' if mode == 'quality' else 'htdemucs'
    
    # Run Demucs via command line module
    try:
        # Dynamically inject ffmpeg from imageio_ffmpeg into the system PATH
        import imageio_ffmpeg
        ffmpeg_dir = os.path.dirname(imageio_ffmpeg.get_ffmpeg_exe())
        env = os.environ.copy()
        env["PATH"] = ffmpeg_dir + os.pathsep + env["PATH"]

        # Convert to WAV first using the bundled ffmpeg executable directly
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        wav_filename = os.path.splitext(filename)[0] + '.wav'
        wav_filepath = os.path.join(app.config['UPLOAD_FOLDER'], wav_filename)
        
        # Convert using ffmpeg (-y overwrites without asking)
        subprocess.run([ffmpeg_exe, '-y', '-i', filepath, wav_filepath], check=True, capture_output=True)

        # Format: python run_demucs_patched.py -n model -o outputs/ uploads/file.wav
        result = subprocess.run(['python.exe', 'run_demucs_patched.py', '-n', model, '-o', app.config['OUTPUT_FOLDER'], wav_filepath], capture_output=True, text=True, check=True, env=env)
        
        # Demucs creates an output structure like: outputs/<model>/<filename_without_ext>/
        base_name = os.path.splitext(wav_filename)[0]
        out_dir = os.path.join(app.config['OUTPUT_FOLDER'], model, base_name)
        
        stems = {
            'vocals': f'/download/{model}/{base_name}/vocals.wav',
            'drums': f'/download/{model}/{base_name}/drums.wav',
            'bass': f'/download/{model}/{base_name}/bass.wav',
            'other': f'/download/{model}/{base_name}/other.wav'
        }
        
        return jsonify({'message': 'Separation complete', 'stems': stems})
    except subprocess.CalledProcessError as e:
        print("Demucs Error:", e.stderr)
        return jsonify({'error': f'Demucs processing failed: {e.stderr}'}), 500
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/download/<model>/<track>/<stem>')
def download(model, track, stem):
    filepath = os.path.join(app.config['OUTPUT_FOLDER'], model, track, stem)
    if not os.path.exists(filepath):
        return jsonify({'error': 'File not found'}), 404
    # as_attachment=False allows the browser to play it directly instead of forcing download
    return send_file(filepath, as_attachment=False)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
