@echo off
title Estudo de xadrez
cd /d "%~dp0"
if not exist "servidor\servidor.mjs" goto zip
if "%~1"=="pronto" goto preparar
rem Fica tudo em um bloco so: a atualizacao pode trocar este arquivo enquanto ele roda.
if exist ".git" (
  echo Procurando atualizacao...
  git -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 pull --ff-only --quiet || echo Nao deu para atualizar agora. Abrindo a versao que ja esta no PC.
  call "%~f0" pronto
  exit /b
)
:preparar
rem Aberto de um terminal PowerShell 7, o PowerShell do Windows herdaria os modulos errados.
set "PSModulePath="
powershell -NoProfile -ExecutionPolicy Bypass -File "instalar.ps1"
if errorlevel 1 goto falhou
"motor\node.exe" --disable-warning=ExperimentalWarning "servidor\servidor.mjs"
if errorlevel 1 if not defined SEM_NAVEGADOR pause
exit /b
:falhou
echo.
echo A instalacao nao terminou. Confira a internet e abra o Iniciar.bat de novo.
if not defined SEM_NAVEGADOR pause
exit /b 1
:zip
echo Extraia o arquivo zip inteiro para uma pasta e abra o Iniciar.bat de la.
pause
exit /b 1
