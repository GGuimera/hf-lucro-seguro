@echo off
rem Publicacao diaria automatica (tarefa PrecoSeguro_Publicar): exporta os dados e envia ao GitHub so se houver mudanca.
rem Sem pause: roda pelo agendador do Windows. O publicar.bat continua sendo a versao manual.
cd /d "%~dp0.."
".venv\Scripts\python.exe" coleta\exportar_online.py
if errorlevel 1 exit /b 1
".venv\Scripts\python.exe" coleta\exportar_web.py
if errorlevel 1 exit /b 1
git add online dados\*.csv web\public\dados
git diff --cached --quiet && exit /b 0
git commit -m "Atualiza dados do painel online"
rem Bring in commits made on GitHub first; otherwise every push is rejected (happened 2026-11-23 to 12-05).
git pull --rebase --autostash -q
if errorlevel 1 (git rebase --abort & exit /b 1)
git push
exit /b %errorlevel%
