@echo off
setlocal

rem Build e installazione di Vexel su Windows nativo: crea il collegamento
rem "Vexel for Claude" nel menu Start. Per Linux, WSL e macOS c'e' install.bash.

set "ROOT=%~dp0"
if "%ROOT:~0,2%"=="\\" (
    echo La cartella e' su un percorso di rete o dentro una distribuzione WSL.
    echo Sposta il progetto su un disco di Windows e riprova.
    goto :fail
)
cd /d "%~dp0"
if errorlevel 1 goto :fail

where node >nul 2>&1
if errorlevel 1 (
    echo Node.js non trovato. Installalo con: winget install OpenJS.NodeJS.LTS
    goto :fail
)
node -e "process.exit(process.platform === 'win32' && process.arch === 'x64' && parseInt(process.versions.node) >= 22 ? 0 : 1)"
if errorlevel 1 (
    echo Serve Node.js 22 o successivo, per Windows x64. Versione trovata:
    node -p "process.version + ' ' + process.platform + ' ' + process.arch"
    goto :fail
)

rem node_modules contiene moduli nativi: quelli installati da WSL non vanno su Windows.
rem La rinomina fallisce senza toccare nulla se l'app e' aperta e usa i file.
if exist node_modules.old rmdir /s /q node_modules.old
if not exist node_modules goto :install
ren node_modules node_modules.old
if errorlevel 1 (
    echo Impossibile sostituire node_modules. Chiudi Vexel dall'icona nell'area di
    echo notifica, chiudi gli altri programmi che usano la cartella e riprova.
    goto :fail
)
rmdir /s /q node_modules.old

:install
echo === Installazione delle dipendenze ===
call npm install
if errorlevel 1 goto :fail

echo.
echo === Build e installazione nel menu Start ===
call npm run desktop:install
if errorlevel 1 goto :fail

echo.
echo === Installazione completata ===
echo Apri "Vexel for Claude" dal menu Start.
pause
exit /b 0

:fail
echo.
echo === Installazione fallita ===
pause
exit /b 1
