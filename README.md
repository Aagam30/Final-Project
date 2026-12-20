# SonicSplit | Music Source Separation

A local Flask application that uses the Demucs model to separate uploaded audio into vocals, drums, bass and other stems. A browser-based mixer provides synced playback, waveform previews, mute and solo controls, and stem downloads.

## Explore

- [Application setup and features](musicproject/README.md)
- [Flask backend](musicproject/app.py)
- [Dependencies](musicproject/requirements.txt)

## Run locally

```bash
cd musicproject
pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000. Separation time depends on track length and available CPU/GPU resources.

[Portfolio](https://aagamportfolio.vercel.app/)
