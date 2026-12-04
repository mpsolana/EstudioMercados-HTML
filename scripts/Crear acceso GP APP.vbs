Option Explicit
Dim files, shell, folder, desktop, shortcut
Set files = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
folder = files.GetParentFolderName(WScript.ScriptFullName)
If Not files.FileExists(files.BuildPath(folder, "local.html")) Then
 MsgBox "Descomprime toda la carpeta antes de crear el acceso GP APP.", 48, "GP APP"
 WScript.Quit 1
End If
desktop = shell.SpecialFolders("Desktop")
Set shortcut = shell.CreateShortcut(files.BuildPath(desktop, "GP APP.lnk"))
shortcut.TargetPath = files.BuildPath(folder, "local.html")
shortcut.WorkingDirectory = folder
shortcut.IconLocation = files.BuildPath(folder, "assets\gp-app.ico") & ",0"
shortcut.Description = "GP APP - Gestion Patrimonial local, sin conexiones externas"
shortcut.Save
MsgBox "Acceso GP APP creado en el escritorio. Conserva esta carpeta en su ubicacion.", 64, "GP APP"
