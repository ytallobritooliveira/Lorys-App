@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; try { $env:LORYS_EMAIL=Read-Host 'E-mail cadastrado'; $a=Read-Host 'Nova senha exclusiva' -AsSecureString; $b=Read-Host 'Repita a nova senha' -AsSecureString; $env:LORYS_SENHA=[System.Net.NetworkCredential]::new('',$a).Password; if ($env:LORYS_SENHA -cne [System.Net.NetworkCredential]::new('',$b).Password) {throw 'Senhas diferentes.'}; node conta.js; exit $LASTEXITCODE } finally {Remove-Item Env:LORYS_SENHA,Env:LORYS_EMAIL -ErrorAction SilentlyContinue}"
if errorlevel 1 pause
