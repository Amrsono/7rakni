@echo off
TITLE 7rakni - Disable Windows Auto-Start
color 0C
cls
echo =====================================================================
echo   Disabling 7rakni Background Auto-Start...
echo =====================================================================
echo.
powershell -Command "
$startupFolder = [System.Environment]::GetFolderPath('Startup')
$target = Join-Path $startupFolder '7rakni-Local-Engine.lnk'
if (Test-Path $target) {
    Remove-Item $target -Force
    Write-Host 'Auto-start shortcut removed successfully.'
} else {
    Write-Host 'No auto-start shortcut was found.'
}
"
echo.
pause
