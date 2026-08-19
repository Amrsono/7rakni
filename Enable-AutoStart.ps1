$startupFolder = [System.Environment]::GetFolderPath('Startup')
$vbsPath = 'c:\New projects\7rakni\run_silent.vbs'

# Create silent runner VBScript (runs hidden in background with no black console window)
$vbsContent = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "cmd.exe /c ""c:\New projects\7rakni\Start-Local-7rakni.bat""", 0, False
"@
[System.IO.File]::WriteAllText($vbsPath, $vbsContent)

# Create shortcut in Windows Startup folder
$wshShell = New-Object -ComObject WScript.Shell
$shortcutPath = Join-Path $startupFolder "7rakni-Local-Engine.lnk"
$shortcut = $wshShell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "wscript.exe"
$shortcut.Arguments = "`"$vbsPath`""
$shortcut.WorkingDirectory = "c:\New projects\7rakni"
$shortcut.Description = "7rakni Local Hardware Engine Background Runner"
$shortcut.Save()

Write-Host "SUCCESS: 7rakni auto-start shortcut created in Windows Startup!"
Write-Host "Location: $shortcutPath"
