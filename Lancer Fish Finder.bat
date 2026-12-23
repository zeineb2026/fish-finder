@echo off
cd /d "%~dp0app"
echo Fish Finder : laisse cette fenetre ouverte pendant l utilisation.
start "" http://localhost:8130/
python -m http.server 8130 --bind 127.0.0.1
