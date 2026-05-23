param (
    [string]$ftpHost = "ftpupload.net",
    [string]$ftpUser = "TU_USUARIO_FTP",
    [string]$ftpPass = "TU_PASSWORD_FTP",
    [string]$localFolder = "C:\Users\israe\.gemini\antigravity\scratch\Inventario\inventory-checker\antibioticos",
    [string]$remoteFolder = "htdocs/antibioticos"
)

Write-Host "Iniciando subida al FTP $ftpHost..." -ForegroundColor Cyan

# Función para asegurar que el directorio remoto exista
function Create-FtpDirectory([string]$dir) {
    try {
        $request = [System.Net.FtpWebRequest]::Create("ftp://$ftpHost/$dir")
        $request.Method = [System.Net.WebRequestMethods+Ftp]::MakeDirectory
        $request.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
        $response = $request.GetResponse()
        $response.Close()
        Write-Host "Directorio creado: $dir" -ForegroundColor Green
    } catch {
        # El directorio probablemente ya existe
        Write-Host "El directorio $dir ya existe o no se pudo crear." -ForegroundColor Yellow
    }
}

# Crear la carpeta principal
Create-FtpDirectory $remoteFolder

# Obtener todos los archivos del directorio local
$files = Get-ChildItem -Path $localFolder -Recurse | Where-Object { !$_.PSIsContainer }

foreach ($file in $files) {
    # Calcular ruta relativa y ruta remota
    $relativePath = $file.FullName.Substring($localFolder.Length + 1).Replace("\", "/")
    $remotePath = "$remoteFolder/$relativePath"
    
    # Intentar crear subdirectorios si es necesario
    $remoteDir = [System.IO.Path]::GetDirectoryName($remotePath).Replace("\", "/")
    if ($remoteDir -ne $remoteFolder -and $remoteDir -ne "") {
        Create-FtpDirectory $remoteDir
    }

    Write-Host "Subiendo: $relativePath..." -NoNewline
    
    try {
        $ftpRequest = [System.Net.FtpWebRequest]::Create("ftp://$ftpHost/$remotePath")
        $ftpRequest.Method = [System.Net.WebRequestMethods+Ftp]::UploadFile
        $ftpRequest.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
        $ftpRequest.UseBinary = $true
        $ftpRequest.KeepAlive = $false
        
        $content = [System.IO.File]::ReadAllBytes($file.FullName)
        $ftpRequest.ContentLength = $content.Length
        
        $requestStream = $ftpRequest.GetRequestStream()
        $requestStream.Write($content, 0, $content.Length)
        $requestStream.Close()
        
        $response = $ftpRequest.GetResponse()
        $response.Close()
        Write-Host " OK" -ForegroundColor Green
    } catch {
        Write-Host " ERROR: $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host "¡Subida completada!" -ForegroundColor Cyan
