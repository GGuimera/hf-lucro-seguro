@echo off
rem Atualiza o painel na internet: exporta os dados publicos (sem a planilha propria) e envia ao GitHub.
rem O Streamlit Cloud percebe a mudanca e atualiza o site sozinho em 1 a 3 minutos.
cd /d "%~dp0"
".venv\Scripts\python.exe" coleta\exportar_online.py
if errorlevel 1 goto erro
".venv\Scripts\python.exe" coleta\exportar_web.py
if errorlevel 1 goto erro
rem dados\*.csv = tabelas do sistema (culturas, custos, eventos, polos, relevo, noticias de clima...).
rem A planilha propria fica em dados\planilhas e NAO entra.
git add online dados\*.csv web\public\dados
git commit -m "Atualiza dados do painel online"
rem Bring in commits made on GitHub first; otherwise the push is rejected.
git pull --rebase --autostash -q
if errorlevel 1 (git rebase --abort & goto erro)
git push
if errorlevel 1 goto erro
echo.
echo Pronto. O site atualiza em 1 a 3 minutos.
pause
exit /b 0
:erro
echo.
echo Deu erro. Copie a mensagem acima e mostre ao Claude.
pause
exit /b 1
